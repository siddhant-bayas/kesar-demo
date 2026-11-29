import { InvitationPreview } from "./Invitations";
import type { InvitationPlan } from "./Invitations";
import { useEffect, useState } from "react";
import Markdown from "./Markdown";
import { Sparkles } from "lucide-react";
import { supabase } from "./lib/supabase";
import { askMention, mentionFields } from "./lib/mention";
import type { MentionType } from "./lib/mention";

export default function KesarReply({
  type,
  id,
  mine,
}: {
  type: MentionType;
  id: string;
  mine: boolean;
}) {
  const [invitation, setInvitation] = useState<InvitationPlan>();
  const [answer, setAnswer] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    let attempts = 0;
    const read = async () => {
      if (document.hidden) {
        timer = window.setTimeout(read, 10000);
        return;
      }
      const { data } = await supabase!
        .from("kesar_ai_replies")
        .select("body,invitation")
        .eq(mentionFields[type], id)
        .maybeSingle();
      if (active && data) {
        setAnswer(data.body);
        setInvitation(data.invitation ?? undefined);
      } else if (active && attempts++ < 12)
        timer = window.setTimeout(read, attempts < 6 ? 5000 : 15000);
    };
    void read();

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [id, type, revision]);
  if (answer)
    return (
      <div className="kesar-mention-answer">
        <b>
          <Sparkles size={14} /> Kesar AI
        </b>
        <Markdown>{answer}</Markdown>
        {mine && invitation && <InvitationPreview plan={invitation} />}
      </div>
    );
  if (!mine)
    return (
      <div className="kesar-mention-pending">
        Kesar’s reply will appear here.
      </div>
    );
  return (
    <div className="kesar-mention-pending">
      {busy
        ? "Kesar is thinking…"
        : failed
          ? "Kesar couldn’t reply."
          : "Waiting for Kesar…"}
      {!busy && (
        <button
          type="button"
          className="text-action"
          onClick={async () => {
            setBusy(true);
            setFailed(false);
            try {
              await askMention(type, id);
              setRevision((n) => n + 1);
            } catch {
              setFailed(true);
            } finally {
              setBusy(false);
            }
          }}
        >
          Retry
        </button>
      )}
    </div>
  );
}
