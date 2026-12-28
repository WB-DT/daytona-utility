#!/usr/bin/env node
// Fails when the total size of roundtable-published/media exceeds 20 MB.
// Use in CI or as a pre-commit check.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MEDIA_DIR = join(ROOT, 'roundtable-published', 'media');
const LIMIT = 20 * 1024 * 1024;

function walk(dir, out) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile()) out.push(full);
  }
}

const files = [];
walk(MEDIA_DIR, files);
let total = 0;
for (const f of files) {
  try { total += statSync(f).size; } catch (e) {}
}
console.log(`Round-table media: ${files.length} files, ${(total / (1024 * 1024)).toFixed(2)} MB (limit 20 MB).`);
if (total > LIMIT) {
  console.error(`FAIL: media size ${total} bytes exceeds limit ${LIMIT} bytes.`);
  process.exitCode = 1;
}
