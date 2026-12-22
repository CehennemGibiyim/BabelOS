const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/** babeld'in belirteç dosyası; babeld.py içindeki default_token_file() ile aynı kural. */
function tokenFilePath(env = process.env, home = os.homedir()) {
  return env.BABELD_TOKEN_FILE || path.join(env.XDG_RUNTIME_DIR || path.join(home, '.cache', 'babelos'), 'babeld.token');
}

/** Oturum belirteci; babeld yoksa (ör. Windows/macOS) null. */
function readBabeldToken(env, home) {
  try {
    const value = fs.readFileSync(tokenFilePath(env, home), 'utf8').trim();
    return /^[0-9a-f]{64}$/.test(value) ? value : null;
  } catch { return null; }
}

/** babeld isteklerine eklenecek başlıklar. */
function babeldHeaders(readToken = readBabeldToken) {
  const token = readToken();
  return token ? { Origin: 'null', 'X-Babel-Token': token } : { Origin: 'null' };
}

module.exports = { tokenFilePath, readBabeldToken, babeldHeaders };
