import { fetchApi } from './api.js';
import { initI18n, t } from './i18n.js';
import { renderLanguagePicker } from './languagePicker.js';
import { renderHub } from './hub.js';

const statusElement = document.getElementById('status');
const pickerElement = document.getElementById('language-picker');
const hubElement = document.getElementById('hub');

let statusKey = 'status.connecting';
let statusState = 'pending';
let games = [];
let mediaBaseUrl = '';
let currentLanguage = '';

function showStatus(key, state) {
  statusKey = key;
  statusState = state;
  statusElement.textContent = t(key);
  statusElement.dataset.state = state;
}

function showHub() {
  renderHub(hubElement, games, { language: currentLanguage, mediaBaseUrl });
}

try {
  const { languages, current } = await initI18n();
  currentLanguage = current;
  renderLanguagePicker(pickerElement, languages, current, (code) => {
    currentLanguage = code;
    showStatus(statusKey, statusState);
    showHub();
  });
  showStatus('status.connecting', 'pending');
  const config = await fetchApi('/api/config');
  mediaBaseUrl = config.mediaBaseUrl;
  games = await fetchApi('/api/games');
  showStatus('status.connected', 'ok');
  showHub();
} catch {
  showStatus('status.error', 'error');
}
