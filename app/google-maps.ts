import { importLibrary, setOptions } from "@googlemaps/js-api-loader";

const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_ENABLED === "true"
  ? process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
  : undefined;
export const hasMapsKey = Boolean(apiKey);
let initialized = false;

export function loadGoogleLibrary<K extends keyof google.maps.ImportLibraryMap>(library: K) {
  if (!apiKey) return undefined;
  if (!initialized) {
    setOptions({ key: apiKey, v: "weekly", language: "ko" });
    initialized = true;
  }
  return importLibrary(library);
}
