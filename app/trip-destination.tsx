"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { hasMapsKey, loadGoogleLibrary } from "./google-maps";
import type { Coordinates } from "./trip";

export type Destination = { city: string; country: string; center?: Coordinates };
export type CitySelection = { placeId?: string; query: string; destination?: Destination };

const destinations = new Map<string, Promise<Destination>>();

function readDestination(place: google.maps.places.Place) {
  const existing = destinations.get(place.id);
  if (existing) return existing;
  const work = place.fetchFields({ fields: ["displayName", "addressComponents", "location"] }).then(({ place }) => ({
    city: place.displayName ?? "",
    country: place.addressComponents?.find((part) => part.types.includes("country"))?.longText ?? "",
    center: place.location?.toJSON(),
  })).catch((error) => {
    destinations.delete(place.id);
    throw error;
  });
  destinations.set(place.id, work);
  return work;
}

export async function resolveDestination(id: string) {
  const existing = destinations.get(id);
  if (existing) return existing;
  const places = await loadGoogleLibrary("places");
  return places ? readDestination(new places.Place({ id })) : undefined;
}

export function TripDestination({ initialCity = "", selection, onSelect }: {
  initialCity?: string;
  selection: CitySelection | null;
  onSelect: (selection: CitySelection | null) => void;
}) {
  const [query, setQuery] = useState(initialCity);
  const [lookup, setLookup] = useState<{ term: string; results: google.maps.places.PlacePrediction[]; failed: boolean }>();
  const token = useRef<google.maps.places.AutocompleteSessionToken>(null);
  const term = query.trim().slice(0, 80);
  const result = lookup?.term === term ? lookup : undefined;

  useEffect(() => {
    if (!hasMapsKey || selection || term.length < 2) return;
    let live = true;
    const timer = window.setTimeout(async () => {
      try {
        const places = await loadGoogleLibrary("places");
        if (!places || !live) return;
        token.current ??= new places.AutocompleteSessionToken();
        const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: term, includedPrimaryTypes: ["(cities)"], sessionToken: token.current,
        });
        if (live) setLookup({
          term, results: suggestions.flatMap(({ placePrediction }) => placePrediction ? [placePrediction] : []), failed: false,
        });
      } catch {
        if (live) setLookup({ term, results: [], failed: true });
      }
    }, 300);
    return () => { live = false; window.clearTimeout(timer); };
  }, [selection, term]);

  function choose(prediction: google.maps.places.PlacePrediction) {
    const placeId = prediction.placeId;
    onSelect({ placeId, query: prediction.mainText?.toString() ?? prediction.text.toString() });
    token.current = null;
    void readDestination(prediction.toPlace()).catch(() => {});
  }

  if (selection) {
    return (
      <div className="selected-destination">
        <div>
          <strong>{selection.destination?.city || selection.query}</strong>
          {selection.destination?.country && <small>{selection.destination.country}</small>}
        </div>
        <button type="button" className="text-action" onClick={() => { setLookup(undefined); onSelect(null); }}>도시 변경</button>
      </div>
    );
  }

  if (!hasMapsKey) return <p className="muted">도시를 검색하려면 Google Maps 연결이 필요해요.</p>;

  return (
    <div className="dialog-field">
      <label htmlFor="destination-search">도시 검색</label>
      <div className="place-search-input destination-input">
        <Search size={17} aria-hidden="true" />
        <input id="destination-search" type="search" value={query} maxLength={80} placeholder="Google Maps에서 도시 검색"
          onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />
      </div>
      {term.length >= 2 && (
        <div className="search-results destination-results">
          {result?.failed ? <p className="muted" role="status">Google Maps 검색에 연결하지 못했어요.</p>
            : !result ? <p className="muted" role="status">도시를 찾고 있어요.</p>
            : result.results.length ? (
              <>
                <ul aria-label="Google Maps 도시 검색 결과">
                  {result.results.map((prediction) => (
                    <li key={prediction.placeId}>
                      <button className="search-result" type="button" onClick={() => choose(prediction)}>
                        <span><strong>{prediction.mainText?.toString() ?? prediction.text.toString()}</strong>
                          {prediction.secondaryText && <small>{prediction.secondaryText.toString()}</small>}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="search-attribution">Google Maps</p>
              </>
            ) : <p className="muted" role="status">해당 도시를 찾지 못했어요.</p>}
        </div>
      )}
    </div>
  );
}
