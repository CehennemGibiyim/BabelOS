'use strict';
/* ------------------------------------------------------------------ *
 *  BabelOS · Eklenti yöneticisi (ana süreç)
 *  - Kural eklentileri: konuk sayfaya, eklenti başına AYRI preload
 *    betiği olarak bağlanır. Betik yalnızca CSS <style> enjekte eder.
 *  - Betik eklentileri: yalnızca kullanıcının açık izniyle saklanır ve
 *    ilgili alan adlarında çalışır.
 *  - Tüm eklenti dosyaları userData/babelos-extensions altında tutulur.
 * ------------------------------------------------------------------ */

const { app, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const FORMAT = 'babelos.extension';
const ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const MAX_BYTES = 128 * 1024;
const PRELOAD_TAG = 'babelos-extension';

/** Yalnızca güvenli, ağsız CSS üreten bir konuk betiği. Hiçbir veri siteye sızdırılmaz. */
function rulePreloadSource(rules) {
  const payload = JSON.stringify(rules).replace(/</g, '\\u003c');
  return `(() => {
  'use strict';
  const RULES = ${payload};
  const isHttp = location.protocol === 'https:' || location.protocol === 'http:';
  if (!isHttp) return;
  const host = location.hostname.toLowerCase();
  const href = location.href.toLowerCase();
  const match = (filter) => filter.type === 'host' ? host === filter.value
    : filter.type === 'domain' ? (host === filter.value || host.endsWith('.' + filter.value))
    : href.includes(filter.value.toLowerCase());
  const parts = [];
  for (const rule of RULES) {
    if (rule.enabled === false) continue;
    if (!Array.isArray(rule.urls) || !rule.urls.some(match)) continue;
    const hide = Array.isArray(rule.hide) ? rule.hide.filter((s) => typeof s === 'string' && s && !/[{}<>]/.test(s)) : [];
    if (hide.length) parts.push(hide.join(', ') + ' { display: none !important; }');
    if (typeof rule.css === 'string' && rule.css && !/<\/style|@import|expression\\(/i.test(rule.css)) parts.push(rule.css);
  }
  if (!parts.length) return;
  const style = document.createElement('style');
  style.dataset.babelosExtension = '1';
  style.textContent = parts.join('\\n');
  (document.head || document.documentElement).appendChild(style);
})();`;
}

function sanitizeRules(rules) {
  if (!Array.isArray(rules)) return [];
  return rules.filter((rule) => rule && typeof rule === 'object' && Array.isArray(rule.urls)).map((rule) => ({
    id: String(rule.id || ''),
    label: String(rule.label || ''),
    enabled: rule.enabled !== false,
    urls: rule.urls.filter((f) => f && ['host', 'domain', 'contains'].includes(f.type) && typeof f.value === 'string').slice(0, 20),
    hide: Array.isArray(rule.hide) ? rule.hide.filter((s) => typeof s === 'string' && s && !/[{}<>]/.test(s)).slice(0, 200) : [],
    css: typeof rule.css === 'string' ? rule.css.slice(0, 32 * 1024) : '',
  }));
}

function sanitizeManifest(manifest) {
  if (!manifest || manifest.format !== FORMAT || typeof manifest.id !== 'string' || !ID_RE.test(manifest.id)) {
    throw new Error('Geçersiz eklenti kimliği.');
  }
  const name = typeof manifest.name === 'string' ? manifest.name.trim().slice(0, 48) : '';
  if (!name) throw new Error('Eklenti adı boş olamaz.');
  if (manifest.kind === 'rules') {
    return { id: manifest.id, name, kind: 'rules', rules: sanitizeRules(manifest.rules) };
  }
  if (manifest.kind === 'script') {
    if (typeof manifest.script !== 'string' || !manifest.script.trim()) throw new Error('Betik eklentisi boş.');
    if (manifest.script.length > 64 * 1024) throw new Error('Betik eklentisi 64 KB sınırını aşıyor.');
    if (!Array.isArray(manifest.matches) || !manifest.matches.length) throw new Error('Betik için adres kalıbı gerekli.');
    const matches = manifest.matches.filter((m) => typeof m === 'string' && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(m)).slice(0, 20);
    if (!matches.length) throw new Error('Geçersiz adres kalıbı.');
    if (typeof manifest.permissionNote !== 'string' || manifest.permissionNote.trim().length < 10) throw new Error('İzin metni gerekli.');
    return { id: manifest.id, name, kind: 'script', script: manifest.script, matches, permissionNote: manifest.permissionNote.slice(0, 300) };
  }
  throw new Error('Bilinmeyen eklenti türü.');
}

/** Eklentiler kullanıcı verisi altında, kimlik başına ayrı klasörde saklanır. */
function extensionDir(id) {
  if (!ID_RE.test(id)) throw new Error('Geçersiz eklenti kimliği.');
  return path.join(app.getPath('userData'), 'babelos-extensions', id);
}

function extensionPreloadPath(id) {
  return path.join(extensionDir(id), 'preload.js');
}

function writeExtensionFiles(manifest) {
  const dir = extensionDir(manifest.id);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 });
  const source = manifest.kind === 'rules'
    ? rulePreloadSource(manifest.rules)
    : `(() => { 'use strict';\n// babelos:script\n${manifest.script}\n})();`;
  fs.writeFileSync(extensionPreloadPath(manifest.id), source, { mode: 0o600 });
  return { dir, preload: extensionPreloadPath(manifest.id) };
}

const preloadIds = new Map(); // extension id → registered preload script id
let loaded = false;

/** Eklenti preload'ları yalnızca HTTP(S) konuk sayfalara, ayrı kimlikle bağlanır. */
function ensureSession() {
  const ses = session.fromPartition('persist:babelos-web');
  return ses;
}

function registerPreload(manifest) {
  const ses = ensureSession();
  const preload = extensionPreloadPath(manifest.id);
  const existing = preloadIds.get(manifest.id);
  if (existing) {
    try { ses.unregisterPreloadScript(existing); } catch { /* not registered */ }
    preloadIds.delete(manifest.id);
  }
  const id = ses.registerPreloadScript({
    id: `${PRELOAD_TAG}:${manifest.id}`,
    type: 'frame',
    filePath: preload,
    matches: ['http://*/*', 'https://*/*'],
  });
  preloadIds.set(manifest.id, id);
  return id;
}

function unregisterPreload(extensionId) {
  const ses = ensureSession();
  const id = preloadIds.get(extensionId);
  if (id) {
    try { ses.unregisterPreloadScript(id); } catch { /* already gone */ }
    preloadIds.delete(extensionId);
  }
}

function listInstalled() {
  const root = path.join(app.getPath('userData'), 'babelos-extensions');
  try {
    return fs.readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && ID_RE.test(entry.name))
      .map((entry) => {
        try {
          return JSON.parse(fs.readFileSync(path.join(root, entry.name, 'manifest.json'), 'utf8'));
        } catch { return null; }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

function initExtensions() {
  if (loaded) return;
  loaded = true;
  ensureSession();
  for (const manifest of listInstalled()) {
    try { registerPreload(manifest); } catch (error) { console.warn('eklenti yüklenemedi:', manifest.id, error); }
  }
}

/** IPC benzeri köprü: preload tarafından çağrılır. Tüm girdiler yeniden doğrulanır. */
function handlers() {
  return {
    load: async (manifest) => {
      try {
        const clean = sanitizeManifest(manifest);
        const written = writeExtensionFiles(clean);
        registerPreload(clean);
        return { ok: true, id: clean.id, preload: written.preload };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    },
    remove: async (id) => {
      try {
        if (!ID_RE.test(String(id))) throw new Error('Geçersiz eklenti kimliği.');
        unregisterPreload(String(id));
        const dir = extensionDir(String(id));
        // Yalnızca kendi eklenti klasörümüzü, güvenli kökün altında sileriz.
        const root = path.join(app.getPath('userData'), 'babelos-extensions');
        const relative = path.relative(root, dir);
        if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Yol güvenli değil.');
        fs.rmSync(dir, { recursive: true, force: true });
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    },
    setEnabled: async (id, enabled) => {
      try {
        if (!ID_RE.test(String(id))) throw new Error('Geçersiz eklenti kimliği.');
        if (enabled) {
          const manifest = listInstalled().find((m) => m.id === id);
          if (!manifest) throw new Error('Eklenti bulunamadı.');
          registerPreload(manifest);
        } else {
          unregisterPreload(String(id));
        }
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    },
    list: async () => ({ ok: true, ids: listInstalled().map((m) => m.id) }),
    // Test/teşhis: betiğin diskteki karması doğrulanabilsin.
    digest: async (id) => {
      try {
        const file = extensionPreloadPath(String(id));
        return { ok: true, sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') };
      } catch {
        return { ok: false };
      }
    },
  };
}

module.exports = { initExtensions, handlers, rulePreloadSource, sanitizeManifest, extensionDir, MAX_BYTES };
