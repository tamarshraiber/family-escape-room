/**
 * Turns a relative media path from a game pack into a full address.
 * Media lives behind `mediaBaseUrl` (a path on the backend today, a CDN later),
 * so moving it is a config change.
 */

/** Pictures may have an address of their own; everything else uses mediaBaseUrl. */
export function baseFor({ mediaBaseUrl, imageBaseUrl }, path) {
  return imageBaseUrl && /[.](jpe?g|png|webp|gif|svg)$/i.test(path) ? imageBaseUrl : mediaBaseUrl;
}

/**
 * @param {string} backendUrl   Where the backend lives (frontend/config.js).
 * @param {string} mediaBaseUrl From the backend config: a path like "/media" or a full address.
 * @param {string} path         Relative path from a manifest or story.
 */
export function mediaUrl(backendUrl, mediaBaseUrl, path) {
  const base = mediaBaseUrl.startsWith('/') ? `${backendUrl}${mediaBaseUrl}` : mediaBaseUrl;
  return `${base.replace(/\/+$/, '')}/${path}`;
}
