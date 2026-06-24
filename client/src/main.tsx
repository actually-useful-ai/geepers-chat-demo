import { createRoot } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(<App />);

// Native splash holds (launchAutoHide:false) until React paints, then fades.
// Double-rAF lets the first commit + paint land before the hide; the timeout
// is a safety net so a silent failure can't strand the app on the splash.
if (Capacitor.isNativePlatform()) {
  const hide = () => SplashScreen.hide().catch(() => {});
  requestAnimationFrame(() => requestAnimationFrame(hide));
  setTimeout(hide, 3000);
}
