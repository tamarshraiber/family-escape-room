import { BACKEND_URL } from '../config.js';

/** The backend refused or failed; `message` is the server's explanation when it gave one. */
export class ApiError extends Error {}

async function readError(response, path) {
  try {
    const body = await response.json();
    if (body.error) return body.error;
  } catch {
    // no readable body: fall through to the generic message
  }
  return `${path} answered ${response.status}`;
}

/**
 * @param {string} path e.g. "/api/languages"
 * @returns {Promise<any>}
 */
export async function fetchApi(path) {
  const response = await fetch(`${BACKEND_URL}${path}`);
  if (!response.ok) throw new ApiError(await readError(response, path));
  return response.json();
}

/**
 * @param {string} path
 * @param {unknown} body sent as JSON
 * @returns {Promise<any>}
 */
export async function postApi(path, body) {
  const response = await fetch(`${BACKEND_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new ApiError(await readError(response, path));
  return response.json();
}
