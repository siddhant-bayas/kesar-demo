import { Capacitor } from "@capacitor/core";

export function publicLink(path: string) {
  const url = new URL(
    Capacitor.isNativePlatform()
      ? "https://siddhant-bayas.github.io/kesar-events-demo/"
      : window.location.pathname,
    window.location.origin,
  );
  url.hash = path;
  return url.href;
}
