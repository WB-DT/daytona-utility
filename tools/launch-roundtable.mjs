#!/usr/bin/env node
// Starts the local round-table server on 127.0.0.1:4417 when needed,
// then opens the round-table page in the default browser.
//
// Usage:
//   roundtable.cmd [--no-open] [--port 4417] [--check]

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { get } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HOST = '127.0.0.1';
const argv = process.argv.slice(2);
const noOpen = argv.includes('--no-open');
const checkOnly = argv.includes('--check');
const portIndex = argv.indexOf('--port');
const requestedPort = portIndex >= 0 ? Number(argv[portIndex + 1]) : 4417;
const PORT = Number.isInteger(requestedPort) && requestedPort > 0 && requestedPort < 65536 ? requestedPort : 4417;
const pageUrl = `http://${HOST}:${PORT}/agent-roundtable.html`;
const healthUrl = `http://${HOST}:${PORT}/api/health`;
const PROBE_TIMEOUT_MS = 1200;

function serverUp() {
  return new Promise(done => {
    let settled = false;
    const finish = value => {
      if (settled) return;
      settled = true;
      done(value);
    };
    const req = get(healthUrl, { agent: false, headers: { connection: 'close' } }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          const data = JSON.parse(body);
          finish(res.statusCode === 200 && data?.ok === true && data?.service === 'agent-roundtable');
        } catch {
          finish(false);
        }
      });
      res.on('error', () => finish(false));
    });
    req.setTimeout(PROBE_TIMEOUT_MS, () => req.destroy(new Error('timeout')));
    req.on('error', () => finish(false));
    req.on('close', () => finish(false));
  });
}

function startServer() {
  const server = join(ROOT, 'tools', 'agent-roundtable-server.mjs');
  if (!existsSync(server)) {
    console.error(`Could not find ${server}. Keep this launcher in the project tools folder.`);
    return null;
  }
  try {
    const child = spawn(process.execPath, [server, '--port', String(PORT)], {
      cwd: ROOT,
      env: { ...process.env, ROUNDTABLE_PORT: String(PORT) },
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    });
    child.on('error', () => {});
    child.unref();
    return child;
  } catch (error) {
    console.error(`Could not start the round table: ${error?.message || error}`);
    return null;
  }
}

function openPage(url) {
  let child;
  if (process.platform === 'win32') {
    child = spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true });
  } else if (process.platform === 'darwin') {
    child = spawn('open', [url], { detached: true, stdio: 'ignore' });
  } else {
    child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
  }
  child.on('error', () => {});
  child.unref();
}

async function waitForServer(timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await serverUp()) return true;
    await new Promise(done => setTimeout(done, 250));
  }
  return false;
}

const upBefore = await serverUp();
if (checkOnly) {
  console.log(`Round table: ${pageUrl} (${upBefore ? 'running' : 'not running'})`);
  console.log(`Browser open: ${noOpen ? 'off' : 'on'}`);
} else {
  let ready = upBefore;
  if (ready) {
    console.log(`Round table is already running at ${pageUrl}.`);
  } else {
    if (!startServer()) {
      process.exitCode = 1;
    } else {
      console.log(`Starting the round table at ${pageUrl} ...`);
      ready = await waitForServer();
      if (!ready) {
        console.error(`The round table did not answer on ${pageUrl}. Check that port ${PORT} is free, or run "node tools/agent-roundtable-server.mjs" to see the error.`);
        process.exitCode = 1;
      } else {
        console.log('Round table is ready.');
      }
    }
  }
  if (ready && !noOpen) {
    openPage(pageUrl);
    console.log(`Opened ${pageUrl} in the default browser.`);
  }
}
