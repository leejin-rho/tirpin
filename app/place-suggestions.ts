"use client";

import { useEffect, useRef, useState } from "react";
import { hasMapsKey, loadGoogleLibrary } from "./google-maps";
import type { Coordinates } from "./trip";

export function usePlaceSuggestions(term: string, center: Coordinates | undefined, enabled: boolean, citiesOnly = false) {
  const [lookup, setLookup] = useState<{ key: string; predictions: google.maps.places.PlacePrediction[]; failed: boolean }>();
  const token = useRef<google.maps.places.AutocompleteSessionToken>(null);
  const lat = center?.lat;
  const lng = center?.lng;
  const key = JSON.stringify([term, lat, lng, citiesOnly]);
  const matches = lookup?.key === key ? lookup : undefined;

  useEffect(() => {
    if (!enabled || !hasMapsKey || term.length < 2 || matches) return;
    let current = true;
    const timer = window.setTimeout(async () => {
      try {
        const places = await loadGoogleLibrary("places");
        if (!places || !current) return;
        token.current ??= new places.AutocompleteSessionToken();
        const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: term, sessionToken: token.current,
          locationBias: lat !== undefined && lng !== undefined ? { center: { lat, lng }, radius: 30_000 } : undefined,
          includedPrimaryTypes: citiesOnly ? ["(cities)"] : undefined,
        });
        if (current) {
          const predictions = suggestions.flatMap(({ placePrediction }) => placePrediction ? [placePrediction] : []);
          setLookup({ key, predictions, failed: false });
        }
      } catch {
        if (current) setLookup({ key, predictions: [], failed: true });
      }
    }, 500);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [citiesOnly, enabled, key, lat, lng, matches, term]);

  return {
    matches,
    clear: () => { token.current = null; setLookup(undefined); },
    finish: () => { token.current = null; },
  };
}
