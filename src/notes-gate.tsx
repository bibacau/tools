import { useEffect, useState, type ReactNode } from "react";
import * as store from "./store";
import * as vault from "./vault";
import { nativeApp } from "./platform";
import { PersonalOS } from "./native";
export default function NotesGate({ children }: { children: ReactNode }) {
  const [, refresh] = useState(0),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [recovery, setRecovery] = useState(""),
    [code, setCode] = useState("");
  useEffect(() => {
    if (nativeApp)
      void PersonalOS.notesPrivacy({ active: true }).catch(() => {});
    const off = store.subscribe(() => {
      if (!vault.isUnlocked()) {
        setCode("");
        setRecovery("");
        setPassword("");
      }
      refresh((x) => x + 1);
    });
    const hide = () => {
      if (document.hidden) store.lockNotes();
    };
    window.addEventListener("pagehide", store.lockNotes);
    document.addEventListener("visibilitychange", hide);
    const sub = nativeApp
      ? import("@capacitor/app").then(({ App }) =>
          App.addListener("appStateChange", ({ isActive }) => {
            if (!isActive) store.lockNotes();
          }),
        )
      : null;
    return () => {
      off();
      store.lockNotes();
      if (nativeApp)
        void PersonalOS.notesPrivacy({ active: false }).catch(() => {});
      window.removeEventListener("pagehide", store.lockNotes);
      document.removeEventListener("visibilitychange", hide);
      void sub?.then((s) => s.remove());
    };
  }, []);
  return (
    <>
      <section className="panel vault-panel">
        <h2>Private Notes</h2>
        <p>
          {nativeApp
            ? "Notes use biometric authentication and Android Keystore encryption. Other tools stay unlocked."
            : "This browser uses a Notes-only passphrase. Browser biometrics cannot reliably provide the per-use encryption required here."}{" "}
          Notes relock when you leave or background the app.
        </p>
        {!vault.isUnlocked() ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await store.unlockNotes(password);
                setPassword("");
              } catch (e) {
                store.lockNotes();
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {!nativeApp && (
              <label>
                {vault.configured()
                  ? "Notes passphrase"
                  : "Create Notes passphrase (10+ characters)"}
                <input
                  type="password"
                  required
                  value={password}
                  autoComplete={
                    vault.configured() ? "current-password" : "new-password"
                  }
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            )}
            <button className="primary" disabled={busy}>
              {busy
                ? "Unlocking…"
                : nativeApp
                  ? "Unlock Notes with biometrics"
                  : "Unlock Notes"}
            </button>
            <p>
              Existing notes are preserved and encrypted on your first
              successful unlock. Keep an encrypted backup and recovery key
              before changing devices or fingerprints.
            </p>
            {nativeApp && (
              <details>
                <summary>Recover after a biometric key change</summary>
                <label>
                  Original Notes recovery key
                  <input
                    type="password"
                    value={recovery}
                    onChange={(e) => setRecovery(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await store.recoverLockedNotes(recovery);
                      setRecovery("");
                      setError("");
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Verify key and protect with current biometrics
                </button>
              </details>
            )}
          </form>
        ) : (
          <div className="action-row">
            <button onClick={store.lockNotes}>Lock Notes</button>
            <button onClick={() => setCode(vault.recoveryCode())}>
              Show recovery key
            </button>
            <label className="file-button">
              Import Tools / legacy backup
              <input
                type="file"
                accept=".json,application/json"
                onChange={async (e) => {
                  try {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    await store.restore(await file.text());
                    await store.hydrateNotes();
                    setError("");
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              />
            </label>
          </div>
        )}
        {code && vault.isUnlocked() && (
          <p className="recovery-key">
            Keep this secret offline. It decrypts encrypted note backups:{" "}
            <code>{code}</code>
            <button onClick={() => setCode("")}>Hide</button>
          </p>
        )}
        {(error || store.noteError) && (
          <p className="error" role="alert">
            {error || store.noteError}
          </p>
        )}
        {vault.isUnlocked() && store.noteError && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await store.recoverNotes(recovery);
                setRecovery("");
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <label>
              Original recovery key
              <input
                type="password"
                value={recovery}
                onChange={(e) => setRecovery(e.target.value)}
              />
            </label>
            <button>Recover preserved encrypted notes</button>
          </form>
        )}
      </section>
      {vault.isUnlocked() && children}
    </>
  );
}
