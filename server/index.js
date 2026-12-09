import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createZoomAdapter } from './zoom.js';
import { handleApi } from './api.js';

const assets = new Set(['index.html', 'styles.css', 'app.js', 'adapter.js', 'demo-data.js', 'decision-questions.js', 'request-inspector.js', 'voice.js', 'apple.webp', 'banana.webp', 'orange.webp',
  'driver-tour.js', 'driver-1.14.0.js', 'driver-1.14.0.css', 'driver-1.14.0-license.txt']);
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.txt': 'text/plain' };

export function buildServer(env = process.env, zoom = createZoomAdapter(env)) {
  return createServer(async (req, res) => {
    const send = (status, body) => res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path.startsWith('/api/')) {
      const response = await handleApi({
        path, method: req.method, contentType: req.headers['content-type'], stream: req.iterator({ destroyOnReturn: false })
      }, zoom, { walkthroughEnabled: env.WALKTHROUGH_ENABLED === 'true' });
      const headers = Object.fromEntries(response.headers);
      if (response.status === 413) headers.Connection = 'close';
      return res.writeHead(response.status, headers).end(await response.text());
    }
    const asset = path === '/' ? 'index.html' : path.slice(1);
    if (!['GET', 'HEAD'].includes(req.method) || !assets.has(asset)) return send(404, { error: 'Not found.' });
    try {
      const data = await readFile(new URL(`../dist/${asset}`, import.meta.url));
      res.writeHead(200, { 'Content-Type': types[extname(asset)], 'X-Content-Type-Options': 'nosniff' });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      send(404, { error: 'Not found.' });
    }
  });
}

if (import.meta.main) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  buildServer().listen(port, host, () => console.log(`Decisions in Action listening on ${host}:${port}`));
}
