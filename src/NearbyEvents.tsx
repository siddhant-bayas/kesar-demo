import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { LocateFixed, MapPin } from "lucide-react";
import { supabase } from "./lib/supabase";
import { directions, distanceKm, pune } from "./lib/locations";
import type { Point } from "./lib/locations";
import type { KesarEvent } from "./EventTools";
import { Skeleton } from "./Account";

const EventMap = lazy(() => import("./EventMap"));
const areas = [
  { name: "Central Pune", point: pune },
  { name: "Aundh", point: { lat: 18.559, lng: 73.8103 } },
  { name: "Shivajinagar", point: { lat: 18.5297, lng: 73.8561 } },
  { name: "Koregaon Park", point: { lat: 18.5365, lng: 73.8958 } },
];

export default function NearbyEvents({ go }: { go: (path: string) => void }) {
  const [events, setEvents] = useState<KesarEvent[]>();
  const [error, setError] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
  const [point, setPoint] = useState<Point>(pune);
  const [area, setArea] = useState("Central Pune");
  const [radius, setRadius] = useState(15);
  const [selected, setSelected] = useState("");
  const [locating, setLocating] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    void supabase!
      .from("kesar_events")
      .select("*")
      .gte("starts_at", new Date().toISOString())
      .order("starts_at")
      .limit(100)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setError(error.message);
        else setEvents(data);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  const ranked = useMemo(
    () =>
      (events ?? [])
        .flatMap((event) => {
          if (event.latitude == null || event.longitude == null) return [];
          const pin = {
            id: event.id,
            label: event.title,
            lat: event.latitude,
            lng: event.longitude,
          };
          const km = distanceKm(point, pin);
          return km <= radius ? [{ event, pin, km }] : [];
        })
        .sort((a, b) => a.km - b.km),
    [events, point, radius],
  );
  const pins = useMemo(() => ranked.map((item) => item.pin), [ranked]);
  return (
    <div className="events-page">
      <h1>Events near me</h1>
      <p>
        Explore by neighbourhood or use your location to sort nearby venues.
        Kesar does not save your location.
      </p>
      <div className="discovery-filters">
        <label>
          Starting area
          <select
            value={area}
            onChange={(e) => {
              const next = areas.find((item) => item.name === e.target.value);
              if (!next) return;
              setArea(next.name);
              setPoint(next.point);
              setSelected("");
              setLocationMessage("");
            }}
          >
            {area === "My location" && <option>My location</option>}
            {areas.map((item) => (
              <option key={item.name}>{item.name}</option>
            ))}
          </select>
        </label>
        <label>
          Distance
          <select
            value={radius}
            onChange={(e) => {
              setRadius(Number(e.target.value));
              setSelected("");
            }}
          >
            {[3, 5, 10, 15, 30, 50].map((km) => (
              <option value={km} key={km}>
                {km} km
              </option>
            ))}
          </select>
        </label>
        <button
          className="solid"
          disabled={locating}
          onClick={() => {
            if (!navigator.geolocation) {
              setLocationMessage(
                "Location is unavailable. Choose a neighbourhood.",
              );
              return;
            }
            setLocationMessage("");
            setLocating(true);
            navigator.geolocation.getCurrentPosition(
              ({ coords }) => {
                setPoint({ lat: coords.latitude, lng: coords.longitude });
                setArea("My location");
                setLocating(false);
                setSelected("");
              },
              () => {
                setLocating(false);
                setLocationMessage(
                  "Could not get your location. Select a neighbourhood to keep exploring.",
                );
              },
              { timeout: 8000, maximumAge: 60000 },
            );
          }}
        >
          <LocateFixed size={17} /> {locating ? "Locating…" : "Use my location"}
        </button>
      </div>
      {locationMessage && <p role="status">{locationMessage}</p>}
      {error ? (
        <p role="alert">
          {error}{" "}
          <button
            className="soft"
            onClick={() => {
              setError("");
              setRetry((r) => r + 1);
            }}
          >
            Retry
          </button>
        </p>
      ) : !events ? (
        <Skeleton label="Loading nearby events" />
      ) : (
        <>
          <Suspense fallback={<Skeleton label="Loading map" />}>
            <EventMap
              pins={pins}
              center={point}
              selected={selected}
              onSelect={setSelected}
            />
          </Suspense>
          <h2>
            {ranked.length} {ranked.length === 1 ? "event" : "events"} within{" "}
            {radius} km
          </h2>
          {!ranked.length && (
            <p>Try a wider distance or choose another neighbourhood.</p>
          )}
          <div className="nearby-list">
            {ranked.map(({ event, km }) => (
              <article
                className={
                  "surface nearby-item" +
                  (selected === event.id ? " selected" : "")
                }
                key={event.id}
              >
                <button
                  className="bare"
                  type="button"
                  aria-label={"Show " + event.title + " on map"}
                  aria-pressed={selected === event.id}
                  onClick={() => setSelected(event.id)}
                >
                  <MapPin size={20} />
                </button>
                <button
                  className="nearby-title"
                  onClick={() => go("events/" + event.id)}
                >
                  <b>{event.title}</b>
                  <small>
                    {event.venue} · {km < 0.1 ? "<0.1" : km.toFixed(1)} km away
                  </small>
                </button>
                <a
                  href={directions(
                    event.venue,
                    event.latitude,
                    event.longitude,
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  Directions
                </a>
              </article>
            ))}
          </div>
          {(events?.some((e) => e.latitude == null) ?? false) && (
            <small>
              Events without a map pin are still available in Events.
            </small>
          )}
        </>
      )}
    </div>
  );
}
