import { useState } from "react";
import type { FormEvent } from "react";
import { Camera, Send } from "lucide-react";

export default function Publish({
  story,
  publish,
}: {
  story: boolean;
  publish: (text: string, image?: string) => void;
}) {
  const [text, setText] = useState("");
  const [image, setImage] = useState<string>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function select(file?: File) {
    setImage(undefined);
    setError("");
    if (!file) return;
    setBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const source = new Image();
      source.src = url;
      await source.decode();
      const scale = Math.min(1, 900 / Math.max(source.width, source.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(source.width * scale));
      canvas.height = Math.max(1, Math.round(source.height * scale));
      canvas
        .getContext("2d")!
        .drawImage(source, 0, 0, canvas.width, canvas.height);
      setImage(canvas.toDataURL("image/jpeg", 0.76));
    } catch {
      setError("Choose a photo your device can open, such as JPEG or PNG.");
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || (!text.trim() && !image)) return;
    try {
      publish(text.trim(), image);
    } catch {
      setError(
        "Device storage is full. Try a smaller photo or publish just the text.",
      );
    }
  }
  return (
    <form className="s-compose" onSubmit={submit}>
      <label>
        {story ? "Your story · visible for 24 hours" : "What’s on your mind?"}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={600}
        />
      </label>
      <label className="photo-picker">
        <span>
          <Camera size={17} /> Add a photo
        </span>
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          onChange={(e) => select(e.target.files?.[0])}
        />
      </label>
      {image && (
        <img className="photo-preview" src={image} alt="Selected photo" />
      )}
      {error && <p role="alert">{error}</p>}
      <button className="solid" disabled={busy || (!text.trim() && !image)}>
        {busy ? "Preparing photo…" : "Publish"}
        <Send size={15} />
      </button>
    </form>
  );
}
