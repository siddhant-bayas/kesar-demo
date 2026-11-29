import Dropdown from "./Dropdown";
import { useEffect, useState } from "react";
import {
  UserPlusIcon,
  ArrowLeftIcon,
  EnvelopeSimpleIcon,
} from "@phosphor-icons/react";
import { supabase } from "./lib/supabase";
import { Skeleton } from "./Account";
export type InvitationPlan = {
  eventId: string;
  eventTitle: string;
  recipients: { id: string; name: string }[];
  usernames: string[];
  groupEventId?: string | null;
};
export function InvitationPreview({ plan }: { plan: InvitationPlan }) {
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [sent, setSent] = useState(false);
  return (
    <section className="invitation-preview">
      <b>
        <UserPlusIcon size={18} /> Invite to {plan.eventTitle}
      </b>
      <p>
        {plan.recipients.length
          ? plan.recipients.map((p) => p.name).join(", ")
          : "No eligible new recipients. Members already invited, attending, blocked or outside your connections are omitted."}
      </p>
      <small>
        This sends an invitation, not a reservation. Only mutual connections and
        people in your joined event groups are eligible. Up to 50 recipients per
        preview.
      </small>
      {notice && <p role="status">{notice}</p>}
      <button
        className="solid"
        disabled={busy || sent || !plan.recipients.length}
        onClick={async () => {
          setBusy(true);
          setNotice("");
          try {
            const { data, error } = await supabase!.rpc(
              "kesar_prepare_invitations",
              {
                event_key: plan.eventId,
                usernames: plan.usernames,
                group_event_key: plan.groupEventId ?? null,
              },
            );
            if (error) throw error;
            const current = data as InvitationPlan;
            if (
              current.recipients
                .map((p) => p.id)
                .sort()
                .join() !==
              plan.recipients
                .map((p) => p.id)
                .sort()
                .join()
            )
              throw new Error(
                "The recipient list changed. Prepare a fresh preview before sending.",
              );
            const result = await supabase!
              .from("kesar_event_invitations")
              .insert(
                plan.recipients.map((p) => ({
                  event_id: plan.eventId,
                  recipient: p.id,
                })),
              );
            if (result.error) throw result.error;
            setSent(true);
            setNotice(
              "Invitations sent. Recipients can review the event and choose whether to reserve.",
            );
          } catch (e) {
            setNotice((e as Error).message || "Could not send invitations.");
          } finally {
            setBusy(false);
          }
        }}
      >
        {sent
          ? "Sent"
          : busy
            ? "Sending…"
            : `Send ${plan.recipients.length} invitation${plan.recipients.length === 1 ? "" : "s"}`}
      </button>
    </section>
  );
}
export function InviteEvent({
  eventId,
  go,
}: {
  eventId: string;
  go: (p: string) => void;
}) {
  const [names, setNames] = useState(""),
    [group, setGroup] = useState(""),
    [groups, setGroups] = useState<{ event_id: string; name: string }[]>([]),
    [plan, setPlan] = useState<InvitationPlan>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void supabase!
      .from("kesar_attendees")
      .select("event_id")
      .then(async ({ data }) => {
        const ids = [...new Set(data?.map((x) => x.event_id) ?? [])];
        if (!ids.length) return;
        const events = await supabase!
          .from("kesar_events")
          .select("id,title")
          .in("id", ids);
        if (active)
          setGroups(
            events.data?.map((e) => ({ event_id: e.id, name: e.title })) ?? [],
          );
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <section className="surface work-screen">
      <button className="soft" onClick={() => go("events/" + eventId)}>
        <ArrowLeftIcon /> Back to event
      </button>
      <h1>Bring your people</h1>
      <p>
        Invite mutual connections by @username, or people in an event group
        you’ve joined.
      </p>
      <form
        className="event-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          setPlan(undefined);
          const usernames = [
            ...new Set(
              names
                .toLowerCase()
                .split(/[\s,]+/)
                .map((x) => x.replace(/^@/, ""))
                .filter(Boolean),
            ),
          ];
          try {
            const { data, error } = await supabase!.rpc(
              "kesar_prepare_invitations",
              { event_key: eventId, usernames, group_event_key: group || null },
            );
            if (error) throw error;
            setPlan(data);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Usernames
          <input
            value={names}
            maxLength={1300}
            placeholder="@ananya, @arjun"
            onChange={(e) => {
              setNames(e.target.value);
              setPlan(undefined);
            }}
          />
        </label>
        <Dropdown
          label="Include an event group"
          value={group}
          onChange={(value) => {
            setGroup(value);
            setPlan(undefined);
          }}
          options={[
            { value: "", label: "No group" },
            ...groups.map((g) => ({ value: g.event_id, label: g.name })),
          ]}
        />
        <button className="solid" disabled={busy || (!names.trim() && !group)}>
          {busy ? "Preparing…" : "Preview recipients"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {plan && <InvitationPreview key={JSON.stringify(plan)} plan={plan} />}
    </section>
  );
}
type Invite = {
  id: string;
  event_id: string;
  status: string;
  created_at: string;
};
export function Invitations({
  user,
  go,
}: {
  user: string;
  go: (p: string) => void;
}) {
  const [items, setItems] = useState<Invite[]>(),
    [titles, setTitles] = useState<Record<string, string>>({}),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    void (async () => {
      const { data, error } = await supabase!
        .from("kesar_event_invitations")
        .select("id,event_id,status,created_at")
        .eq("recipient", user)
        .order("created_at", { ascending: false })
        .limit(100);
      if (!active) return;
      if (error) {
        setError(error.message);
        return;
      }
      const ids = [...new Set(data.map((x) => x.event_id))];
      const events = ids.length
        ? await supabase!.from("kesar_events").select("id,title").in("id", ids)
        : { data: [] };
      if (active) {
        setTitles(
          Object.fromEntries(events.data?.map((x) => [x.id, x.title]) ?? []),
        );
        setItems(data);
      }
    })();
    return () => {
      active = false;
    };
  }, [user, revision]);
  return (
    <section className="work-screen">
      <button className="soft" onClick={() => go("inbox")}>
        <ArrowLeftIcon /> Messages
      </button>
      <h1>
        <EnvelopeSimpleIcon /> Event invitations
      </h1>
      <p>
        Someone thought you’d enjoy this. Review the details before reserving.
      </p>
      {error && <p role="alert">{error}</p>}
      {!items && !error ? (
        <Skeleton label="Loading invitations" />
      ) : items?.length ? (
        items.map((item) => (
          <article className="surface invitation-preview" key={item.id}>
            <h2>{titles[item.event_id] ?? "Event"}</h2>
            <small>
              {new Date(item.created_at).toLocaleDateString()} · {item.status}
            </small>
            <button
              className="solid"
              onClick={() => go("events/" + item.event_id)}
            >
              View event
            </button>
            {item.status === "pending" && (
              <button
                className="soft"
                onClick={async () => {
                  const { error } = await supabase!
                    .from("kesar_event_invitations")
                    .update({ status: "declined" })
                    .eq("id", item.id);
                  if (error) setError(error.message);
                  else setRevision((x) => x + 1);
                }}
              >
                Decline invitation
              </button>
            )}
          </article>
        ))
      ) : (
        <p>No invitations yet.</p>
      )}
    </section>
  );
}
