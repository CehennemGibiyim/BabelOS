const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { babeldHeaders, readBabeldToken } = require('./babeld-token.cjs');

const MAX_SCAN_BYTES = 20 * 1024 * 1024;
const DEFAULT_API = 'http://127.0.0.1:1777/api';

function apiBase() {
  const configured = process.env.BABELOS_CLAMAV_API;
  if (!configured) return DEFAULT_API;
  try {
    const url = new URL(configured);
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return DEFAULT_API;
    return url.toString().replace(/\/$/, '');
  } catch { return DEFAULT_API; }
}

function safeFilename(value) {
  const leaf = path.basename(String(value || 'download'));
  return leaf.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 160) || 'download';
}

async function scanFile(file, fetchImpl, base, readToken = readBabeldToken) {
  const stat = await fs.stat(file);
  if (stat.size > MAX_SCAN_BYTES) return { state: 'unavailable', reason: `Dosya 20 MiB tarama sınırını aşıyor (${stat.size} bayt).` };
  try {
    const content = await fs.readFile(file);
    const response = await fetchImpl(`${base}/runtime/clamav/scan-upload`, {
      method: 'POST',
      headers: { ...babeldHeaders(readToken), 'Content-Type': 'application/octet-stream' },
      body: content,
      signal: AbortSignal.timeout(30_000),
    });
    if (response.status === 404) return { state: 'unavailable', reason: 'Yerel ClamAV tarama servisi bulunamadı.' };
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !['clean', 'detected'].includes(data.state)) {
      return { state: 'unavailable', reason: data.error || `Tarama yapılamadı (HTTP ${response.status}).` };
    }
    return { state: data.state, reason: data.output || data.error || '' };
  } catch (error) {
    return { state: 'unavailable', reason: error instanceof Error ? error.message : 'Yerel tarama servisine ulaşılamadı.' };
  }
}

function createDownloadGuard({ session, app, BrowserWindow, dialog, shell, fetchImpl = globalThis.fetch, fsImpl = fs, api = apiBase(), readToken = readBabeldToken }) {
  const pendingDir = path.join(app.getPath('downloads'), '.babelos-pending-downloads');
  async function chooseAndSave(file, filename, parent) {
    const testPath = process.env.NODE_ENV === 'test' ? process.env.BABELOS_TEST_DOWNLOAD_SAVE_PATH : null;
    const choice = testPath
      ? { canceled: false, filePath: testPath }
      : await dialog.showSaveDialog(parent, { defaultPath: filename, title: 'Taranan dosyayı kaydet' });
    if (choice.canceled || !choice.filePath) {
      await shell.showItemInFolder(file);
      return { saved: false, kept: true };
    }
    await fsImpl.copyFile(file, choice.filePath);
    await fsImpl.unlink(file);
    return { saved: true, path: choice.filePath };
  }

  session.defaultSession.on('will-download', (event, item, source) => {
    // Only intercept downloads from isolated third-party webview guests. Shell-generated
    // exports (including .bapp files) and non-browser downloads keep their existing path.
    if (!source || source.getType() !== 'webview') return;
    const filename = safeFilename(item.getFilename());
    const stage = path.join(pendingDir, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}-${filename}`);
    try {
      fsSync.mkdirSync(pendingDir, { recursive: true, mode: 0o700 });
      fsSync.chmodSync(pendingDir, 0o700);
      item.setSavePath(stage);
    } catch (error) {
      item.cancel();
      void dialog.showMessageBox(BrowserWindow.getAllWindows()[0] ?? null, {
        type: 'error', title: 'İndirme güvenlik alanı oluşturulamadı',
        message: `İndirme iptal edildi: ${error instanceof Error ? error.message : String(error)}`,
        buttons: ['Tamam'],
      });
      return;
    }
    item.once('done', (_doneEvent, state) => {
          void (async () => {
            if (state !== 'completed') {
              await fsImpl.unlink(stage).catch(() => {});
              return;
            }
            const parent = BrowserWindow.getAllWindows()[0] ?? null;
            const result = await scanFile(stage, fetchImpl, api, readToken);
            if (result.state === 'clean') {
              await chooseAndSave(stage, filename, parent);
              return;
            }
            if (result.state === 'detected') {
              const answer = await dialog.showMessageBox(parent, {
                type: 'warning', title: 'Zararlı içerik algılandı',
                message: `${filename} için ClamAV tehdidi bildirdi. Dosyayı açmayın.`,
                detail: result.reason,
                buttons: ['Kullanıcı onayıyla karantinaya taşı', 'Bekleyen dosyalarda tut'],
                defaultId: 1, cancelId: 1, noLink: true,
              });
              if (answer.response === 0) {
                try {
                  const response = await fetchImpl(`${api}/runtime/clamav/quarantine`, {
                    method: 'POST',
                    headers: { ...babeldHeaders(readToken), 'Content-Type': 'application/json' },
                    body: JSON.stringify({ path: stage, confirm: true }),
                    signal: AbortSignal.timeout(30_000),
                  });
                  const data = await response.json().catch(() => ({}));
                  if (!response.ok || data.state !== 'quarantined') throw new Error(data.error || `HTTP ${response.status}`);
                  await dialog.showMessageBox(parent, { type: 'info', message: 'Dosya BabelOS karantinasına taşındı.', buttons: ['Tamam'] });
                  return;
                } catch (error) {
                  await dialog.showMessageBox(parent, { type: 'warning', message: `Karantina başarısız. Dosya geçici klasörde tutuluyor: ${error instanceof Error ? error.message : 'bilinmeyen hata'}`, buttons: ['Tamam'] });
                }
              }
              await shell.showItemInFolder(stage);
              return;
            }
            const answer = await dialog.showMessageBox(parent, {
              type: 'warning', title: 'Dosya taranamadı',
              message: `${filename} için ClamAV taraması tamamlanamadı.`,
              detail: result.reason,
              buttons: ['Taranmadan kaydet (açık onay)', 'Bekleyen dosyalarda tut'],
              defaultId: 1, cancelId: 1, noLink: true,
            });
            if (answer.response === 0) await chooseAndSave(stage, filename, parent);
            else await shell.showItemInFolder(stage);
          })().catch(async error => {
            await dialog.showMessageBox(BrowserWindow.getAllWindows()[0] ?? null, {
              type: 'error', title: 'İndirme güvenlik kontrolü tamamlanamadı',
              message: `Dosya çalıştırılmadan bekleyen klasörde tutuldu: ${stage}`,
              detail: error instanceof Error ? error.message : String(error), buttons: ['Tamam'],
            });
            await shell.showItemInFolder(stage);
          });
    });
  });
}

module.exports = { createDownloadGuard, scanFile, safeFilename, MAX_SCAN_BYTES };
