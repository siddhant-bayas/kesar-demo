import { Capacitor, registerPlugin } from "@capacitor/core";
import type { KesarEvent } from "../EventTools";
function foldLine(line: string) {
  const encoder = new TextEncoder();
  let result = "",
    width = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (width + size > 75) {
      result += "\r\n ";
      width = 1;
    }
    result += character;
    width += size;
  }
  return result;
}
const escapeIcs = (text: string) =>
  text
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
const nativeCalendar = registerPlugin<{
  add(options: {
    title: string;
    description: string;
    location: string;
    start: number;
  }): Promise<void>;
}>("KesarCalendar");
export async function downloadEvent(event: KesarEvent) {
  if (Capacitor.getPlatform() === "android") {
    await nativeCalendar.add({
      title: event.title,
      description: event.description,
      location: event.venue,
      start: Date.parse(event.starts_at),
    });
    return;
  }
  const stamp = (value: string) =>
    new Date(value)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const text = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kesar//Events//EN",
    "BEGIN:VEVENT",
    "UID:" + event.id + "@kesar.app",
    "DTSTAMP:" + stamp(new Date().toISOString()),
    "DTSTART:" + stamp(event.starts_at),
    "SUMMARY:" + escapeIcs(event.title),
    "LOCATION:" + escapeIcs(event.venue),
    "DESCRIPTION:" + escapeIcs(event.description),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map(foldLine)
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/calendar;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "kesar-event.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
