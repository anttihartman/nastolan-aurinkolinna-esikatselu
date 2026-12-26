import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteDir = path.join(__dirname, 'site');
const port = Number(process.env.PORT || 4321);

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const legacyRedirects = {
  '/asunnot': '/',
  '/asunnot-kaikki': '/',
  '/palvelut': '/#palvelut',
  '/asuinalue': '/historia#asuinalue',
  '/yhteystiedot': '/#yhteystiedot',
  '/ajanvaraus': '/#palvelut',
  '/juhlavuosi': '/historia',
  '/satavuotta': '/historia'
};

function handleRequest(req, res) {
  const url = new URL(req.url || '/', `http://localhost:${port}`);
  let reqPath = decodeURIComponent(url.pathname);
  if (reqPath.length > 1 && reqPath.endsWith('/')) {
    reqPath = reqPath.slice(0, -1);
  }

  if (legacyRedirects[reqPath]) {
    res.writeHead(301, { Location: legacyRedirects[reqPath] });
    res.end();
    return;
  }

  const rel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const safeRel = path.normalize(rel).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(siteDir, safeRel);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    const htmlCandidate = `${filePath}.html`;
    if (fs.existsSync(htmlCandidate)) {
      filePath = htmlCandidate;
    } else if (fs.existsSync(path.join(filePath, 'index.html'))) {
      filePath = path.join(filePath, 'index.html');
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 — Sivua ei löytynyt');
      return;
    }
  }

  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(path.resolve(siteDir))) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 — Estetty');
    return;
  }

  const ext = path.extname(resolved).toLowerCase();
  res.writeHead(200, {
    'Content-Type': mimeTypes[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache'
  });
  fs.createReadStream(resolved).pipe(res);
}

// Listen on all IPv4 interfaces (0.0.0.0 -> localhost, WLAN, Tailscale) + IPv6 ::1
const serverV4 = http.createServer(handleRequest);
serverV4.listen(port, '0.0.0.0', () => {
  console.log(`Esikatselu (paikallinen): http://localhost:${port}/`);
  console.log(`Esikatselu (lähiverkko / Tailscale): kuuntelee osoitteessa 0.0.0.0:${port}`);
});

const serverV6 = http.createServer(handleRequest);
serverV6.on('error', () => {
  // Ignore if IPv6 is unavailable
});
serverV6.listen(port, '::1', () => {
  console.log(`Esikatselu (IPv6): http://[::1]:${port}/`);
});
