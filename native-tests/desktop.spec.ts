import { test, expect, _electron as electron } from '@playwright/test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

test('desktop browser loads a frame-blocked website inside an isolated native guest', async () => {
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'" });
    res.end('<h1>Native guest works</h1><script>document.body.dataset.node = typeof require</script>');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const app = await electron.launch({ args: ['--no-sandbox', 'native/main.cjs'] });
  try {
    const page = await app.firstWindow();
    await page.locator('.dock-button[data-app="browser"]').click();
    await page.getByRole('textbox', { name: 'Web adresi' }).fill(url);
    await page.getByRole('button', { name: 'Git', exact: true }).click();
    await expect(page.locator('webview[title="babel-web-native"]')).toHaveAttribute('src', url);
    await expect.poll(async () => app.evaluate(({ webContents }, expected) => {
      const guest = webContents.getAllWebContents().find(w => w.getType() === 'webview' && w.getURL() === expected);
      return guest?.getURL() ?? '';
    }, url)).toBe(url);
    const result = await app.evaluate(async ({ webContents }, expected) => {
      const guest = webContents.getAllWebContents().find(w => w.getType() === 'webview' && w.getURL() === expected)!;
      return guest.executeJavaScript('({title: document.querySelector("h1")?.textContent, node: typeof require, bridge: typeof window.babelNative})');
    }, url);
    expect(result).toEqual({ title: 'Native guest works', node: 'undefined', bridge: 'undefined' });
  } finally {
    await app.close();
    server.close();
  }
});
