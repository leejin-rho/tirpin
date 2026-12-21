import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const wordmarkAspect = 870 / 398;

export async function wordmarkSource() {
  const wordmark = await readFile(join(process.cwd(), "public", "tripin-wordmark.png"));
  return `data:image/png;base64,${wordmark.toString("base64")}`;
}

export async function homeIcon(width: number) {
  const markWidth = Math.round(width * 0.7);

  return new ImageResponse(
    <div style={{
      width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
      backgroundColor: "#fff",
    }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={await wordmarkSource()} alt="" width={markWidth} height={Math.round(markWidth / wordmarkAspect)} />
    </div>,
    { width, height: width },
  );
}
