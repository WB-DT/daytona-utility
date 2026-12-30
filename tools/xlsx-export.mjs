// Server-side entry point for the round-table tracker workbook export.
// The workbook builder lives in tools/roundtable/xlsx-builder.js so the same
// code runs in Node and in the browser Export XLSX button.
import builder from './roundtable/xlsx-builder.js';

export function buildTrackerWorkbook(options) {
  return Buffer.from(builder.buildTrackerWorkbook(options));
}

export function buildAllProjectsWorkbook(options) {
  return Buffer.from(builder.buildAllProjectsWorkbook(options));
}

export default buildTrackerWorkbook;
