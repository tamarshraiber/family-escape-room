import { fetchApi } from './api.js';
import { initI18n, t } from './i18n.js';
import { renderHub } from './hub.js';
import { renderToolbar } from './toolbar.js';

const statusElement = document.getElementById('status');
const toolbarElement = document.getElementById('toolbar');
const hubElement = document.getElementById('hub');

let games = [];
let mediaBaseUrl = '';
let currentLanguage = '';

function showStatus(key, state) {
  statusElement.textContent = t(key);
  statusElement.dataset.state = state;
}

function showHub() {
  renderHub(hubElement, games, { language: currentLanguage, mediaBaseUrl });
}

try {
  const { current } = await initI18n();
  currentLanguage = current;
  // This is the home page, so the row has no home button.
  renderToolbar(toolbarElement, { home: false });
  showStatus('status.connecting', 'pending');
  const config = await fetchApi('/api/config');
  mediaBaseUrl = config.mediaBaseUrl;
  games = await fetchApi('/api/games');
  showStatus('status.connected', 'ok');
  showHub();
} catch {
  showStatus('status.error', 'error');
}
