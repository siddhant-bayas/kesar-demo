import { supabase } from "./supabase";
export type MediaBucket =
  | "event-files"
  | "event-gallery"
  | "people-files"
  | "feed-photos"
  | "story-photos"
  | "event-posters";
export const imageTypes = ["image/jpeg", "image/png", "image/webp"];
export const fileTypes = [...imageTypes, "application/pdf"];
const suffix: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
// Reduce display-photo transfer size on the device without another dependency.
export async function optimisePhoto(file: File): Promise<File> {
  if (
    !imageTypes.includes(file.type) ||
    typeof createImageBitmap === "undefined"
  )
    return file;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    if (bitmap.width * bitmap.height > 40_000_000)
      throw Error("Image too large");
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.82),
    );
    return blob && blob.size < file.size
      ? new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", {
          type: blob.type,
        })
      : file;
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}
export async function uploadMedia(
  bucket: MediaBucket,
  parent: string,
  participant: string | null,
  file: File,
) {
  const photosOnly = bucket !== "event-files" && bucket !== "people-files";
  const allowed = photosOnly ? imageTypes : fileTypes;
  if (
    !allowed.includes(file.type) ||
    !file.size ||
    file.size > 10 * 1024 * 1024
  )
    throw new Error(
      photosOnly
        ? "Choose a JPEG, PNG, or WebP image under 10 MB."
        : "Choose a supported photo or document under 10 MB.",
    );
  const prepared = photosOnly ? await optimisePhoto(file) : file;
  const path = [
    parent,
    participant,
    crypto.randomUUID() + "." + suffix[prepared.type],
  ]
    .filter(Boolean)
    .join("/");
  const { error } = await supabase!.storage
    .from(bucket)
    .upload(path, prepared, { contentType: prepared.type });
  if (error) throw error;
  return path;
}
