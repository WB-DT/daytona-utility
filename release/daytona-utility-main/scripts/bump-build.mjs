#!/usr/bin/env node
// The portal ships as static files: index.html names the build in data-build and cache-busts the
// bundles with ?v=<version>. Three hand-edited strings drifted apart in the past, so they are
// written and checked here instead.
//
//   node scripts/bump-build.mjs --check          verify all three references agree
//   node scripts/bump-build.mjs v524.100-render  set data-build and both ?v= values
//
// The asset query keeps the numeric version only (e.g. 524.100); data-build carries the label.
import { readFileSync, writeFileSync } from 'node:fs';

const INDEX = new URL('../index.html', import.meta.url);
const ASSETS = ['performance-review-core.v524.js', 'performance-review-components.v524.js', 'performance-review-v525.js'];
const html = readFileSync(INDEX, 'utf8');

const buildMatch = html.match(/data-build="(v[^"]+)"/);
if (!buildMatch) fail('index.html has no data-build attribute');

function assetVersions() {
  return ASSETS.map(name => {
    const pattern = new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\?v=([0-9.]+)', 'g');
    const found = [...html.matchAll(pattern)].map(m => m[1]);
    return { name, found };
  });
}

if (process.argv.includes('--check')) {
  const problems = [];
  const versions = assetVersions();
  for (const { name, found } of versions) {
    if (found.length === 0) problems.push(`${name} is not referenced with ?v=`);
    const unique = [...new Set(found)];
    if (unique.length > 1) problems.push(`${name} is referenced with disagreeing versions: ${unique.join(', ')}`);
  }
  const all = [...new Set(versions.flatMap(v => v.found))];
  if (all.length > 1) problems.push(`bundles disagree on the asset version: ${all.join(', ')}`);
  if (problems.length) fail(problems.join('\n'));
  console.log(`Build references agree: ${buildMatch[1]} (assets v=${all[0] ?? 'n/a'})`);
  process.exit(0);
}

const label = process.argv[2];
if (!label || !/^v\d/.test(label)) fail('Pass the build label, e.g. node scripts/bump-build.mjs v524.100-render-reconcile');
const numeric = label.slice(1).split('-')[0];
if (!/^\d+(\.\d+)*$/.test(numeric)) fail(`Build label "${label}" must start with a numeric version (e.g. v524.100-name)`);

let out = html.replace(/data-build="v[^"]+"/, `data-build="${label}"`);
for (const name of ASSETS) {
  const pattern = new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\?v=[0-9.]+', 'g');
  out = out.replace(pattern, `${name}?v=${numeric}`);
}
writeFileSync(INDEX, out);
console.log(`Set ${label} (assets v=${numeric}) in index.html`);

function fail(message) {
  console.error(`build-version: ${message}`);
  process.exit(1);
}
