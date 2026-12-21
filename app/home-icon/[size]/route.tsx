import { homeIcon } from "../../brand-image";

const sizes = [192, 512];

export const dynamicParams = false;

export function generateStaticParams() {
  return sizes.map((size) => ({ size: String(size) }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const width = Number(size);
  if (!sizes.includes(width)) return new Response(null, { status: 404 });
  return homeIcon(width);
}
