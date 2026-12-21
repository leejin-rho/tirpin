import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { wordmarkAspect, wordmarkSource } from "./brand-image";

export const alt = "Tripin 여행 플래너와 누워 있는 판다";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const [image, wordmark] = await Promise.all([
    readFile(join(process.cwd(), "public", "home-sticker.png")),
    wordmarkSource(),
  ]);
  return new ImageResponse(
    (
      <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", background: "#fff", color: "#29262a" }}>
        {Array.from({ length: 150 }, (_, index) => (
          <div key={index} style={{
            position: "absolute", left: 22 + (index % 15) * 82,
            top: 16 + Math.floor(index / 15) * 68, width: 13, height: 13,
            borderRadius: "50%", background: "#fad6ea",
          }} />
        ))}
        <div style={{
          position: "absolute", left: 84, top: 92, width: 1032, height: 440,
          display: "flex", flexDirection: "column", justifyContent: "center", paddingLeft: 84,
          border: "2px solid #ece7eb", borderRadius: 36, background: "#fff",
        }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={wordmark} alt="" width={298} height={Math.round(298 / wordmarkAspect)} />
          <div style={{ marginTop: 9, fontSize: 30, color: "#625b61" }}>A travel planner for two</div>
          <div style={{ width: 86, height: 8, borderRadius: 6, background: "#78eff5", marginTop: 36 }} />
        </div>
        {/* The PNG is bundled from the local illustration for this generated image. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/png;base64,${image.toString("base64")}`} alt="" width={480} height={416}
          style={{ position: "absolute", left: 695, top: 144, transform: "rotate(5deg)" }} />
      </div>
    ),
    size,
  );
}
