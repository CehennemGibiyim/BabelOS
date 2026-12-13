const { app, BrowserWindow, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const shellFile = path.join(__dirname, '..', 'dist', 'index.html');
const shellURL = pathToFileURL(shellFile).href;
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
  // Ask neither for device access nor save files silently in this first prototype.
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.on('will-download', event => event.preventDefault());
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
