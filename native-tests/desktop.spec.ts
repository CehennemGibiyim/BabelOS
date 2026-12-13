import { test, expect, _electron as electron } from '@playwright/test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('desktop browser loads a frame-blocked website inside an isolated native guest', async () => {
  const server = createServer((req, res) => {
    if (req.url === '/file') {
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="sample.txt"' });
      res.end('download test');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'" });
    res.end('<h1>Native guest works</h1><a href="/second">Next</a><a id="download" href="/file">Download</a>');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const packagedExecutable = process.env.BABEL_PACKAGED_EXECUTABLE;
  const app = await electron.launch(packagedExecutable
    ? { executablePath: packagedExecutable, args: ['--no-sandbox'] }
    : { args: ['--no-sandbox', 'native/main.cjs'] });
  try {
    const page = await app.firstWindow();
    await page.locator('.dock-button[data-app="browser"]').click();
    await page.getByRole('textbox', { name: 'Web adresi' }).fill(url);
    await page.getByRole('button', { name: 'Git', exact: true }).click();
    await expect(page.locator('webview[title="babel-web-native"]')).toBeVisible();
    await expect.poll(async () => app.evaluate(({ webContents }, expected) => {
      const guest = webContents.getAllWebContents().find(w => w.getType() === 'webview' && w.getURL() === expected);
      return guest?.getURL() ?? '';
    }, url)).toBe(url);
    const result = await app.evaluate(async ({ webContents }, expected) => {
      const guest = webContents.getAllWebContents().find(w => w.getType() === 'webview' && w.getURL() === expected)!;
      return guest.executeJavaScript('({title: document.querySelector("h1")?.textContent, node: typeof require, bridge: typeof window.babelNative})');
    }, url);
    expect(result).toEqual({ title: 'Native guest works', node: 'undefined', bridge: 'undefined' });
    await expect.poll(async () => app.evaluate(async ({ webContents }, expected) => {
      const guest = webContents.getAllWebContents().find(w => w.getType() === 'webview' && w.getURL() === expected);
      return guest ? await guest.executeJavaScript('document.readyState') : '';
    }, url)).toBe('complete');
    await app.evaluate(async ({ webContents }, expected) => {
      const guest = webContents.getAllWebContents().find(w => w.getType() === 'webview' && w.getURL() === expected)!;
      // Track trusted input from the guest so CI can distinguish focus from actual delivery.
      guest.focus();
      await guest.executeJavaScript(`window.__babelTestEvents = [];
        for (const name of ['keydown', 'keypress', 'keyup', 'click'])
          document.addEventListener(name, event => window.__babelTestEvents.push({ type: event.type, key: event.key, trusted: event.isTrusted, target: event.target?.tagName }));
        document.querySelector("a").focus();`);
    }, url);
    // In headless CI the renderer can report focus before it accepts input.
    // Probe with a harmless modifier, then activate the link only after receipt.
    await expect.poll(async () => app.evaluate(async ({ webContents }, expected) => {
      const guest = webContents.getAllWebContents().find(w => w.getType() === 'webview' && w.getURL() === expected)!;
      const delivered = await guest.executeJavaScript('window.__babelTestEvents.some(event => event.type === "keydown" && event.key === "Shift" && event.trusted)');
      if (!delivered) {
        guest.focus();
        guest.sendInputEvent({ type: 'keyDown', keyCode: 'Shift' });
        guest.sendInputEvent({ type: 'keyUp', keyCode: 'Shift' });
      }
      return delivered;
    }, url), { timeout: 15_000, intervals: [100, 250, 500] }).toBe(true);
    await app.evaluate(({ webContents }, expected) => {
      const guest = webContents.getAllWebContents().find(w => w.getType() === 'webview' && w.getURL() === expected)!;
      guest.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
      guest.sendInputEvent({ type: 'char', keyCode: 'Enter' });
      guest.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
    }, url);
    try {
      await expect(page.getByRole('textbox', { name: 'Web adresi' })).toHaveValue(`${url}second`);
    } catch (error) {
      const diagnostics = await app.evaluate(async ({ webContents }) => Promise.all(webContents.getAllWebContents().filter(w => w.getType() === 'webview').map(async guest => ({
        url: guest.getURL(), focused: guest.isFocused(), loading: guest.isLoading(),
        page: await guest.executeJavaScript('({active: document.activeElement?.outerHTML, focus: document.hasFocus(), visibility: document.visibilityState, events: window.__babelTestEvents})').catch(() => null),
      }))));
      console.log('Guest navigation diagnostics:', JSON.stringify(diagnostics));
      throw error;
    }
    await expect.poll(async () => app.evaluate(({ webContents }, expected) => {
      const guest = webContents.getAllWebContents().find(w => w.getType() === 'webview' && w.getURL() === expected);
      return guest?.navigationHistory.canGoBack() ?? false;
    }, `${url}second`)).toBe(true);
    await expect(page.getByRole('button', { name: '← Geri' })).toBeEnabled();
    await page.getByRole('button', { name: '← Geri' }).click();
    await expect(page.getByRole('textbox', { name: 'Web adresi' })).toHaveValue(url);
    await expect(page.getByRole('button', { name: 'İleri →' })).toBeEnabled();
    await page.getByRole('button', { name: 'İleri →' }).click();
    await expect(page.getByRole('textbox', { name: 'Web adresi' })).toHaveValue(`${url}second`);
    const dir = await mkdtemp(join(tmpdir(), 'babel-download-'));
    const dest = join(dir, 'sample.txt');
    try {
      // Only in the test: bypass the OS save dialog so CI can inspect the download.
      await app.evaluate(({ session }, filepath) => { session.defaultSession.once('will-download', (_event, item) => item.setSavePath(filepath)); }, dest);
      await app.evaluate(async ({ webContents }, expected) => {
        const guest = webContents.getAllWebContents().find(w => w.getType() === 'webview' && w.getURL() === expected)!;
        await guest.executeJavaScript('document.querySelector("#download").click()');
      }, `${url}second`);
      await expect.poll(async () => { try { return await readFile(dest, 'utf8'); } catch { return ''; } }).toBe('download test');
    } finally { await rm(dir, { recursive: true, force: true }); }
  } finally {
    await app.close();
    server.close();
  }
});
