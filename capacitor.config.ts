import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.ironpulse.workout",
  appName: "IronPulse",
  webDir: "mobile-shell",
  server: {
    androidScheme: "https",
    allowNavigation: ["*"],
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
