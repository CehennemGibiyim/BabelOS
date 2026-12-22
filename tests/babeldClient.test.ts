import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { babeldFetch, BABELD_API, captureBabeldToken } from "../src/os/babeld";

const require = createRequire(import.meta.url);
const { tokenFilePath, readBabeldToken, babeldHeaders } = require("../native/babeld-token.cjs") as {
  tokenFilePath: (env: Record<string, string>, home: string) => string;
  readBabeldToken: (env: Record<string, string>, home: string) => string | null;
  babeldHeaders: (readToken: () => string | null) => Record<string, string>;
};

const TOKEN = "ab".repeat(32);

function fakeWindow(hash: string, protocol = "file:") {
  const storage = new Map<string, string>();
  const replaced: string[] = [];
  return {
    storage,
    replaced,
    win: {
      location: { protocol, hash, pathname: "/opt/babel/web-demo/index.html", search: "" },
      sessionStorage: { setItem: (k: string, v: string) => void storage.set(k, v) },
      history: { state: null, replaceState: (_s: unknown, _t: string, url: string) => void replaced.push(url) },
    } as unknown as Window,
  };
}

test("babeld belirteci yalnız file:// kabuğunda ve geçerli biçimde alınır; adresten silinir", () => {
  const ok = fakeWindow(`#babeld-token=${TOKEN}`);
  captureBabeldToken(ok.win);
  assert.equal(ok.storage.get("babelos.babeld-token"), TOKEN);
  assert.deepEqual(ok.replaced, ["/opt/babel/web-demo/index.html"]);

  // geçersiz belirteç saklanmaz ama adresten yine silinir
  const bad = fakeWindow("#babeld-token=../../etc");
  captureBabeldToken(bad.win);
  assert.equal(bad.storage.size, 0);
  assert.equal(bad.replaced.length, 1);

  // web demosu parçayı hiç okumaz; #boot gibi başka parçalar korunur
  for (const [hash, protocol] of [[`#babeld-token=${TOKEN}`, "https:"], ["#boot", "file:"]]) {
    const other = fakeWindow(hash, protocol);
    captureBabeldToken(other.win);
    assert.equal(other.storage.size, 0);
    assert.equal(other.replaced.length, 0);
  }
});

test("belirteç yalnız babeld adresine giden isteklere eklenir", async () => {
  const calls: { url: string; token: string | null }[] = [];
  const g = globalThis as Record<string, unknown>;
  const saved = { fetch: g.fetch, sessionStorage: g.sessionStorage, window: g.window };
  let stored: string | null = TOKEN;
  g.fetch = async (url: string, init?: RequestInit) => {
    calls.push({ url, token: new Headers(init?.headers).get("x-babel-token") });
    return new Response("{}");
  };
  g.sessionStorage = { getItem: () => stored };
  g.window = {};
  try {
    await babeldFetch(`${BABELD_API}/runtime/storage/devices`);
    await babeldFetch("/babelapi/store-proxy?url=x");
    await babeldFetch("http://127.0.0.1:1777.evil.example/api/x");
    await babeldFetch("https://example.com/api/");
    // Electron köprüsü yedek kaynaktır; geçersiz değer gönderilmez
    stored = null;
    g.window = { babelNative: { babeld: { token: async () => TOKEN } } };
    await babeldFetch(`${BABELD_API}/runtime/wine`);
    g.window = { babelNative: { babeld: { token: async () => "not-a-token" } } };
    await babeldFetch(`${BABELD_API}/runtime/wine`);
  } finally {
    Object.assign(g, saved);
  }
  assert.deepEqual(calls.map((c) => c.token), [TOKEN, null, null, null, TOKEN, null]);
});

test("masaüstü belirteç okuyucu babeld ile aynı dosya kuralını izler ve bozuk içeriği reddeder", () => {
  assert.equal(tokenFilePath({ XDG_RUNTIME_DIR: "/run/user/1000" }, "/home/a"), join("/run/user/1000", "babeld.token"));
  assert.equal(tokenFilePath({}, "/home/a"), join("/home/a", ".cache", "babelos", "babeld.token"));
  assert.equal(tokenFilePath({ BABELD_TOKEN_FILE: "/x/t" }, "/home/a"), "/x/t");
  const dir = mkdtempSync(join(tmpdir(), "babel-token-"));
  try {
    const env = { BABELD_TOKEN_FILE: join(dir, "t") };
    assert.equal(readBabeldToken(env, dir), null);
    writeFileSync(env.BABELD_TOKEN_FILE, `${TOKEN}\n`);
    assert.equal(readBabeldToken(env, dir), TOKEN);
    writeFileSync(env.BABELD_TOKEN_FILE, "hello\r\nX-Injected: 1");
    assert.equal(readBabeldToken(env, dir), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  assert.deepEqual(babeldHeaders(() => TOKEN), { Origin: "null", "X-Babel-Token": TOKEN });
  assert.deepEqual(babeldHeaders(() => null), { Origin: "null" });
});
