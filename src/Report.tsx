import { useEffect, useRef, useState } from "react";
import {
  FlagIcon as Flag,
  CheckIcon as Check,
  XIcon,
} from "@phosphor-icons/react";
import { supabase } from "./lib/supabase";

const reasons = [
  ["harassment", "Harassment or bullying"],
  ["hate", "Hate or discrimination"],
  ["sexual", "Sexual or inappropriate content"],
  ["scam", "Scam or payment fraud"],
  ["unsafe", "Unsafe activity or threats"],
  ["impersonation", "Impersonation or misleading identity"],
  ["spam", "Spam"],
  ["other", "Something else"],
] as const;
export default function Report({
  kind,
  target,
  go,
}: {
  kind: string;
  target: string;
  go: (path: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  if (!["event", "person", "post"].includes(kind))
    return <p>Report target unavailable.</p>;
  const content = saved ? (
    <section className="surface work-screen">
      <Check />
      <h1>Report saved</h1>
      <p>Your report is private and has been submitted for review.</p>
      <button
        className="solid"
        onClick={() =>
          go(
            kind === "event"
              ? "events/" + target
              : kind === "post"
                ? "feed/" + target
                : "people",
          )
        }
      >
        Done
      </button>
    </section>
  ) : (
    <section className="surface work-screen">
      <Flag />
      <h1>Report {kind === "person" ? "profile" : kind}</h1>
      <p>
        Choose the reason that best describes the issue. Your report is private.
      </p>
      <form
        className="event-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || !reason) return;
          setBusy(true);
          setError("");
          try {
            const { error } = await supabase!
              .from("kesar_reports")
              .insert({ kind, target, reason, details: details.trim() });
            if (error && error.code !== "23505") throw error;
            setSaved(true);
          } catch (e) {
            setError((e as Error).message || "Could not submit. Try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset className="report-reasons">
          <legend>Reason for reporting</legend>
          {reasons.map(([value, label]) => (
            <label key={value}>
              <input
                type="radio"
                required
                name="reason"
                value={value}
                checked={reason === value}
                onChange={() => setReason(value)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <label>
          Additional details (optional)
          <textarea
            value={details}
            maxLength={1000}
            rows={4}
            onChange={(e) => setDetails(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="solid" disabled={busy || !reason}>
          {busy ? "Submitting…" : "Submit report"}
        </button>
      </form>
    </section>
  );
  return (
    <dialog
      ref={dialog}
      className="report-popup"
      aria-label="Report content"
      onCancel={(e) => {
        e.preventDefault();
        go("people");
      }}
    >
      <button
        className="report-close"
        aria-label="Close report"
        onClick={() => go("people")}
      >
        <XIcon size={20} />
      </button>
      {content}
    </dialog>
  );
}
