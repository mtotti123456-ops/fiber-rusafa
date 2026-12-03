import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

const LOGO = "https://customer-assets-cm19k8pv.emergentagent.net/job_fiber-rusafa--9yct6n4c/artifacts/84fdc0c4e669f802_37621160-6ff1-d2bb-4c6b-f43284bbbdf6.jpeg";
const KEY = "splash_shown";
const HOLD_MS = 4000;
const FADE_MS = 700;
const DONE_EVENT = "splash-done";
const SHOWS_SPLASH = !sessionStorage.getItem(KEY);

export function whenSplashDone(cb) {
  if (!SHOWS_SPLASH) {
    cb({ status: "nosplash" });
    return () => {};
  }
  if (window.__splashResult) {
    cb(window.__splashResult);
    return () => {};
  }
  const h = (e) => cb(e.detail);
  window.addEventListener(DONE_EVENT, h, { once: true });
  return () => window.removeEventListener(DONE_EVENT, h);
}

const markDone = (result) => {
  window.__splashResult = result;
  window.dispatchEvent(new CustomEvent(DONE_EVENT, { detail: result }));
};

const askLocation = () => new Promise((resolve) => {
  if (!navigator.geolocation) return resolve({ status: "unsupported" });
  return navigator.geolocation.getCurrentPosition(
    (p) => resolve({ status: "granted", pos: { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy } }),
    (err) => resolve({ status: err.code === 1 ? "denied" : "unavailable" }),
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
  );
});

export function SplashScreen() {
  const [phase, setPhase] = useState(SHOWS_SPLASH ? "show" : "gone");
  const show = phase === "show";
  useEffect(() => {
    if (!show) {
      return undefined;
    }
    sessionStorage.setItem(KEY, "1");
    const t = setTimeout(() => setPhase("ready"), HOLD_MS);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const enter = async () => {
    setPhase("asking");
    const result = await askLocation();
    setPhase("fade");
    setTimeout(() => { setPhase("gone"); markDone(result); }, FADE_MS);
  };

  if (phase === "gone") return null;
  const btnVisible = phase === "ready" || phase === "asking";
  return (
    <div className={`splash flex-col gap-8 ${phase === "fade" ? "splash-out" : ""}`} data-testid="splash-screen">
      <div className="splash-glow"><img src={LOGO} alt="" className="splash-logo" data-testid="splash-logo" draggable={false} /></div>
      {btnVisible && (
        <button onClick={enter} disabled={phase === "asking"} data-testid="splash-enter-btn"
          className="splash-enter h-14 min-w-[220px] px-10 rounded-full bg-[#39ff14] text-[#021a05] text-lg font-bold inline-flex items-center justify-center gap-2 active:scale-95 transition-transform">
          {phase === "asking" && <Loader2 className="w-5 h-5 animate-spin" />}
          دخول / ابدأ
        </button>
      )}
    </div>
  );
}
