import test from "node:test";
import assert from "node:assert/strict";
import { persistenceStatus, requestPersistence, storageEstimate } from "../src/os/storageInfo";

test("persistence status and explicit request distinguish success, denial and unsupported", async () => {
  let requests = 0;
  const storage = { persisted: async () => false, persist: async () => { requests++; return true; } };
  assert.equal(await persistenceStatus(storage), "best-effort");
  assert.equal(requests, 0);
  assert.equal(await requestPersistence(storage), "persistent");
  assert.equal(requests, 1);
  assert.equal(await requestPersistence({ persist: async () => false }), "best-effort");
  assert.equal(await requestPersistence({}), "unsupported");
  assert.equal(await persistenceStatus(undefined), "unsupported");
  assert.equal(await persistenceStatus({ persisted: async () => { throw new Error("denied"); } }), "error");
  assert.equal(await requestPersistence({ persist: async () => { throw new Error("denied"); } }), "error");
});

test("storage estimate is advisory and validates unavailable or malformed data", async () => {
  assert.deepEqual(await storageEstimate({ estimate: async () => ({ usage: 200, quota: 1024 }) }), { usage: 200, quota: 1024 });
  assert.equal(await storageEstimate({ estimate: async () => ({ usage: 1 }) }), null);
  assert.equal(await storageEstimate({ estimate: async () => ({ usage: -1, quota: 2 }) }), null);
  assert.equal(await storageEstimate({ estimate: async () => { throw new Error("blocked"); } }), null);
});
