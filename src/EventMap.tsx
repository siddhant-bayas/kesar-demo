import { useEffect, useRef } from "react";
import {
  circleMarker,
  divIcon,
  latLngBounds,
  map,
  marker,
  tileLayer,
} from "leaflet";
import type { Map as LeafletMap } from "leaflet";
import type { Point } from "./lib/locations";
import { pune } from "./lib/locations";
import "leaflet/dist/leaflet.css";

export type MapPin = Point & { id: string; label: string };

export default function EventMap({
  pins,
  center,
  onSelect,
  onPoint,
  selected,
}: {
  pins: MapPin[];
  center?: Point;
  onSelect?: (id: string) => void;
  onPoint?: (point: Point) => void;
  selected?: string;
}) {
  const node = useRef<HTMLDivElement>(null);
  const view = useRef<LeafletMap>(null);
  const select = useRef(onSelect);
  const place = useRef(onPoint);
  useEffect(() => {
    select.current = onSelect;
    place.current = onPoint;
  }, [onSelect, onPoint]);
  useEffect(() => {
    const target = node.current;
    if (!target) return;
    const instance = map(target, { scrollWheelZoom: false }).setView(pune, 12);
    tileLayer(
      import.meta.env.VITE_MAP_TILE_URL ||
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      },
    ).addTo(instance);
    instance.on("click", (event) => place.current?.(event.latlng.wrap()));
    const resize = new ResizeObserver(() => instance.invalidateSize());
    resize.observe(target);
    view.current = instance;
    return () => {
      resize.disconnect();
      instance.remove();
      view.current = null;
    };
  }, []);
  useEffect(() => {
    const instance = view.current;
    if (!instance) return;
    const eventMarkers = pins.map((pin) =>
      marker(pin, {
        title: pin.label,
        alt: pin.label,
        icon: divIcon({
          className: "event-map-pin",
          html: "<span></span>",
          iconSize: [28, 28],
          iconAnchor: [14, 26],
        }),
      })
        .on("click", () => select.current?.(pin.id))
        .addTo(instance),
    );
    const origin =
      center &&
      circleMarker(center, {
        radius: 7,
        color: "#fff",
        weight: 3,
        fillColor: "#1e5894",
        fillOpacity: 1,
      }).addTo(instance);
    const bounds = latLngBounds(pins);
    if (center) bounds.extend(center);
    if (bounds.isValid())
      instance.fitBounds(bounds, { maxZoom: 14, padding: [24, 30] });
    else instance.setView(pune, 12);
    return () => {
      eventMarkers.forEach((item) => item.remove());
      origin?.remove();
    };
  }, [pins, center]);
  useEffect(() => {
    if (!selected) return;
    const pin = pins.find((item) => item.id === selected);
    if (pin) view.current?.panTo(pin);
  }, [pins, selected]);
  return (
    <div
      className="event-map"
      aria-label={
        onPoint ? "Choose venue on the map" : "Map of event locations"
      }
      ref={node}
    />
  );
}
