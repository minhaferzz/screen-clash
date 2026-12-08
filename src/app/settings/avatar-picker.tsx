"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { AVATAR_MAX_BYTES, AVATAR_UPLOAD_EDGE } from "@/lib/avatar-shared";
import { removeAvatar, uploadAvatar } from "../actions";

/** Your photo in Settings: pick one (shrunk here, then cropped and stored by the server) or go back to initials. */
export function AvatarPicker({
  userId,
  name,
  url,
}: {
  userId: number;
  name: string;
  url: string | null;
}) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function upload(file: File) {
    setError(null);
    start(async () => {
      const small = await shrink(file);
      if (!small) {
        setError("That photo is too big or isn't an image. Try a JPEG or PNG.");
        return;
      }
      const form = new FormData();
      form.set("photo", small);
      const res = await uploadAvatar(form);
      if (res.error) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-4">
      <Avatar
        userId={userId}
        name={name}
        url={url}
        size="lg"
        className={pending ? "opacity-50" : ""}
      />
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            className="btn-secondary"
            disabled={pending}
            onClick={() => input.current?.click()}
          >
            {pending ? "Saving…" : url ? "Change photo" : "Add a photo"}
          </button>
          {url && !pending && (
            <button
              type="button"
              className="text-sm text-muted underline hover:text-foreground"
              onClick={() =>
                start(async () => {
                  await removeAvatar();
                  router.refresh();
                })
              }
            >
              Remove
            </button>
          )}
        </div>
        <p className="text-xs text-muted">
          {error ?? "Shown next to your name. It's cropped to a circle."}
        </p>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // so picking the same file again still fires
          if (file) upload(file);
        }}
      />
    </div>
  );
}

/**
 * Shrink a photo to fit AVATAR_UPLOAD_EDGE before sending it, so phone photos (often 5 MB+)
 * upload fast and fit under the server's limit. Falls back to the original if the browser
 * can't decode it but it's already small enough; null if neither works.
 */
async function shrink(file: File): Promise<File | null> {
  try {
    const bitmap = await createImageBitmap(file); // applies the photo's rotation
    const scale = Math.min(1, AVATAR_UPLOAD_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    if (blob) return new File([blob], "photo.jpg", { type: "image/jpeg" });
  } catch {
    // Not decodable here; the server may still manage it.
  }
  return file.size <= AVATAR_MAX_BYTES ? file : null;
}
