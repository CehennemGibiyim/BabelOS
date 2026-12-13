const { contextBridge } = require('electron');
// A capability marker only: no file, shell, network or IPC primitives are exposed.
contextBridge.exposeInMainWorld('babelNative', Object.freeze({ webview: true }));
