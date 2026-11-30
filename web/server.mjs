import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(webRoot, '..');
const port = Number(process.env.PORT || 4173);
const host = '127.0.0.1';

const routes = new Map([
  ['/', { file: path.join(webRoot, 'index.html'), type: 'text/html; charset=utf-8' }],
  ['/styles.css', { file: path.join(webRoot, 'styles.css'), type: 'text/css; charset=utf-8' }],
  ['/engine.js', { file: path.join(webRoot, 'engine.js'), type: 'text/javascript; charset=utf-8' }],
  ['/scene.js', { file: path.join(webRoot, 'scene.js'), type: 'text/javascript; charset=utf-8' }],
  ['/world3d.js', { file: path.join(webRoot, 'world3d.js'), type: 'text/javascript; charset=utf-8' }],
  ['/vendor/three.module.min.js', { file: path.join(webRoot, 'vendor', 'three.module.min.js'), type: 'text/javascript; charset=utf-8' }],
  ['/vendor/three.core.min.js', { file: path.join(webRoot, 'vendor', 'three.core.min.js'), type: 'text/javascript; charset=utf-8' }],
  ['/game.js', { file: path.join(webRoot, 'game.js'), type: 'text/javascript; charset=utf-8' }],
  ['/api/building', { file: path.join(projectRoot, 'data', 'building.txt'), type: 'text/plain; charset=utf-8' }],
  ['/api/initial-state', { file: path.join(projectRoot, 'data', 'initial-state.txt'), type: 'text/plain; charset=utf-8' }],
]);

const server = http.createServer(async (request, response) => {
  if (request.method !== 'GET') {
    response.writeHead(405, { Allow: 'GET', 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Only GET requests are supported.');
    return;
  }

  const pathname = new URL(request.url, `http://${host}:${port}`).pathname;
  const route = routes.get(pathname);
  if (!route) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found.');
    return;
  }

  try {
    const body = await readFile(route.file);
    response.writeHead(200, {
      'Content-Type': route.type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(body);
  } catch (error) {
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(`Unable to read ${pathname}: ${error.message}`);
  }
});

server.listen(port, host, () => {
  console.log(`The Last Train web interface: http://${host}:${port}`);
  console.log('Press Ctrl+C to stop the server.');
});

server.on('error', (error) => {
  console.error(`Web server failed: ${error.message}`);
  process.exitCode = 1;
});
