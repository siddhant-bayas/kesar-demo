export type Point = { lat: number; lng: number };
export const pune: Point = { lat: 18.5204, lng: 73.8567 };

export function distanceKm(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const halfLat = Math.sin(((b.lat - a.lat) * rad) / 2);
  const halfLng = Math.sin(((b.lng - a.lng) * rad) / 2);
  const h =
    halfLat ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * halfLng ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function directions(
  venue: string,
  latitude?: number | null,
  longitude?: number | null,
) {
  const destination =
    latitude != null && longitude != null
      ? latitude + "," + longitude
      : venue + ", Pune";
  return (
    "https://www.google.com/maps/dir/?api=1&destination=" +
    encodeURIComponent(destination)
  );
}
