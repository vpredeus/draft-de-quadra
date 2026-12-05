import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { extname } from 'node:path';
import { roomHandler } from './rooms.mjs';
import { memoryStore } from './store.mjs';

const handleRoom = roomHandler(memoryStore());
const publicFiles = new Set(['/index.html', '/styles.css', '/app.js', '/online.js', '/game.js', '/players.js']);
const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

async function serve(request, response) {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/api/room') {
    const init = { method: request.method, headers: request.headers };
    if (request.method === 'POST') {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of request) {
        bytes += chunk.length;
        if (bytes > 2048) {
          response.writeHead(413, { Connection: 'close' }).end();
          return;
        }
        chunks.push(chunk);
      }
      init.body = Buffer.concat(chunks);
    }
    const result = await handleRoom(new Request(url, init));
    response.writeHead(result.status, Object.fromEntries(result.headers));
    Readable.fromWeb(result.body).pipe(response);
    return;
  }
  const requested = decodeURIComponent(url.pathname);
  const path = requested === '/' ? '/index.html' : requested;
  const mime = mimeTypes[extname(path)];
  if ((!publicFiles.has(path) && !/^\/assets\/(?:[\w.-]+\/)*[\w.-]+$/.test(path))
    || path.includes('..') || !mime) {
    response.writeHead(404).end();
    return;
  }
  const file = new URL(`..${path}`, import.meta.url);
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'Content-Type': mime, 'Content-Length': info.size });
  createReadStream(file).on('error', () => response.destroy()).pipe(response);
}

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);
const server = createServer((request, response) => {
  serve(request, response).catch(() => {
    if (response.headersSent) response.destroy();
    else response.writeHead(400).end();
  });
});
server.listen(port, host, () => console.log(`Draft de Quadra em http://${host}:${server.address().port}`));
