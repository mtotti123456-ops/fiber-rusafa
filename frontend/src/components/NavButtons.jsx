export const WazeIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 16.2c-1.4-.5-2.4-1.7-2.4-3h1.3c0-4.5 3.6-8.2 8.4-8.2 4.7 0 8.6 3.6 8.6 8 0 3.3-2.3 5.8-5.3 6.6" />
    <path d="M9.6 19.7c1.4.3 2.8.4 4.2.2" />
    <circle cx="7.7" cy="19.5" r="1.7" />
    <circle cx="15.9" cy="19.6" r="1.7" />
    <circle cx="10" cy="10.6" r=".7" fill="currentColor" />
    <circle cx="15.2" cy="10.6" r=".7" fill="currentColor" />
    <path d="M10 13.6c1.3 1.2 3.6 1.2 4.9 0" />
  </svg>
);

export const MapsIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 9.6A2.6 2.6 0 1 1 12 6.4a2.6 2.6 0 0 1 0 5.2Z" />
  </svg>
);

export const wazeUrl = (lat, lng) => `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
export const gmapsUrl = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;

export function NavButtons({ lat, lng, testid = "nav", compact = false }) {
  const base = `flex-1 inline-flex items-center justify-center gap-1.5 rounded-full font-semibold transition-[transform,filter] duration-150 active:scale-95 hover:brightness-95 ${
    compact ? "h-10 px-1.5 gap-1 text-[11px] sm:text-xs" : "h-12 px-3 text-[13px] sm:text-sm"
  } whitespace-nowrap`;
  return (
    <div className="flex gap-2 w-full" onClick={(e) => e.stopPropagation()}>
      <a href={wazeUrl(lat, lng)} target="_blank" rel="noopener noreferrer" data-testid={`${testid}-waze-btn`}
        className={`${base} bg-[#33ccff] text-[#06263a] shadow-sm`} style={{ color: "#06263a" }}>
        <WazeIcon /> الذهاب عبر Waze
      </a>
      <a href={gmapsUrl(lat, lng)} target="_blank" rel="noopener noreferrer" data-testid={`${testid}-gmaps-btn`}
        className={`${base} bg-[#16a34a] text-white shadow-sm`} style={{ color: "#fff" }}>
        <MapsIcon /> الذهاب عبر Google Maps
      </a>
    </div>
  );
}
