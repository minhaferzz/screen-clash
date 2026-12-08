import "server-only";
import sharp from "sharp";
import { AVATAR_MAX_BYTES, AVATAR_SIZE } from "./avatar-shared";

export * from "./avatar-shared";

/**
 * Turn an uploaded photo into what we store: upright, cropped to a centered square,
 * AVATAR_SIZE px, WebP, metadata stripped. Returns null if it isn't an image sharp can
 * read (or is too big to bother trying).
 */
export async function toAvatar(file: File): Promise<Buffer | null> {
  if (file.size === 0 || file.size > AVATAR_MAX_BYTES) return null;
  try {
    return await sharp(Buffer.from(await file.arrayBuffer()), {
      // A 256 px square needs nothing like 100 megapixels; refuse decompression bombs.
      limitInputPixels: 50_000_000,
      animated: false,
    })
      .rotate()
      .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover", position: "centre" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return null;
  }
}

/** Where a user's photo is served; the version busts browser caches when it changes. */
export const avatarPath = (userId: number, version: number) => `/avatars/${userId}?v=${version}`;
