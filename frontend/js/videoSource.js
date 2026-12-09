/**
 * Gives a video its source. Some networks (a content filter such as NetFree) let a
 * whole file be downloaded but refuse the partial requests a video player makes,
 * and may do so only some of the time. When the player fails, the file is fetched
 * once in full and played from memory, from where it stopped, and a play request
 * made meanwhile simply waits for it, so the rest of the game never notices.
 * Call this before any other "error" listener is added, so the first failure is
 * handled here and only a failed retry reaches the others.
 */

const ABSOLUTE_URL = /^https?:/i;

/**
 * @param {HTMLVideoElement} video
 * @param {string} url
 */
export function setVideoSource(video, url) {
  let retried = false;
  let recovering = false;
  /** Whether the clip is meant to be running (play was asked and it has not been paused or ended). */
  let wantsPlay = false;
  /** Play requests that arrived while the clip was being downloaded whole. */
  let waiting = [];

  const nativePlay = video.play.bind(video);
  const nativePause = video.pause.bind(video);
  const settle = (outcome, error) => {
    const list = waiting;
    waiting = [];
    list.forEach(({ resolve, reject }) => (outcome === 'ok' ? resolve() : reject(error)));
  };
  const waitForRecovery = () => new Promise((resolve, reject) => waiting.push({ resolve, reject }));

  video.play = () => {
    wantsPlay = true;
    if (recovering) return waitForRecovery();
    // The failure itself reports after this call: the request then waits for the whole download.
    return nativePlay().catch((error) => {
      if (recovering) return waitForRecovery();
      throw error;
    });
  };
  video.pause = () => {
    wantsPlay = false;
    nativePause();
  };
  video.addEventListener('ended', () => { wantsPlay = false; });

  video.addEventListener('error', (event) => {
    if (retried || !ABSOLUTE_URL.test(url)) return;
    retried = true;
    recovering = true;
    event.stopImmediatePropagation();
    const resumeAt = video.currentTime;
    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.blob();
      })
      .then((blob) => {
        video.addEventListener('loadeddata', () => {
          if (resumeAt > 0) video.currentTime = resumeAt;
          recovering = false;
          if (!wantsPlay) return settle('ok');
          nativePlay().then(() => settle('ok'), (error) => settle('fail', error));
        }, { once: true });
        video.src = URL.createObjectURL(blob);
      })
      // The whole file could not be had either: now the clip really is missing.
      .catch((error) => {
        recovering = false;
        settle('fail', error);
        video.dispatchEvent(new Event('error'));
      });
  });
  video.src = url;
}
