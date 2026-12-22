const { app, BrowserWindow, session, ipcMain, dialog, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const extensions = require('./extensions.cjs');
const { createDownloadGuard } = require('./download-guard.cjs');
const { createHostFiles } = require('./host-files.cjs');
const { readBabeldToken } = require('./babeld-token.cjs');

const shellFile = path.join(__dirname, '..', 'dist', 'index.html');
const shellURL = pathToFileURL(shellFile).href;

// Extension management is only reachable from the trusted local shell frame.
const extensionHandlers = extensions.handlers();
for (const [channel, handler] of Object.entries(extensionHandlers)) {
  ipcMain.handle(`babelos-ext:${channel}`, (event, ...args) => {
    const frame = event.senderFrame;
    if (!frame || frame.url !== shellURL) return { ok: false, error: 'yetkisiz çağrı' };
    return handler(...args);
  });
}
// babeld oturum belirteci yalnız güvenilen yerel kabuk çerçevesine verilir.
ipcMain.handle('babelos-babeld:token', (event) => (event.senderFrame?.url === shellURL ? readBabeldToken() : null));
const hostFiles = createHostFiles(dialog);
for (const [method, fn] of Object.entries(hostFiles)) {
  ipcMain.handle(`babelos-host-files:${method}`, (event, ...args) => {
    if (event.senderFrame?.url !== shellURL) return { ok: false, error: 'unauthorized caller' };
    return method === 'choose' ? fn(BrowserWindow.fromWebContents(event.sender), ...args) : fn(...args);
  });
}

function allowedWebURL(value) {
  try {
    const parsed = new URL(value);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password;
  } catch { return false; }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 720, minHeight: 540,
    title: 'BabelOS', backgroundColor: '#090b16',
    // Gerçek BabelOS logosu (Linux pencere ikonu; Windows'ta paket ikonu kullanılır).
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      webviewTag: true,
    },
  });
  win.removeMenu();
  // Never navigate the privileged host shell to third-party content.
  win.webContents.on('will-navigate', (event, target) => {
    if (target.split('#')[0] !== shellURL) event.preventDefault();
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-attach-webview', (event, prefs, params) => {
    if (!allowedWebURL(params.src)) { event.preventDefault(); return; }
    // Guest pages never inherit the shell bridge or Node privileges.
    delete prefs.preload;
    delete prefs.preloadURL;
    prefs.nodeIntegration = false;
    prefs.nodeIntegrationInSubFrames = false;
    prefs.contextIsolation = true;
    prefs.sandbox = true;
    prefs.webSecurity = true;
    prefs.allowRunningInsecureContent = false;
  });
  win.webContents.on('did-attach-webview', (_event, guest) => {
    const preventUnsafe = (event, target) => { if (!allowedWebURL(target)) event.preventDefault(); };
    guest.on('will-navigate', preventUnsafe);
    guest.on('will-redirect', preventUnsafe);
    // Do not open untrusted popups with privileged application settings.
    guest.setWindowOpenHandler(() => ({ action: 'deny' }));
  });
  void win.loadFile(shellFile);
}

app.whenReady().then(() => {
  extensions.initExtensions();
  // Device permissions stay denied. Electron uses its save dialog for downloads;
  // downloaded files are never executed automatically.
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  createDownloadGuard({ session, app, BrowserWindow, dialog, shell });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
