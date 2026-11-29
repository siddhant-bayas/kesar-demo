import { FileLink } from "./EventTools";

export default function EventImage({
  event,
  className = "",
  lazy,
}: {
  event: { cover: number; poster_path?: string | null };
  className?: string;
  lazy?: boolean;
}) {
  return event.poster_path ? (
    <div className={className + " event-uploaded-poster"}>
      <FileLink
        bucket="event-posters"
        path={event.poster_path}
        name="Event poster"
        photo
      />
    </div>
  ) : (
    <img
      className={className}
      src={import.meta.env.BASE_URL + "events/event-" + event.cover + ".webp"}
      alt=""
      loading={lazy ? "lazy" : undefined}
    />
  );
}
