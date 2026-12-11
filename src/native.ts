import { Capacitor, registerPlugin } from "@capacitor/core";
const bridge = registerPlugin<{
  unlockNotes(options?: { recoveryKey?: string }): Promise<{ key: string }>;
  status(): Promise<{
    notifications: boolean;
    listener: boolean;
    messageMonitoring: boolean;
    monitoring: boolean;
    exact: boolean;
    biometric: boolean;
    paused: boolean;
  }>;
  configure(options: { rules: string; paused: boolean }): Promise<void>;
  permission(options: { kind: string }): Promise<void>;
  run(options: { rule: string; test: boolean }): Promise<{ result: string }>;
  logs(): Promise<{ logs: string }>;
  openWeb(options: { url: string }): Promise<void>;
  stopAlarm(): Promise<void>;
  configureWebWidget(options: {
    links: string;
    settings: string;
  }): Promise<void>;
  pinWebWidget(): Promise<{ requested: boolean }>;
  recordingScreen(options: { active: boolean }): Promise<void>;
  notesPrivacy(options: { active: boolean }): Promise<void>;
}>("PersonalOS");

// Old WebViews must fail clearly after the unsafe all-frame bridge is removed.
export const PersonalOS = new Proxy(bridge, {
  get(target, property: keyof typeof bridge) {
    return (...args: any[]) => {
      if (!Capacitor.isNativePlatform())
        return Promise.reject(
          new Error(
            "Secure Android bridge unavailable. Update Android System WebView, then reopen Tools.",
          ),
        );
      let timer: ReturnType<typeof setTimeout>;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                "Android did not respond. Check permissions or update Android System WebView.",
              ),
            ),
          ["unlockNotes", "permission"].includes(property) ? 120000 : 15000,
        );
      });
      return Promise.race([
        (target[property] as (...args: any[]) => Promise<any>)(...args),
        timeout,
      ]).finally(() => clearTimeout(timer));
    };
  },
});
