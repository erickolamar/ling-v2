import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';

const root = resolve(process.env.LING_LOCAL_ROOT || 'dist-reprise-final3');
const port = Number(process.env.LING_LOCAL_PORT || 8081);
const host = process.env.LING_LOCAL_HOST || '0.0.0.0';

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json',
};

function safeResolve(relative) {
  const target = resolve(root, relative.replace(/^\/+/, ''));
  if (target !== root && !target.startsWith(root + sep)) return undefined;
  return target;
}

function pickFile(pathname) {
  const decoded = decodeURIComponent(pathname);
  const candidates = [];
  if (decoded === '/' || decoded === '') candidates.push('index.html');
  else {
    candidates.push(decoded);
    if (!extname(decoded)) candidates.push(`${decoded}.html`);
    candidates.push(`${decoded.replace(/\/+$/, '')}/index.html`);
  }
  for (const candidate of candidates) {
    const target = safeResolve(candidate);
    if (target && existsSync(target) && statSync(target).isFile()) return target;
  }
  const fallback = safeResolve('index.html');
  return fallback && existsSync(fallback) ? fallback : undefined;
}

const server = http.createServer((request, response) => {
  try {
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const file = pickFile(url.pathname);
    if (!file) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Fichier introuvable');
      return;
    }
    response.writeHead(200, {
      'Content-Type': mime[extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    createReadStream(file).pipe(response);
  } catch (error) {
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(error instanceof Error ? error.message : 'Erreur serveur');
  }
});

server.listen(port, host, () => {
  console.log(`Ling local: http://localhost:${port}`);
  console.log(`Racine: ${root}`);
});
