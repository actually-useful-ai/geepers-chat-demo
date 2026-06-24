import type { CapacitorConfig } from "@capacitor/cli";

// Geepers — native iOS shell over the bundled React SPA. The bundled client
// calls the hosted backend (see .env.capacitor / VITE_API_ORIGIN); CapacitorHttp
// is deliberately NOT enabled because it buffers responses and would break the
// SSE chat stream. Native WKWebView fetch handles streaming with the server's
// CORS headers (Caddy /geepers/* handler).
const config: CapacitorConfig = {
  appId: "ai.geepers.app",
  appName: "Geepers",
  webDir: "dist/public",
  loggingBehavior: "production",
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      launchShowDuration: 0,
      backgroundColor: "#0b0b0f",
      showSpinner: true,
      iosSpinnerStyle: "small",
      spinnerColor: "#fb923c",
      splashFullScreen: true,
      splashImmersive: true,
    },
  },
};

export default config;
