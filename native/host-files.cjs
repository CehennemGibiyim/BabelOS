const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

// User-selected, read-only directory grants. Tokens are process-local and never
// expose host paths to the renderer. Symlinks are omitted to prevent escape.
function createHostFiles(dialog) {
  const roots = new Map();
  return {
    async choose(owner) {
      const result = await dialog.showOpenDialog(owner, { properties: ['openDirectory'] });
      if (result.canceled || !result.filePaths[0]) return { ok: false, cancelled: true };
      const token = randomUUID();
      roots.set(token, await fs.realpath(result.filePaths[0]));
      return { ok: true, token, name: path.basename(result.filePaths[0]) || result.filePaths[0] };
    },
    async list(token, relative = '') {
      const root = roots.get(token);
      if (!root || typeof relative !== 'string' || path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..')) return { ok: false, error: 'invalid grant or path' };
      try {
        let target = root;
        for (const segment of relative.split(/[\\/]/).filter(Boolean)) {
          target = path.join(target, segment);
          const stat = await fs.lstat(target);
          if (stat.isSymbolicLink()) return { ok: false, error: 'symbolic links are not followed' };
        }
        if (!target.startsWith(root + path.sep) && target !== root) return { ok: false, error: 'path escapes selected folder' };
        if (!(await fs.stat(target)).isDirectory()) return { ok: false, error: 'not a directory' };
        const entries = await fs.readdir(target, { withFileTypes: true });
        return { ok: true, entries: entries.filter(e => !e.isSymbolicLink()).map(e => ({ name: e.name, type: e.isDirectory() ? 'dir' : e.isFile() ? 'file' : 'other' })).sort((a,b) => Number(b.type === 'dir') - Number(a.type === 'dir') || a.name.localeCompare(b.name)) };
      } catch (error) { return { ok: false, error: error.message }; }
    },
  };
}
module.exports = { createHostFiles };
