"use client";

import { ImagePlus, MapPin } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import type { Trip } from "./trip";
import { readTripCover } from "./trip-covers";

export function TripCover({ trip }: { trip: Trip }) {
  const [cover, setCover] = useState<string>();
  useEffect(() => {
    if (!trip.coverUpload) return;
    let live = true;
    let url: string | undefined;
    void readTripCover(trip.id).then((blob) => {
      if (!blob || !live) return;
      url = URL.createObjectURL(blob);
      setCover(url);
    }).catch(() => {});
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [trip.id, trip.coverUpload, trip.coverRevision]);

  const src = trip.coverUpload ? cover : trip.cover;
  return src ? <Image src={src} alt="" draggable={false} fill unoptimized={trip.coverUpload}
    sizes="(max-width: 420px) 48px, 60px" /> : <MapPin size={23} aria-hidden="true" />;
}

export function CoverField({ trip, file, onFile }: {
  trip?: Trip;
  file: File | null;
  onFile: (file: File | null) => void;
}) {
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!file) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  return (
    <div className="cover-field">
      <div className="cover-preview">
        {file && url ? <Image src={url} alt="선택한 대표 사진 미리보기" fill sizes="80px" unoptimized onError={() => {
          onFile(null);
          setError("이 사진을 열 수 없어요. 다른 이미지를 선택해 주세요.");
        }} /> : trip && <TripCover trip={trip} />}
        {!file && !trip && <ImagePlus size={22} aria-hidden="true" />}
      </div>
      <div className="cover-options">
        <label className="text-action cover-input-label" htmlFor="trip-cover-upload">{trip?.cover || trip?.coverUpload ? "대표 사진 바꾸기" : "대표 사진 추가"}</label>
        <input id="trip-cover-upload" className="sr-only" type="file" accept="image/*" onChange={(event) => {
          setError("");
          const next = event.target.files?.[0];
          if (next) onFile(next);
          event.target.value = "";
        }} />
        {file && <button className="text-action" type="button" onClick={() => onFile(null)}>선택 취소</button>}
        {error && <p className="muted" role="alert">{error}</p>}
      </div>
    </div>
  );
}
