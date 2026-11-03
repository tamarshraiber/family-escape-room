import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { createApp } from './app.js';
import { loadConfig } from './config/loadConfig.js';
import { loadLocales } from './i18n/locales.js';

const UI_LOCALES_DIR = fileURLToPath(new URL('../../locales/', import.meta.url));

const config = await loadConfig();
const locales = await loadLocales(UI_LOCALES_DIR);

const httpServer = createServer(createApp({ config, locales }));
// Game events are added by the engine in the next stage.
new Server(httpServer, { cors: { origin: config.allowedOrigins } });

httpServer.listen(config.port, () => console.log(`Backend listening on port ${config.port}`));
