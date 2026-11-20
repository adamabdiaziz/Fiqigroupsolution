/**
 * Zero-dependency static server for local preview: `npm run dev`.
 *
 * The site is plain static files, so this only needs to map a URL onto a file,
 * set a sane Content-Type, and refuse to serve anything outside the project.
 * Written by hand rather than pulled from npm to keep the dependency tree (and
 * its audit surface) empty.
 */
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat, readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT) || 5173;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

// Mirror production: the same security headers Vercel sends (vercel.json),
// and the /o/<slug> short campaign links.
const vercel = JSON.parse(await readFile(join(ROOT, 'vercel.json'), 'utf8').catch(() => '{}'));
const GLOBAL_HEADERS = Object.fromEntries(
  (vercel.headers || []).filter((h) => h.source === '/(.*)').flatMap((h) => h.headers.map((x) => [x.key, x.value])));

const server = createServer(async (req, res) => {
  try {
    for (const [k, v] of Object.entries(GLOBAL_HEADERS)) {
      // DEV_ALLOW_FRAMES=1: let local audit tools load pages in frames. Never set in production.
      if (process.env.DEV_ALLOW_FRAMES && k === 'X-Frame-Options') continue;
      res.setHeader(k, process.env.DEV_ALLOW_FRAMES && k === 'Content-Security-Policy' ? v.replace("frame-ancestors 'none'", "frame-ancestors 'self'") : v);
    }
    const { pathname } = new URL(req.url, 'http://localhost');
    const short = pathname.match(/^\/o\/([a-z0-9-]+)\/?$/);
    if (short) {
      // Locally there is no link-preview function; serve the page itself.
      const html = (await readFile(join(ROOT, 'olole.html'), 'utf8')).replace('<head>', '<head>\n<base href="/">');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
      return;
    }
    let rel = decodeURIComponent(pathname);
    if (rel.endsWith('/')) rel += 'index.html';

    // Keep the request inside ROOT: normalise first, then verify the result.
    const target = normalize(join(ROOT, rel));
    if (target !== ROOT.replace(/[\\/]$/, '') && !target.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }

    const info = await stat(target).catch(() => null);
    if (!info || info.isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>404</h1><p>Lama helin: ' + rel.replace(/[<&]/g, '') + '</p>');
      return;
    }

    res.writeHead(200, {
      'Content-Type': TYPES[extname(target).toLowerCase()] || 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': 'no-store',
    });
    createReadStream(target).pipe(res);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) res.writeHead(500);
    res.end('Server error');
  }
});

server.listen(PORT, () => {
  console.log(`Fiqi Group — dev server on http://localhost:${PORT}`);
  console.log(`  index:    http://localhost:${PORT}/`);
  console.log(`  ceelasha: http://localhost:${PORT}/diiwaanka-ceelasha.html`);
});
