const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

// User-selected directory grants. The renderer gets opaque tokens, never host
// paths. Symlinks are omitted and mutation is limited to selected-tree operations.
function createHostFiles(dialog) {
  const roots = new Map();
  async function resolveSafe(token, relative) {
    const root = roots.get(token);
    if (!root || typeof relative !== 'string' || path.isAbsolute(relative) || relative.split(/[\\\\/]/).includes('..')) throw new Error('invalid grant or path');
    let target = root;
    for (const segment of relative.split(/[\\\\/]/).filter(Boolean)) {
      target = path.join(target, segment);
      if ((await fs.lstat(target)).isSymbolicLink()) throw new Error('symbolic links are not followed');
    }
    if (!target.startsWith(root + path.sep) && target !== root) throw new Error('path escapes selected folder');
    return target;
  }
  function validName(name) {
    return typeof name === 'string' && name.length > 0 && name.length <= 255 && name !== '.' && name !== '..' && !/[\\\\/\\0]/.test(name);
  }
  return {
    revoke(token) { return { ok: roots.delete(token) }; },
    async choose(owner) {
      const result = await dialog.showOpenDialog(owner, { properties: ['openDirectory'] });
      if (result.canceled || !result.filePaths[0]) return { ok: false, cancelled: true };
      const token = randomUUID();
      roots.set(token, await fs.realpath(result.filePaths[0]));
      return { ok: true, token, name: path.basename(result.filePaths[0]) || result.filePaths[0] };
    },
    async list(token, relative = '') {
      try {
        const target = await resolveSafe(token, relative);
        if (!(await fs.stat(target)).isDirectory()) return { ok: false, error: 'not a directory' };
        const entries = await fs.readdir(target, { withFileTypes: true });
        return { ok: true, entries: entries.filter(e => !e.isSymbolicLink()).map(e => ({ name: e.name, type: e.isDirectory() ? 'dir' : e.isFile() ? 'file' : 'other' })).sort((a,b) => Number(b.type === 'dir') - Number(a.type === 'dir') || a.name.localeCompare(b.name)) };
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
