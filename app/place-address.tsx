"use client";

import { Search } from "lucide-react";
import { useId, useRef, useState } from "react";
import { hasMapsKey } from "./google-maps";
import { usePlaceSuggestions } from "./place-suggestions";
import type { Coordinates } from "./trip";

export type PlaceAddress = { address: string; position: Coordinates };

export function PlaceAddressField({ center, selected, initialAddress, onSelect }: {
  center?: Coordinates;
  selected: PlaceAddress | null;
  initialAddress?: string;
  onSelect: (address: PlaceAddress | null) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState(selected?.address ?? "");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const selectionRequest = useRef(0);
  const term = query.trim();
  const { matches, clear, finish } = usePlaceSuggestions(term, center, !selected && !pending);

  async function choose(prediction: google.maps.places.PlacePrediction) {
    const request = ++selectionRequest.current;
    setPending(true);
    setFailed(false);
    finish();
    try {
      const place = prediction.toPlace();
      await place.fetchFields({ fields: ["formattedAddress", "location"] });
      if (request !== selectionRequest.current) return;
      if (place.location) onSelect({
        address: place.formattedAddress || prediction.text.toString(),
        position: place.location.toJSON(),
      });
      else setFailed(true);
    } catch {
      if (request === selectionRequest.current) setFailed(true);
    } finally {
      if (request === selectionRequest.current) setPending(false);
    }
  }

  if (!hasMapsKey) return (
    <label>주소 (선택)<input name="address" maxLength={200} defaultValue={initialAddress ?? selected?.address} /></label>
  );

  if (selected) return (
    <div className="selected-destination">
      <div><small>주소</small><strong>{selected.address}</strong></div>
      <button className="text-action" type="button" onClick={() => {
        setQuery(selected.address);
        clear();
        onSelect(null);
      }}>주소 변경</button>
    </div>
  );

  return (
    <div className="dialog-field">
      <label htmlFor={id}>주소</label>
      <div className="place-search-input destination-input">
        <Search size={17} aria-hidden="true" />
        <input id={id} name="address" type="search" placeholder="Google Maps에서 주소 검색"
          value={query} maxLength={200}
          onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
          onChange={(event) => {
            selectionRequest.current += 1;
            setPending(false);
            setFailed(false);
            setQuery(event.target.value);
          }} />
      </div>
      {pending ? <p className="muted" role="status">위치를 확인하고 있어요.</p>
        : term.length >= 2 && (
          <div className="search-results destination-results">
            {failed && <p className="muted" role="status">이 위치를 확인하지 못했어요. 주소를 다시 선택해 주세요.</p>}
            {!matches ? <p className="muted" role="status">주소를 검색하고 있어요.</p>
              : matches.failed ? <p className="muted" role="status">Google Maps 검색에 연결하지 못했어요.</p>
              : matches.predictions.length ? (
                <>
                  <ul aria-label="Google Maps 주소 검색 결과">
                    {matches.predictions.map((prediction) => (
                      <li key={prediction.placeId}>
                        <button className="search-result" type="button" onClick={() => void choose(prediction)}>
                          {prediction.text.toString()}
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="search-attribution">Google Maps</p>
                </>
              ) : <p className="muted" role="status">일치하는 주소가 없어요.</p>}
          </div>
        )}
    </div>
  );
}
