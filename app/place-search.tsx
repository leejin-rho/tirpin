"use client";

import { ArrowUpRight, Clock3, MapPin, Plus, Search, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { hasMapsKey, loadGoogleLibrary } from "./google-maps";
import { googleMapsUrl, type Coordinates, type Place, type Trip } from "./trip";
import { TripMap } from "./trip-map";

export type ResolvedPlace = { name: string; position?: Coordinates; category?: string };

type Candidate = {
  id: string;
  name: string;
  description?: string;
  prediction?: google.maps.places.PlacePrediction;
  stored?: Place;
};

const ignorePin = () => {};

export function PlaceSearch({ trip, onClose, onRemember, onManual, onAdd }: {
  trip: Trip;
  onClose: () => void;
  onRemember: (query: string) => void;
  onManual: (query: string) => void;
  onAdd: (place: Place, resolved?: ResolvedPlace) => void;
}) {
  const [query, setQuery] = useState("");
  const [lookup, setLookup] = useState<{ term: string; results: Candidate[]; failed: boolean }>();
  const [selection, setSelection] = useState<{ candidate: Candidate; details?: ResolvedPlace; pending: boolean }>();
  const token = useRef<google.maps.places.AutocompleteSessionToken>(null);
  const pickRequest = useRef(0);
  const term = query.trim();
  const enough = term.length >= 2;
  const matches = lookup?.term === term ? lookup : undefined;
  const loading = enough && hasMapsKey && !matches && !selection;
  const localMatches: Candidate[] = enough && (!hasMapsKey || matches?.failed) ? Array.from(new Map(
    trip.days.flatMap((day) => day.places)
      .filter((place) => !place.placeId && `${place.name} ${place.query}`.toLocaleLowerCase().includes(term.toLocaleLowerCase()))
      .map((place) => [place.query, place])
  ).values()).map((stored) => ({
    id: stored.id, name: stored.name, description: stored.custom ? "내 장소" : undefined, stored,
  } satisfies Candidate)) : [];
  const results = matches && !matches.failed ? matches.results : localMatches;

  useEffect(() => {
    if (!enough || !hasMapsKey || selection) return;
    let current = true;
    const timer = window.setTimeout(async () => {
      try {
        const places = await loadGoogleLibrary("places");
        if (!places || !current) return;
        token.current ??= new places.AutocompleteSessionToken();
        const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: term,
          sessionToken: token.current,
          locationBias: trip.center ? { center: trip.center, radius: 30_000 } : undefined,
        });
        if (!current) return;
        const results = suggestions.flatMap(({ placePrediction }): Candidate[] => placePrediction ? [{
          id: placePrediction.placeId,
          name: placePrediction.mainText?.toString() ?? placePrediction.text.toString(),
          description: placePrediction.secondaryText?.toString(),
          prediction: placePrediction,
        }] : []);
        setLookup({ term, results, failed: false });
      } catch {
        if (current) setLookup({ term, results: [], failed: true });
      }
    }, 330);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [term, enough, selection, trip.center]);

  function changeQuery(value: string) {
    setQuery(value);
    setSelection(undefined);
    pickRequest.current += 1;
    if (!value.trim()) token.current = null;
  }

  async function choose(candidate: Candidate) {
    onRemember(term);
    const request = ++pickRequest.current;
    if (!candidate.prediction) {
      setSelection({ candidate, details: { name: candidate.name, position: candidate.stored?.position }, pending: false });
      return;
    }
    const place = candidate.prediction.toPlace();
    token.current = null;
    setSelection({ candidate, pending: true });
    try {
      await place.fetchFields({ fields: ["displayName", "location", "primaryTypeDisplayName"] });
      if (request === pickRequest.current) {
        setSelection({ candidate, details: { name: place.displayName || candidate.name, position: place.location?.toJSON(), category: place.primaryTypeDisplayName ?? undefined }, pending: false });
      }
    } catch {
      if (request === pickRequest.current) setSelection({ candidate, pending: false });
    }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selection || selection.pending) return;
    const { candidate, details } = selection;
    const name = details?.name ?? candidate.name;
    onAdd({
      id: crypto.randomUUID(),
      name,
      time: "",
      note: "",
      query: candidate.stored?.query ?? [name, trip.city, trip.country].filter(Boolean).join(", "),
      placeId: candidate.prediction ? candidate.id : undefined,
      custom: candidate.stored?.custom,
      position: details?.position,
    }, candidate.prediction ? details : undefined);
  }

  return (
    <>
      <div className="dialog-head">
        <h2 id="dialog-title">장소 검색</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="닫기"><X size={20} aria-hidden="true" /></button>
      </div>
      <form className="place-search-form" onSubmit={(event) => {
        event.preventDefault();
        if (enough && !selection) onRemember(term);
      }}>
        <label htmlFor="place-search-query">장소 이름 또는 주소</label>
        <div className="place-search-input">
          <Search size={18} aria-hidden="true" />
          <input id="place-search-query" type="search" placeholder="예: 오페라 하우스, 주소"
            autoFocus value={query} maxLength={160}
            onChange={(event) => changeQuery(event.target.value)} />
          <button type="submit" className="text-action">검색</button>
        </div>
      </form>

      {selection ? (
        <form className="search-selection" onSubmit={add}>
          <div className="search-selection-heading">
            <div><strong>{selection.details?.name ?? selection.candidate.name}</strong>
              {selection.details?.category && <p className="muted">{selection.details.category}</p>}
              {selection.candidate.description && <p className="muted">{selection.candidate.description}</p>}</div>
            <button type="button" className="text-action" onClick={() => { setLookup(undefined); setSelection(undefined); pickRequest.current += 1; }}>검색 결과</button>
          </div>
          {selection.pending && <p className="muted" role="status">지도 위치를 불러오는 중이에요.</p>}
          {selection.candidate.prediction && selection.details?.position && (
            <TripMap city={trip.city} country={trip.country} center={selection.details.position}
              places={[{ id: selection.candidate.id, name: selection.details.name, time: "", note: "", query: selection.details.name, position: selection.details.position }]}
              selected={selection.candidate.id} onSelect={ignorePin} />
          )}
          {selection.candidate.prediction && (
            <a className="text-action search-map-link" target="_blank" rel="noopener noreferrer" href={googleMapsUrl(selection.details?.name ?? selection.candidate.name, false, selection.candidate.id)}>
              Google Maps에서 열기 <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          )}
          <button className="text-action primary-action" type="submit" disabled={selection.pending}>일정에 추가</button>
        </form>
      ) : (
        <div className="search-results">
          {!term && !!trip.searches?.length && (
            <>
              <h3>최근 검색</h3>
              <ul>{trip.searches.map((item) => (
                <li key={item}><button type="button" className="search-result" onClick={() => { changeQuery(item); onRemember(item); }}>
                  <Clock3 size={16} aria-hidden="true" /><span>{item}</span>
                </button></li>
              ))}</ul>
            </>
          )}
          {loading && <p className="muted" role="status">장소를 검색하고 있어요.</p>}
          {enough && !loading && (
            <>
              {results.length > 0 && (
                <>
                  <h3>{results[0].prediction ? "검색 결과" : "이 여행의 장소"}</h3>
                  <ul>{results.map((candidate) => (
                    <li key={candidate.id}><button type="button" className="search-result" onClick={() => void choose(candidate)}>
                      <MapPin size={17} aria-hidden="true" />
                      <span><strong>{candidate.name}</strong>{candidate.description && <small>{candidate.description}</small>}</span>
                    </button></li>
                  ))}</ul>
                </>
              )}
              {matches?.failed ? <p className="muted" role="status">Google Maps 검색에 연결하지 못했어요.</p>
                : !hasMapsKey ? <p className="muted">Google Maps 연결 전에는 이 여행에 있는 장소만 검색할 수 있어요.</p>
                : results.length === 0 ? <p className="muted" role="status">일치하는 장소가 없어요.</p> : null}
              {matches?.results.length ? <p className="search-attribution">Google Maps</p> : null}
            </>
          )}
          <button type="button" className="text-action manual-place" onClick={() => { onRemember(term); onManual(term); }}>
            <Plus size={17} aria-hidden="true" /> 내 장소 추가
          </button>
        </div>
      )}
    </>
  );
}
