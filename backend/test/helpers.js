import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** @returns {Promise<string>} a fresh empty temp folder */
export function makeTempDir() {
  return mkdtemp(path.join(tmpdir(), 'escape-room-'));
}

/**
 * Writes a nested file tree: keys are relative paths, values are JSON-serialisable data.
 * @param {string} root
 * @param {Record<string, unknown>} files
 */
export async function writeJsonFiles(root, files) {
  for (const [relative, data] of Object.entries(files)) {
    const full = path.join(root, relative);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, JSON.stringify(data));
  }
}

export const validConfig = {
  port: 3000,
  allowedOrigins: ['http://localhost:5173'],
  mediaBaseUrl: '/media',
  defaultLanguage: 'en',
  childLevels: ['easy', 'medium', 'hard'],
  hintPolicies: ['off', 'onRequest', 'automatic'],
  gameLengths: { 45: 4, 60: 6 },
};

export const enLocale = {
  meta: { name: 'English', dir: 'ltr' },
  strings: { 'a.title': 'Title', 'a.hello': 'Hello {name}' },
};

export const heLocale = {
  meta: { name: 'עברית', dir: 'rtl' },
  strings: { 'a.title': 'כותרת', 'a.hello': 'שלום {name}' },
};

/** A minimal valid game pack, keyed by relative path, for a game folder named `sample`. */
export function samplePackFiles() {
  return {
    'manifest.json': {
      id: 'sample',
      title: { en: 'Sample', he: 'דוגמה' },
      description: { en: 'A sample game', he: 'משחק לדוגמה' },
      languages: ['en', 'he'],
    },
    'story.json': {
      intro: { textKey: 'a.title' },
      stops: [{ id: 'first-stop', titleKey: 'a.title', scene: { textKey: 'a.hello', media: 'media/one.mp4' } }],
      finale: { textKey: 'a.title' },
    },
    'locales/en.json': enLocale,
    'locales/he.json': heLocale,
    'questions/en.json': [],
    'questions/he.json': [],
  };
}
