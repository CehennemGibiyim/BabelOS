const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

// User-selected directory grants. The renderer gets opaque tokens, never host
// paths. Symlinks are omitted and mutation is limited to selected-tree operations.
function createHostFiles(dialog) {
  const roots = new Map();
  const trashRecords = new Map();
  const TRASH_DIR = '.babelos-recycle';
  async function resolveSafe(token, relative) {
    const root = roots.get(token);
    if (!root || typeof relative !== 'string' || path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..')) throw new Error('invalid grant or path');
    let target = root;
    for (const segment of relative.split(/[\\/]/).filter(Boolean)) {
      if (segment === TRASH_DIR) throw new Error('reserved recycle folder');
      target = path.join(target, segment);
      if ((await fs.lstat(target)).isSymbolicLink()) throw new Error('symbolic links are not followed');
    }
    if (!target.startsWith(root + path.sep) && target !== root) throw new Error('path escapes selected folder');
    return target;
  }
  async function persistTrash(token) {
    const root = roots.get(token);
    const records = trashRecords.get(token);
    const dir = path.join(root, TRASH_DIR);
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    const tmp = path.join(dir, `index-${randomUUID()}.tmp`);
    await fs.writeFile(tmp, JSON.stringify([...records]), { mode: 0o600, flag: 'wx' });
    await fs.rename(tmp, path.join(dir, 'index.json'));
  }
  function validName(name) {
    return typeof name === 'string' && name.length > 0 && name.length <= 255 && name !== '.' && name !== '..' && !/[\\/\0]/.test(name);
  }
  return {
    revoke(token) { trashRecords.delete(token); return { ok: roots.delete(token) }; },
    async choose(owner, initialPath) {
      const options = { properties: ['openDirectory'] };
      if (typeof initialPath === 'string' && path.isAbsolute(initialPath)) {
        try { if ((await fs.stat(initialPath)).isDirectory()) options.defaultPath = initialPath; } catch { /* Ignore unavailable mountpoints; user still chooses explicitly. */ }
      }
      const result = await dialog.showOpenDialog(owner, options);
      if (result.canceled || !result.filePaths[0]) return { ok: false, cancelled: true };
      const token = randomUUID();
      roots.set(token, await fs.realpath(result.filePaths[0]));
      const records = new Map();
      try {
        const raw = JSON.parse(await fs.readFile(path.join(roots.get(token), TRASH_DIR, 'index.json'), 'utf8'));
        if (Array.isArray(raw)) for (const [id, item] of raw) {
          if (/^[0-9a-f-]{36}$/i.test(id) && item && typeof item.relative === 'string' && typeof item.name === 'string' && !item.relative.split(/[\\/]/).includes('..')) records.set(id, item);
        }
      } catch { /* Missing or invalid index means no recoverable session records. */ }
      trashRecords.set(token, records);
      return { ok: true, token, name: path.basename(result.filePaths[0]) || result.filePaths[0] };
    },
    async list(token, relative = '') {
      try {
        const target = await resolveSafe(token, relative);
        if (!(await fs.stat(target)).isDirectory()) return { ok: false, error: 'not a directory' };
        const entries = await fs.readdir(target, { withFileTypes: true });
        return { ok: true, entries: entries.filter(e => !e.isSymbolicLink() && e.name !== TRASH_DIR).map(e => ({ name: e.name, type: e.isDirectory() ? 'dir' : e.isFile() ? 'file' : 'other' })).sort((a,b) => Number(b.type === 'dir') - Number(a.type === 'dir') || a.name.localeCompare(b.name)) };
      } catch (error) { return { ok: false, error: error.message }; }
    },
    async createDirectory(token, parentRelative, name) {
      try {
        if (!validName(name)) throw new Error('invalid folder name');
        const parent = await resolveSafe(token, parentRelative);
        if (!(await fs.stat(parent)).isDirectory()) throw new Error('parent is not a directory');
        await fs.mkdir(path.join(parent, name));
        return { ok: true };
      } catch (error) { return { ok: false, error: error.message }; }
    },
    async rename(token, relative, newName) {
      try {
        if (!validName(newName)) throw new Error('invalid name');
        const source = await resolveSafe(token, relative);
        const root = roots.get(token);
        if (source === root) throw new Error('selected root cannot be renamed');
        const parent = path.dirname(source);
        const destination = path.join(parent, newName);
        try { await fs.lstat(destination); throw new Error('destination already exists'); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
        await fs.rename(source, destination);
        return { ok: true };
      } catch (error) { return { ok: false, error: error.message }; }
    },
    async trash(token, relative) {
      try {
        const source = await resolveSafe(token, relative);
        const root = roots.get(token);
        if (source === root) throw new Error('selected root cannot be deleted');
        const id = randomUUID();
        const trashRoot = path.join(root, TRASH_DIR);
        await fs.mkdir(trashRoot, { recursive: true, mode: 0o700 });
        const target = path.join(trashRoot, id);
        await fs.rename(source, target);
        const records = trashRecords.get(token);
        records.set(id, { relative, name: path.basename(source) });
        try { await persistTrash(token); }
        catch (error) { records.delete(id); await fs.rename(target, source); throw error; }
        return { ok: true };
      } catch (error) { return { ok: false, error: error.message }; }
    },
    listTrash(token) {
      const records = trashRecords.get(token);
      return records ? { ok: true, entries: [...records].map(([id, item]) => ({ id, ...item })) } : { ok: false, error: 'invalid grant' };
    },
    async emptyTrash(token) {
      const records = trashRecords.get(token);
      const root = roots.get(token);
      if (!records || !root) return { ok: false, error: 'invalid grant' };
      const errors = [];
      for (const id of records.keys()) {
        try {
          await fs.rm(path.join(root, TRASH_DIR, id), { recursive: true, force: false });
          records.delete(id);
        } catch (error) { errors.push(error.message); }
      }
      try { await persistTrash(token); }
      catch (error) { return { ok: false, error: error.message }; }
      return errors.length ? { ok: false, error: errors[0] } : { ok: true };
    },
    async restore(token, id) {
      try {
        const records = trashRecords.get(token);
        const item = records?.get(id);
        if (!item) throw new Error('item is not in this recycle session');
        const root = roots.get(token);
        const parentRelative = path.dirname(item.relative);
        const parent = await resolveSafe(token, parentRelative === '.' ? '' : parentRelative);
        const destination = path.join(parent, path.basename(item.relative));
        try { await fs.lstat(destination); throw new Error('original path already exists'); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
        const trashedPath = path.join(root, TRASH_DIR, id);
        await fs.rename(trashedPath, destination);
        records.delete(id);
        try { await persistTrash(token); }
        catch (error) { records.set(id, item); await fs.rename(destination, trashedPath); throw error; }
        return { ok: true };
      } catch (error) { return { ok: false, error: error.message }; }
    },
    async copyFile(token, relative, newName) {
      try {
        if (!validName(newName)) throw new Error('invalid copy name');
        const source = await resolveSafe(token, relative);
        if (!(await fs.stat(source)).isFile()) throw new Error('only regular files can be copied');
        const parent = path.dirname(source);
        await fs.copyFile(source, path.join(parent, newName), require('node:fs').constants.COPYFILE_EXCL);
        return { ok: true };
      } catch (error) { return { ok: false, error: error.message }; }
    },
    async move(token, relative, destinationRelative) {
      try {
        const source = await resolveSafe(token, relative);
        const destinationParent = await resolveSafe(token, destinationRelative);
        if (source === roots.get(token)) throw new Error('selected root cannot be moved');
        if (!(await fs.stat(destinationParent)).isDirectory()) throw new Error('destination is not a folder');
        if ((await fs.stat(source)).isDirectory() && destinationParent.startsWith(source + path.sep)) throw new Error('cannot move a folder into itself');
        const destination = path.join(destinationParent, path.basename(source));
        try { await fs.lstat(destination); throw new Error('destination already exists'); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
        await fs.rename(source, destination);
        return { ok: true };
      } catch (error) { return { ok: false, error: error.message }; }
    },
    async properties(token, relative) {
      try {
        const target = await resolveSafe(token, relative);
        const stat = await fs.stat(target);
        return { ok: true, type: stat.isDirectory() ? 'folder' : stat.isFile() ? 'file' : 'other', size: stat.size, modified: stat.mtime.toISOString(), mode: stat.mode & 0o777 };
      } catch (error) { return { ok: false, error: error.message }; }
    },
    async readImage(token, relative) {
      try {
        const target = await resolveSafe(token, relative);
        const ext = path.extname(target).toLowerCase();
        const types = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
        const mime = types[ext];
        if (!mime) throw new Error('preview supports PNG, JPEG, GIF and WebP only');
        const stat = await fs.stat(target);
        if (!stat.isFile() || stat.size > 5 * 1024 * 1024) throw new Error('image is not a regular file or exceeds 5 MiB');
        const bytes = await fs.readFile(target);
        const valid = mime === 'image/png' ? bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
          : mime === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes.at(-2) === 255 && bytes.at(-1) === 217
          : mime === 'image/gif' ? ['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString())
          : bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
        if (!valid) throw new Error('image signature does not match file type');
        return { ok: true, mime, data: bytes.toString('base64') };
      } catch (error) { return { ok: false, error: error.message }; }
    },
    async readPdf(token, relative) {
      try {
        const target = await resolveSafe(token, relative);
        const ext = path.extname(target).toLowerCase();
        if (ext !== '.pdf') throw new Error('preview supports PDF only');
        const stat = await fs.stat(target);
        if (!stat.isFile() || stat.size > 25 * 1024 * 1024) throw new Error('PDF is not a regular file or exceeds 25 MiB');
        const bytes = await fs.readFile(target);
        if (bytes.length < 5 || bytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('PDF signature missing');
        return { ok: true, mime: 'application/pdf', data: bytes.toString('base64'), size: bytes.length };
      } catch (error) { return { ok: false, error: error.message }; }
    },
    async readText(token, relative) {
      try {
        const target = await resolveSafe(token, relative);
        const stat = await fs.stat(target);
        if (!stat.isFile()) return { ok: false, error: 'not a regular file' };
        if (stat.size > 1024 * 1024) return { ok: false, error: 'file exceeds 1 MiB preview limit' };
        const bytes = await fs.readFile(target);
        if (bytes.includes(0)) return { ok: false, error: 'binary files are not previewed' };
        return { ok: true, text: bytes.toString('utf8') };
      } catch (error) { return { ok: false, error: error.message }; }
    },
  };
}
module.exports = { createHostFiles };
