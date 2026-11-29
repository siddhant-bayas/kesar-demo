import { useContext, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { ArrowLeft, Check, LockKeyhole, MessageCircle } from "lucide-react";
import { FileLink } from "./EventTools";
import type { MediaBucket } from "./lib/media";
import KesarReply from "./KesarReply";
import Markdown from "./Markdown";
import { ChatBackContext } from "./lib/chat-back";
import type { MentionType } from "./lib/mention";
import "./chat.css";

export type ChatMessage = {
  id: string;
  sender: string;
  body: string | null;
  sent_at: string;
  attachment_path?: string | null;
  attachment_name?: string | null;
};

export function ChatWindow({
  title,
  subtitle,
  avatar,
  action,
  children,
  composer,
}: {
  title: string;
  subtitle: string;
  avatar?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  composer: ReactNode;
}) {
  const goBack = useContext(ChatBackContext);
  return (
    <section className="conversation">
      <header className="conversation-header">
        {goBack && (
          <button
            className="chat-back"
            aria-label="Back to Messages"
            onClick={goBack}
          >
            <ArrowLeft size={22} />
          </button>
        )}
        <div className="conversation-avatar">
          {avatar ?? <MessageCircle size={22} />}
        </div>
        <div className="conversation-heading">
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        {action}
      </header>
      {children}
      {composer}
    </section>
  );
}

export function ChatLog({
  messages,
  me,
  name,
  bucket,
  notice,
  error,
  renderExtra,
  mentionType,
  pending,
}: {
  messages: ChatMessage[];
  me: string;
  name?: (sender: string) => string;
  bucket?: MediaBucket;
  notice: string;
  error?: string;
  renderExtra?: (message: ChatMessage) => ReactNode;
  mentionType?: MentionType;
  pending?: boolean;
}) {
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const last = messages.at(-1);
  const lastId = last?.id;
  const lastMine = last?.sender === me;
  useEffect(() => {
    const node = log.current;
    if (node && (follow.current || lastMine))
      node.scrollTop = node.scrollHeight;
  }, [lastId, lastMine]);
  return (
    <div
      className="conversation-log"
      role="log"
      aria-label="Conversation messages"
      ref={log}
      onScroll={(event) => {
        const node = event.currentTarget;
        follow.current =
          node.scrollHeight - node.scrollTop - node.clientHeight < 72;
      }}
    >
      <p className="conversation-note">
        <LockKeyhole size={13} />
        {notice}
      </p>
      {error && (
        <p className="conversation-note" role="alert">
          {error}
        </p>
      )}
      {!messages.length && (
        <p className="conversation-note">
          Send a message to get things started.
        </p>
      )}
      {messages.map((message, index) => {
        const mine = message.sender === me;
        const date = new Date(message.sent_at);
        const previous = messages[index - 1];
        const day = date.toDateString();
        const newDay =
          !previous || new Date(previous.sent_at).toDateString() !== day;
        return (
          <div key={message.id} className="conversation-item">
            {newDay && (
              <time className="chat-day" dateTime={message.sent_at}>
                {day === new Date().toDateString()
                  ? "Today"
                  : date.toLocaleDateString([], {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
              </time>
            )}
            <article className={"chat-bubble" + (mine ? " mine" : "")}>
              {!mine &&
                name &&
                (newDay || previous?.sender !== message.sender) && (
                  <b>{name(message.sender)}</b>
                )}
              {bucket && message.attachment_path && (
                <FileLink
                  bucket={bucket}
                  path={message.attachment_path}
                  name={message.attachment_name ?? "Attachment"}
                  inline
                />
              )}
              {message.body && <Markdown>{message.body}</Markdown>}
              {renderExtra?.(message)}
              {mentionType &&
                message.body &&
                /@kesar\b/i.test(message.body) && (
                  <KesarReply type={mentionType} id={message.id} mine={mine} />
                )}
              <time dateTime={message.sent_at}>
                {date.toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                })}
                {mine && <Check size={14} aria-label="Sent" />}
              </time>
            </article>
          </div>
        );
      })}
      {pending && (
        <div className="chat-typing" role="status" aria-label="Kesar is typing">
          <span>Kesar is typing</span>
          <i />
          <i />
          <i />
        </div>
      )}
    </div>
  );
}
