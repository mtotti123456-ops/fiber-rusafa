import { useEffect, useState } from "react";

const LOGO = "https://customer-assets-cm19k8pv.emergentagent.net/job_fiber-rusafa--9yct6n4c/artifacts/84fdc0c4e669f802_37621160-6ff1-d2bb-4c6b-f43284bbbdf6.jpeg";
const KEY = "splash_shown";
const HOLD_MS = 4000;
const FADE_MS = 700;
const DONE_EVENT = "splash-done";
const SHOWS_SPLASH = !sessionStorage.getItem(KEY);

export function whenSplashDone(cb) {
  if (!SHOWS_SPLASH || window.__splashDone) {
    cb();
    return () => {};
  }
  const h = () => cb();
  window.addEventListener(DONE_EVENT, h, { once: true });
  return () => window.removeEventListener(DONE_EVENT, h);
}

const markDone = () => {
  window.__splashDone = true;
  window.dispatchEvent(new Event(DONE_EVENT));
};

export function SplashScreen() {
  const [phase, setPhase] = useState(SHOWS_SPLASH ? "show" : "gone");
  const show = phase === "show";
  useEffect(() => {
    if (!show) {
      return undefined;
    }
    sessionStorage.setItem(KEY, "1");
    const t1 = setTimeout(() => setPhase("fade"), HOLD_MS);
    const t2 = setTimeout(() => { setPhase("gone"); markDone(); }, HOLD_MS + FADE_MS);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === "gone") return null;
  return (
    <div className={`splash ${phase === "fade" ? "splash-out" : ""}`} data-testid="splash-screen" aria-hidden="true">
      <div className="splash-glow"><img src={LOGO} alt="" className="splash-logo" data-testid="splash-logo" draggable={false} /></div>
    </div>
  );
}
