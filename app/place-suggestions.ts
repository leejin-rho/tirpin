"use client";

import { useEffect, useRef, useState } from "react";
import { hasMapsKey, loadGoogleLibrary } from "./google-maps";
import type { Coordinates } from "./trip";

export function usePlaceSuggestions(term: string, center: Coordinates | undefined, enabled: boolean) {
  const [lookup, setLookup] = useState<{ term: string; predictions: google.maps.places.PlacePrediction[]; failed: boolean }>();
  const token = useRef<google.maps.places.AutocompleteSessionToken>(null);

  useEffect(() => {
    if (!enabled || !hasMapsKey || term.length < 2) return;
    let current = true;
    const timer = window.setTimeout(async () => {
      try {
        const places = await loadGoogleLibrary("places");
        if (!places || !current) return;
        token.current ??= new places.AutocompleteSessionToken();
        const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: term, sessionToken: token.current,
          locationBias: center ? { center, radius: 30_000 } : undefined,
        });
        if (current) {
          const predictions = suggestions.flatMap(({ placePrediction }) => placePrediction ? [placePrediction] : []);
          setLookup({ term, predictions, failed: false });
        }
      } catch {
        if (current) setLookup({ term, predictions: [], failed: true });
      }
    }, 330);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [center, enabled, term]);

  return {
    matches: lookup?.term === term ? lookup : undefined,
    clear: () => { token.current = null; setLookup(undefined); },
    finish: () => { token.current = null; },
  };
}
