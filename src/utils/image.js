/** Resize unsigned Cloudinary uploads; keep local, signed and other URLs intact. */
export function thumbnailUrl(src, width = 160) {
  if (typeof src !== 'string') return src;
  return src.replace(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?!s--)/,
    `$1c_limit,w_${width},f_auto,q_auto/`);
}
