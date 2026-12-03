export const TILE_CACHE = "fiber-tiles-v1";
const MAX_DOWNLOAD = 800;

const lng2x = (lng, z) => Math.floor(((lng + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

export function tileUrls(template, points, minZ = 13, maxZ = 18, pad = 0.003) {
  const lats = points.map((p) => p[0]);
  const lngs = points.map((p) => p[1]);
  const [s, n, w, e] = [Math.min(...lats) - pad, Math.max(...lats) + pad, Math.min(...lngs) - pad, Math.max(...lngs) + pad];
  const urls = [];
  for (let z = minZ; z <= maxZ; z++) {
    for (let x = lng2x(w, z); x <= lng2x(e, z); x++) {
      for (let y = lat2y(n, z); y <= lat2y(s, z); y++) {
        urls.push(template.replace("{z}", z).replace("{x}", x).replace("{y}", y));
        if (urls.length >= MAX_DOWNLOAD) return urls;
      }
    }
  }
  return urls;
}

export async function downloadTiles(urls, onProgress) {
  const cache = await caches.open(TILE_CACHE);
  let done = 0;
  let failed = 0;
  const queue = [...urls];
  const worker = async () => {
    while (queue.length) {
      const url = queue.shift();
      try {
        if (!(await cache.match(url))) {
          const res = await fetch(url, { mode: "cors", credentials: "omit" });
          if (res.ok) await cache.put(url, res);
          else failed++;
        }
      } catch {
        failed++;
      }
      onProgress(++done, urls.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return { total: urls.length, failed };
}

export const fmtDistance = (m) => (m < 1000 ? `${m} م` : `${(m / 1000).toFixed(1)} كم`);
