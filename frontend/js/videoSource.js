/**
 * Gives a video its source. Some networks (a content filter such as NetFree) let a
 * whole file be downloaded but refuse the partial requests a video player makes,
 * so the clip fails to play. When that happens the file is fetched once in full and
 * played from memory. Call this before any other "error" listener is added, so the
 * first failure is handled here and only a failed retry reaches the others.
 */

const ABSOLUTE_URL = /^https?:/i;

/**
 * @param {HTMLVideoElement} video
 * @param {string} url
 */
export function setVideoSource(video, url) {
  let retried = false;
  video.addEventListener('error', (event) => {
    if (retried || !ABSOLUTE_URL.test(url)) return;
    retried = true;
    event.stopImmediatePropagation();
    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.blob();
      })
      .then((blob) => { video.src = URL.createObjectURL(blob); })
      // The whole file could not be had either: now the clip really is missing.
      .catch(() => video.dispatchEvent(new Event('error')));
  });
  video.src = url;
}
