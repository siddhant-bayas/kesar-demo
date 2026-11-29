import { useEffect, useState } from "react";
import { ImagePlus } from "lucide-react";
import { imageTypes } from "./lib/media";

export default function ImagePicker({
  label,
  file,
  onChange,
  disabled,
}: {
  label: string;
  file?: File;
  onChange: (file?: File) => void;
  disabled?: boolean;
}) {
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{ file: File; url: string }>();
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );
  return (
    <div className="picked-photo">
      <label className="image-picker">
        <ImagePlus size={19} />
        <span>{file ? "Replace " + label.toLowerCase() : label}</span>
        <input
          type="file"
          aria-label={label}
          accept={imageTypes.join(",")}
          disabled={disabled}
          onChange={(event) => {
            const next = event.target.files?.[0];
            event.target.value = "";
            if (!next) return;
            if (
              !imageTypes.includes(next.type) ||
              !next.size ||
              next.size > 10 * 1024 * 1024
            ) {
              setError("Choose a JPEG, PNG, or WebP image under 10 MB.");
              return;
            }
            setError("");
            setPreview({ file: next, url: URL.createObjectURL(next) });
            onChange(next);
          }}
        />
      </label>
      {preview && file === preview.file && (
        <>
          <img src={preview.url} alt={label + " preview"} />
          <button
            type="button"
            className="soft"
            disabled={disabled}
            onClick={() => {
              setPreview(undefined);
              onChange(undefined);
            }}
          >
            Remove image
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
