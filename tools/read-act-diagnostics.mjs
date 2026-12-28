#!/usr/bin/env node
// Print the last failed Send to Masonville action from an exported ACT Diagnostics file.
// Usage: node tools/read-act-diagnostics.mjs ACT_Diagnostics_<date>.json

import fs from "node:fs";
import { pathToFileURL } from "node:url";

const FAILURE_ACTION = "masonville-send-note-failed";

function valueOr(value, fallback) {
  if (value === null || value === undefined || String(value).trim() === "") return fallback;
  return String(value);
}

export function findLastSendFailure(diagnostics) {
  const actions = Array.isArray(diagnostics?.actions) ? diagnostics.actions : [];
  return actions.filter((action) => action?.name === FAILURE_ACTION).at(-1) || null;
}

export function formatSendFailureReport(diagnostics) {
  const action = findLastSendFailure(diagnostics);
  if (!action) {
    return `No Send to Masonville failure (${FAILURE_ACTION}) was found in this diagnostics file.`;
  }
  const detail = action.detail || {};
  const alertText = valueOr(detail.message, "(not recorded)");
  const status = valueOr(detail.status, "(not recorded)");
  const accountId = valueOr(detail.accountId, "(not recorded)");
  const rawResponse = valueOr(detail.rawResponse, "(empty)");
  return [
    "Last Send to Masonville failure",
    `Alert text: ${alertText}`,
    `Status: ${status}`,
    `Account ID: ${accountId}`,
    `Raw response: ${rawResponse}`,
  ].join("\n");
}

function main(argv) {
  const file = argv[0];
  const usage = "Usage: node tools/read-act-diagnostics.mjs <ACT_Diagnostics_file.json>";
  if (!file) {
    console.error(usage);
    process.exitCode = 1;
    return;
  }
  if (file === "-h" || file === "--help") {
    console.log(usage);
    return;
  }

  let diagnostics;
  try {
    diagnostics = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch (error) {
    console.error(`Could not read diagnostics file: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const action = findLastSendFailure(diagnostics);
  console.log(formatSendFailureReport(diagnostics));
  if (!action) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
