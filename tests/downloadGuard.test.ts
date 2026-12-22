import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, mkdir, readFile, rm, writeFile, access, truncate } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createDownloadGuard, safeFilename, scanFile, MAX_SCAN_BYTES } = require("../native/download-guard.cjs") as {
  createDownloadGuard: (deps: Record<string, unknown>) => void;
  safeFilename: (value: string) => string;
  scanFile: (file: string, fetchImpl: typeof fetch, base: string) => Promise<{ state: string; reason?: string }>;
  MAX_SCAN_BYTES: number;
};

class DownloadItem extends EventEmitter {
  savedTo = "";
  cancelled = false;
  constructor(private readonly filename: string) { super(); }
  getFilename() { return this.filename; }
  setSavePath(value: string) { this.savedTo = value; }
  cancel() { this.cancelled = true; }
}

async function exists(path: string) {
  try { await access(path); return true; } catch { return false; }
}

function setup(fetchImpl: (url: string, init: Record<string, unknown>) => Promise<any>, responses: number[] = []) {
  const events = new EventEmitter();
  const base = process.env.TMPDIR;
  return mkdtemp(join(tmpdir(), "babel-download-guard-")).then(async (root) => {
    const downloads = join(root, "Downloads");
    await mkdir(downloads);
    const saved = join(root, "saved.bin");
    const shown: Array<Record<string, unknown>> = [];
    const opened: string[] = [];
    const dialog = {
      showSaveDialog: async () => ({ canceled: false, filePath: saved }),
      showMessageBox: async (_parent: unknown, options: Record<string, unknown>) => {
        shown.push(options);
        return { response: responses.shift() ?? 1 };
      },
    };
    const session = { defaultSession: events };
    createDownloadGuard({
      session,
      app: { getPath: () => downloads },
      BrowserWindow: { getAllWindows: () => [] },
      dialog,
      shell: { showItemInFolder: async (p: string) => { opened.push(p); } },
      fetchImpl,
      api: "http://127.0.0.1:1777/api",
    });
    const item = new DownloadItem("payload.bin");
    events.emit("will-download", {}, item, { getType: () => "webview" });
    assert.ok(item.savedTo, "guard stages a guest download synchronously");
    return { root, downloads, saved, shown, opened, item, close: () => rm(root, { recursive: true, force: true }) };
  });
}

async function waitFor(predicate: () => Promise<boolean>, timeoutMs = 3000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("download guard action timed out");
}

test("download guard ignores shell-generated downloads instead of mis-scanning exports", async () => {
  const root = await mkdtemp(join(tmpdir(), "babel-download-shell-"));
  const events = new EventEmitter();
  createDownloadGuard({
    session: { defaultSession: events }, app: { getPath: () => root },
    BrowserWindow: { getAllWindows: () => [] }, dialog: { showMessageBox: async () => ({ response: 1 }) },
    shell: { showItemInFolder: async () => {} }, fetchImpl: async () => { throw new Error("must not scan shell exports"); },
  });
  const item = new DownloadItem("export.bapp");
  events.emit("will-download", {}, item, { getType: () => "window" });
  assert.equal(item.savedTo, "");
  await rm(root, { recursive: true, force: true });
});

test("download guard stages only guest files and saves a clean scan", async () => {
  assert.equal(safeFilename("../../bad\\name.exe"), "bad_name.exe");
  const context = await setup(async (_url, init) => {
    assert.equal(init.method, "POST");
    assert.equal((init.headers as Record<string, string>).Origin, "null");
    return { status: 200, ok: true, json: async () => ({ state: "clean" }) };
  }, []);
  try {
    await writeFile(context.item.savedTo, "benign payload");
    context.item.emit("done", {}, "completed");
    await waitFor(async () => await exists(context.saved));
    assert.equal(await readFile(context.saved, "utf8"), "benign payload");
    assert.equal(context.shown.length, 0);
  } finally { await context.close(); }
});

test("detected download is moved only after explicit quarantine confirmation", async () => {
  const context = await setup(async (url, init) => {
    if (url.endsWith("/scan-upload")) return { status: 200, ok: true, json: async () => ({ state: "detected", output: "test signature" }) };
    assert.ok(url.endsWith("/quarantine"));
    const body = JSON.parse(String(init.body));
    assert.equal(body.confirm, true);
    assert.equal(body.path, context.item.savedTo);
    await rm(body.path);
    return { status: 200, ok: true, json: async () => ({ state: "quarantined" }) };
  }, [0, 0]);
  try {
    await writeFile(context.item.savedTo, "test threat sample");
    context.item.emit("done", {}, "completed");
    await waitFor(async () => context.shown.length >= 2);
    assert.equal(context.shown[0].title, "Zararlı içerik algılandı");
    assert.equal(await exists(context.item.savedTo), false);
    assert.equal(await exists(context.saved), false);
  } finally { await context.close(); }
});

test("scanner outage requires explicit save override and otherwise retains the staged file", async () => {
  const context = await setup(async () => { throw new Error("daemon offline"); }, [1]);
  try {
    await writeFile(context.item.savedTo, "unscanned payload");
    context.item.emit("done", {}, "completed");
    await waitFor(async () => context.opened.length === 1);
    assert.equal(context.shown[0].title, "Dosya taranamadı");
    assert.equal(await exists(context.item.savedTo), true);
    assert.equal(context.opened[0], context.item.savedTo);
    assert.equal(await exists(context.saved), false);
  } finally { await context.close(); }
});

test("oversize download is treated as unavailable instead of being read into memory", async () => {
  const root = await mkdtemp(join(tmpdir(), "babel-download-large-"));
  const file = join(root, "large.bin");
  try {
    await writeFile(file, Buffer.alloc(1));
    await truncate(file, MAX_SCAN_BYTES + 1);
    let called = false;
    const result = await scanFile(file, (async () => { called = true; throw new Error("must not scan oversized content"); }) as typeof fetch, "http://127.0.0.1:1777/api");
    assert.equal(result.state, "unavailable");
    assert.match(result.reason ?? "", /20 MiB/);
    assert.equal(called, false);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("download scan and quarantine requests carry the babeld session token", async () => {
  const token = "cd".repeat(32);
  const root = await mkdtemp(join(tmpdir(), "babel-download-token-"));
  const file = join(root, "a.bin");
  try {
    await writeFile(file, "x");
    const seen: Record<string, string>[] = [];
    const fetchImpl = (async (_url: string, init: { headers: Record<string, string> }) => {
      seen.push(init.headers);
      return { status: 200, ok: true, json: async () => ({ state: "clean" }) };
    }) as unknown as typeof fetch;
    const scan = scanFile as (f: string, i: typeof fetch, base: string, readToken: () => string | null) => Promise<{ state: string }>;
    assert.equal((await scan(file, fetchImpl, "http://127.0.0.1:1777/api", () => token)).state, "clean");
    assert.equal((await scan(file, fetchImpl, "http://127.0.0.1:1777/api", () => null)).state, "clean");
    assert.equal(seen[0]["X-Babel-Token"], token);
    assert.equal("X-Babel-Token" in seen[1], false);
    assert.equal(seen[1].Origin, "null");
  } finally { await rm(root, { recursive: true, force: true }); }
});
