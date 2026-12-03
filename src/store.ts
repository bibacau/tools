import * as vault from "./vault";
import { uid } from "./utils";
import { nativeApp } from "./platform";
import { openDB } from "idb";
export type Item = {
  id: string;
  rev: number;
  data: Record<string, any>;
  dirty: boolean;
  version: string;
};
const db = openDB("personal-os", 1, {
  upgrade(db) {
    db.createObjectStore("records", { keyPath: "id" });
  },
});
let items: Item[] = [];
let initialized = false;
let listeners: (() => void)[] = [];
let syncing = false;
let syncAgain = false;
export let syncState = "Starting local storage";
export let lastSync = localStorage.getItem("lastSync") || "";
const notify = () => listeners.forEach((f) => f());
export const subscribe = (f: () => void) => {
  listeners.push(f);
  return () => {
    listeners = listeners.filter((x) => x !== f);
  };
};
export const all = () => items;
const pendingNotes = new Map<string, string>();
const noteViews = new Map<string, Record<string, any>>();
let noteEpoch = 0;
let noteQueue: Promise<void> = Promise.resolve();
export const flushNotes = () => noteQueue;
export let noteError = "";
export const list = (type: string) =>
  items
    .filter((r) => r.data.type === type && !r.data.deleted)
    .flatMap((r) =>
      type === "note"
        ? vault.isUnlocked() && noteViews.has(r.id)
          ? [{ ...r, data: noteViews.get(r.id)! }]
          : []
        : [r],
    );
export const get = (id: string) => {
  const row = items.find((r) => r.id === id);
  return row?.data.type === "note"
    ? vault.isUnlocked()
      ? noteViews.get(id)
      : undefined
    : row?.data;
};
export function lockNotes() {
  noteEpoch++;
  vault.lock();
  noteViews.clear();
  notify();
}
export async function unlockNotes(password: string, recovery?: string) {
  noteError = "";
  const epoch = ++noteEpoch;
  await vault.unlock(password, recovery);
  if (epoch !== noteEpoch || document.hidden) {
    vault.lock();
    return;
  }
  const notes = items.filter((r) => r.data.type === "note");
  const migrated: Item[] = [];
  const views = new Map<string, Record<string, any>>();
  // Stage all migration writes before the transaction. Never overwrite originals on decrypt failure.
  for (const r of notes) {
    try {
      const plain = await vault.reveal(r.data);
      if (r.data.conflictOf) {
        plain.conflictOf = r.data.conflictOf;
        if (!plain.title?.endsWith(" (conflict copy)"))
          plain.title = (plain.title || "Untitled note") + " (conflict copy)";
      }
      views.set(r.id, plain);
      if (!r.data.vault) {
        const data = await vault.seal(plain);
        await vault.reveal(data);
        migrated.push({ ...r, data, dirty: true, version: uid() });
      }
    } catch (e) {
      noteError = (e as Error).message;
    }
  }
  if (epoch !== noteEpoch || !vault.isUnlocked()) return;
  const tx = (await db).transaction("records", "readwrite");
  for (const row of migrated) await tx.store.put(row);
  await tx.done;
  if (epoch !== noteEpoch || !vault.isUnlocked()) return;
  for (const row of migrated)
    items = items.map((r) => (r.id === row.id ? row : r));
  for (const [id, data] of views) noteViews.set(id, data);
  notify();
  void sync();
}
export async function recoverLockedNotes(code: string) {
  if (!nativeApp)
    throw Error(
      "Unlock with your browser Notes passphrase, then use recovery for imported notes.",
    );
  const encrypted = items.filter((r) => r.data.type === "note" && r.data.vault);
  if (!encrypted.length)
    throw Error(
      "Import an encrypted backup first so the recovery key can be verified.",
    );
  for (const row of encrypted) await vault.reveal(row.data, code);
  await unlockNotes("", code);
}
export async function hydrateNotes() {
  if (!vault.isUnlocked()) throw Error("Unlock Notes first.");
  await flushNotes();
  const epoch = noteEpoch;
  for (const row of items.filter(
    (r) => r.data.type === "note" && r.data.vault && !noteViews.has(r.id),
  )) {
    try {
      const plain = await vault.reveal(row.data);
      if (epoch === noteEpoch) noteViews.set(row.id, plain);
    } catch (e) {
      noteError = (e as Error).message;
    }
  }
  notify();
}
export async function recoverNotes(code: string) {
  if (!vault.isUnlocked()) throw Error("Unlock Notes first.");
  for (const row of items.filter(
    (r) => r.data.type === "note" && r.data.vault && !noteViews.has(r.id),
  )) {
    const data = await vault.reveal(row.data, code);
    await put(row.id, data);
  }
  noteError = "";
  notify();
}
export async function init() {
  items = await (await db).getAll("records");
  initialized = true;
  syncState = "Saved on this device";
  notify();
}
export async function put(id: string, data: Record<string, any>) {
  if (data.type === "note" && !data.vault) {
    if (!vault.isUnlocked()) throw Error("Unlock Notes before saving a note.");
    const plain = { ...data, updated: Date.now() };
    noteViews.set(id, plain);
    const old = items.find((r) => r.id === id);
    const mutation = uid();
    pendingNotes.set(id, mutation);
    if (!old)
      items.push({
        id,
        data: { type: "note" },
        rev: 0,
        dirty: true,
        version: mutation,
      });
    else {
      old.dirty = true;
      old.version = mutation;
    }
    notify();
    const sealed = vault.seal(plain);
    const job = noteQueue.then(async () => {
      const data = await sealed;
      if (pendingNotes.get(id) !== mutation) return;
      pendingNotes.delete(id);
      await put(id, data);
    });
    noteQueue = job.catch((e) => {
      noteError = (e as Error).message;
      notify();
    });
    return job;
  }
  const old = items.find((r) => r.id === id);
  const row: Item = {
    id,
    rev: old?.rev || 0,
    data: { ...data, updated: Date.now() },
    dirty: true,
    version: uid(),
  };
  items = [...items.filter((r) => r.id !== id), row];
  notify();
  try {
    await (await db).put("records", row);
  } catch {
    syncState = "Storage failed · export a backup immediately";
    notify();
    return;
  }
  void sync();
}
export const create = (type: string, data: Record<string, any>) => {
  const id = uid();
  if (type === "note" && !vault.isUnlocked())
    throw Error("Open and unlock Notes first.");
  void put(id, { ...data, type });
  return id;
};
export const remove = (id: string) => put(id, { ...get(id), deleted: true });
export async function clearLocal() {
  lockNotes();
  await (await db).clear("records");
  items = [];
  localStorage.removeItem("authorized");
  notify();
}
export async function sync() {
  if (!initialized) return;
  if (nativeApp) {
    syncState = "Saved on this device · standalone APK";
    notify();
    return;
  }
  if (syncing) {
    syncAgain = true;
    return;
  }
  syncing = true;
  try {
    const r = await fetch("/api/records");
    if (!r.ok)
      throw Error(r.status === 401 ? "Sign in to sync" : "Server unavailable");
    const remote: Item[] = await r.json();
    syncState = "Synchronizing";
    notify();
    for (const local of [...items].filter(
      (x) =>
        x.dirty &&
        !pendingNotes.has(x.id) &&
        (x.data.type !== "note" || x.data.vault),
    )) {
      const response = await fetch(
        "/api/records/" + encodeURIComponent(local.id),
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ baseRev: local.rev, data: local.data }),
        },
      );
      if (response.status === 409) {
        const { conflict } = await response.json();
        if (!conflict) throw Error("Sync conflict; retry");
        if (conflict.data?.type === "note" && !conflict.data.vault) {
          if (!vault.isUnlocked())
            throw Error("Unlock Notes to encrypt a legacy server conflict.");
          const id = uid();
          await put(id, conflict.data);
          const current = items.find((x) => x.id === local.id);
          if (current) {
            current.rev = conflict.rev;
            await (await db).put("records", current);
          }
          continue;
        }
        const copy = {
          ...local,
          id: uid(),
          rev: 0,
          version: uid(),
          data: {
            ...local.data,
            title:
              (local.data.title || local.data.name || "Record") +
              " (conflict copy)",
            conflictOf: local.id,
            ...(local.data.name
              ? { name: local.data.name + " (conflict copy)" }
              : {}),
          },
        };
        items.push(copy);
        await (await db).put("records", copy);
        const current = items.find((x) => x.id === local.id);
        if (current?.version === local.version) {
          const replacement = {
            ...conflict,
            dirty: false,
            version: uid(),
          };
          items = items.map((x) => (x.id === local.id ? replacement : x));
          await (await db).put("records", replacement);
        }
        syncState = "Conflict preserved as a separate copy";
      } else if (response.ok) {
        const { rev } = await response.json();
        const current = items.find((x) => x.id === local.id);
        if (current) {
          const row = {
            ...current,
            rev,
            dirty: current.version !== local.version,
          };
          items = items.map((x) => (x.id === row.id ? row : x));
          await (await db).put("records", row);
        }
      } else throw Error("Sync failed");
    }
    for (const remoteRow of remote) {
      if (remoteRow.data.type === "note" && !remoteRow.data.vault) {
        if (!vault.isUnlocked()) continue; // Keep legacy server data untouched until authenticated migration.
        remoteRow.data = await vault.seal(remoteRow.data);
        remoteRow.dirty = true;
      }
      const local = items.find((x) => x.id === remoteRow.id);
      if (
        !pendingNotes.has(remoteRow.id) &&
        (!local || (!local.dirty && remoteRow.rev > local.rev))
      ) {
        const row = {
          ...remoteRow,
          dirty: !!remoteRow.dirty,
          version: uid(),
        };
        items = [...items.filter((x) => x.id !== row.id), row];
        await (await db).put("records", row);
      }
    }
    if (vault.isUnlocked()) {
      const epoch = noteEpoch;
      for (const row of items.filter(
        (r) =>
          r.data.type === "note" && r.data.vault && !pendingNotes.has(r.id),
      )) {
        try {
          const version = row.version;
          const view = await vault.reveal(row.data);
          if (row.data.conflictOf) {
            view.conflictOf = row.data.conflictOf;
            if (!view.title?.endsWith(" (conflict copy)"))
              view.title = (view.title || "Untitled note") + " (conflict copy)";
          }
          if (
            epoch === noteEpoch &&
            !pendingNotes.has(row.id) &&
            items.find((r) => r.id === row.id)?.version === version
          )
            noteViews.set(row.id, view);
        } catch (e) {
          noteError = (e as Error).message;
        }
      }
    }
    lastSync = new Date().toISOString();
    localStorage.setItem("lastSync", lastSync);
    syncState = items.some((x) => x.dirty)
      ? "Changes pending · conflict copies preserved"
      : "All changes synced";
  } catch (e) {
    syncState = (e as Error).message + " · local changes saved";
  } finally {
    syncing = false;
    notify();
    if (syncAgain) {
      syncAgain = false;
      void sync();
    }
  }
}
export function backup() {
  if (items.some((r) => r.data.type === "note" && !r.data.vault))
    throw Error(
      "Unlock Notes once to encrypt existing notes before exporting a backup.",
    );
  return JSON.stringify(
    { format: "personal-os", version: 1, records: items },
    null,
    2,
  );
}
export async function restore(text: string) {
  const v = JSON.parse(text);
  if (
    v.format !== "personal-os" ||
    !Array.isArray(v.records) ||
    v.records.length > 20000
  )
    throw Error("Invalid Tools or legacy Personal OS backup");
  for (const r of v.records) {
    if (typeof r.id !== "string" || !r.data || typeof r.data.type !== "string")
      throw Error("Invalid record");
  }
  if (
    v.records.some((r: any) => r.data.type === "note" && !r.data.vault) &&
    !vault.isUnlocked()
  )
    throw Error(
      "Import this legacy backup from inside unlocked Notes, using Import Tools / legacy backup. Other records are included as copies.",
    );
  for (const r of v.records)
    await put(
      r.id === "preferences" && !get("preferences") ? "preferences" : uid(),
      { ...r.data, importedFrom: r.id },
    );
}
