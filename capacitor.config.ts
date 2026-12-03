import type { CapacitorConfig } from "@capacitor/cli";
const config: CapacitorConfig = {
  appId: "com.bibacau.personalos.next",
  appName: "Personal OS Next",
  webDir: "dist-native",
  server: { androidScheme: "https" },
  android: { allowMixedContent: false },
  loggingBehavior: "none",
  plugins: { SplashScreen: { launchAutoHide: true } },
};
export default config;
