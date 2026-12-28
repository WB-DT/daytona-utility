#!/usr/bin/env node
// Local API for round-table publishing status and manual triggers.
// Endpoints:
//   GET  /api/publish-status   -> last publish info
//   POST /api/publish-now      -> trigger a publish now
//   GET  /api/health
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HOST = '127.0.0.1';
const args = process.argv.slice(2);
const portIdx = args.indexOf('--port');
const PORT = portIdx >= 0 && Number(args[portIdx + 1]) > 0 ? Number(args[portIdx + 1]) : (Number(process.env.ROUNDTABLE_API_PORT) || 4418);

let lastResult = { ok: null, at: null, reason: '' };
let running = false;

function triggerPublish() {
  if (running) return Promise.resolve({ ok: false, reason: 'already running' });
  running = true;
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, [join(ROOT, 'tools', 'roundtable-publish.mjs'), '--once'], {
      cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    });
    let out = '', err = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('close', code => {
      running = false;
      lastResult = { ok: code === 0, at: new Date().toISOString(), code, stdout: out.trim(), stderr: err.trim() };
      resolvePromise(lastResult);
    });
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  res.setHeader('content-type', 'application/json');
  res.setHeader('access-control-allow-origin', '*');
  if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return; }
  if (url.pathname === '/api/health') {
    res.end(JSON.stringify({ ok: true, service: 'roundtable-api', port: PORT }));
    return;
  }
  if (url.pathname === '/api/publish-status') {
    res.end(JSON.stringify({ ok: true, running, last: lastResult }));
    return;
  }
  if (url.pathname === '/api/publish-now' && req.method === 'POST') {
    const result = await triggerPublish();
    res.end(JSON.stringify(result));
    return;
  }
  res.statusCode = 404;
  res.end(JSON.stringify({ ok: false, error: 'not found' }));
});

server.listen(PORT, HOST, () => {
  console.log(`Round-table API listening on http://${HOST}:${PORT}`);
});
