// This phone's signing key, one per account, kept in IndexedDB as a non-extractable CryptoKey.
import { createDevice, type Device } from "../../shared/intent.ts";

function store<T>(mode: IDBTransactionMode, use: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("hazri", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("devices");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("devices", mode);
      const req = use(tx.objectStore("devices"));
      tx.oncomplete = () => { open.result.close(); resolve(req.result); };
      tx.onerror = () => reject(tx.error);
    };
  });
}

/** Forget a key the server has blocked, so the next call makes a new one. */
export const forgetDevice = (userId: string) => store("readwrite", (s) => s.delete(userId));

let pending: Promise<Device> | null = null;
export function getDevice(userId: string): Promise<Device> {
  if (!globalThis.crypto?.subtle) return Promise.reject(new Error("Signing needs a secure (https) address"));
  pending ??= (async () => {
    const saved = await store<Device | undefined>("readonly", (s) => s.get(userId));
    if (saved) return saved;
    const device = await createDevice();
    await store("readwrite", (s) => s.put(device, userId));
    return device;
  })().finally(() => (pending = null));
  return pending;
}

export const shortKey = (keyId: string) => keyId.slice(0, 16).replace(/(.{4})(?=.)/g, "$1 ");
