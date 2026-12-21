export type Coordinates = { lat: number; lng: number };

export type Place = {
  id: string;
  name: string;
  time: string;
  note: string;
  memo?: string;
  placeId?: string;
  custom?: boolean;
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

export const sydney = { lat: -33.8678, lng: 151.2073 };

export const sampleDays: TripDay[] = [
  {
    id: "2027-04-16",
    label: "4.16 금",
    title: "시드니 도착",
    places: [
      { id: "airport", name: "시드니 공항", time: "10:00", note: "항공편 도착", memo: "도착층에서 유심 수령하고, 기차 타기 전에 교통카드 확인하기.", query: "Sydney Airport International Terminal", position: { lat: -33.9368, lng: 151.1651 } },
      { id: "hotel", name: "힐튼 시드니", time: "13:00", note: "숙소 체크인", query: "Hilton Sydney", position: { lat: -33.8724, lng: 151.2074 }, reservation: true },
      { id: "darling", name: "달링 하버", time: "", note: "하버 산책", query: "Darling Harbour Sydney", position: { lat: -33.8737, lng: 151.2008 } },
    ],
  },
  {
    id: "2027-04-17",
    label: "4.17 토",
    title: "시드니 하버 산책",
    places: [
      { id: "quay", name: "서큘러 키", time: "", note: "부두에서 만나기", query: "Circular Quay Sydney", position: { lat: -33.8612, lng: 151.2111 } },
      { id: "opera", name: "시드니 오페라 하우스", time: "11:00", note: "가이드 투어 시작 15분 전에 입구에서 만나기.", query: "Sydney Opera House", position: { lat: -33.8568, lng: 151.2153 }, reservation: true },
      { id: "garden", name: "왕립 식물원", time: "", note: "해안 산책로", query: "Royal Botanic Garden Sydney", position: { lat: -33.8642, lng: 151.2166 } },
    ],
  },
  {
    id: "2027-04-18",
    label: "4.18 일",
    title: "본다이와 쿠지",
    places: [
      { id: "bondi", name: "본다이 비치", time: "", note: "해변 산책", query: "Bondi Beach Sydney", position: { lat: -33.8915, lng: 151.2767 } },
      { id: "bronte", name: "브론테 비치", time: "", note: "전망대와 카페", query: "Bronte Beach Sydney", position: { lat: -33.9031, lng: 151.2687 } },
      { id: "coogee", name: "쿠지 비치", time: "", note: "산책 마무리", query: "Coogee Beach Sydney", position: { lat: -33.9205, lng: 151.2584 } },
    ],
  },
];

export function googleMapsUrl(query: string, directions = false, placeId?: string) {
  const params = directions
    ? new URLSearchParams({ api: "1", destination: query })
    : new URLSearchParams({ api: "1", query });

  if (placeId) params.set(directions ? "destination_place_id" : "query_place_id", placeId);
  return `https://www.google.com/maps/${directions ? "dir" : "search"}/?${params}`;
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

function readSavedDays(raw: string | null): TripDay[] {
  if (!raw) return sampleDays;
  try {
    const data = JSON.parse(raw) as TripDay[];
    if (!Array.isArray(data) || data.length !== sampleDays.length) return sampleDays;
    const knownIds = new Set<string>();
    const days = sampleDays.map((day) => {
      const savedDay = data.find((saved) => saved?.id === day.id);
      if (!Array.isArray(savedDay?.places)) throw new Error("Invalid day");
      for (const place of savedDay.places) {
        if (
          !place || typeof place.id !== "string" || knownIds.has(place.id) ||
          typeof place.name !== "string" || typeof place.time !== "string" ||
          typeof place.note !== "string" || typeof place.query !== "string" ||
          (place.position && (!Number.isFinite(place.position.lat) || !Number.isFinite(place.position.lng)))
        ) throw new Error("Invalid place");
        knownIds.add(place.id);
      }
      return { ...day, places: savedDay.places.map((place) => {
        const example = day.places.find((item) => item.id === place.id);
        return example?.memo ? { ...place, memo: example.memo } : place;
      }) };
    });
    return days;
  } catch {
    return sampleDays;
  }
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
  coverUpload?: boolean;
  coverRevision?: number;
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
export const workspaceKey = "tirpin:workspace:v1";
const legacyKey = "tirpin:sydney:itinerary:v1";
export const sampleTrip: Trip = {
  id: "sydney", name: "Sydney Trip", country: "호주", city: "시드니",
  start: sampleDays[0].id, end: sampleDays[sampleDays.length - 1].id,
  timeZone: "Australia/Sydney", cover: "/sydney-harbour.jpg", center: sydney,
  days: sampleDays, saved: [],
};
export const initialWorkspace: Workspace = { trips: [sampleTrip], recentId: sampleTrip.id };

export function readWorkspace(storage: Storage): Workspace {
  const raw = storage.getItem(workspaceKey);
  if (raw) {
    const workspace: Workspace = JSON.parse(raw);
    if (Array.isArray(workspace?.trips) && workspace.trips.every((trip) =>
      typeof trip?.id === "string" && typeof trip?.name === "string" &&
      typeof trip?.country === "string" && typeof trip?.city === "string" &&
      Array.isArray(trip.days) && trip.days.length && trip.days.every((day) => Array.isArray(day?.places)) &&
      Array.isArray(trip.saved)
    )) {
      return {
        trips: workspace.trips,
        recentId: workspace.trips.some((trip) => trip.id === workspace.recentId) ? workspace.recentId : workspace.trips[0]?.id ?? null,
      };
    }
  }

  const oldSaved: unknown = JSON.parse(storage.getItem(legacyKey + ":saved") ?? "[]");
  return {
    recentId: sampleTrip.id,
    trips: [{
      ...sampleTrip,
      days: readSavedDays(storage.getItem(legacyKey)),
      saved: Array.isArray(oldSaved) ? oldSaved.filter((id): id is string => typeof id === "string") : [],
    }],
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
