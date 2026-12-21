import type { PlaceCategory } from "./place-category";

export type Coordinates = { lat: number; lng: number };

export type Place = {
  id: string;
  name: string;
  time: string;
  note: string;
  memo?: string;
  category?: PlaceCategory;
  searchCategory?: PlaceCategory;
  placeId?: string;
  custom?: boolean;
  address?: string;
  query: string;
  position?: Coordinates;
  reservation?: boolean;
};

export type TripDay = {
  id: string;
  label: string;
  title: string;
  places: Place[];
};

export function googleMapsUrl(query: string, directions = false, placeId?: string) {
  const params = directions
    ? new URLSearchParams({ api: "1", destination: query })
    : new URLSearchParams({ api: "1", query });

  if (placeId) params.set(directions ? "destination_place_id" : "query_place_id", placeId);
  return `https://www.google.com/maps/${directions ? "dir" : "search"}/?${params}`;
}

export function mapQuery(place: Place) {
  return place.address ?? (place.custom && place.position ? `${place.position.lat},${place.position.lng}` : place.query);
}

export function googleDirectionsUrl(from: Place, to: Place, travelMode: "walking" | "driving", waypoints: Place[] = []) {
  const url = new URL(googleMapsUrl(mapQuery(to), true, to.placeId));
  url.searchParams.set("origin", mapQuery(from));
  if (from.placeId) url.searchParams.set("origin_place_id", from.placeId);
  url.searchParams.set("travelmode", travelMode);
  if (waypoints.length) {
    url.searchParams.set("waypoints", waypoints.map(mapQuery).join("|"));
    if (waypoints.every(({ placeId }) => placeId)) {
      url.searchParams.set("waypoint_place_ids", waypoints.map(({ placeId }) => placeId).join("|"));
    }
  }
  return url.toString();
}

export function movePlace(days: TripDay[], id: string, targetDay: string, position: number) {
  const source = days.find((day) => day.places.some((place) => place.id === id));
  const place = source?.places.find((item) => item.id === id);
  if (!source || !place || !days.some((day) => day.id === targetDay)) return days;

  return days.map((day) => {
    if (day.id !== source.id && day.id !== targetDay) return day;
    const places = day.places.filter((item) => item.id !== id);
    if (day.id === targetDay) {
      places.splice(Math.max(0, Math.min(places.length, position)), 0, place);
    }
    return { ...day, places };
  });
}

export type Trip = {
  id: string;
  name: string;
  country: string;
  city: string;
  start: string;
  end: string;
  timeZone?: string;
  cover?: string;
  coverPath?: string;
  coverUpload?: boolean;
  coverRevision?: number;
  coverDiskPath?: string;
  destinationId?: string;
  shared?: ShareState;
  center?: Coordinates;
  days: TripDay[];
  archivedDays?: TripDay[];
  saved: string[];
  savedPlaces?: Place[];
  searches?: string[];
};

export type ShareState = {
  id: string;
  invite: string | null;
  version: number;
  members: Array<{ name: string; role: "owner" | "member"; me: boolean }>;
  accountId: string;
  dirty?: boolean;
};

export type Workspace = { trips: Trip[]; recentId: string | null };
const legacyWorkspaceKey = "tirpin:workspace:v1";
export const initialWorkspace: Workspace = { trips: [], recentId: null };

export function workspaceKey(accountId: string) {
  return `tirpin:workspace:v2:${accountId}`;
}

export function readWorkspace(storage: Storage, accountId: string): Workspace {
  const owned = storage.getItem(workspaceKey(accountId));
  const raw = owned ?? storage.getItem(legacyWorkspaceKey);
  if (!raw) return initialWorkspace;

  const workspace: Workspace = JSON.parse(raw);
  if (!Array.isArray(workspace?.trips) || !workspace.trips.every((trip) =>
    typeof trip?.id === "string" && typeof trip?.name === "string" &&
    typeof trip?.country === "string" && typeof trip?.city === "string" &&
    Array.isArray(trip.days) && trip.days.length && trip.days.every((day) => Array.isArray(day?.places)) &&
    Array.isArray(trip.saved)
  )) return initialWorkspace;

  // The old workspace only recorded account ownership for shared trips.
  const trips = workspace.trips.filter((trip) =>
    trip.shared ? trip.shared.accountId === accountId : owned !== null
  );
  return {
    trips,
    recentId: trips.find((trip) => trip.id === workspace.recentId)?.id ?? trips[0]?.id ?? null,
  };
}

const dayMs = 86_400_000;
const weekdays = ["일", "월", "화", "수", "목", "금", "토"];

function dateTime(date: string) {
  return Date.parse(date + "T00:00:00Z");
}

export function dateLabel(date: string, showYear = false) {
  const value = new Date(dateTime(date));
  const short = `${value.getUTCMonth() + 1}.${value.getUTCDate()}(${weekdays[value.getUTCDay()]})`;
  return showYear ? `${value.getUTCFullYear()}.${short}` : short;
}

export function tripDates(trip: Trip) {
  const first = dateLabel(trip.start, true);
  if (trip.start === trip.end) return first;
  return first + " – " + dateLabel(trip.end, trip.start.slice(0, 4) !== trip.end.slice(0, 4));
}

export function tripStatus(trip: Trip, now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: trip.timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  const today = dateTime(`${part("year")}-${part("month")}-${part("day")}`);
  const remaining = (dateTime(trip.start) - today) / dayMs;
  if (remaining > 0) return `D-${remaining}`;
  if (remaining === 0) return "D-DAY";
  return today > dateTime(trip.end) ? "완료" : "여행 중";
}

export type TripFields = Pick<Trip, "name" | "country" | "city" | "start" | "end" | "destinationId">;

function tripDays(startDate: string, endDate: string) {
  const start = dateTime(startDate);
  const end = dateTime(endDate);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) return null;
  const days: TripDay[] = [];
  for (let date = start; date <= end; date += dayMs) {
    const current = new Date(date);
    days.push({
      id: current.toISOString().slice(0, 10),
      label: `${current.getUTCMonth() + 1}.${current.getUTCDate()} ${weekdays[current.getUTCDay()]}`,
      title: `Day ${days.length + 1} 일정`,
      places: [],
    });
  }
  return days;
}

export function createTrip(values: TripFields): Trip | null {
  const days = tripDays(values.start, values.end);
  return days ? { ...values, id: crypto.randomUUID(), days, saved: [] } : null;
}

export function reviseTrip(trip: Trip, values: TripFields): Trip | null {
  const calendar = tripDays(values.start, values.end);
  if (!calendar) return null;
  const existing = new Map([...trip.days, ...(trip.archivedDays ?? [])].map((day) => [day.id, day]));
  const days = calendar.map((day) => {
    const stored = existing.get(day.id);
    existing.delete(day.id);
    return stored
      ? { ...day, places: stored.places, title: /^Day \d+ 일정$/.test(stored.title) ? day.title : stored.title }
      : day;
  });
  const sameDestination = trip.destinationId === values.destinationId && trip.city === values.city && trip.country === values.country;
  return {
    ...trip, ...values, days,
    archivedDays: [...existing.values()].filter((day) => day.places.length > 0).sort((a, b) => a.id.localeCompare(b.id)),
    center: sameDestination ? trip.center : undefined,
    timeZone: sameDestination ? trip.timeZone : undefined,
  };
}
