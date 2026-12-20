const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

// User-selected, read-only directory grants. Tokens are process-local and never
// expose host paths to the renderer. Symlinks are omitted to prevent escape.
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
