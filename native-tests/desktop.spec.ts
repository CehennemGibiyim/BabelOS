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
    const guestPosition = await app.evaluate(async ({ webContents }, expected) => {
      const guest = webContents.getAllWebContents().find(w => w.getType() === 'webview' && w.getURL() === expected)!;
      return guest.executeJavaScript('(() => { const r = document.querySelector("a").getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2} })()');
    }, url);
    const guestBox = await page.locator('webview[title="babel-web-native"]').boundingBox();
    if (!guestBox) throw new Error('Native webview is not visible');
    await page.mouse.click(guestBox.x + guestPosition.x, guestBox.y + guestPosition.y);
    await expect(page.getByRole('textbox', { name: 'Web adresi' })).toHaveValue(`${url}second`);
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
