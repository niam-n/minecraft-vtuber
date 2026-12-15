// node scripts/check-server.mjs: the local server survives bad URLs, answers only to its own
// host name, and never serves the data folder or dotfiles.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import WebSocket from 'ws';

const PORT = 18000 + Math.floor(Math.random() * 1000);
const root = new URL('../', import.meta.url);
const marker = new URL('data/check-server.txt', root);
const server = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((resolve, reject) => {
  server.stdout.on('data', (d) => d.includes('running') && resolve());
  server.on('exit', (code) => reject(new Error(`server exited (${code})`)));
});
fs.writeFileSync(marker, 'private');

// Raw requests, so the path and Host header go out exactly as written.
const get = (path, host = `localhost:${PORT}`) => new Promise((resolve, reject) => {
  http.get({ port: PORT, host: '127.0.0.1', path, headers: { Host: host } }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject);
});
const ws = (host) => new Promise((resolve) => {
  const s = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { Host: host } });
  s.on('open', () => { s.close(); resolve('open'); });
  s.on('error', () => resolve('refused'));
});

try {
  assert.equal(await get('/%'), 400);
  assert.equal(await get('/index.html'), 200, 'server still up after a malformed URL');
  assert.equal(await get('/index.html', `127.0.0.1:${PORT}`), 200);
  assert.equal(await get('/index.html', `evil.example:${PORT}`), 421);
  assert.equal(await get('/api/state', 'evil.example'), 421);
  assert.equal(await get('/data/check-server.txt'), 404);
  assert.equal(await get('/vendor/three/../../data/check-server.txt'), 404);
  assert.equal(await get('/.gitignore'), 404);
  assert.equal(await ws(`localhost:${PORT}`), 'open');
  assert.equal(await ws(`evil.example:${PORT}`), 'refused');
  console.log('ok: server rejects bad URLs, foreign hosts, data and dotfiles');
} finally {
  fs.rmSync(marker, { force: true });
  server.kill();
}
