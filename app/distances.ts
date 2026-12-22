import type { Coordinates } from "./trip";

export type Mode = "WALKING" | "DRIVING";

export function straightDistance(a?: Coordinates, b?: Coordinates) {
  if (!a || !b) return null;
  const rad = Math.PI / 180;
  const lat = (b.lat - a.lat) * rad;
  const lng = (b.lng - a.lng) * rad;
  const chord = Math.sin(lat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(lng / 2) ** 2;
  return 2 * 6_371_008.8 * Math.asin(Math.sqrt(Math.min(chord, 1)));
}

export function formatDistance(meters: number) {
  return meters < 1_000
    ? `${Math.round(meters).toLocaleString("ko-KR")} m`
    : `${(meters / 1_000).toLocaleString("ko-KR", { maximumFractionDigits: 1 })} km`;
}
