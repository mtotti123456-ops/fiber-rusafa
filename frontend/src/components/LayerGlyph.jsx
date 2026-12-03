
export function LayerGlyph({ layer, size = 12 }) {
  if (layer === "poles" || layer === "fats") {
    return (
      <svg width={size + 2} height={size} viewBox="0 0 16 14" className="shrink-0" aria-hidden="true">
        <path d="M8 1 L15 13 H1 Z" fill="#16a34a" />
      </svg>
    );
  }
  if (layer === "handholes") {
    return <span className="inline-block shrink-0 rounded-[2px] bg-white border-[2.5px] border-[#dc2626]" style={{ width: size - 1, height: size - 1 }} />;
  }
  return <span className="inline-block shrink-0 rounded-[3px] bg-[#dc2626]" style={{ width: size, height: size }} />;
}
