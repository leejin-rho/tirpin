"use client";

import type { User } from "@supabase/supabase-js";
import { ArrowUpRight, Bookmark, CalendarDays, GripVertical, House, MapPin, Menu, Pencil, Plus, Users, X } from "lucide-react";
import Image from "next/image";
import { type FormEvent, type KeyboardEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createTrip, dateLabel, googleDirectionsUrl, googleMapsUrl, initialWorkspace, mapQuery, movePlace, readWorkspace, reviseTrip, tripDates, tripStatus, type Coordinates, type Place, type Trip, type TripDay, workspaceKey } from "./trip";
import { hasMapsKey, loadGoogleLibrary } from "./google-maps";
import { formatDistance, straightDistance, type Mode } from "./distances";
import { PlaceSearch } from "./place-search";
import { classifyPlace, placeCategoryLabel } from "./place-category";
import { PlaceAddressField, type PlaceAddress } from "./place-address";
import { TripMap } from "./trip-map";
import { SwipeReveal } from "./swipe-reveal";
import { CoverField, TripCover } from "./trip-cover";
import { deleteTripCover, writeTripCover } from "./trip-covers";
import { resolveDestination, TripDestination, type CitySelection, type Destination } from "./trip-destination";
import { isGuest, mergeShared, signOut, tripSnapshot, useAccountTrips } from "./trip-sharing";
import { validInvite } from "./invite-link";
import { type PlaceDrop, usePlaceReorder } from "./use-place-reorder";
import { DateTimeField } from "./date-time-field";

type Editor =
  | { type: "trip" }
  | { type: "edit-trip" }
  | { type: "share" }
  | { type: "join"; code: string }
  | { type: "delete-trip"; id: string }
  | { type: "memo"; id: string }
  | { type: "search"; day: string }
  | { type: "add"; day: string; name: string }
  | { type: "details"; id: string };
type View = "home" | "schedule" | "saved" | "more";
const editorTitles = { trip: "새 여행", "edit-trip": "여행 수정", share: "일행 초대", join: "여행 참여", "delete-trip": "여행 삭제", memo: "장소 메모", add: "내 장소 추가", details: "일정 정보" };
const navItems = [
  { id: "home", label: "홈", icon: House },
  { id: "schedule", label: "일정", icon: CalendarDays },
  { id: "saved", label: "저장", icon: Bookmark },
  { id: "more", label: "더보기", icon: Menu },
] as const;
const emptyDays: TripDay[] = [];
const emptyPlaces: Place[] = [];

function revealCurrentTab(bar: HTMLDivElement | null) {
  const button = bar?.querySelector<HTMLElement>('[aria-current="date"]');
  if (!bar || !button) return;
  const viewport = bar.getBoundingClientRect();
  const visible = button.getBoundingClientRect();
  if (visible.left < viewport.left || visible.right > viewport.right) {
    bar.scrollLeft += visible.left - viewport.left - (viewport.width - visible.width) / 2;
  }
}

function positionForDrop(days: TripDay[], id: string, target?: PlaceDrop) {
  const day = target && days.find((entry) => entry.id === target.day);
  if (!day || target.place === id) return;
  const stops = day.places.filter((place) => place.id !== id);
  const index = target.place ? stops.findIndex((place) => place.id === target.place) : stops.length;
  if (index < 0) return;
  const position = index + (target.after ? 1 : 0);
  if (day.places[position]?.id !== id) return { day: day.id, position };
}

export function Itinerary({ user }: { user: User }) {
  const [workspace, setWorkspace] = useState(initialWorkspace);
  const storedTrip = workspace.trips.find((item) => item.id === workspace.recentId) ?? workspace.trips[0];
  const [destinations, setDestinations] = useState<Record<string, Destination | null>>({});
  const destinationRegion = storedTrip?.destinationId ? destinations[storedTrip.destinationId] : undefined;
  const trip = storedTrip && destinationRegion
    ? { ...storedTrip, city: destinationRegion.city || storedTrip.city, country: destinationRegion.country, center: destinationRegion.center }
    : storedTrip;
  const days = storedTrip?.days ?? emptyDays;
  const saved = storedTrip?.saved ?? [];
  const archivedDays = storedTrip?.archivedDays ?? emptyDays;
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState<Date>();
  const [activeDay, setActiveDay] = useState("");
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [activePlace, setActivePlace] = useState<string | null>(null);
  const [visiblePlace, setVisiblePlace] = useState<string | null>(null);
  const [mapFocus, setMapFocus] = useState<string | null>(null);
  const [view, setView] = useState<View>("home");
  const [compactSchedule, setCompactSchedule] = useState(false);
  const [hideMobileMenu, setHideMobileMenu] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [storageError, setStorageError] = useState(false);
  const [formError, setFormError] = useState("");
  const [citySelection, setCitySelection] = useState<CitySelection | null>(null);
  const [placeAddress, setPlaceAddress] = useState<PlaceAddress | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [savingTrip, setSavingTrip] = useState(false);
  const [sharingBusy, setSharingBusy] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [locations, setLocations] = useState<Record<string, Coordinates | null>>({});
  const [placesQuotaReached, setPlacesQuotaReached] = useState(false);
  const [mode, setMode] = useState<Mode>("WALKING");
  const [swipedRow, setSwipedRow] = useState<string | null>(null);
  const [removed, setRemoved] = useState<{ tripId: string; dayId: string; index: number; place: Place } | null>(null);
  const planner = useRef<HTMLDivElement>(null);
  const draggingPlace = useRef(false);
  const tabs = useRef<HTMLDivElement>(null);
  const scheduleOverview = useRef<HTMLDivElement>(null);
  const expandedMap = useRef<HTMLDialogElement>(null);
  const expandedTabs = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const focusAfter = useRef<string | null>(null);
  const scrollToAddedPlace = useRef(false);
  const requestedPlaces = useRef(new Set<string>());
  const sync = useAccountTrips(workspace, setWorkspace, user.id, ready);
  const tripConflict = storedTrip?.shared && sync.conflicts.has(storedTrip.shared.id);

  useEffect(() => {
    try {
      const stored = readWorkspace(localStorage, user.id);
      setWorkspace(stored);
      const recent = stored.trips.find((item) => item.id === stored.recentId) ?? stored.trips[0];
      setActiveDay(recent?.days[0].id ?? "");
    } catch {
      setStorageError(true);
    } finally {
      setToday(new Date());
      setReady(true);
    }
  }, [user.id]);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("invite");
    if (validInvite(code)) setEditor({ type: "join", code });
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(workspaceKey(user.id), JSON.stringify(workspace));
    } catch {
      setStorageError(true);
    }
  }, [workspace, ready, user.id]);

  useEffect(() => {
    if (!hasMapsKey) return;
    // Older trips may have a city ID but no saved map center.
    const needsCity = view === "schedule" && !storedTrip?.center && !days.some((day) =>
      day.places.some((place) => place.position || (place.placeId && locations[place.placeId]))
    );
    const ids = new Set([
      needsCity ? storedTrip?.destinationId : undefined,
      citySelection?.destination ? undefined : citySelection?.placeId,
    ]);
    for (const id of ids) {
      if (id && destinations[id] === undefined) {
        void resolveDestination(id).then((value) => {
          setDestinations((current) => current[id] === undefined ? { ...current, [id]: value ?? null } : current);
        }, () => {
          setDestinations((current) => current[id] === undefined ? { ...current, [id]: null } : current);
        });
      }
    }
  }, [view, storedTrip?.center, storedTrip?.destinationId, citySelection, destinations, days, locations]);

  useEffect(() => {
    if (view !== "home" && view !== "more" && !storedTrip) setView("home");
  }, [view, storedTrip]);

  useEffect(() => {
    if (days.length && !days.some((day) => day.id === activeDay)) setActiveDay(days[0].id);
  }, [activeDay, days]);

  useEffect(() => {
    if (view !== "schedule" || !planner.current || !scheduleOverview.current) return;
    const schedule = planner.current;
    const overview = scheduleOverview.current;
    let lastY = window.scrollY;

    function selectVisibleDay(followScroll: boolean, compact: boolean) {
      const threshold = overview.getBoundingClientRect().bottom + 8;
      const current = days.findLast((day) => {
        const section = document.getElementById(day.id);
        return section && section.getBoundingClientRect().top <= threshold;
      });
      const day = current ?? days[0];
      setActiveDay(day?.id ?? "");
      const section = day && document.getElementById(day.id);
      const rows = section ? Array.from(section.querySelectorAll<HTMLElement>("[data-order-place] .place-row")) : [];
      const crossed = rows.findLast((entry) => entry.getBoundingClientRect().top <= threshold);
      const row = crossed ?? rows[0];
      const place = row?.closest<HTMLElement>("[data-order-place]")?.dataset.orderPlace ?? null;
      setVisiblePlace(place);
      if (followScroll) setMapFocus(compact && crossed ? place : null);
    }

    function readScroll(followScroll = false) {
      const y = Math.max(0, window.scrollY);
      const compact = schedule.getBoundingClientRect().top <= 1;
      setCompactSchedule(compact);
      if (!compact || Math.abs(y - lastY) >= 8) {
        setHideMobileMenu(compact && y > lastY);
        lastY = y;
      }
      if (!draggingPlace.current) selectVisibleDay(followScroll, compact);
    }

    const onScroll = () => readScroll(true);
    readScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const resize = new ResizeObserver(() => readScroll());
    resize.observe(overview);
    return () => {
      window.removeEventListener("scroll", onScroll);
      resize.disconnect();
    };
  }, [days, view]);

  useEffect(() => {
    revealCurrentTab(tabs.current);
  }, [activeDay, compactSchedule, view]);

  const mapIsExpanded = expandedDay !== null && view === "schedule" && Boolean(storedTrip);
  useLayoutEffect(() => {
    const element = expandedMap.current;
    if (!element) return;
    if (mapIsExpanded) {
      if (!element.open) element.showModal();
      revealCurrentTab(expandedTabs.current);
    } else if (element.open) {
      element.close();
      setExpandedDay(null);
    }
  }, [mapIsExpanded, expandedDay]);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (editor && !element.open) element.showModal();
    if (!editor && element.open) element.close();
  }, [editor]);

  useEffect(() => {
    if (!editor && focusAfter.current) {
      const id = focusAfter.current;
      focusAfter.current = null;
      const target = document.getElementById(id);
      const shouldScroll = scrollToAddedPlace.current;
      scrollToAddedPlace.current = false;
      const overview = scheduleOverview.current;
      if (shouldScroll && target && overview) {
        target.focus({ preventScroll: true });
        window.scrollTo({ top: window.scrollY + target.getBoundingClientRect().top - overview.offsetHeight - 8 });
      } else {
        target?.focus();
      }
    }
  }, [editor, days]);

  const currentDay = days.find((day) => day.id === activeDay) ?? days[0];
  const mapDay = (mapIsExpanded ? days.find((day) => day.id === expandedDay) : undefined) ?? currentDay;
  const mapPlaces = mapDay?.places ?? emptyPlaces;
  const editedPlaceId = editor?.type === "memo" || editor?.type === "details" ? editor.id : null;
  const editingDay = [...days, ...archivedDays].find((day) => day.places.some((place) => place.id === editedPlaceId));
  const editingPlace = editingDay?.places.find((place) => place.id === editedPlaceId);
  const deletingTrip = editor?.type === "delete-trip" ? workspace.trips.find((item) => item.id === editor.id) : undefined;
  const allPlaces = new Map([...(trip?.savedPlaces ?? []), ...[...days, ...archivedDays].flatMap((day) => day.places)].map((place) => [place.id, place]));
  const bookmarked = saved.flatMap((id) => allPlaces.get(id) ?? []);
  const onItinerary = view === "schedule";
  const mappedPlaces = useMemo(() => mapPlaces.map((place) => {
    const position = !place.position && place.placeId ? locations[place.placeId] : null;
    return position ? { ...place, position } : place;
  }), [mapPlaces, locations]);
  const mapCenter = trip?.center ?? days.flatMap((day) => day.places).find((place) => place.position)?.position;

  useEffect(() => {
    if (!onItinerary || !hasMapsKey || placesQuotaReached) return;
    const missing = [...new Set(mapPlaces.flatMap(({ placeId, position }) =>
      placeId && !position && locations[placeId] === undefined && !requestedPlaces.current.has(placeId) ? [placeId] : []
    ))];
    if (!missing.length) return;
    for (const id of missing) requestedPlaces.current.add(id);

    void Promise.all(missing.map(async (id): Promise<[string, Coordinates | null]> => {
      try {
        const library = await loadGoogleLibrary("places");
        if (!library) return [id, null];
        const place = new library.Place({ id });
        await place.fetchFields({ fields: ["location"] });
        return [id, place.location?.toJSON() ?? null];
      } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "RESOURCE_EXHAUSTED") {
          setPlacesQuotaReached(true);
        }
        return [id, null];
      }
    })).then((entries) => {
      setLocations((previous) => ({ ...previous, ...Object.fromEntries(entries) }));
    });
  }, [onItinerary, mapPlaces, locations, placesQuotaReached]);

  function updateTrip(update: (current: Trip) => Trip) {
    setWorkspace((current) => ({
      ...current,
      trips: current.trips.map((item) => {
        if (item.id !== storedTrip?.id) return item;
        const next = update(item);
        if (item.shared && next.shared && JSON.stringify(tripSnapshot(next)) !== JSON.stringify(tripSnapshot(item))) {
          return { ...next, shared: { ...next.shared, dirty: true } };
        }
        return next;
      }),
    }));
  }

  function setDays(update: (current: TripDay[]) => TripDay[]) {
    updateTrip((item) => ({ ...item, days: update(item.days) }));
  }

  function rememberSearch(query: string) {
    const value = query.trim();
    if (value.length < 2) return;
    updateTrip((item) => ({
      ...item,
      searches: [value, ...(item.searches ?? []).filter((term) => term.toLocaleLowerCase() !== value.toLocaleLowerCase())].slice(0, 8),
    }));
  }

  function forgetSearch(query: string) {
    updateTrip((item) => ({ ...item, searches: item.searches?.filter((term) => term !== query) }));
  }

  function appendPlace(dayId: string, place: Place, save = false) {
    updateTrip((item) => ({
      ...item,
      days: item.days.map((day) => day.id === dayId ? { ...day, places: [...day.places, place] } : day),
      saved: save ? [...item.saved, place.id] : item.saved,
    }));
    setActiveDay(dayId);
    setActivePlace(null);
    focusAfter.current = `place-${place.id}`;
    scrollToAddedPlace.current = true;
    setEditor(null);
    setAnnouncement(`${place.name} 장소를 추가했어요.`);
  }

  function jumpToDay(id: string) {
    setActiveDay(id);
    setMapFocus(null);
    setSwipedRow(null);
    const section = document.getElementById(id);
    const overview = scheduleOverview.current;
    if (section && overview) {
      window.scrollTo({ top: window.scrollY + section.getBoundingClientRect().top - overview.offsetHeight });
    }
  }

  function closeExpandedMap() {
    expandedMap.current?.close();
    setExpandedDay(null);
    if (mapDay && mapDay.id !== activeDay) jumpToDay(mapDay.id);
  }

  const selectPin = useCallback((id: string) => {
    setActivePlace(id);
    setVisiblePlace(id);
    setMapFocus(id);
    document.getElementById(`place-${id}`)?.focus();
  }, []);

  function changeView(next: View) {
    if (next === "home") setToday(new Date());
    setSwipedRow(null);
    setExpandedDay(null);
    setMapFocus(null);
    setCompactSchedule(false);
    setHideMobileMenu(false);
    setView(next);
    window.scrollTo({ top: 0 });
  }

  function openTrip(next: Trip) {
    setWorkspace((current) => {
      const existing = current.trips.find((item) => item.id === next.id || (next.shared && item.shared?.id === next.shared.id));
      return { recentId: existing?.id ?? next.id, trips: existing ? current.trips : [...current.trips, next] };
    });
    setActiveDay(next.days[0].id);
    setActivePlace(null);
    setVisiblePlace(null);
    setEditor(null);
    focusAfter.current = null;
    changeView("schedule");
  }

  function openTripForm(edit = false, trigger = "new-trip") {
    if (edit && !storedTrip) return;
    setFormError("");
    setCoverFile(null);
    setCitySelection(edit && storedTrip ? {
      placeId: storedTrip.destinationId,
      query: storedTrip.city,
      destination: { city: storedTrip.city, country: storedTrip.country, center: storedTrip.center },
    } : null);
    focusAfter.current = trigger;
    setEditor({ type: edit ? "edit-trip" : "trip" });
  }

  function openShare() {
    setFormError("");
    focusAfter.current = "trip-companion";
    setEditor({ type: "share" });
  }

  function closeDialog() {
    if (savingTrip || sharingBusy) return;
    if (editor?.type === "join") {
      const url = new URL(window.location.href);
      url.searchParams.delete("invite");
      window.history.replaceState(window.history.state, "", url);
    }
    setEditor(null);
  }

  async function endSession() {
    setAccountError("");
    try {
      await signOut();
    } catch {
      setAccountError("로그아웃하지 못했어요. 다시 시도해 주세요.");
    }
  }

  async function shareOrJoin(inviteKey?: string) {
    if (sharingBusy) return;
    setSharingBusy(true);
    setFormError("");
    try {
      if (inviteKey) {
        const data = await sync.join(inviteKey);
        openTrip(mergeShared({ id: data.id }, data, user.id));
        const url = new URL(window.location.href);
        url.searchParams.delete("invite");
        window.history.replaceState(window.history.state, "", url);
      } else if (storedTrip) {
        await sync.publish(storedTrip);
      }
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      setFormError(code === "23514" ? "이 여행에는 이미 두 사람이 참여하고 있어요."
        : code === "22023" && inviteKey ? "유효한 초대 링크인지 확인해 주세요."
        : "여행 공유에 연결하지 못했어요. 설정을 확인하거나 다시 시도해 주세요.");
    } finally {
      setSharingBusy(false);
    }
  }

  function inviteUrl(code: string) {
    const url = new URL("/", window.location.origin);
    url.searchParams.set("invite", code);
    return url.toString();
  }

  async function copyInvite(code: string) {
    try {
      await navigator.clipboard.writeText(inviteUrl(code));
      setAnnouncement("초대 링크를 복사했어요.");
      setFormError("링크를 복사했어요. 카톡에 붙여넣어 보내세요.");
    } catch {
      setFormError("아래 링크를 선택해 복사해 주세요.");
    }
  }

  function confirmTripDeletion(target: Trip, trigger: string) {
    setFormError("");
    focusAfter.current = trigger;
    setEditor({ type: "delete-trip", id: target.id });
  }

  async function deleteTrip(target: Trip) {
    setSavingTrip(true);
    setFormError("");
    try {
      await sync.remove(target);
    } catch {
      setFormError("여행 목록을 변경하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.");
      return;
    } finally {
      setSavingTrip(false);
    }
    if (target.coverUpload) void deleteTripCover(target.id).catch(() => {});
    if (target.id === storedTrip?.id) {
      setActiveDay("");
      setActivePlace(null);
      setSwipedRow(null);
    }
    if (removed?.tripId === target.id) setRemoved(null);
    focusAfter.current = "new-trip";
    setEditor(null);
    setAnnouncement(isGuest(target) ? `${target.name} 여행에서 나갔어요.` : `${target.name} 여행을 삭제했어요.`);
    changeView("home");
  }

  function applyMove(id: string, dayId: string, position: number) {
    updateTrip((item) => {
      const moved = movePlace([...item.days, ...(item.archivedDays ?? [])], id, dayId, position);
      return {
        ...item,
        days: moved.slice(0, item.days.length),
        archivedDays: moved.slice(item.days.length).filter((day) => day.places.length > 0),
      };
    });
    focusAfter.current = `move-${id}`;
    setActiveDay(dayId);
    setVisiblePlace(id);
    const dayIndex = days.findIndex((day) => day.id === dayId);
    const name = allPlaces.get(id)?.name;
    setAnnouncement(`${name} · Day ${dayIndex + 1} ${position + 1}번째로 이동했어요.`);
    setEditor(null);
  }

  function moveWithKeyboard(event: KeyboardEvent<HTMLButtonElement>, day: TripDay, id: string, order: number) {
    const offset = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!offset) return;
    event.preventDefault();
    event.stopPropagation();
    const index = order + offset;
    if (index >= 0 && index < day.places.length) {
      applyMove(id, day.id, index);
    } else {
      const adjacent = days[days.indexOf(day) + offset];
      if (adjacent) applyMove(id, adjacent.id, offset < 0 ? adjacent.places.length : 0);
    }
  }

  const reorder = usePlaceReorder(planner, scheduleOverview, (id, target) => {
    const move = positionForDrop(days, id, target);
    if (move) applyMove(id, move.day, move.position);
  }, () => {
    draggingPlace.current = true;
    setSwipedRow(null);
  }, () => { draggingPlace.current = false; });
  const dragged = reorder.preview;
  const displayedDays = useMemo(() => {
    if (!dragged?.place) return days;
    const move = positionForDrop(days, dragged.place, dragged.target);
    return move ? movePlace(days, dragged.place, move.day, move.position) : days;
  }, [days, dragged?.place, dragged?.target]);
  const draggedPlace = dragged && allPlaces.get(dragged.place);
  const draggedNumber = draggedPlace && displayedDays.find((day) => day.places.includes(draggedPlace))
    ?.places.indexOf(draggedPlace);

  async function submitEditor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || editor.type === "search" || editor.type === "share" || editor.type === "join" || savingTrip) return;
    if (editor.type === "delete-trip") {
      if (deletingTrip) await deleteTrip(deletingTrip);
      return;
    }
    const form = new FormData(event.currentTarget);
    const value = (field: string) => String(form.get(field) ?? "").trim();
    if (editor.type === "trip" || editor.type === "edit-trip") {
      const name = value("name");
      const manualCity = value("destination-city");
      const manualCountry = value("destination-country");
      const city = hasMapsKey ? citySelection?.query : manualCity;
      if (!name || !city) {
        setFormError(hasMapsKey ? "여행 이름을 쓰고 목적지 도시를 선택해 주세요." : "여행 이름과 목적지 도시를 입력해 주세요.");
        return;
      }
      const selection = hasMapsKey || (citySelection?.query === manualCity && citySelection.destination?.country === manualCountry)
        ? citySelection : null;
      let destination = (selection?.placeId ? destinations[selection.placeId] : undefined) ?? selection?.destination;
      if (hasMapsKey && selection?.placeId && !destination) {
        setSavingTrip(true);
        try {
          destination = await resolveDestination(selection.placeId);
        } catch {
          setFormError("Google 지도에서 도시 정보를 가져오지 못했어요. 잠시 후 다시 시도해 주세요.");
          return;
        } finally {
          setSavingTrip(false);
        }
      }
      const fields = {
        name,
        country: hasMapsKey ? destination?.country ?? "" : manualCountry,
        city,
        destinationId: selection?.placeId,
        start: value("start"), end: value("end"),
      };
      if (editor.type === "edit-trip" && !storedTrip) return;
      const updated = editor.type === "edit-trip" && storedTrip ? reviseTrip(storedTrip, fields) : createTrip(fields);
      if (!updated) {
        setFormError("종료일을 시작일 당일이나 이후로 정해 주세요.");
        return;
      }
      if (coverFile) {
        setSavingTrip(true);
        try {
          await writeTripCover(updated.id, coverFile);
          updated.coverUpload = true;
          updated.coverRevision = (updated.coverRevision ?? 0) + 1;
        } catch {
          setFormError("이 브라우저에 사진을 저장할 수 없어요. 사진을 다시 선택하거나 선택을 취소해 주세요.");
          return;
        } finally {
          setSavingTrip(false);
        }
      }
      if (editor.type === "trip") {
        openTrip(updated);
        void sync.publish(updated).catch(() => {});
      }
      else {
        updateTrip(() => updated);
        if (!updated.days.some((day) => day.id === activeDay)) setActiveDay(updated.days[0].id);
        setEditor(null);
        setAnnouncement(updated.archivedDays?.length
          ? "여행을 수정했어요. 범위 밖 일정은 따로 보관했어요." : "여행을 수정했어요.");
      }
      return;
    }
    if (editor.type === "memo") {
      const memo = value("memo");
      setDays((current) => current.map((day) => ({
        ...day, places: day.places.map((place) => {
          if (place.id !== editor.id) return place;
          const revised = { ...place, memo, note: "" };
          return { ...revised, category: classifyPlace(revised) };
        }),
      })));
      setEditor(null);
      setAnnouncement(memo ? "장소 메모를 저장했어요." : "장소 메모를 지웠어요.");
      return;
    }
    if (hasMapsKey && !placeAddress && (editor.type === "add" || value("address"))) {
      setFormError("Google Maps 검색 결과에서 주소를 선택해 주세요.");
      return;
    }
    const address = hasMapsKey ? placeAddress?.address : value("address") || undefined;
    if (editor.type === "details") {
      setDays((current) => current.map((day) => ({
        ...day, places: day.places.map((place) => place.id === editor.id
          ? {
            ...place, time: value("time"),
            ...(!place.placeId && (placeAddress || !hasMapsKey)
              ? { address,
                  position: hasMapsKey ? placeAddress?.position : place.address === address ? place.position : undefined,
                  query: address || [place.name, trip?.city, trip?.country].filter(Boolean).join(", ") }
              : {}),
          } : place),
      })));
      setEditor(null);
      return;
    }
    const name = value("place");
    if (!name || !trip) return;
    const place: Place = {
      id: crypto.randomUUID(),
      name,
      time: value("time"),
      note: "",
      memo: value("memo"),
      address,
      position: placeAddress?.position,
      query: address || [name, trip.city, trip.country].filter(Boolean).join(", "),
      custom: true,
    };
    appendPlace(editor.day, { ...place, category: classifyPlace(place) }, true);
  }

  function toggleSaved(id: string) {
    updateTrip((item) => ({
      ...item,
      saved: item.saved.includes(id) ? item.saved.filter((key) => key !== id) : [...item.saved, id],
      savedPlaces: item.savedPlaces?.filter((place) => place.id !== id),
    }));
  }

  function removePlace(day: TripDay, place: Place, index: number) {
    if (!trip) return;
    updateTrip((item) => ({
      ...item,
      days: item.days.map((entry) => entry.id === day.id
        ? { ...entry, places: entry.places.filter((stop) => stop.id !== place.id) } : entry),
      savedPlaces: item.saved.includes(place.id)
        ? [...(item.savedPlaces ?? []).filter((entry) => entry.id !== place.id), place] : item.savedPlaces,
    }));
    if (activePlace === place.id) setActivePlace(null);
    setSwipedRow(null);
    setRemoved({ tripId: trip.id, dayId: day.id, index, place });
    setAnnouncement(`${place.name}을(를) 일정에서 삭제했어요.`);
  }

  function undoRemove() {
    if (!removed) return;
    setWorkspace((current) => ({
      ...current,
      trips: current.trips.map((item) => {
        if (item.id !== removed.tripId) return item;
        const restore = (day: TripDay) => day.id !== removed.dayId || day.places.some(({ id }) => id === removed.place.id)
          ? day : { ...day, places: [...day.places.slice(0, removed.index), removed.place, ...day.places.slice(removed.index)] };
        const missingDay = ![...item.days, ...(item.archivedDays ?? [])].some((day) => day.id === removed.dayId);
        return {
          ...item,
          days: item.days.map(restore),
          archivedDays: missingDay ? [...(item.archivedDays ?? []), {
            id: removed.dayId, label: dateLabel(removed.dayId), title: "기간 밖 일정", places: [removed.place],
          }] : item.archivedDays?.map(restore),
          shared: item.shared ? { ...item.shared, dirty: true } : undefined,
        };
      }),
    }));
    setRemoved(null);
    setAnnouncement("장소를 일정에 다시 넣었어요.");
  }

  function placeLinks(place: Place) {
    return (
      <div className="place-actions">
        <a className="text-action" href={googleMapsUrl(mapQuery(place), false, place.placeId)} target="_blank" rel="noopener noreferrer"
          aria-label={`${place.name} Google Maps에서 열기`}>
          <MapPin size={16} aria-hidden="true" />
          <span>지도</span>
        </a>
      </div>
    );
  }

  function segment(from: Place, to: Place) {
    const locate = (place: Place) => place.position ?? (place.placeId ? locations[place.placeId] ?? undefined : undefined);
    const distance = straightDistance(locate(from), locate(to));
    const directions = googleDirectionsUrl(from, to, mode === "WALKING" ? "walking" : "driving");
    const distanceText = distance === null ? null : formatDistance(distance);
    return (
      <div className="schedule-segment">
        <a href={directions} target="_blank" rel="noopener noreferrer" className="text-action segment-distance"
          aria-label={`${from.name}에서 ${to.name}까지 ${distanceText ? `직선 ${distanceText}` : "거리 확인"} · Google Maps 길찾기`}>
          <strong className="segment-value">{distanceText ?? "–"}</strong>
          {!distanceText && <span className="segment-kind">거리 확인</span>}
        </a>
      </div>
    );
  }

  return (
    <>
      <header className="site-header">
        <div className="shell header-inner">
          <button className="brand" onClick={() => changeView("home")}>Tripin</button>
          <nav className="main-nav desktop-nav" aria-label="여행 메뉴">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button key={id} aria-current={view === id ? "page" : undefined} disabled={!storedTrip && id !== "home" && id !== "more"} onClick={() => changeView(id)}>
                <Icon size={18} aria-hidden="true" />{label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="shell">
        {trip && view !== "home" && view !== "more" && <header className="trip-head">
          <div>
            <h2 style={{paddingBottom: 4}}>{trip.name}</h2>
            <p>{tripDates(trip)} <span aria-hidden="true">·</span> {[trip.city, trip.country].filter(Boolean).join(", ")}</p>
          </div>
          <div className="trip-head-actions">
            <button id="edit-trip" type="button" className="text-action" onClick={() => openTripForm(true, "edit-trip")}>
              <Pencil size={15} aria-hidden="true" /> 여행 수정
            </button>
            <button id="trip-companion" type="button" className="text-action" onClick={openShare}>
              <Users size={16} aria-hidden="true" /> {trip.shared && trip.shared.members.length > 1 ? `일행 ${trip.shared.members.length}명` : "일행 초대"}
            </button>
          </div>
        </header>}

        {view === "home" ? (
          <div className="home-stage">
            <section className="trips-home" aria-labelledby="trip-list-title">
              <div className="trips-home-header">
                <h1 id="trip-list-title">여행 일정</h1>
                <button id="new-trip" className="text-action new-trip-action" disabled={!ready} onClick={() => openTripForm()}>
                  <Plus size={17} aria-hidden="true" /> 새 여행
                </button>
              </div>
              {workspace.trips.length === 0 && !sync.problem && <p className="muted trip-empty">
                {sync.loading ? "여행을 불러오는 중이에요." : "아직 여행이 없어요. 새 여행을 만들어 일정을 시작하세요."}
              </p>}
              <ul className="trip-list">
                {workspace.trips.toSorted((a, b) => Number(b.id === workspace.recentId) - Number(a.id === workspace.recentId)).map((item) => (
                  <li className="trip-list-item" key={item.id}>
                    <SwipeReveal open={swipedRow === `trip-${item.id}`} onOpenChange={(open) => setSwipedRow(open ? `trip-${item.id}` : null)}
                      deleteLabel={`${item.name} 여행 삭제`} onDelete={() => confirmTripDeletion(item, `open-trip-${item.id}`)}>
                      <button id={`open-trip-${item.id}`} className="trip-card" aria-keyshortcuts="Delete ArrowLeft" onClick={() => openTrip(item)}>
                        <span className="trip-cover">
                          <TripCover trip={item} accountId={user.id} />
                        </span>
                        <span className="trip-card-copy">
                          <strong>{item.name}</strong>
                          <span>{[item.destinationId ? destinations[item.destinationId]?.city || item.city : item.city,
                            item.destinationId ? destinations[item.destinationId]?.country : item.country].filter(Boolean).join(", ")}</span>
                          <small>{tripDates(item)}</small>
                        </span>
                        {today && <span className="trip-status">{tripStatus(item, today)}</span>}
                      </button>
                    </SwipeReveal>
                  </li>
                ))}
              </ul>
            </section>
            <Image className="home-sticker" src="/home-sticker.png" alt="" width={640} height={554} unoptimized />
          </div>
        ) : view === "more" ? (
          <section className="saved-view account-view" aria-labelledby="account-title">
            <h1 id="account-title">내 계정</h1>
            <dl className="trip-settings">
              <div><dt>이름</dt><dd>{user.user_metadata.full_name || user.user_metadata.name || "여행 멤버"}</dd></div>
              <div><dt>이메일</dt><dd>{user.email}</dd></div>
            </dl>
            <button className="text-action trip-settings-action" type="button" onClick={() => void endSession()}>로그아웃</button>
            {accountError && <p className="muted" role="alert">{accountError}</p>}
          </section>
        ) : view === "saved" ? (
          <section className="saved-view" aria-labelledby="saved-title">
            <h2 id="saved-title">저장한 장소</h2>
            {bookmarked.length ? bookmarked.map((place) => (
              <article className="saved-row" key={place.id}>
                <div><strong>{place.name}</strong><p>{placeCategoryLabel(place)}</p>{(place.memo ?? place.note) && <p>{place.memo ?? place.note}</p>}</div>
                {placeLinks(place)}
                <button className="icon-button" aria-label={`${place.name} 저장 해제`} onClick={() => toggleSaved(place.id)}>
                  <Bookmark size={18} fill="currentColor" aria-hidden="true" />
                </button>
              </article>
            )) : <p className="muted">일정에서 장소를 선택하고 저장하면 여기에 모여요.</p>}
          </section>
        ) : trip && currentDay && (
          <div className={`planner${compactSchedule ? " planner-compact" : ""}`} ref={planner}
            onPointerMove={reorder.move} onPointerUp={(event) => reorder.finish(event)}
            onPointerCancel={(event) => reorder.finish(event, true)} onLostPointerCapture={(event) => reorder.finish(event, true)}>
            <div className="schedule-overview" ref={scheduleOverview}>
              <div className="day-tabs" ref={tabs} role="group" aria-label="여행 날짜로 이동">
                {days.map((day, i) => (
                  <button key={day.id} aria-current={day.id === activeDay ? "date" : undefined} onClick={() => jumpToDay(day.id)}>
                    <strong>Day {i + 1}</strong><small>{day.label}</small>
                  </button>
                ))}
              </div>
              <aside className="map-panel" aria-label="여행 지도">
                <div className="map-header">
                  <h2>일정 지도</h2>
                  {hasMapsKey && <button className="text-action" type="button" aria-haspopup="dialog" onClick={() => setExpandedDay(currentDay.id)}>
                    지도 크게 보기
                  </button>}
                </div>
                {mapIsExpanded && <div className="map-surface" aria-hidden="true" />}
                <dialog ref={expandedMap} className={mapIsExpanded ? "expanded-map" : "inline-map"}
                  role={mapIsExpanded ? undefined : "presentation"} aria-label={mapIsExpanded ? "전체화면 일정 지도" : undefined}
                  onCancel={(event) => { event.preventDefault(); closeExpandedMap(); }}>
                  {mapIsExpanded && (
                    <div className="expanded-map-bar">
                      <div className="day-tabs" ref={expandedTabs} role="group" aria-label="지도 날짜 선택">
                        {days.map((day, i) => (
                          <button type="button" key={day.id} aria-current={day.id === mapDay?.id ? "date" : undefined}
                            onClick={() => { setExpandedDay(day.id); setActivePlace(null); }}>
                            <strong>Day {i + 1}</strong>
                          </button>
                        ))}
                      </div>
                      <button className="icon-button" type="button" aria-label="지도 닫기" autoFocus onClick={closeExpandedMap}>
                        <X size={21} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  <TripMap places={mappedPlaces} selected={mapIsExpanded ? activePlace : visiblePlace}
                    focusPlace={mapIsExpanded ? null : mapFocus} onSelect={mapIsExpanded ? setActivePlace : selectPin}
                    city={trip.city} country={trip.country} center={mapCenter} expanded={mapIsExpanded}
                    travelMode={mode === "WALKING" ? "walking" : "driving"} />
                </dialog>
                <div className="map-caption">
                  <span className="map-caption-label"><span className="route-key" /> 방문 순서</span>
                  <label><span className="sr-only">이동 수단</span>
                    <select value={mode} onChange={(event) => setMode(event.target.value as Mode)}>
                      <option value="WALKING">도보</option><option value="DRIVING">자동차</option>
                    </select>
                  </label>
                </div>
              </aside>
            </div>
            <div className="days">
                {placesQuotaReached && days.some((day) => day.places.some(({ placeId, position }) => placeId && !position && !locations[placeId])) && (
                  <p className="storage-notice" role="status">Google 지도 조회 한도에 도달해 일부 장소 위치를 표시할 수 없어요.</p>
                )}
                {displayedDays.map((day, i) => (
                    <section className="day-section" key={day.id} id={day.id} data-order-day={day.id} aria-labelledby={`heading-${day.id}`}>
                    <header className="day-heading">
                      <h2 id={`heading-${day.id}`}>Day {i + 1} <span aria-hidden="true">·</span> {day.label}</h2>
                      <button id={`add-${day.id}`} className="text-action" onClick={() => {
                        focusAfter.current = `add-${day.id}`;
                        setEditor({ type: "search", day: day.id });
                      }}>
                        <Plus size={16} aria-hidden="true" /> 장소 추가
                      </button>
                    </header>
                    <div className="day-rows">
                      {day.places.length === 0 && <p className="empty-day muted">아직 일정에 추가한 장소가 없어요.</p>}
                      {day.places.map((place, order) => (
                        <div key={place.id} data-order-place={place.id}
                          className={`place-item ${activePlace === place.id ? "place-active" : ""} ${dragged?.place === place.id ? "drag-source" : ""}`}>
                          <SwipeReveal open={swipedRow === `place-${place.id}`}
                            onOpenChange={(open) => setSwipedRow(open ? `place-${place.id}` : null)}
                            deleteLabel={`${place.name} 일정에서 삭제`} onDelete={() => removePlace(day, place, order)}>
                            <div className="place-row">
                              <button id={`place-${place.id}`} className="place-button" aria-keyshortcuts="Delete ArrowLeft" aria-pressed={activePlace === place.id}
                                onClick={() => {
                                  setActivePlace(activePlace === place.id ? null : place.id);
                                  setVisiblePlace(place.id);
                                  setMapFocus(place.id);
                                  setActiveDay(day.id);
                                }}>
                                <span className="place-marker"><span className="place-number">{order + 1}</span>
                                  {place.time && <time className="place-time">{place.time}</time>}</span>
                                <span className="place-copy"><strong>{place.name}</strong>
                                  <small>{placeCategoryLabel(place)}</small></span>
                              </button>
                              {placeLinks(place)}
                              <button id={`move-${place.id}`} className="icon-button drag-button" type="button"
                                aria-label={`${place.name} 날짜 및 순서 변경`} aria-keyshortcuts="ArrowUp ArrowDown"
                                onPointerDown={(event) => reorder.start(event, place.id)}
                                onKeyDown={(event) => moveWithKeyboard(event, day, place.id, order)}>
                                <GripVertical size={19} aria-hidden="true" />
                              </button>
                            </div>
                          </SwipeReveal>
                          {(place.memo ?? place.note) && <p className="place-memo">{place.memo ?? place.note}</p>}
                          {activePlace === place.id && (
                            <div className="place-details">
                              <button id={`memo-${place.id}`} className="text-action" onClick={() => {
                                focusAfter.current = `memo-${place.id}`;
                                setEditor({ type: "memo", id: place.id });
                              }}>
                                {place.memo ? "메모 수정" : "메모 추가"}
                              </button>
                              <button id={`details-${place.id}`} className="text-action" onClick={() => {
                                setFormError("");
                                setPlaceAddress(place.address && place.position ? { address: place.address, position: place.position } : null);
                                focusAfter.current = `details-${place.id}`;
                                setEditor({ type: "details", id: place.id });
                              }}>{place.placeId ? "시간 설정" : "시간·위치 수정"}</button>
                              <a className="text-action" href={googleMapsUrl(mapQuery(place), true, place.placeId)} target="_blank" rel="noopener noreferrer">
                                길찾기 <ArrowUpRight size={14} aria-hidden="true" />
                              </a>
                              <button className="text-action" onClick={() => toggleSaved(place.id)} aria-pressed={saved.includes(place.id)}>
                                <Bookmark size={15} fill={saved.includes(place.id) ? "currentColor" : "none"} aria-hidden="true" />
                                {saved.includes(place.id) ? "저장됨" : "장소 저장"}
                              </button>
                              <button className="text-action text-danger" onClick={() => removePlace(day, place, order)}>일정에서 삭제</button>
                            </div>
                          )}
                          {order < day.places.length - 1 && segment(place, day.places[order + 1])}
                        </div>
                      ))}
                    </div>
                    <div className="drop-end" />
                  </section>
                ))}
                {archivedDays.length > 0 && (
                  <section className="saved-view archived-days" aria-labelledby="archived-title">
                    <h2 id="archived-title">기간 밖 일정</h2>
                    {archivedDays.map((day) => (
                      <div key={day.id}>
                        <h3>{dateLabel(day.id, true)}</h3>
                        {day.places.map((place) => (
                          <div key={place.id} className="archive-row">
                            <span>{place.name}</span>
                            <button id={`move-${place.id}`} type="button" className="text-action"
                              onClick={() => applyMove(place.id, currentDay.id, currentDay.places.length)}>일정으로 이동</button>
                          </div>
                        ))}
                      </div>
                    ))}
                  </section>
                )}
            </div>
          </div>
        )}

        {storageError && <p className="storage-notice" role="status">브라우저 저장소를 사용할 수 없어 변경 사항을 이 화면에서만 유지해요.</p>}
        {sync.coverProblem && <p className="storage-notice" role="status">대표 사진을 서버에 저장하지 못했어요. 이 기기에 보관하고 다시 시도해요.</p>}
        {sync.problem && <p className="storage-notice" role="status">
          {sync.problem === "setup" ? "여행을 다른 기기에서 보려면 Supabase의 계정 여행 마이그레이션을 적용해 주세요."
            : "여행 동기화에 연결하지 못했어요. 연결이 돌아오면 다시 시도해요."}
        </p>}
        {view === "schedule" && storedTrip && tripConflict && (
          <div className="undo-toast" role="status">
            <span>다른 기기에서 여행을 먼저 수정했어요. 최신 일정을 불러오면 이 기기의 미동기화 변경이 대체돼요.</span>
            <button type="button" className="text-action" disabled={sync.refreshing} onClick={() => void sync.reload(storedTrip)}>
              최신 일정 불러오기
            </button>
          </div>
        )}
        <p className="sr-only" role="status">{announcement}</p>
        {removed && (
          <div className="undo-toast">
            <span>{removed.place.name} 일정 삭제</span>
            <button type="button" className="text-action" onClick={undoRemove}>되돌리기</button>
            <button type="button" className="icon-button" onClick={() => setRemoved(null)} aria-label="알림 닫기"><X size={16} aria-hidden="true" /></button>
          </div>
        )}
      </main>

      {dragged && draggedPlace && (
        <div className="drag-preview" aria-hidden="true" style={{ left: dragged.left, top: dragged.y - dragged.offsetY, width: dragged.width }}>
          <span className="place-marker"><span className="place-number">{(draggedNumber ?? 0) + 1}</span>
            {draggedPlace.time && <time className="place-time">{draggedPlace.time}</time>}</span>
          <span className="place-copy"><strong>{draggedPlace.name}</strong>
            <small>{placeCategoryLabel(draggedPlace)}</small>
          </span>
          <GripVertical size={19} />
        </div>
      )}

      <nav className={`main-nav mobile-nav${view === "schedule" && hideMobileMenu ? " mobile-nav-stowed" : ""}`} aria-label="여행 메뉴">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button key={id} aria-current={view === id ? "page" : undefined} disabled={!storedTrip && id !== "home" && id !== "more"} onClick={() => changeView(id)}>
            <Icon size={19} aria-hidden="true" />{label}
          </button>
        ))}
      </nav>

      <dialog className={`schedule-dialog ${editor?.type === "search" ? "search-dialog" : ""}`} aria-labelledby="dialog-title" ref={dialog} onCancel={(event) => { event.preventDefault(); closeDialog(); }}>
        {editor?.type === "search" && trip ? (
          <PlaceSearch trip={trip} savedPlaces={bookmarked} onClose={() => setEditor(null)} onRemember={rememberSearch} onForget={forgetSearch} onManual={(name) => {
            setFormError("");
            setPlaceAddress(null);
            setEditor({ type: "add", day: editor.day, name });
          }} onAdd={(place) => {
            if (place.placeId && !place.position) requestedPlaces.current.add(place.placeId);
            appendPlace(editor.day, place);
          }} onAddSaved={(place) => {
            const { name, category, searchCategory, placeId, custom, address, query, position } = place;
            appendPlace(editor.day, {
              id: crypto.randomUUID(), name, category, searchCategory, placeId, custom, address, query, position,
              time: "", note: "",
            });
          }} />
        ) : editor?.type === "share" || editor?.type === "join" ? (
          <>
            <div className="dialog-head">
              <h2 id="dialog-title">{editorTitles[editor.type]}</h2>
              <button type="button" className="icon-button" disabled={sharingBusy} onClick={closeDialog} aria-label="닫기"><X size={20} aria-hidden="true" /></button>
            </div>
            <div className="dialog-fields">
              {editor.type === "join" ? (
                  <button type="button" className="text-action" disabled={sharingBusy} onClick={() => void shareOrJoin(editor.code)}>이 계정으로 여행 참여</button>
                ) : !storedTrip?.shared ? (
                  <button type="button" className="text-action" disabled={sharingBusy} onClick={() => void shareOrJoin()}>초대 링크 만들기</button>
                ) : (
                  <>
                    <ul className="member-list" aria-label="여행 참여자">
                      {storedTrip.shared.members.map((member) => (
                        <li key={member.role}>{member.name}{member.me && " (나)"} <small>{member.role === "owner" ? "만든 사람" : "일행"}</small></li>
                      ))}
                    </ul>
                    {storedTrip.shared.invite && storedTrip.shared.members.length < 2 && (
                      <>
                        <label>초대 주소<input readOnly value={inviteUrl(storedTrip.shared.invite)} onFocus={(event) => event.target.select()} /></label>
                        <button type="button" className="text-action" onClick={() => void copyInvite(storedTrip.shared!.invite!)}>초대 링크 복사</button>
                        {["localhost", "127.0.0.1"].includes(window.location.hostname) && <p className="muted">다른 기기에서 열려면 공개 주소로 배포해야 해요.</p>}
                      </>
                    )}
                  </>
                )}
              {formError && <p className="muted" role="status">{formError}</p>}
            </div>
          </>
        ) : editor && editor.type !== "search" && (
          <form onSubmit={submitEditor}>
            <div className="dialog-head">
              <h2 id="dialog-title">{editor.type === "delete-trip" && isGuest(deletingTrip) ? "여행 나가기" : editorTitles[editor.type]}</h2>
              <button type="button" className="icon-button" disabled={savingTrip} onClick={() => setEditor(null)} aria-label="닫기"><X size={20} aria-hidden="true" /></button>
            </div>
            {editor.type === "delete-trip" ? (
              <div className="dialog-fields">
                <strong>{deletingTrip?.name}</strong>
                <p className="muted">{isGuest(deletingTrip) ? "내 계정의 여행 목록에서 사라져요. 여행을 만든 사람은 계속 볼 수 있어요."
                  : "모든 기기와 참여자의 여행 목록에서 삭제돼요."}</p>
                {formError && <p className="muted" role="alert">{formError}</p>}
              </div>
            ) : editor.type === "trip" || editor.type === "edit-trip" ? (
              <div className="dialog-fields">
                <CoverField key={editor.type} trip={editor.type === "edit-trip" ? storedTrip : undefined} accountId={user.id} file={coverFile} onFile={setCoverFile} />
                <label>여행 이름<input name="name" required maxLength={80} placeholder="예: 도쿄 주말 여행" defaultValue={editor.type === "edit-trip" ? trip?.name : undefined} autoFocus /></label>
                <TripDestination key={editor.type}
                  initialCity={editor.type === "edit-trip" ? trip?.city : ""}
                  initialCountry={editor.type === "edit-trip" ? trip?.country : ""}
                  selection={citySelection?.placeId
                    ? { ...citySelection, destination: destinations[citySelection.placeId] ?? citySelection.destination }
                    : citySelection}
                  onSelect={setCitySelection} />
                <div className="field-pair">
                  <DateTimeField key={`${editor.type}-start`} label="시작일" type="date" name="start" required
                    initialValue={editor.type === "edit-trip" ? trip?.start : undefined} />
                  <DateTimeField key={`${editor.type}-end`} label="종료일" type="date" name="end" required
                    initialValue={editor.type === "edit-trip" ? trip?.end : undefined} />
                </div>
                {formError && <p className="muted" role="alert">{formError}</p>}
              </div>
            ) : editor.type === "memo" ? (
              <div className="dialog-fields">
                <p>{editingPlace?.name}</p>
                <div className="dialog-field">
                  <label htmlFor="place-memo-text">메모</label>
                  <textarea id="place-memo-text" name="memo" rows={3} maxLength={500} defaultValue={editingPlace?.memo ?? editingPlace?.note ?? ""} autoFocus />
                </div>
              </div>
            ) : editor.type === "add" ? (
              <div className="dialog-fields">
                <label>장소 이름<input name="place" required maxLength={80} defaultValue={editor.name} autoFocus /></label>
                <PlaceAddressField center={trip?.center} selected={placeAddress} onSelect={setPlaceAddress} />
                <DateTimeField key="new-place-time" label="시작 시간 (선택)" type="time" name="time" />
                <label>메모<textarea name="memo" rows={3} maxLength={500} /></label>
                {formError && <p className="muted" role="alert">{formError}</p>}
                <button type="button" className="text-action" onClick={() => setEditor({ type: "search", day: editor.day })}>장소 검색으로 돌아가기</button>
              </div>
            ) : editor.type === "details" ? (
              <div className="dialog-fields">
                <p>{editingPlace?.name}</p>
                <DateTimeField key={editor.id} label="시작 시간 (선택)" type="time" name="time" initialValue={editingPlace?.time} />
                {editingPlace && !editingPlace.placeId && <PlaceAddressField key={editingPlace.id}
                  center={trip?.center} initialAddress={editingPlace.address} selected={placeAddress} onSelect={setPlaceAddress} />}
                {formError && <p className="muted" role="alert">{formError}</p>}
              </div>
            ) : null}
            <div className="dialog-actions">
              {editor.type === "edit-trip" && storedTrip && (
                <button type="button" className="text-action text-danger trip-dialog-delete" disabled={savingTrip}
                  onClick={() => confirmTripDeletion(storedTrip, "edit-trip")}>{isGuest(storedTrip) ? "여행 나가기" : "여행 삭제"}</button>
              )}
              <button className="text-action" type="button" disabled={savingTrip} autoFocus={editor.type === "delete-trip"} onClick={() => setEditor(null)}>취소</button>
              <button className={`text-action ${editor.type === "delete-trip" ? "text-danger" : ""}`} type="submit" disabled={savingTrip}>
                {savingTrip ? "저장 중…" : { add: "일정에 추가", memo: "저장", details: "저장", trip: "여행 만들기", "edit-trip": "저장", "delete-trip": isGuest(deletingTrip) ? "여행 나가기" : "여행 삭제" }[editor.type]}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
