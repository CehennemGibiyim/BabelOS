/** Browser storage information is advisory and is not a replacement for backups. */
export type PersistenceStatus = "persistent" | "best-effort" | "unsupported" | "error";
type StorageInfoAPI = Partial<Pick<StorageManager, "persisted" | "persist" | "estimate">>;

export async function persistenceStatus(storage?: StorageInfoAPI): Promise<PersistenceStatus> {
  if (!storage || typeof storage.persisted !== "function") return "unsupported";
  try { return await storage.persisted() ? "persistent" : "best-effort"; }
  catch { return "error"; }
}

export async function requestPersistence(storage?: StorageInfoAPI): Promise<PersistenceStatus> {
  if (!storage || typeof storage.persist !== "function") return "unsupported";
  try { return await storage.persist() ? "persistent" : "best-effort"; }
  catch { return "error"; }
}

export async function storageEstimate(storage?: StorageInfoAPI): Promise<{ usage: number; quota: number } | null> {
  if (!storage || typeof storage.estimate !== "function") return null;
  try {
    const { usage, quota } = await storage.estimate();
    if (typeof usage !== "number" || !Number.isFinite(usage) || usage < 0 || typeof quota !== "number" || !Number.isFinite(quota) || quota <= 0) return null;
    return { usage, quota };
  } catch { return null; }
}
