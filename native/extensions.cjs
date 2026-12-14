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

/** Betik kalıpları genişletici normalizeHost ile aynı kuralları uygular (IP'ler dahil). */
const HOST_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

function normalizeMatch(value) {
  if (typeof value !== 'string') return null;
  const host = value.trim().toLowerCase().replace(/^\*\./, '').replace(/^\.+/, '').replace(/\/.*$/, '');
  if (!host || host.length > 253 || !HOST_PATTERN.test(host)) return null;
  if (host.split('.').some((label) => label.length > 63)) return null;
  return host;
}

function sanitizeManifest(manifest) {
  if (!manifest || manifest.format !== FORMAT || typeof manifest.id !== 'string' || !ID_RE.test(manifest.id)) {
    throw new Error('Geçersiz eklenti kimliği.');
  }
  const name = typeof manifest.name === 'string' ? manifest.name.trim().slice(0, 48) : '';
  if (!name) throw new Error('Eklenti adı boş olamaz.');
  // İptal politikası için imzalayanın parmak izi saklanır; geçersizse yazılmaz.
  const signerKeyId = typeof manifest.signerKeyId === 'string' && /^[0-9a-f]{32}$/.test(manifest.signerKeyId)
    ? manifest.signerKeyId
    : undefined;
  const fingerprint = signerKeyId ? { signerKeyId } : {};
  if (manifest.kind === 'rules') {
    return { id: manifest.id, name, kind: 'rules', rules: sanitizeRules(manifest.rules), ...fingerprint };
  }
  if (manifest.kind === 'script') {
    if (typeof manifest.script !== 'string' || !manifest.script.trim()) throw new Error('Betik eklentisi boş.');
    if (manifest.script.length > 64 * 1024) throw new Error('Betik eklentisi 64 KB sınırını aşıyor.');
    if (!Array.isArray(manifest.matches) || !manifest.matches.length) throw new Error('Betik için adres kalıbı gerekli.');
    const matches = manifest.matches.map(normalizeMatch).filter(Boolean).slice(0, 20);
    if (!matches.length) throw new Error('Geçersiz adres kalıbı.');
    if (typeof manifest.permissionNote !== 'string' || manifest.permissionNote.trim().length < 10) throw new Error('İzin metni gerekli.');
    return { id: manifest.id, name, kind: 'script', script: manifest.script, matches, permissionNote: manifest.permissionNote.slice(0, 300), ...fingerprint };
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

/** Betik yalnızca izin verilen (matches) HTTP(S) hostlarında çalışır; kalıp yoksa hiç çalışmaz. */
function scriptPreloadSource(manifest) {
  const matches = JSON.stringify(manifest.matches).replace(/</g, '\\u003c');
  return `(() => {
  'use strict';
  const MATCHES = ${matches};
  if (location.protocol !== 'https:' && location.protocol !== 'http:') return;
  const host = location.hostname.toLowerCase();
  if (!MATCHES.some((pattern) => host === pattern || host.endsWith('.' + pattern))) return;
// babelos:script
${manifest.script}
})();`;
}

function writePreloadSource(manifest) {
  const source = manifest.kind === 'rules'
    ? rulePreloadSource(manifest.rules)
    : scriptPreloadSource(manifest);
  fs.writeFileSync(extensionPreloadPath(manifest.id), source, { mode: 0o600 });
}

function writeExtensionFiles(manifest) {
  const dir = extensionDir(manifest.id);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  // Kalıcı kayıt: parmak izi (iptal) ve etkinlik durumu (yeniden başlatma) için.
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ ...manifest, enabled: manifest.enabled !== false }, null, 2), { mode: 0o600 });
  writePreloadSource(manifest);
  return { dir, preload: extensionPreloadPath(manifest.id) };
}

const preloadIds = new Map(); // extension id → registered preload script id
let loaded = false;

/* ---------------- iptal politikası (ana süreç kalıcılığı) ---------------- */
// Renderer güven deposunu bu dosyaya iter; initExtensions açılışta okur,
// böylece iptal edilmiş betik eklentisi hiçbir yarış penceresi olmadan yüklenmez.
let revokedKeyIds = new Set();

function policyFile() {
  return path.join(app.getPath('userData'), 'babelos-policy', 'revoked-keys.json');
}

function readRevokedKeys() {
  try {
    const parsed = JSON.parse(fs.readFileSync(policyFile(), 'utf8'));
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((key) => typeof key === 'string' && /^[0-9a-f]{32}$/.test(key)));
    }
  } catch { /* ilk çalıştırmada dosya yok */ }
  return new Set();
}

function writeRevokedKeys() {
  const file = policyFile();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, JSON.stringify([...revokedKeyIds], null, 2), { mode: 0o600 });
}

function isRevoked(manifest) {
  return Boolean(manifest && manifest.signerKeyId && revokedKeyIds.has(manifest.signerKeyId));
}

function updateInstalledManifest(id, changes) {
  const file = path.join(extensionDir(id), 'manifest.json');
  const current = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, JSON.stringify({ ...current, ...changes }, null, 2), { mode: 0o600 });
}

/**
 * Eklenti preload'ları webview ile AYNI oturuma bağlanır.
 * `<webview>` partition belirtmez → konuk sayfalar default session'dadır;
 * cihaz izin reddi (main.cjs) ve indirme dinleyicileri de oradadır.
 * Ayrı bir partition'a kayıt yüklenmezdi (hiç çalışmıyordu).
 */
function ensureSession() {
  return session.defaultSession;
}

function registerPreload(manifest) {
  const ses = ensureSession();
  // Kaynak her kayıtta manifestten yeniden üretilir: güncel politika
  // (host koruması) eski kurulumların dosyalarına da uygulanır.
  writePreloadSource(manifest);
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
  // İptal listesi penceresi açılmadan önce okunur: kayıt olsa da yüklenmez.
  revokedKeyIds = readRevokedKeys();
  ensureSession();
  for (const manifest of listInstalled()) {
    try {
      if (manifest.enabled === false || isRevoked(manifest)) continue;
      registerPreload(manifest);
    } catch (error) { console.warn('eklenti yüklenemedi:', manifest.id, error); }
  }
}

/** IPC benzeri köprü: preload tarafından çağrılır. Tüm girdiler yeniden doğrulanır. */
function handlers() {
  return {
    load: async (manifest) => {
      try {
        const clean = sanitizeManifest(manifest);
        if (isRevoked(clean)) return { ok: false, error: 'Yayıncı anahtarı iptal edildi.' };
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
        const manifest = listInstalled().find((m) => m.id === String(id));
        if (!manifest) throw new Error('Eklenti bulunamadı.');
        if (enabled) {
          // Politika ana süreçte de uygulanır: iptal edilmiş eklenti açılamaz.
          if (isRevoked(manifest)) throw new Error('Yayıncı anahtarı iptal edildi.');
          registerPreload(manifest);
        } else {
          unregisterPreload(String(id));
        }
        // Durum diske yazılır; yeniden başlatmada açılış senkronuyla çakışmaz.
        updateInstalledManifest(String(id), { enabled: Boolean(enabled) });
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    },
    setRevokedKeys: async (keyIds) => {
      try {
        if (!Array.isArray(keyIds) || keyIds.length > 512) throw new Error('Geçersiz iptal listesi.');
        const next = new Set();
        for (const key of keyIds) {
          if (typeof key !== 'string' || !/^[0-9a-f]{32}$/.test(key)) throw new Error('Geçersiz anahtar kimliği.');
          next.add(key);
        }
        revokedKeyIds = next;
        writeRevokedKeys();
        // Yeni iptal edilen eklentilerin preload'ları anında bırakılır;
        // geri alma sonrası yeniden kayıt renderer'ın setEnabled senkronuna kalır.
        for (const manifest of listInstalled()) {
          if (isRevoked(manifest)) unregisterPreload(manifest.id);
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

module.exports = { initExtensions, handlers, rulePreloadSource, scriptPreloadSource, sanitizeManifest, extensionDir, MAX_BYTES };
