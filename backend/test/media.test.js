import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from '../src/app.js';
import { makeTempDir, sample } from './helpers.js';

/** Starts the API on a free port, runs the check, and closes it again. */
async function withServer(config, check) {
  const app = createApp({ config, locales: {}, games: [], sessionService: {} });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    await check(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.close();
  }
}

describe('media files', () => {
  it('serves a file from mediaDir, including a part of it (videos seek)', async () => {
    const mediaDir = makeTempDir();
    writeFileSync(join(mediaDir, 'clip.mp4'), '0123456789');
    await withServer({ ...sample.config, mediaDir }, async (url) => {
      const whole = await fetch(`${url}/media/clip.mp4`);
      assert.equal(whole.status, 200);
      assert.equal(await whole.text(), '0123456789');
      const part = await fetch(`${url}/media/clip.mp4`, { headers: { Range: 'bytes=2-4' } });
      assert.equal(part.status, 206);
      assert.equal(await part.text(), '234');
    });
  });

  it('answers "not found" for a missing file or folder, and never leaves the folder', async () => {
    await withServer({ ...sample.config, mediaDir: join(makeTempDir(), 'nothing-here') }, async (url) => {
      assert.equal((await fetch(`${url}/media/clip.mp4`)).status, 404);
      assert.notEqual((await fetch(`${url}/media/..%2f..%2fpackage.json`)).status, 200);
    });
  });

  it('serves nothing when the media lives at another address', async () => {
    const mediaDir = makeTempDir();
    writeFileSync(join(mediaDir, 'clip.mp4'), 'x');
    await withServer({ ...sample.config, mediaBaseUrl: 'https://cdn.example.com', mediaDir }, async (url) => {
      assert.equal((await fetch(`${url}/media/clip.mp4`)).status, 404);
    });
  });
});
