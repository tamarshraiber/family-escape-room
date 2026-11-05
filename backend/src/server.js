import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { createApp } from './app.js';
import { loadConfig } from './config/loadConfig.js';
import { listGames } from './games/loadGamePack.js';
import { loadLocales } from './i18n/locales.js';

// Load and validate everything first: a broken file should stop the server at startup.
const config = loadConfig();
const locales = loadLocales(config.localesDir);
if (!(config.defaultLanguage in locales)) {
  throw new Error(`defaultLanguage "${config.defaultLanguage}" has no file in "${config.localesDir}"`);
}
const games = listGames(config.gamesDir);

const httpServer = createServer(createApp({ config, locales, games }));

// Live game events will be registered here in the engine stage; for now it only accepts connections.
new Server(httpServer, { cors: { origin: config.corsOrigins } });

httpServer.listen(config.port, () => {
  console.log(`Backend listening on port ${config.port} (${games.length} game(s))`);
});
