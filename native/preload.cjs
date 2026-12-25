const { contextBridge, ipcRenderer } = require('electron');

/**
 * BabelOS yerel köprüsü.
 * Yalnızca sabit kanallarla, dar bir yüzey sunar. Konuk (webview) sayfaları
 * bu köprüyü ALMAZ; yalnızca BabelOS kabuğu kullanabilir.
 */
const handlers = ['load', 'remove', 'setEnabled', 'list', 'digest', 'setRevokedKeys'];

function call(channel, ...args) {
  if (!handlers.includes(channel)) throw new Error('bilinmeyen köprü kanalı');
  return ipcRenderer.invoke(`babelos-ext:${channel}`, ...args);
}

contextBridge.exposeInMainWorld('babelNative', Object.freeze({
  webview: true,
  babeld: Object.freeze({
    token: () => ipcRenderer.invoke('babelos-babeld:token'),
  }),
  hostFiles: Object.freeze({
    revoke: (token) => ipcRenderer.invoke('babelos-host-files:revoke', token),
    choose: (initialPath) => ipcRenderer.invoke('babelos-host-files:choose', initialPath),
    list: (token, relative = '') => ipcRenderer.invoke('babelos-host-files:list', token, relative),
    readText: (token, relative) => ipcRenderer.invoke('babelos-host-files:readText', token, relative),
    readImage: (token, relative) => ipcRenderer.invoke('babelos-host-files:readImage', token, relative),
    readPdf: (token, relative) => ipcRenderer.invoke('babelos-host-files:readPdf', token, relative),
    properties: (token, relative) => ipcRenderer.invoke('babelos-host-files:properties', token, relative),
    createDirectory: (token, parent, name) => ipcRenderer.invoke('babelos-host-files:createDirectory', token, parent, name),
    rename: (token, relative, name) => ipcRenderer.invoke('babelos-host-files:rename', token, relative, name),
    copyFile: (token, relative, name) => ipcRenderer.invoke('babelos-host-files:copyFile', token, relative, name),
    move: (token, relative, destination) => ipcRenderer.invoke('babelos-host-files:move', token, relative, destination),
    trash: (token, relative) => ipcRenderer.invoke('babelos-host-files:trash', token, relative),
    listTrash: (token) => ipcRenderer.invoke('babelos-host-files:listTrash', token),
    emptyTrash: (token) => ipcRenderer.invoke('babelos-host-files:emptyTrash', token),
    restore: (token, id) => ipcRenderer.invoke('babelos-host-files:restore', token, id),
  }),
  extensions: Object.freeze({
    load: (manifest) => call('load', manifest),
    remove: (id) => call('remove', id),
    setEnabled: (id, enabled) => call('setEnabled', id, enabled),
    list: () => call('list'),
    digest: (id) => call('digest', id),
    setRevokedKeys: (keyIds) => call('setRevokedKeys', keyIds),
  }),
}));
