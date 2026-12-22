"use client";

import { ArrowUpRight, Clock3, MapPin, Plus, Search, X } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { hasMapsKey } from "./google-maps";
import { classifyPlace, classifyPlaceSearch, placeCategoryLabel } from "./place-category";
import { usePlaceSuggestions } from "./place-suggestions";
import { googleMapsUrl, type Coordinates, type Place, type Trip } from "./trip";
import { TripMap } from "./trip-map";

type PlaceDetails = { name: string; position?: Coordinates };

type Candidate = {
  id: string;
  name: string;
  description?: string;
  prediction?: google.maps.places.PlacePrediction;
  stored?: Place;
};

const ignorePin = () => {};

export function PlaceSearch({ trip, savedPlaces, onClose, onRemember, onForget, onManual, onAdd, onAddSaved }: {
  trip: Trip;
  savedPlaces: Place[];
  onClose: () => void;
  onRemember: (query: string) => void;
  onForget: (query: string) => void;
  onManual: (query: string) => void;
  onAdd: (place: Place) => void;
  onAddSaved: (place: Place) => void;
}) {
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<{ candidate: Candidate; details?: PlaceDetails; pending: boolean }>();
  const pickRequest = useRef(0);
  const term = query.trim();
  const enough = term.length >= 2;
  const searchText = term.toLocaleLowerCase();
  const savedMatches = savedPlaces.filter((place) =>
    [place.name, place.address].some((field) => field?.toLocaleLowerCase().includes(searchText)));
  const { matches, clear, finish } = usePlaceSuggestions(term, trip.center, !selection);
  const loading = enough && hasMapsKey && !matches && !selection;
  const localMatches: Candidate[] = enough && (!hasMapsKey || matches?.failed) ? Array.from(new Map(
    trip.days.flatMap((day) => day.places)
      .filter((place) => !place.placeId && `${place.name} ${place.query}`.toLocaleLowerCase().includes(term.toLocaleLowerCase()))
      .map((place) => [place.query, place])
  ).values()).map((stored) => ({
    id: stored.id, name: stored.name, stored,
  } satisfies Candidate)) : [];
  const results: Candidate[] = matches && !matches.failed ? matches.predictions.map((prediction) => ({
    id: prediction.placeId,
    name: prediction.mainText?.toString() ?? prediction.text.toString(),
    description: prediction.secondaryText?.toString(),
    prediction,
  })) : localMatches;

  function changeQuery(value: string) {
    setQuery(value);
    setSelection(undefined);
    pickRequest.current += 1;
    if (!value.trim()) clear();
  }

  async function choose(candidate: Candidate) {
    onRemember(term);
    const request = ++pickRequest.current;
    if (!candidate.prediction) {
      setSelection({ candidate, details: { name: candidate.name, position: candidate.stored?.position }, pending: false });
      return;
    }
    const place = candidate.prediction.toPlace();
    finish();
    setSelection({ candidate, pending: true });
    try {
      await place.fetchFields({ fields: ["displayName", "location"] });
      if (request === pickRequest.current) {
        setSelection({ candidate, details: { name: place.displayName || candidate.name, position: place.location?.toJSON() }, pending: false });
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
    const place: Place = {
      id: crypto.randomUUID(),
      name,
      time: "",
      note: "",
      query: candidate.stored?.query ?? [name, trip.city, trip.country].filter(Boolean).join(", "),
      placeId: candidate.prediction ? candidate.id : undefined,
      searchCategory: candidate.prediction ? classifyPlaceSearch(term) : candidate.stored?.searchCategory,
      custom: candidate.stored?.custom,
      address: candidate.stored?.address,
      position: details?.position,
    };
    onAdd({ ...place, category: classifyPlace(place) });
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
              {selection.candidate.description && <p className="muted">{selection.candidate.description}</p>}</div>
            <button type="button" className="text-action" onClick={() => { clear(); setSelection(undefined); pickRequest.current += 1; }}>검색 결과</button>
          </div>
          {selection.pending && <p className="muted" role="status">지도 위치를 불러오는 중이에요.</p>}
          {selection.candidate.prediction && selection.details?.position && (
            <TripMap city={trip.city} country={trip.country} center={selection.details.position} travelMode="walking"
              places={[{
                id: selection.candidate.id, name: selection.details.name, time: "", note: "",
                query: selection.details.name, placeId: selection.candidate.id, position: selection.details.position,
              }]}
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
          {savedMatches.length > 0 && (
            <>
              <h3 id="saved-place-options">저장한 장소</h3>
              <ul className="saved-place-options" aria-labelledby="saved-place-options">
                {savedMatches.map((place) => (
                  <li key={place.id}>
                    <button type="button" className="search-result saved-place-option"
                      onClick={() => onAddSaved(place)} aria-label={`${place.name} 일정에 추가`}>
                      <MapPin size={17} aria-hidden="true" />
                      <span><strong>{place.name}</strong><small>{placeCategoryLabel(place)}</small></span>
                      <Plus size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {!term && !!trip.searches?.length && (
            <>
              <h3>최근 검색</h3>
              <ul className="recent-searches" aria-label="최근 검색">
                {trip.searches.map((item) => (
                  <li className="recent-search-chip" key={item}>
                    <button type="button" className="recent-search-term" title={item}
                      onClick={() => { changeQuery(item); onRemember(item); }}>
                      <Clock3 size={14} aria-hidden="true" /><span>{item}</span>
                    </button>
                    <button type="button" className="icon-button recent-search-remove" aria-label={`${item} 검색 기록 삭제`}
                      onClick={() => {
                        onForget(item);
                        document.getElementById("place-search-query")?.focus();
                      }}><X size={14} aria-hidden="true" /></button>
                  </li>
                ))}
              </ul>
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
                          <span><strong>{candidate.name}</strong>{candidate.stored
                            ? <small>{placeCategoryLabel(candidate.stored)}</small>
                            : candidate.description && <small>{candidate.description}</small>}</span>
                    </button></li>
                  ))}</ul>
                </>
              )}
              {matches?.failed ? <p className="muted" role="status">Google Maps 검색에 연결하지 못했어요.</p>
                : !hasMapsKey ? <p className="muted">Google Maps 연결 전에는 이 여행에 있는 장소만 검색할 수 있어요.</p>
                : results.length === 0 ? <p className="muted" role="status">일치하는 장소가 없어요.</p> : null}
              {matches?.predictions.length ? <p className="search-attribution">Google Maps</p> : null}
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
