import { nativeApp } from "./platform";
import { PersonalOS } from "./native";
const enc = new TextEncoder(),
  dec = new TextDecoder();
export const b64 = (v: Uint8Array) => {
  let binary = "";
  for (let i = 0; i < v.length; i += 32768)
    binary += String.fromCharCode(...v.subarray(i, i + 32768));
  return btoa(binary);
};
export const unb64 = (v: string) =>
  Uint8Array.from(atob(v), (x) => x.charCodeAt(0));
let key: CryptoKey | null = null,
  raw: Uint8Array | null = null;
let identity = "";
export const isUnlocked = () => !!key;
export const vaultId = () => identity;
export const configured = () =>
  nativeApp || !!localStorage.getItem("notes-vault-web");
export function lock() {
  key = null;
  raw?.fill(0);
  raw = null;
  identity = "";
}
export async function unlock(password: string, recovery?: string) {
  if (!crypto.subtle)
    throw Error(
      "Encrypted Notes requires HTTPS or localhost in this browser. Your existing notes are preserved.",
    );
  let bytes: Uint8Array<ArrayBuffer>;
  if (nativeApp)
    bytes = unb64(
      (
        await PersonalOS.unlockNotes(
          recovery ? { recoveryKey: recovery } : undefined,
        )
      ).key,
    );
  else {
    const saved = localStorage.getItem("notes-vault-web");
    if (!saved && password.length < 10)
      throw Error("Use a Notes passphrase with at least 10 characters.");
    const config = saved
      ? JSON.parse(saved)
      : { salt: b64(crypto.getRandomValues(new Uint8Array(24))) };
    const material = await crypto.subtle.importKey(
      "raw",
      enc.encode(password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    bytes = new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          hash: "SHA-256",
          salt: unb64(config.salt),
          iterations: 310000,
        },
        material,
        256,
      ),
    );
    const check = b64(
      new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    );
    if (saved && check !== config.check)
      throw Error("Incorrect Notes passphrase.");
    if (!saved)
      localStorage.setItem(
        "notes-vault-web",
        JSON.stringify({ ...config, check }),
      );
  }
  const imported = await crypto.subtle.importKey(
    "raw",
    bytes,
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  identity = b64(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
  ).slice(0, 22);
  raw = bytes;
  key = imported;
}
export const recoveryCode = () => (raw ? b64(raw) : "");
export async function seal(data: Record<string, any>) {
  if (!key) throw Error("Unlock Notes before saving a note.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    enc.encode(JSON.stringify(data)),
  );
  return {
    type: "note",
    vault: 1,
    vaultId: identity,
    iv: b64(iv),
    cipher: b64(new Uint8Array(cipher)),
    ...(data.deleted ? { deleted: true } : {}),
    updated: data.updated,
  };
}
export async function reveal(data: Record<string, any>, recovery?: string) {
  if (!data.vault) return { ...data };
  const useKey = recovery
    ? await crypto.subtle.importKey("raw", unb64(recovery), "AES-GCM", false, [
        "decrypt",
      ])
    : key;
  if (!useKey) throw Error("Notes are locked.");
  try {
    return JSON.parse(
      dec.decode(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: unb64(data.iv) },
          useKey,
          unb64(data.cipher),
        ),
      ),
    );
  } catch {
    throw Error(
      "This encrypted note needs its original Notes recovery key/passphrase. Your saved copy is preserved.",
    );
  }
}
