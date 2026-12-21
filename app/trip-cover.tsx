"use client";

import { ImagePlus, MapPin } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import type { Trip } from "./trip";
import { readTripCover } from "./trip-covers";
import { downloadTripCover } from "./trip-sharing";

export function TripCover({ trip, accountId }: { trip: Trip; accountId: string }) {
  const path = trip.shared && trip.coverPath?.startsWith(`${trip.shared.id}/`) ? trip.coverPath : undefined;
  const key = trip.coverUpload ? `${trip.id}:${trip.coverRevision ?? 0}` : path;
  const [cover, setCover] = useState<{ key: string; url: string }>();
  useEffect(() => {
    if (!key) return;
    const request = new AbortController();
    let url: string | undefined;
    void (async () => {
      const local = trip.coverUpload || (path && path === trip.coverDiskPath)
        ? await readTripCover(trip.id).catch(() => undefined) : undefined;
      const blob = local ?? (path && !request.signal.aborted ? await downloadTripCover(path, accountId, request.signal) : undefined);
      if (blob && !request.signal.aborted) {
        url = URL.createObjectURL(blob);
        setCover({ key, url });
      }
    })().catch(() => {});
    return () => {
      request.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [accountId, key, path, trip.id, trip.coverUpload, trip.coverDiskPath]);

  const blobUrl = cover?.key === key ? cover?.url : undefined;
  const src = blobUrl ?? trip.cover;
  return src ? <Image src={src} alt="" draggable={false} fill unoptimized={Boolean(blobUrl)}
    sizes="(max-width: 420px) 48px, 60px" /> : <MapPin size={23} aria-hidden="true" />;
}

export function CoverField({ trip, accountId, file, onFile }: {
  trip?: Trip;
  accountId: string;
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
        }} /> : trip && <TripCover trip={trip} accountId={accountId} />}
        {!file && !trip && <ImagePlus size={22} aria-hidden="true" />}
      </div>
      <div className="cover-options">
        <label className="text-action cover-input-label" htmlFor="trip-cover-upload">{trip?.cover || trip?.coverUpload || trip?.coverPath ? "대표 사진 바꾸기" : "대표 사진 추가"}</label>
        <input id="trip-cover-upload" className="sr-only" type="file" accept="image/*" onChange={(event) => {
          setError("");
          const next = event.target.files?.[0];
          event.target.value = "";
          if (!next) return;
          if (!next.type.startsWith("image/") || next.size > 20 * 1024 * 1024) {
            setError("20MB 이하의 이미지 파일을 선택해 주세요.");
            return;
          }
          onFile(next);
        }} />
        {file && <button className="text-action" type="button" onClick={() => onFile(null)}>선택 취소</button>}
        {error && <p className="muted" role="alert">{error}</p>}
      </div>
    </div>
  );
}
