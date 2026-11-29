import { supabase } from "./supabase";
const DB = "kesar-images-v1",
  MAX_BYTES = 64 * 1024 * 1024,
  MAX_ITEMS = 160,
  TTL = 24 * 60 * 60 * 1000;
type Cached = {
  key: string;
  owner: string;
  blob: Blob;
  at: number;
  used: number;
};
let account: string | null = null,
  epoch = 0;
const pending = new Map<string, Promise<Blob>>(),
  leases = new Map<string, number>();
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("images", { keyPath: "key" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function entries(): Promise<Cached[]> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const r = db.transaction("images").objectStore("images").getAll();
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  } finally {
    db.close();
  }
}
async function get(key: string): Promise<Cached | undefined> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const r = db.transaction("images").objectStore("images").get(key);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  } finally {
    db.close();
  }
}
async function mutate(
  rows: Cached[] = [],
  remove: string[] = [],
  clear = false,
) {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("images", "readwrite"),
        store = tx.objectStore("images");
      if (clear) store.clear();
      remove.forEach((k) => store.delete(k));
      rows.forEach((row) => store.put(row));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
let writes = Promise.resolve();
function write(work: () => Promise<void>) {
  writes = writes.then(work, work).catch(() => {});
  return writes;
}
export function setImageAccount(owner: string | null) {
  if (owner === account) return;
  account = owner;
  epoch++;
  leases.clear();
  pending.clear();
  void write(async () => {
    const rows = await entries();
    await mutate(
      [],
      rows
        .filter((r) => r.owner !== owner || Date.now() - r.at >= TTL)
        .map((r) => r.key),
    );
  });
}
export async function clearImageCache() {
  epoch++;
  leases.clear();
  pending.clear();
  await write(() => mutate([], [], true));
}
export async function imageCacheUsage() {
  try {
    return (await entries()).reduce((n, r) => n + r.blob.size, 0);
  } catch {
    return 0;
  }
}
// Immutable storage paths identify images. A short signing lease rechecks private
// access even when bytes are on device. Never cache signed URLs or PDF documents.
export async function privateImage(
  bucket: string,
  path: string,
): Promise<Blob> {
  const {
    data: { session },
  } = await supabase!.auth.getSession();
  const owner = session?.user.id;
  if (!owner) throw Error("Sign in to view images");
  if (account !== owner) setImageAccount(owner);
  const version = epoch,
    key = owner + "/" + bucket + "/" + path,
    existing = pending.get(key);
  if (existing) return existing;
  const task = (async () => {
    let cached: Cached | undefined;
    try {
      cached = await get(key);
      if (cached && Date.now() - cached.at >= TTL) cached = undefined;
    } catch {
      /* Device storage is optional. */
    }
    let signed: string | undefined;
    if (!cached || (leases.get(key) ?? 0) < Date.now()) {
      const { data, error } = await supabase!.storage
        .from(bucket)
        .createSignedUrl(path, 60);
      if (error || !data) {
        await write(() => mutate([], [key]));
        throw Error("Image unavailable");
      }
      signed = data.signedUrl;
      leases.set(key, Date.now() + 55000);
      while (leases.size > 320) {
        const oldest = leases.keys().next().value;
        if (oldest) leases.delete(oldest);
        else break;
      }
    }
    let blob = cached?.blob;
    if (!blob) {
      const response = await fetch(signed!, { cache: "no-store" });
      if (!response.ok) throw Error("Image unavailable");
      blob = await response.blob();
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(blob.type))
      throw Error("Unsupported image");
    if (version !== epoch || account !== owner) throw Error("Account changed");
    const row: Cached = {
      key,
      owner,
      blob,
      at: cached?.at ?? Date.now(),
      used: Date.now(),
    };
    if (blob.size <= 10 * 1024 * 1024)
      await write(async () => {
        if (version !== epoch) return;
        const all = (await entries())
          .filter(
            (r) =>
              r.key !== key && r.owner === owner && Date.now() - r.at < TTL,
          )
          .sort((a, b) => b.used - a.used);
        let bytes = blob.size,
          count = 1;
        const keep = new Set([key]);
        for (const item of all) {
          if (count < MAX_ITEMS && bytes + item.blob.size <= MAX_BYTES) {
            keep.add(item.key);
            bytes += item.blob.size;
            count++;
          }
        }
        const old = await entries();
        await mutate(
          [row],
          old.filter((r) => !keep.has(r.key)).map((r) => r.key),
        );
      });
    if (version !== epoch || account !== owner) throw Error("Account changed");
    return blob;
  })();
  pending.set(key, task);
  try {
    return await task;
  } finally {
    if (pending.get(key) === task) pending.delete(key);
  }
}
