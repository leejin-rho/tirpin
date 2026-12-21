import { useEffect, useState } from "react";
import { loadGoogleLibrary } from "./google-maps";
import type { Coordinates, Place } from "./trip";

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

function routePoint(place: Place) {
  return place.placeId ?? (place.position ? `${place.position.lat},${place.position.lng}` : null);
}

export function segmentKey(from: Place, to: Place, mode: Mode) {
  return JSON.stringify([routePoint(from), routePoint(to), mode]);
}

const requests = new Map<string, Promise<number | null>>();
let routeQuotaReached = false;

function getRoute(from: Place, to: Place, mode: Mode) {
  const fromKey = routePoint(from);
  const toKey = routePoint(to);
  if (!fromKey || !toKey) return undefined;
  const key = segmentKey(from, to, mode);
  const existing = requests.get(key);
  if (existing) return existing;
  if (fromKey === toKey) return Promise.resolve(0);
  if (routeQuotaReached) return undefined;

  const request = (async () => {
    const routes = await loadGoogleLibrary("routes");
    if (!routes) return null;
    const places = from.placeId || to.placeId ? await loadGoogleLibrary("places") : undefined;
    if ((from.placeId || to.placeId) && !places) return null;
    const origin = from.placeId && places ? new places.Place({ id: from.placeId }) : from.position!;
    const destination = to.placeId && places ? new places.Place({ id: to.placeId }) : to.position!;
    if (routeQuotaReached) return null;
    const { routes: choices } = await routes.Route.computeRoutes({
      origin, destination, travelMode: mode, fields: ["distanceMeters"],
    });
    return choices?.[0]?.distanceMeters ?? null;
  })().catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "RESOURCE_EXHAUSTED") routeQuotaReached = true;
    return null;
  });
  requests.set(key, request);
  return request;
}

export function useRouteDistances(places: Place[], mode: Mode, enabled: boolean) {
  const [distances, setDistances] = useState<Record<string, number | null>>({});

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    for (let i = 1; i < places.length; i++) {
      const from = places[i - 1];
      const to = places[i];
      const promise = getRoute(from, to, mode);
      if (!promise) continue;
      const key = segmentKey(from, to, mode);
      void promise.then((distance) => {
        if (current) setDistances((previous) => previous[key] === distance ? previous : { ...previous, [key]: distance });
      });
    }
    return () => { current = false; };
  }, [places, mode, enabled]);

  return distances;
}
