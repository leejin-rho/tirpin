"use client";

import { ArrowUpRight, MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { googleMapsUrl, type Coordinates, type Place } from "./trip";
import { hasMapsKey, loadGoogleLibrary } from "./google-maps";
const mapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID";
let sdk: Promise<[google.maps.MapsLibrary, google.maps.MarkerLibrary]> | undefined;

function loadMaps() {
  if (!sdk && hasMapsKey) {
    sdk = Promise.all([loadGoogleLibrary("maps")!, loadGoogleLibrary("marker")!]);
  }
  return sdk;
}

export function TripMap({ places, selected, focusPlace, onSelect, city, country, center, expanded = false }: {
  places: Place[];
  selected: string | null;
  focusPlace?: string | null;
  onSelect: (id: string) => void;
  city: string;
  country: string;
  center?: Coordinates;
  expanded?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const renderedMap = useRef<google.maps.Map | null>(null);
  const fittedRoute = useRef<string>(undefined);
  const overviewCenter = useRef<google.maps.LatLng>(undefined);
  const overlays = useRef<Array<{ marker: google.maps.marker.AdvancedMarkerElement; pin: HTMLSpanElement; place: Place }>>([]);
  const [libraries, setLibraries] = useState<[google.maps.MapsLibrary, google.maps.MarkerLibrary]>();
  const [failed, setFailed] = useState(false);
  const mapCenter = center ?? places.find((place) => place.position)?.position;

  useEffect(() => {
    let disposed = false;
    const mapWindow = window as Window & { gm_authFailure?: () => void };
    const previousFailure = mapWindow.gm_authFailure;
    const onFailure = () => { if (!disposed) setFailed(true); };
    if (hasMapsKey && mapCenter) mapWindow.gm_authFailure = onFailure;
    const pending = mapCenter ? loadMaps() : undefined;
    pending?.then((result) => {
      if (!disposed) setLibraries(result);
    }, () => {
      if (!disposed) setFailed(true);
    });
    return () => {
      disposed = true;
      if (mapWindow.gm_authFailure === onFailure) mapWindow.gm_authFailure = previousFailure;
    };
  }, [mapCenter]);

  useEffect(() => {
    if (!container.current || !libraries || failed || renderedMap.current || !mapCenter) return;
    const [{ Map }] = libraries;
    renderedMap.current = new Map(container.current, {
      center: mapCenter,
      zoom: 12,
      mapId,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      isFractionalZoomEnabled: true,
      gestureHandling: expanded ? "greedy" : "cooperative",
    });
  }, [libraries, failed, mapCenter, expanded]);

  useEffect(() => {
    const map = renderedMap.current;
    if (!libraries || !map || failed || !mapCenter) return;
    const [{ Polyline }, { AdvancedMarkerElement }] = libraries;
    const route: google.maps.LatLngLiteral[] = [];
    const registrations: Array<() => void> = [];
    const bounds = new google.maps.LatLngBounds();

    overlays.current = places.flatMap((place, index) => {
      if (!place.position) return [];
      const pin = document.createElement("span");
      pin.className = "route-pin";
      pin.textContent = String(index + 1);
      const marker = new AdvancedMarkerElement({
        map, position: place.position, gmpClickable: true, title: `${index + 1}. ${place.name}`,
        anchorTop: "-50%", anchorLeft: "-50%",
      });
      marker.append(pin);
      const select = () => onSelect(place.id);
      marker.addEventListener("gmp-click", select);
      registrations.push(() => marker.removeEventListener("gmp-click", select));
      route.push(place.position);
      bounds.extend(place.position);
      return [{ marker, pin, place }];
    });

    const line = new Polyline({
      map,
      path: route,
      strokeOpacity: 0,
      icons: [{
        icon: { path: "M 0,-1 0,1", strokeOpacity: 0.9, strokeColor: "#235365", scale: 3 },
        offset: "0",
        repeat: "14px",
      }],
    });
    const view = route.length ? JSON.stringify(route) : JSON.stringify(mapCenter);
    if (view !== fittedRoute.current) {
      fittedRoute.current = view;
      overviewCenter.current = undefined;
      const padding = expanded ? 44 : { top: 14, right: 16, bottom: 28, left: 16 };
      if (route.length > 1 && !bounds.getNorthEast().equals(bounds.getSouthWest())) map.fitBounds(bounds, padding);
      else {
        map.setCenter(route[0] ?? mapCenter);
        map.setZoom(route.length ? 15 : 12);
      }
    }
    return () => {
      registrations.forEach((remove) => remove());
      overlays.current.forEach(({ marker }) => { marker.map = null; });
      overlays.current = [];
      line.setMap(null);
    };
  }, [libraries, places, onSelect, failed, mapCenter, expanded]);

  useEffect(() => {
    if (!libraries || failed) return;
    for (const { marker, pin, place } of overlays.current) {
      const active = place.id === selected;
      pin.classList.toggle("route-pin-active", active);
      marker.zIndex = active ? 10 : null;
    }
  }, [selected, places, libraries, failed]);

  const focus = focusPlace ? places.find((place) => place.id === focusPlace)?.position : undefined;
  useEffect(() => {
    const map = renderedMap.current;
    if (!map || failed) return;
    if (!focus) {
      if (!focusPlace && overviewCenter.current) {
        map.panTo(overviewCenter.current);
        overviewCenter.current = undefined;
      }
      return;
    }

    const timer = window.setTimeout(() => {
      overviewCenter.current ??= map.getCenter();
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) map.setCenter(focus);
      else map.panTo(focus);
    }, 110);
    return () => window.clearTimeout(timer);
  }, [focus, focusPlace, libraries, failed]);

  const fallback = !hasMapsKey || failed || !mapCenter;

  return (
    <div className="map-surface">
      <div className="map-canvas" ref={container} aria-label="Google Maps 여행 지도" hidden={fallback} />
      {(!libraries || fallback) && (
        <div className="map-fallback">
          <div className="map-icon"><MapPin size={25} strokeWidth={1.7} /></div>
          <p>{fallback ? `Google 지도에서 ${city} 보기` : "Google 지도 불러오는 중"}</p>
          {fallback && (
            <>
              <small>{failed ? "내장 지도를 불러오지 못했어요." : mapCenter ? "내장 지도는 API 설정 후 표시돼요." : "이 여행에는 지도 좌표가 아직 없어요."}</small>
              <a className="text-action" href={googleMapsUrl(`${city}, ${country}`)} target="_blank" rel="noopener noreferrer">
                Google Maps 열기 <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </>
          )}
        </div>
      )}
    </div>
  );
}
