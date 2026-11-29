import { useEffect, useState } from "react";
import { TrashIcon, HardDrivesIcon } from "@phosphor-icons/react";
import { clearImageCache, imageCacheUsage } from "./lib/image-cache";
export default function DeviceStorage() {
  const [bytes, setBytes] = useState(0),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  useEffect(() => {
    void imageCacheUsage().then(setBytes);
  }, []);
  return (
    <section className="surface settings-group">
      <div style={{ padding: 20 }}>
        <h3>
          <HardDrivesIcon size={19} /> Images on this device
        </h3>
        <p style={{ fontSize: 13, lineHeight: 1.6 }}>
          Private photos are cached for up to 24 hours, within a 64 MB limit.
          Private access is rechecked regularly. Signing out clears this
          account’s cached images.
        </p>
        <button
          className="soft"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await clearImageCache();
            setBytes(0);
            setDone(true);
            setBusy(false);
          }}
        >
          <TrashIcon size={17} />
          {busy
            ? "Clearing…"
            : `Clear image cache (${(bytes / 1024 / 1024).toFixed(1)} MB)`}
        </button>
        {done && (
          <p role="status">
            Cached images cleared. Images will download again when you open
            them.
          </p>
        )}
      </div>
    </section>
  );
}
