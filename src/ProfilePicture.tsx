import { privateImage } from "./lib/image-cache";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { supabase } from "./lib/supabase";
export default function ProfilePicture({
  path,
  name,
  fallback,
}: {
  path?: string | null;
  name: string;
  fallback: ReactNode;
}) {
  const [picture, setPicture] = useState<{ path: string; url: string }>();
  useEffect(() => {
    if (!path || !supabase) return;
    let active = true;
    let url = "";
    void privateImage("people-photos", path)
      .then((data) => {
        if (active) {
          url = URL.createObjectURL(data);
          setPicture({ path, url });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);
  return picture && picture.path === path ? (
    <img
      className="member-photo"
      src={picture.url}
      alt={name}
      loading="lazy"
      decoding="async"
    />
  ) : (
    fallback
  );
}
