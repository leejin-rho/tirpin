"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { hasMapsKey, loadGoogleLibrary } from "./google-maps";
import { usePlaceSuggestions } from "./place-suggestions";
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

export function TripDestination({ initialCity = "", initialCountry = "", selection, onSelect }: {
  initialCity?: string;
  initialCountry?: string;
  selection: CitySelection | null;
  onSelect: (selection: CitySelection | null) => void;
}) {
  const [query, setQuery] = useState(initialCity);
  const term = query.trim().slice(0, 80);
  const { matches, clear, finish } = usePlaceSuggestions(term, undefined, !selection, true);

  function choose(prediction: google.maps.places.PlacePrediction) {
    const placeId = prediction.placeId;
    onSelect({ placeId, query: prediction.mainText?.toString() ?? prediction.text.toString() });
    finish();
    void readDestination(prediction.toPlace()).catch(() => {});
  }

  if (!hasMapsKey) return (
    <div className="field-pair">
      <label>목적지 도시<input name="destination-city" required maxLength={80} defaultValue={initialCity} /></label>
      <label>국가<input name="destination-country" maxLength={80} defaultValue={initialCountry} /></label>
    </div>
  );

  if (selection) {
    return (
      <div className="selected-destination">
        <div>
          <strong>{selection.destination?.city || selection.query}</strong>
          {selection.destination?.country && <small>{selection.destination.country}</small>}
        </div>
        <button type="button" className="text-action" onClick={() => { clear(); onSelect(null); }}>도시 변경</button>
      </div>
    );
  }

  return (
    <div className="dialog-field">
      <label htmlFor="destination-search">도시 검색</label>
      <div className="place-search-input destination-input">
        <Search size={17} aria-hidden="true" />
        <input id="destination-search" type="search" value={query} maxLength={80} placeholder="Google Maps에서 도시 검색"
          onChange={(event) => {
            setQuery(event.target.value);
            if (!event.target.value.trim()) clear();
          }} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />
      </div>
      {term.length >= 2 && (
        <div className="search-results destination-results">
          {matches?.failed ? <p className="muted" role="status">Google Maps 검색에 연결하지 못했어요.</p>
            : !matches ? <p className="muted" role="status">도시를 찾고 있어요.</p>
            : matches.predictions.length ? (
              <>
                <ul aria-label="Google Maps 도시 검색 결과">
                  {matches.predictions.map((prediction) => (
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
