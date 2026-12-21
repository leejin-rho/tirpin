import { homeIcon } from "./brand-image";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return homeIcon(size.width);
}
