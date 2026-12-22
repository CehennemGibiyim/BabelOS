import { test, expect, _electron as electron } from '@playwright/test';
import type { ElectronApplication, Locator, Page } from '@playwright/test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { mkdirSync, writeFileSync, chmodSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { buildKit } from '../src/os/buildkit';

async function reservePort(): Promise<number> {
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = (socket.address() as AddressInfo).port;
  await new Promise<void>((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  return port;
}

async function startGuardDaemon(root: string) {
  const port = await reservePort();
  const daemonDir = join(root, 'daemon');
  const binDir = join(root, 'bin');
  const dbDir = join(root, 'clamav-db');
  mkdirSync(daemonDir, { recursive: true });
  mkdirSync(binDir, { recursive: true });
  mkdirSync(dbDir, { recursive: true });
  writeFileSync(join(dbDir, 'main.cvd'), 'test-only fake signature database');
  const daemonScript = buildKit().find(file => file.path === 'babeld/babeld.py')?.content;
  if (!daemonScript) throw new Error('Generated babeld.py is missing');
  const daemonPath = join(daemonDir, 'babeld.py');
  writeFileSync(daemonPath, daemonScript);
  const scanLog = join(root, 'clamscan-targets.log');
  writeFileSync(scanLog, '');
  const fakeClamscan = join(binDir, 'clamscan');
  writeFileSync(fakeClamscan, '#!/bin/sh\n[ "$1" = --version ] && { echo "ClamAV test stub"; exit 0; }\ntarget=\nfor arg do [ -f "$arg" ] && target="$arg"; done\nprintf "%s\n" "$target" >> "$BABEL_TEST_CLAMSCAN_LOG"\nif [ -n "$target" ] && grep -q EICAR "$target"; then echo "Eicar-Test-Signature FOUND"; exit 1; fi\necho "fake clean scan"\nexit 0\n');
  chmodSync(fakeClamscan, 0o755);
  // Belirteç gerçek ev dizinine yazılmasın; Electron da aynı dosyayı okur.
  const tokenFile = join(root, 'babeld.token');
  const child = spawn('python3', [daemonPath, '--http', `127.0.0.1:${port}`, '--root', root], {
    env: { ...process.env, BABELD_TOKEN_FILE: tokenFile, CLAMAV_DB_DIR: dbDir, BABEL_TEST_CLAMSCAN_LOG: scanLog, PATH: `${binDir}:${process.env.PATH ?? ''}` },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let daemonLogs = '';
  child.stdout?.on('data', chunk => { daemonLogs += String(chunk); });
  child.stderr?.on('data', chunk => { daemonLogs += String(chunk); });
  const api = `http://127.0.0.1:${port}/api`;
  const healthUrl = `http://127.0.0.1:${port}/health`;
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw new Error(`babeld exited before startup (${child.exitCode})`);
    try {
      const response = await fetch(healthUrl, { signal: AbortSignal.timeout(4_000) });
      if (response.ok) { ready = true; break; }
    } catch { /* daemon is still starting */ }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  if (!ready) { child.kill('SIGTERM'); throw new Error(`babeld did not become ready: ${daemonLogs}`); }
  const token = (await readFile(tokenFile, 'utf8')).trim();
  return { child, api, scanLog, tokenFile, token };
}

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
  const dir = await mkdtemp(join(tmpdir(), 'babel-download-'));
  mkdirSync(join(dir, 'Downloads'), { recursive: true });
  let guardDaemon: ReturnType<typeof spawn> | undefined;
  let scanLog = '';
  let scanned: Buffer[] = [];
  let fallbackScanner: ReturnType<typeof createServer> | undefined;
  let scanApi: string;
  const daemonEnv: Record<string, string> = {};
  let auth: Record<string, string> = {};
  if (process.platform === 'win32') {
    scanLog = join(dir, 'clamscan-targets.log');
    writeFileSync(scanLog, '');
    fallbackScanner = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
      req.on('end', () => {
        if (req.url?.endsWith('/scan-upload')) scanned.push(Buffer.concat(chunks));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ state: 'clean' }));
      });
    });
    fallbackScanner.listen(0, '127.0.0.1');
    await once(fallbackScanner, 'listening');
    scanApi = `http://127.0.0.1:${(fallbackScanner.address() as AddressInfo).port}/api`;
  } else {
    const daemon = await startGuardDaemon(dir);
    guardDaemon = daemon.child;
    scanApi = daemon.api;
    scanLog = daemon.scanLog;
    daemonEnv.BABELD_TOKEN_FILE = daemon.tokenFile;
    auth = { 'X-Babel-Token': daemon.token };
  }
  const dest = join(dir, 'sample.txt');
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const packagedExecutable = process.env.BABEL_PACKAGED_EXECUTABLE;
  const env = { ...process.env, HOME: dir, XDG_CONFIG_HOME: join(dir, '.config'), NODE_ENV: 'test', BABELOS_CLAMAV_API: scanApi, BABELOS_TEST_DOWNLOAD_SAVE_PATH: dest, ...daemonEnv };
  let app: ElectronApplication;
  try {
    app = await electron.launch(packagedExecutable
      ? { executablePath: packagedExecutable, args: ['--no-sandbox'], env }
      : { args: ['--no-sandbox', 'native/main.cjs'], env });
  } catch (error) {
    guardDaemon?.kill('SIGTERM');
    fallbackScanner?.close();
    server.close();
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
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
    const scansBeforeDownload = (await readFile(scanLog, 'utf8')).trim().split('\n').filter(Boolean).length;
    await app.evaluate(async ({ webContents }, expected) => {
      const guest = webContents.getAllWebContents().find(w => w.getType() === 'webview' && w.getURL() === expected)!;
      await guest.executeJavaScript('document.querySelector("#download").click()');
    }, `${url}second`);
    await expect.poll(async () => { try { return await readFile(dest, 'utf8'); } catch { return ''; } }).toBe('download test');
    if (process.platform === 'win32') {
      expect(scanned).toHaveLength(1);
      expect(scanned[0].toString()).toBe('download test');
    } else {
      const scanTargets = (await readFile(scanLog, 'utf8')).trim().split('\n').filter(Boolean);
      expect(scanTargets.length).toBeGreaterThan(scansBeforeDownload);
      expect(scanTargets.slice(scansBeforeDownload).some(target => target.startsWith('/tmp/babel-guard-'))).toBe(true);
      const unauthenticated = await fetch(`${scanApi}/runtime/clamav/scan-upload`, {
        method: 'POST', headers: { Origin: 'null', 'Content-Type': 'application/octet-stream' }, body: Buffer.from('contract probe'),
      });
      expect(unauthenticated.status).toBe(401);
      const contractProbe = await fetch(`${scanApi}/runtime/clamav/scan-upload`, {
        method: 'POST', headers: { ...auth, Origin: 'null', 'Content-Type': 'application/octet-stream' }, body: Buffer.from('contract probe'),
      });
      expect(contractProbe.status).toBe(200);
      expect(await contractProbe.json()).toMatchObject({ state: 'clean' });
      const detectedProbe = await fetch(`${scanApi}/runtime/clamav/scan-upload`, {
        method: 'POST', headers: { ...auth, Origin: 'null', 'Content-Type': 'application/octet-stream' }, body: Buffer.from('EICAR harmless test fixture'),
      });
      expect(detectedProbe.status).toBe(200);
      expect(await detectedProbe.json()).toMatchObject({ state: 'detected' });
      writeFileSync(join(dir, 'infected.txt'), 'EICAR harmless test fixture');
      const quarantineProbe = await fetch(`${scanApi}/runtime/clamav/quarantine`, {
        method: 'POST', headers: { ...auth, Origin: 'null', 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: join(dir, 'infected.txt'), confirm: true }),
      });
      expect(quarantineProbe.status).toBe(200);
      expect(await quarantineProbe.json()).toMatchObject({ state: 'quarantined' });
      expect(existsSync(join(dir, 'infected.txt'))).toBe(false);
    }
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true });
    server.close();
    guardDaemon?.kill('SIGTERM');
    fallbackScanner?.close();
  }
});

test('a revoked publisher key stops a desktop script extension, and the state survives a restart', async () => {
  test.setTimeout(180_000);

  // Her iki açılış da aynı userData üzerinde çalışır: iptal dosyası ve
  // kalıcı etkinlik bayrağı yeniden başlatmada da okunabilsin diye.
  const configDir = await mkdtemp(join(tmpdir(), 'babelos-policy-'));
  const env = { ...process.env, XDG_CONFIG_HOME: configDir };
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html lang="tr"><head><title>Politika</title></head><body><h1>politika</h1></body></html>');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = (server.address() as AddressInfo).port;
  const url = `http://127.0.0.1:${port}/`;
  const packagedExecutable = process.env.BABEL_PACKAGED_EXECUTABLE;
  const launch = () => electron.launch(packagedExecutable
    ? { executablePath: packagedExecutable, args: ['--no-sandbox'], env }
    : { args: ['--no-sandbox', 'native/main.cjs'], env });

  // Pencereler üst üste binir; her adımda tek pencere açık tutulur.
  const closeWindow = async (page: Page, name: string) => {
    const dialog = page.getByRole('dialog', { name, exact: true });
    await dialog.getByRole('button', { name: 'Kapat' }).click();
    await expect(dialog).toHaveCount(0);
  };
  const openBrowser = async (page: Page): Promise<Locator> => {
    await page.locator('.dock-button[data-app="browser"]').click();
    return page.getByRole('dialog', { name: 'Babel Web', exact: true });
  };
  const navigate = async (browser: Locator, target: string) => {
    await browser.getByRole('textbox', { name: 'Web adresi' }).fill(target);
    await browser.getByRole('button', { name: 'Git', exact: true }).click();
  };
  // Konuk DOM'undaki işaretleri okur; betikler dataset ile haber verir.
  // Gezinme sırasında konuk yoksa/önerirse poll yeniden dener.
  const readMarkers = (app: ElectronApplication) => app.evaluate(({ webContents }) => {
    const guest = webContents.getAllWebContents().find((w) => w.getType() === 'webview');
    if (!guest) return null;
    return guest.executeJavaScript(`({
      revoked: document.documentElement.dataset.babelosRevoked || '',
      disabled: document.documentElement.dataset.babelosDisabled || '',
      control: document.documentElement.dataset.babelosControl || '',
    })`) as Promise<{ revoked: string; disabled: string; control: string }>;
  }).catch(() => null);
  /**
   * Her denemede sayfayı yeniden yükleyerek bekler: preload kaydı veya iptal
   * ana sürecinde tamamlanmadıysa ilk yükleme eski işaretleri taşıyabilir;
   * yeniden yükleme sırayı oturtur. `app.evaluate` dynamic import
   * desteklemediği için kanıt dosya değil davranış üzerinden okunur.
   */
  const expectMarkers = async (
    browser: Locator,
    target: string,
    expected: { revoked: string; disabled: string; control: string },
  ) => {
    await expect.poll(async () => {
      await navigate(browser, target);
      return readMarkers(app);
    }, { timeout: 25_000, intervals: [500] }).toEqual(expected);
  };

  let app = await launch();
  try {
    const page = await app.firstWindow();
    // İptal onayı gibi pencere içi diyaloglar otomatik kabul edilir.
    page.on('dialog', (dialog) => { void dialog.accept(); });

    // --- Yayıncı anahtarı oluştur ---
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole('dialog', { name: 'Ayarlar', exact: true });
    await settings.getByRole('button', { name: /^Uygulamalar / }).click();
    await settings.getByLabel('Yayıncı adı').fill('Politika Test Yayıncısı');
    await settings.getByRole('button', { name: /Anahtar oluştur/ }).click();
    await expect.poll(() => page.evaluate(() => Boolean(localStorage.getItem('babelos.publisher.v1')))).toBe(true);
    const identity = await page.evaluate(() => JSON.parse(localStorage.getItem('babelos.publisher.v1')!));
    await closeWindow(page, 'Ayarlar');

    // --- Üç betik eklentisi hazırla: biri imzalı (iptal edilecek), biri
    // sonra kapatılacak, biri değişmez kontrol ---
    const signed = await page.evaluate(async ({ identity }) => {
      const canonical = (value: unknown): string => {
        if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
        if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
        const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
        return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
      };
      const key = await crypto.subtle.importKey('jwk', identity.privateKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
      const sign = async (body: Record<string, unknown>) => ({
        ...body,
        signature: {
          alg: 'ecdsa-p256-sha256',
          publicKey: identity.publicKey,
          signature: btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign(
            { name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(canonical(body)),
          )))),
          signer: identity.name,
          signedAt: new Date().toISOString(),
          keyId: identity.keyId,
        },
      });
      const mark = (datasetKey: string) =>
        `(function(){var s=function(){document.documentElement.dataset['${datasetKey}']='1';};` +
        `if(document.documentElement)s();else document.addEventListener('DOMContentLoaded',s,{once:true});})();`;
      const base = {
        format: 'babelos.extension', version: 1, icon: '⏱', desc: 'politika testi', kind: 'script',
        provider: 'test', matches: ['127.0.0.1'],
        permissionNote: 'Bu betik yalnızca test sayfasında bir işaret bırakır.',
      };
      return {
        revoked: await sign({ ...base, id: 'iptal-betik', name: 'İptal Betiği', script: mark('babelosRevoked') }),
        disabled: { ...base, id: 'kapatilacak-betik', name: 'Kapatılacak Betik', script: mark('babelosDisabled') },
        control: { ...base, id: 'kontrol-betik', name: 'Kontrol Betiği', script: mark('babelosControl') },
      };
    }, { identity });

    // Kurulum: ana süreç köprüsü + kayıt defteri. Gerçek dosya seçici yerel
    // diyalog açtığı için test kurumu burada kurulur; politika zinciri aynı.
    await page.evaluate(async ({ signed, identity }) => {
      const bridge = (window as unknown as {
        babelNative?: { extensions?: { load: (manifest: unknown) => Promise<{ ok: boolean; error?: string }> } };
      }).babelNative?.extensions;
      if (!bridge) throw new Error('yerel köprü yok');
      const now = Date.now();
      const entries: Array<Record<string, unknown> & { enabled: boolean; signerKeyId?: string }> = [
        { ...signed.revoked, installedAt: now, enabled: true, signatureState: 'valid', signer: identity.name, signerKeyId: String(identity.keyId), desktopLoaded: true },
        { ...signed.disabled, installedAt: now, enabled: true, desktopLoaded: true },
        { ...signed.control, installedAt: now, enabled: true, desktopLoaded: true },
      ];
      for (const entry of entries) {
        const payload = entry.signerKeyId ? { ...entry, signerKeyId: entry.signerKeyId } : entry;
        const res = await bridge.load(payload);
        if (!res.ok) throw new Error(res.error ?? 'eklenti yüklenemedi');
      }
      localStorage.setItem('babelos.extensions.v1', JSON.stringify(entries));
    }, { signed, identity });
    // Renderer kaydı yeniden okusun diye kabuğu yenile.
    await page.reload();
    await expect(page.locator('.dock-button[data-app="browser"]')).toBeVisible();

    // Üç betik de 127.0.0.1 üzerinde çalışıyor (olumlu kontrol).
    let browser = await openBrowser(page);
    await expectMarkers(browser, url, { revoked: '1', disabled: '1', control: '1' });
    // Adres kalıbı zorunlu: localhost aynı sunucuda ama kalıpta değil.
    await expectMarkers(browser, `http://localhost:${port}/`, { revoked: '', disabled: '', control: '' });
    await closeWindow(page, 'Babel Web');

    // --- İmzalayan anahtarı iptal et ---
    await page.locator('.dock-button[data-app="settings"]').click();
    await settings.getByRole('button', { name: /^Uygulamalar / }).click();
    await settings.getByRole('button', { name: /Kendi anahtarımı iptal et/ }).click();
    await expect(settings.getByText(/İptal edilen anahtarlar · 1/)).toBeVisible();
    await closeWindow(page, 'Ayarlar');

    // Eklenti listesi nedeniyle durduğunu gösterir (web e2e ile aynı söz).
    await page.locator('.dock-button[data-app="extensions"]').click();
    const extensions = page.getByRole('dialog', { name: 'Eklentiler', exact: true });
    await expect(extensions.getByText(/1 durduruldu/)).toBeVisible();
    await expect(extensions.getByText(/yayıncı anahtarı iptal edildi — çalışmıyor/)).toBeVisible();
    await closeWindow(page, 'Eklentiler');

    // İptal edilen betik durur; diğeri ve kontrol etkilenmez. Her deneme
    // sayfayı yeniden yükler: ana süreç preload'ı bırakana kadar işaret kalır.
    browser = await openBrowser(page);
    await expectMarkers(browser, url, { revoked: '', disabled: '1', control: '1' });
    await closeWindow(page, 'Babel Web');

    // --- Kullanıcı kapatma + yeniden başlatma kalıcılığı ---
    await page.evaluate(() => {
      const list = JSON.parse(localStorage.getItem('babelos.extensions.v1') || '[]') as Array<{ id: string; enabled: boolean }>;
      localStorage.setItem('babelos.extensions.v1', JSON.stringify(
        list.map((entry) => (entry.id === 'kapatilacak-betik' ? { ...entry, enabled: false } : entry)),
      ));
    });
    await page.reload();
    await expect(page.locator('.dock-button[data-app="browser"]')).toBeVisible();
    // Açılış senkronu betiği kapalı tutmazsa işaret geri gelir; yeniden
    // yüklemeler sırayı oturtur.
    browser = await openBrowser(page);
    await expectMarkers(browser, url, { revoked: '', disabled: '', control: '1' });
    await closeWindow(page, 'Babel Web');

    // --- Yeniden başlatma: politika dosyadan uygulanır ---
    await app.close();
    app = await launch();
    const restarted = await app.firstWindow();
    restarted.on('dialog', (dialog) => { void dialog.accept(); });
    // Kabuk göründüyse initExtensions tamamlandı (iptal + etkinlik okundu).
    await expect(restarted.locator('.dock-button[data-app="browser"]')).toBeVisible();
    const browserAfterRestart = await openBrowser(restarted);
    await expectMarkers(browserAfterRestart, url, { revoked: '', disabled: '', control: '1' });
  } finally {
    await app.close().catch(() => undefined);
    server.close();
    await rm(configDir, { recursive: true, force: true });
  }
});
