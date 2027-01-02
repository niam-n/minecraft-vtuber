// node scripts/check-cape-server.mjs: the cape routes refuse bad ids, unknown capes and other websites,
// all without touching the internet.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

process.env.PORT = '8491';
process.env.VTUBER_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'cape-check-'));
const { ready } = createRequire(import.meta.url)('../server.js');
await ready;

const get = (p, headers = {}) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port: 8491, path: p, headers }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject);
});

assert.equal(await get('/api/cape/..%2F..%2Fstate.json'), 400, 'path in cape id');
assert.equal(await get('/api/cape/NOTAHASH'), 400, 'bad cape id');
assert.equal(await get(`/api/cape/${'ab'.repeat(32)}`), 404, 'unknown cape is never downloaded');
assert.equal(await get('/api/capes', { 'Sec-Fetch-Site': 'cross-site' }), 403, 'other website: list');
assert.equal(await get(`/api/cape/${'ab'.repeat(32)}`, { 'Sec-Fetch-Site': 'cross-site' }), 403, 'other website: cape');
assert.equal(fs.readdirSync(path.join(process.env.VTUBER_DATA, 'capes')).length, 0, 'nothing saved');
fs.rmSync(process.env.VTUBER_DATA, { recursive: true, force: true });
console.log('ok: cape server checks');
process.exit(0);
