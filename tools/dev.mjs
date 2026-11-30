// Runs the game on your own computer: the backend on port 3000 and the website
// on port 5173. Usage (from the project folder): node tools/dev.mjs
import { spawn } from 'node:child_process';
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = 5173;
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const FRONTEND = join(ROOT, 'frontend');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

const backend = spawn(process.execPath, ['src/server.js'], { cwd: join(ROOT, 'backend'), stdio: 'inherit' });
backend.on('exit', (code) => process.exit(code ?? 1));
process.on('exit', () => backend.kill());

createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const file = normalize(join(FRONTEND, pathname === '/' ? 'index.html' : pathname));
  try {
    if (!file.startsWith(FRONTEND + sep) || !statSync(file).isFile()) throw new Error('not found');
    response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(PORT, 'localhost', () => console.log(`Open the game at http://localhost:${PORT}`));
