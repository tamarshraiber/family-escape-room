import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { createApp } from './app.js';
import { loadConfig } from './config/loadConfig.js';
import { toHubEntry } from './games/hubEntry.js';
import { listGames, loadGamePack } from './games/loadGamePack.js';
import { loadLocales } from './i18n/locales.js';
import { createSessionService } from './sessions/sessionService.js';
import { createGameIntents } from './sockets/gameIntents.js';
import { registerSockets } from './sockets/registerSockets.js';

const MS_PER_SECOND = 1000;

// Load and validate everything first: a broken file should stop the server at startup.
const config = loadConfig();
const locales = loadLocales(config.localesDir);
if (!(config.defaultLanguage in locales)) {
  throw new Error(`defaultLanguage "${config.defaultLanguage}" has no file in "${config.localesDir}"`);
}
const games = listGames(config.gamesDir);

// Whole packs (with the correct answers) stay in memory on the server only.
const packs = Object.fromEntries(games.map((manifest) => [manifest.id, loadGamePack(config.gamesDir, manifest.id)]));
const sessionService = createSessionService({ packs, config });
const hubGames = Object.values(packs).map(toHubEntry);

const httpServer = createServer(createApp({ config, locales, games: hubGames, sessionService }));

const io = new Server(httpServer, { cors: { origin: config.corsOrigins } });
const sockets = registerSockets(io, createGameIntents(sessionService), sessionService);
setInterval(() => sockets.pushLiveStates(), config.tickSeconds * MS_PER_SECOND);

httpServer.listen(config.port, () => {
  console.log(`Backend listening on port ${config.port} (${games.length} game(s))`);
});
