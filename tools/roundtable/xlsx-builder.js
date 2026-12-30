// Builds a real .xlsx workbook for the round-table monthly project tracker.
// Shared by the Node export entry point and the browser Export XLSX button.
// No third-party dependencies: a small stored ZIP writer and SpreadsheetML XML.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./tracker-rules.js'));
  } else {
    root.RoundTableXlsx = factory(root.RoundTableTracker);
  }
})(typeof self !== 'undefined' ? self : this, function (trackerRules) {
  'use strict';
  const { normalizeTrackerEntry, entryHasData, totalsOf, round2 } = trackerRules;

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SPEAKER_NAMES = {
  newbie: 'Newbie', power: 'Power', chaos: 'Chaos', a11y: 'A11y',
  mobile: 'Mobile', debug: 'Debug', table: 'Table', runner: 'Runner', buffy: 'Buffy'
};
const METRICS = [
  { key: 'work', label: 'Work items completed', short: 'Work items', kind: 'int' },
  { key: 'bugFixes', label: 'Bug fixes', short: 'Bug fixes', kind: 'int' },
  { key: 'aiIntegrations', label: 'AI integrations', short: 'AI integrations', kind: 'int' },
  { key: 'checks', label: 'Checks passed', short: 'Checks passed', kind: 'int' }
];

const STYLE = {
  default: 0, header: 1, title: 2, subtitle: 3, date: 4, currency: 5, hours: 6, count: 7,
  totalLabel: 8, totalCurrency: 9, totalCount: 10, totalHours: 11, wrap: 12, section: 13,
  bold: 14, dateTime: 15, percent: 16, label: 17, text: 18
};

function pad2(n) { return String(n).padStart(2, '0'); }

function escapeXml(value) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function colLetter(index) {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function num(value) { const n = Number(value); return Number.isFinite(n) ? n : 0; }

function monthInfo(monthKey) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(monthKey || ''));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return { year, month, label: `${MONTH_NAMES[month - 1]} ${year}` };
}

function dayInfo(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (date.getUTCFullYear() !== Number(match[1]) || date.getUTCMonth() !== Number(match[2]) - 1 || date.getUTCDate() !== Number(match[3])) return null;
  const weekday = WEEKDAY_NAMES[date.getUTCDay()];
  return {
    dateKey,
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    weekday,
    weekdayShort: weekday.slice(0, 3),
    shortLabel: `${MONTH_NAMES[date.getUTCMonth()].slice(0, 3)} ${date.getUTCDate()}`
  };
}

function monthDateKeys(monthKey) {
  const info = monthInfo(monthKey);
  if (!info) return [];
  const keys = [];
  const last = new Date(Date.UTC(info.year, info.month, 0)).getUTCDate();
  for (let day = 1; day <= last; day += 1) keys.push(`${info.year}-${pad2(info.month)}-${pad2(day)}`);
  return keys;
}

function excelSerialFromDateKey(dateKey) {
  const info = dayInfo(dateKey);
  if (!info) return 0;
  return Math.round(Date.UTC(info.year, info.month - 1, info.day) / 86400000) + 25569;
}

function excelSerialFromDate(date) {
  const ms = Date.UTC(
    date.getFullYear(), date.getMonth(), date.getDate(),
    date.getHours(), date.getMinutes(), date.getSeconds()
  );
  return ms / 86400000 + 25569;
}

function formatStamp(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

// ---------------------------------------------------------------------------
// Sheet cell helpers
// ---------------------------------------------------------------------------

const s = (v, style) => ({ t: 's', v: v == null ? '' : String(v), s: style });
const n = (v, style) => ({ t: 'n', v: num(v), s: style });
const f = (formula, cached, style) => ({ t: 'f', f: formula, v: num(cached), s: style });
const dateCell = (dateKey, style = STYLE.date) => n(excelSerialFromDateKey(dateKey), style);
const dateTimeCell = (value, style = STYLE.dateTime) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return s(String(value || ''), STYLE.text);
  return n(excelSerialFromDate(date), style);
};

function buildSheetXml(sheet) {
  const rows = sheet.rows || [];
  let maxCol = 0;
  rows.forEach(row => {
    (row?.cells || []).forEach((cell, index) => { if (cell) maxCol = Math.max(maxCol, index); });
  });
  const maxRow = rows.length;
  const dimension = `A1:${colLetter(Math.max(0, maxCol))}${Math.max(1, maxRow)}`;
  const colsXml = (sheet.cols || []).map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('');
  const rowsXml = [];
  rows.forEach((row, rowIndex) => {
    if (!row) return;
    const rowNumber = rowIndex + 1;
    const cells = (row.cells || []).map((cell, colIndex) => {
      if (!cell) return '';
      const ref = `${colLetter(colIndex)}${rowNumber}`;
      const style = cell.s != null ? ` s="${cell.s}"` : '';
      if (cell.t === 's') {
        return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell.v)}</t></is></c>`;
      }
      if (cell.t === 'f') {
        return `<c r="${ref}"${style}><f>${escapeXml(cell.f)}</f><v>${num(cell.v)}</v></c>`;
      }
      return `<c r="${ref}"${style}><v>${num(cell.v)}</v></c>`;
    }).join('');
    const height = row.height ? ` ht="${row.height}" customHeight="1"` : '';
    rowsXml.push(`<row r="${rowNumber}"${height}>${cells}</row>`);
  });
  const freeze = sheet.freeze
    ? `<pane ySplit="${sheet.freeze.rows}" topLeftCell="${sheet.freeze.topLeft}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="${sheet.freeze.topLeft}" sqref="${sheet.freeze.topLeft}"/>`
    : '';
  const merges = (sheet.merges || []).length
    ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map(ref => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
    : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="${dimension}"/><sheetViews><sheetView workbookViewId="0">${freeze}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${colsXml ? `<cols>${colsXml}</cols>` : ''}<sheetData>${rowsXml.join('')}</sheetData>${merges}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/></worksheet>`;
}

function buildStylesXml() {
  const fonts = [
    '<font><sz val="11"/><color rgb="FF122B33"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',
    '<font><b/><sz val="16"/><color rgb="FF122B33"/><name val="Calibri"/></font>',
    '<font><i/><sz val="10"/><color rgb="FF50676C"/><name val="Calibri"/></font>',
    '<font><b/><sz val="11"/><color rgb="FF122B33"/><name val="Calibri"/></font>',
    '<font><b/><sz val="10"/><color rgb="FF6B4A00"/><name val="Calibri"/></font>'
  ];
  const fills = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FF122B33"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE8F1EC"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF0DC"/><bgColor indexed="64"/></patternFill></fill>'
  ];
  const border = '<border><left style="thin"><color rgb="FFD4E0D9"/></left><right style="thin"><color rgb="FFD4E0D9"/></right><top style="thin"><color rgb="FFD4E0D9"/></top><bottom style="thin"><color rgb="FFD4E0D9"/></bottom><diagonal/></border>';
  const totalBorder = '<border><left style="thin"><color rgb="FFD4E0D9"/></left><right style="thin"><color rgb="FFD4E0D9"/></right><top style="thin"><color rgb="FF8FB2A3"/></top><bottom style="double"><color rgb="FF122B33"/></bottom><diagonal/></border>';
  const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>', border, totalBorder];

  const xf = (fontId, fillId, borderId, numFmtId, options = {}) => {
    const attrs = [
      `numFmtId="${numFmtId}"`, `fontId="${fontId}"`, `fillId="${fillId}"`, `borderId="${borderId}"`, 'xfId="0"',
      numFmtId ? 'applyNumberFormat="1"' : '',
      fontId ? 'applyFont="1"' : '',
      fillId ? 'applyFill="1"' : '',
      borderId ? 'applyBorder="1"' : '',
      options.align ? 'applyAlignment="1"' : ''
    ].filter(Boolean).join(' ');
    const align = options.align ? `<alignment ${options.align}/>` : '';
    return `<xf ${attrs}>${align}</xf>`;
  };

  const xfs = [
    xf(0, 0, 0, 0), // 0 default
    xf(1, 2, 1, 0, { align: 'horizontal="center" vertical="center" wrapText="1"' }), // 1 header
    xf(2, 0, 0, 0), // 2 title
    xf(3, 0, 0, 0), // 3 subtitle
    xf(0, 0, 1, 165), // 4 date
    xf(0, 0, 1, 164), // 5 currency
    xf(0, 0, 1, 166), // 6 hours
    xf(0, 0, 1, 0, { align: 'horizontal="right"' }), // 7 count
    xf(4, 3, 2, 0), // 8 total label
    xf(4, 3, 2, 164), // 9 total currency
    xf(4, 3, 2, 0, { align: 'horizontal="right"' }), // 10 total count
    xf(4, 3, 2, 166), // 11 total hours
    xf(0, 0, 1, 0, { align: 'wrapText="1" vertical="top"' }), // 12 wrap text
    xf(5, 4, 1, 0, { align: 'vertical="center"' }), // 13 section header
    xf(4, 0, 0, 0), // 14 bold plain
    xf(0, 0, 1, 167), // 15 date time
    xf(0, 0, 1, 168, { align: 'horizontal="center"' }), // 16 percent
    xf(0, 0, 1, 0), // 17 label
    xf(0, 0, 1, 0) // 18 plain bordered text
  ];

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="5"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd"/><numFmt numFmtId="166" formatCode="#,##0.0#"/><numFmt numFmtId="167" formatCode="yyyy-mm-dd hh:mm"/><numFmt numFmtId="168" formatCode="0%"/></numFmts><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/></styleSheet>`;
}

// ---------------------------------------------------------------------------
// Minimal ZIP writer (stored entries, runs in Node and in the browser)
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function dosDateTime(date) {
  const year = Math.max(1980, date.getFullYear());
  return {
    time: ((date.getHours() & 0x1F) << 11) | ((date.getMinutes() & 0x3F) << 5) | ((date.getSeconds() >> 1) & 0x1F),
    date: (((year - 1980) & 0x7F) << 9) | (((date.getMonth() + 1) & 0x0F) << 5) | (date.getDate() & 0x1F)
  };
}

function utf8Bytes(value) {
  if (value instanceof Uint8Array) return value;
  const text = String(value);
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text);
  return Uint8Array.from(Buffer.from(text, 'utf8'));
}

function writeU16(view, offset, value) { view.setUint16(offset, value & 0xFFFF, true); }
function writeU32(view, offset, value) { view.setUint32(offset, value >>> 0, true); }

function createZip(files, when = new Date()) {
  const stamp = dosDateTime(when);
  const entries = files.map(file => {
    const name = utf8Bytes(file.name);
    const data = utf8Bytes(file.data);
    return { name, data, crc: crc32(data), offset: 0 };
  });
  let offset = 0;
  const localParts = [];
  for (const entry of entries) {
    entry.offset = offset;
    const header = new Uint8Array(30 + entry.name.length);
    const view = new DataView(header.buffer);
    writeU32(view, 0, 0x04034b50);
    writeU16(view, 4, 20);
    writeU16(view, 6, 0x0800);
    writeU16(view, 8, 0);
    writeU16(view, 10, stamp.time);
    writeU16(view, 12, stamp.date);
    writeU32(view, 14, entry.crc);
    writeU32(view, 18, entry.data.length);
    writeU32(view, 22, entry.data.length);
    writeU16(view, 26, entry.name.length);
    writeU16(view, 28, 0);
    header.set(entry.name, 30);
    localParts.push(header, entry.data);
    offset += header.length + entry.data.length;
  }
  const centralParts = [];
  let centralSize = 0;
  for (const entry of entries) {
    const header = new Uint8Array(46 + entry.name.length);
    const view = new DataView(header.buffer);
    writeU32(view, 0, 0x02014b50);
    writeU16(view, 4, 20);
    writeU16(view, 6, 20);
    writeU16(view, 8, 0x0800);
    writeU16(view, 10, 0);
    writeU16(view, 12, stamp.time);
    writeU16(view, 14, stamp.date);
    writeU32(view, 16, entry.crc);
    writeU32(view, 20, entry.data.length);
    writeU32(view, 24, entry.data.length);
    writeU16(view, 28, entry.name.length);
    writeU16(view, 30, 0);
    writeU16(view, 32, 0);
    writeU16(view, 34, 0);
    writeU16(view, 36, 0);
    writeU32(view, 38, 0);
    writeU32(view, 42, entry.offset);
    header.set(entry.name, 46);
    centralParts.push(header);
    centralSize += header.length;
  }
  const eocd = new Uint8Array(22);
  const endView = new DataView(eocd.buffer);
  writeU32(endView, 0, 0x06054b50);
  writeU16(endView, 4, 0);
  writeU16(endView, 6, 0);
  writeU16(endView, 8, entries.length);
  writeU16(endView, 10, entries.length);
  writeU32(endView, 12, centralSize);
  writeU32(endView, 16, offset);
  writeU16(endView, 20, 0);
  const out = new Uint8Array(offset + centralSize + 22);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Workbook content
// ---------------------------------------------------------------------------

function buildSummarySheet({ appName, scopeLabel, entries, totals, generatedAt, projectRows = null }) {
  const bestSavings = entries
    .map(entry => ({ info: dayInfo(entry.dateKey), entry }))
    .filter(item => item.info && item.entry.costSavings > 0)
    .sort((a, b) => b.entry.costSavings - a.entry.costSavings)[0] || null;
  const busiest = entries
    .map(entry => {
      const info = dayInfo(entry.dateKey);
      const activity = entry.work + entry.bugFixes + entry.aiIntegrations + entry.checks;
      return { info, entry, activity };
    })
    .filter(item => item.info && item.activity > 0)
    .sort((a, b) => b.activity - a.activity)[0] || null;
  const loggedDays = Math.max(1, totals.daysLogged);
  const avgSavings = totals.daysLogged ? totals.costSavings / loggedDays : 0;
  const avgHours = totals.daysLogged ? totals.hoursSaved / loggedDays : 0;
  const activityTotal = Math.max(1, totals.activity);
  const projects = Array.isArray(projectRows) && projectRows.length ? projectRows : null;
  const endCol = projects ? 'H' : 'C';
  const dayLabel = entry => `${entry.projectName ? `${entry.projectName} · ` : ''}${entry.info.shortLabel}`;

  const rows = [
    { cells: [s('Project Progress Report', STYLE.title)], height: 26 },
    { cells: [s(`${appName} — ${scopeLabel}`, STYLE.subtitle)] },
    { cells: [s(`Generated ${formatStamp(generatedAt)} · Amounts in USD`, STYLE.subtitle)] },
    null,
    { cells: [s('Month at a glance', STYLE.section)], height: 20 },
    { cells: [s('Metric', STYLE.header), s('Value', STYLE.header)], height: 20 },
    { cells: [s('Cost savings (USD)', STYLE.label), n(totals.costSavings, STYLE.currency)] },
    { cells: [s('Hours saved', STYLE.label), n(totals.hoursSaved, STYLE.hours)] },
    { cells: [s('Work items completed', STYLE.label), n(totals.work, STYLE.count)] },
    { cells: [s('Bug fixes', STYLE.label), n(totals.bugFixes, STYLE.count)] },
    { cells: [s('AI integrations', STYLE.label), n(totals.aiIntegrations, STYLE.count)] },
    { cells: [s('Checks passed', STYLE.label), n(totals.checks, STYLE.count)] },
    { cells: [s(projects ? 'Project-days logged' : 'Days logged', STYLE.label), n(totals.daysLogged, STYLE.count)] },
    { cells: [s('Average savings per logged day', STYLE.label), n(round2(avgSavings), STYLE.currency)] },
    { cells: [s('Average hours saved per logged day', STYLE.label), n(round2(avgHours), STYLE.hours)] },
    null,
    { cells: [s('Activity mix', STYLE.section)], height: 20 },
    { cells: [s('Category', STYLE.header), s('Count', STYLE.header), s('Share', STYLE.header)], height: 20 },
    ...METRICS.map(metric => ({
      cells: [
        s(metric.short, STYLE.label),
        n(totals[metric.key], STYLE.count),
        n(totals.activity ? totals[metric.key] / activityTotal : 0, STYLE.percent)
      ]
    })),
    null,
    { cells: [s('Highlights', STYLE.section)], height: 20 },
    {
      cells: [
        s('Best cost savings day', STYLE.label),
        s(bestSavings ? `${dayLabel(bestSavings)} — $${bestSavings.entry.costSavings.toFixed(2)}` : 'No savings logged yet', STYLE.text)
      ]
    },
    {
      cells: [
        s('Most active day', STYLE.label),
        s(busiest ? `${dayLabel(busiest)} — ${busiest.activity} item${busiest.activity === 1 ? '' : 's'}` : 'No activity logged yet', STYLE.text)
      ]
    }
  ];
  const merges = ['A1', 'A2', 'A3', 'A5', 'A17', 'A24'].map(ref => `${ref}:${endCol}${ref.slice(1)}`);
  if (projects) {
    rows.push(null);
    const sectionRow = rows.length + 1;
    rows.push({ cells: [s('Projects', STYLE.section)], height: 20 });
    rows.push({
      cells: [
        s('Project', STYLE.header), s('Cost savings (USD)', STYLE.header), s('Hours saved', STYLE.header),
        s('Work items', STYLE.header), s('Bug fixes', STYLE.header), s('AI integrations', STYLE.header),
        s('Checks passed', STYLE.header), s('Project-days', STYLE.header)
      ],
      height: 24
    });
    const firstProjectRow = rows.length + 1;
    projects.forEach(project => {
      const projectTotals = project.totals;
      rows.push({
        cells: [
          s(project.name, STYLE.text), n(projectTotals.costSavings, STYLE.currency),
          n(projectTotals.hoursSaved, STYLE.hours), n(projectTotals.work, STYLE.count),
          n(projectTotals.bugFixes, STYLE.count), n(projectTotals.aiIntegrations, STYLE.count),
          n(projectTotals.checks, STYLE.count), n(projectTotals.daysLogged, STYLE.count)
        ]
      });
    });
    const lastProjectRow = rows.length;
    rows.push({
      cells: [
        s('Total', STYLE.totalLabel),
        f(`SUM(B${firstProjectRow}:B${lastProjectRow})`, totals.costSavings, STYLE.totalCurrency),
        f(`SUM(C${firstProjectRow}:C${lastProjectRow})`, totals.hoursSaved, STYLE.totalHours),
        f(`SUM(D${firstProjectRow}:D${lastProjectRow})`, totals.work, STYLE.totalCount),
        f(`SUM(E${firstProjectRow}:E${lastProjectRow})`, totals.bugFixes, STYLE.totalCount),
        f(`SUM(F${firstProjectRow}:F${lastProjectRow})`, totals.aiIntegrations, STYLE.totalCount),
        f(`SUM(G${firstProjectRow}:G${lastProjectRow})`, totals.checks, STYLE.totalCount),
        n(totals.daysLogged, STYLE.totalCount)
      ]
    });
    merges.push(`A${sectionRow}:${endCol}${sectionRow}`);
  }
  return {
    name: 'Summary',
    cols: projects ? [32, 20, 12, 12, 12, 12, 12, 12] : [32, 26, 12],
    rows,
    merges
  };
}

function buildDailySheet({ appName, monthKey, all, tracker, generatedAt }) {
  const month = monthKey ? monthInfo(monthKey) : null;
  const allKeys = Object.keys(tracker.days || {}).filter(key => dayInfo(key)).sort();
  const dateKeys = all ? allKeys : monthDateKeys(monthKey);
  const entries = dateKeys.map(dateKey => ({ dateKey, ...normalizeTrackerEntry(tracker.days?.[dateKey] || {}) }));
  const hasAny = entries.some(entry => entryHasData(entry));
  const displayEntries = all ? entries.filter(entry => entryHasData(entry)) : entries;
  const totals = totalsOf(entries);
  const scopeTitle = all ? 'All logged months' : month.label;
  const firstDataRow = 5;
  const lastDataRow = firstDataRow + Math.max(displayEntries.length, 1) - 1;
  const totalRowNumber = lastDataRow + 1;

  const rows = [
    { cells: [s(`Daily progress — ${scopeTitle}`, STYLE.title)], height: 26 },
    { cells: [s(`Project: ${appName} · Values in USD · Generated ${formatStamp(generatedAt)}`, STYLE.subtitle)] },
    null,
    {
      cells: [
        s('Date', STYLE.header), s('Day', STYLE.header), s('Work items', STYLE.header),
        s('Bug fixes', STYLE.header), s('AI integrations', STYLE.header), s('Checks passed', STYLE.header),
        s('Hours saved', STYLE.header), s('Cost savings (USD)', STYLE.header), s('Notes', STYLE.header)
      ],
      height: 28
    }
  ];

  if (!displayEntries.length) {
    rows.push({ cells: [s(all ? 'No days have been logged yet.' : 'No days are in this month.', STYLE.text)] });
    rows.push(null);
  } else {
    displayEntries.forEach(entry => {
      const info = dayInfo(entry.dateKey);
      const notes = entry.notes;
      const noteLines = notes ? Math.min(6, Math.max(1, Math.ceil(notes.length / 78))) : 0;
      rows.push({
        height: noteLines > 1 ? noteLines * 15 : undefined,
        cells: [
          dateCell(entry.dateKey, STYLE.date),
          s(info ? info.weekday : '', STYLE.text),
          n(entry.work, STYLE.count),
          n(entry.bugFixes, STYLE.count),
          n(entry.aiIntegrations, STYLE.count),
          n(entry.checks, STYLE.count),
          n(entry.hoursSaved, STYLE.hours),
          n(entry.costSavings, STYLE.currency),
          s(notes, STYLE.wrap)
        ]
      });
    });
  }

  // Totals row. When there are no data rows, the blank row keeps formulas valid.
  const dataEndRow = displayEntries.length ? totalRowNumber - 1 : firstDataRow;
  rows.push({
    height: 20,
    cells: [
      s('Total', STYLE.totalLabel),
      s('', STYLE.totalLabel),
      f(`SUM(C${firstDataRow}:C${dataEndRow})`, totals.work, STYLE.totalCount),
      f(`SUM(D${firstDataRow}:D${dataEndRow})`, totals.bugFixes, STYLE.totalCount),
      f(`SUM(E${firstDataRow}:E${dataEndRow})`, totals.aiIntegrations, STYLE.totalCount),
      f(`SUM(F${firstDataRow}:F${dataEndRow})`, totals.checks, STYLE.totalCount),
      f(`SUM(G${firstDataRow}:G${dataEndRow})`, totals.hoursSaved, STYLE.totalHours),
      f(`SUM(H${firstDataRow}:H${dataEndRow})`, totals.costSavings, STYLE.totalCurrency),
      s('', STYLE.totalLabel)
    ]
  });

  return {
    name: 'Daily Report',
    cols: [13, 11, 12, 11, 14, 14, 12, 18, 66],
    rows,
    merges: ['A1:I1', 'A2:I2'],
    freeze: { rows: 4, topLeft: `A${firstDataRow}` }
  };
}

function buildProjectsDailySheet({ projects, monthKey, all, generatedAt }) {
  const month = monthKey ? monthInfo(monthKey) : null;
  const scopeDates = all || !month ? null : monthDateKeys(monthKey);
  const entries = [];
  projects.forEach(project => {
    const days = project.tracker?.days || {};
    const dateKeys = scopeDates || Object.keys(days).filter(key => dayInfo(key)).sort();
    dateKeys.forEach(dateKey => {
      const entry = normalizeTrackerEntry(days[dateKey] || {});
      if (!entryHasData(entry)) return;
      entries.push({ dateKey, projectName: project.name, ...entry });
    });
  });
  entries.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const totals = totalsOf(entries);
  const scopeTitle = all || !month ? 'All logged months' : month.label;
  const firstDataRow = 5;
  const rows = [
    { cells: [s(`Daily progress — ${scopeTitle}`, STYLE.title)], height: 26 },
    { cells: [s(`All projects (${projects.length}) · Values in USD · Generated ${formatStamp(generatedAt)}`, STYLE.subtitle)] },
    null,
    {
      cells: [
        s('Date', STYLE.header), s('Project', STYLE.header), s('Day', STYLE.header), s('Work items', STYLE.header),
        s('Bug fixes', STYLE.header), s('AI integrations', STYLE.header), s('Checks passed', STYLE.header),
        s('Hours saved', STYLE.header), s('Cost savings (USD)', STYLE.header), s('Notes', STYLE.header)
      ],
      height: 28
    }
  ];
  if (!entries.length) {
    rows.push({ cells: [s(all || !month ? 'No days have been logged yet.' : 'No days are logged in this month.', STYLE.text)] });
    rows.push(null);
  } else {
    entries.forEach(entry => {
      const info = dayInfo(entry.dateKey);
      const notes = entry.notes;
      const noteLines = notes ? Math.min(6, Math.max(1, Math.ceil(notes.length / 78))) : 0;
      rows.push({
        height: noteLines > 1 ? noteLines * 15 : undefined,
        cells: [
          dateCell(entry.dateKey, STYLE.date),
          s(entry.projectName, STYLE.text),
          s(info ? info.weekday : '', STYLE.text),
          n(entry.work, STYLE.count),
          n(entry.bugFixes, STYLE.count),
          n(entry.aiIntegrations, STYLE.count),
          n(entry.checks, STYLE.count),
          n(entry.hoursSaved, STYLE.hours),
          n(entry.costSavings, STYLE.currency),
          s(notes, STYLE.wrap)
        ]
      });
    });
  }
  const dataEndRow = entries.length ? firstDataRow + entries.length - 1 : firstDataRow;
  rows.push({
    height: 20,
    cells: [
      s('Total', STYLE.totalLabel),
      s('', STYLE.totalLabel),
      s('', STYLE.totalLabel),
      f(`SUM(D${firstDataRow}:D${dataEndRow})`, totals.work, STYLE.totalCount),
      f(`SUM(E${firstDataRow}:E${dataEndRow})`, totals.bugFixes, STYLE.totalCount),
      f(`SUM(F${firstDataRow}:F${dataEndRow})`, totals.aiIntegrations, STYLE.totalCount),
      f(`SUM(G${firstDataRow}:G${dataEndRow})`, totals.checks, STYLE.totalCount),
      f(`SUM(H${firstDataRow}:H${dataEndRow})`, totals.hoursSaved, STYLE.totalHours),
      f(`SUM(I${firstDataRow}:I${dataEndRow})`, totals.costSavings, STYLE.totalCurrency),
      s('', STYLE.totalLabel)
    ]
  });
  return {
    name: 'Daily Report',
    cols: [13, 24, 11, 12, 11, 14, 14, 12, 18, 66],
    rows,
    merges: ['A1:J1', 'A2:J2'],
    freeze: { rows: 4, topLeft: `A${firstDataRow}` }
  };
}

function buildLogSheet({ appName, messages, generatedAt }) {
  const list = (Array.isArray(messages) ? messages : [])
    .filter(message => message && typeof message.text === 'string' && message.text.trim())
    .sort((a, b) => {
      const ta = a.ts ? Date.parse(a.ts) : NaN;
      const tb = b.ts ? Date.parse(b.ts) : NaN;
      return (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
    })
    .slice(-500);
  const withProject = list.some(message => message.projectName);
  const endCol = withProject ? 'E' : 'D';
  const headerCells = withProject
    ? [s('When', STYLE.header), s('Speaker', STYLE.header), s('Kind', STYLE.header), s('Project', STYLE.header), s('Update', STYLE.header)]
    : [s('When', STYLE.header), s('Speaker', STYLE.header), s('Kind', STYLE.header), s('Update', STYLE.header)];
  const rows = [
    { cells: [s('Live project log', STYLE.title)], height: 26 },
    { cells: [s(`Running updates from the round table for ${appName} · Generated ${formatStamp(generatedAt)}`, STYLE.subtitle)] },
    null,
    { cells: headerCells, height: 22 }
  ];
  if (!list.length) {
    rows.push({ cells: [s('No chat updates have been logged yet.', STYLE.text)] });
  } else {
    list.forEach(message => {
      const text = String(message.text || '').replace(/\r\n?/g, '\n').trim();
      const lines = Math.min(8, Math.max(1, Math.ceil(text.length / 105)));
      const speaker = SPEAKER_NAMES[message.agent] || 'Team';
      const when = message.ts ? dateTimeCell(message.ts, STYLE.dateTime) : s('', STYLE.text);
      const base = [when, s(speaker, STYLE.text), s(String(message.kind || 'update'), STYLE.text)];
      if (withProject) base.push(s(String(message.projectName || message.app || 'Project'), STYLE.text));
      base.push(s(text, STYLE.wrap));
      rows.push({
        height: lines > 1 ? lines * 15 : undefined,
        cells: base
      });
    });
  }
  return {
    name: 'Live Log',
    cols: withProject ? [20, 12, 11, 24, 100] : [20, 12, 11, 100],
    rows,
    merges: [`A1:${endCol}1`, `A2:${endCol}2`],
    freeze: { rows: 4, topLeft: 'A5' }
  };
}

function buildTrackerWorkbook({ app, tracker, month = null, all = false, messages = [], generatedAt = new Date() }) {
  const safeTracker = tracker && typeof tracker === 'object' ? tracker : { days: {} };
  const safeDays = {};
  for (const [key, value] of Object.entries(safeTracker.days || {})) {
    if (!dayInfo(key)) continue;
    const entry = normalizeTrackerEntry(value);
    if (entryHasData(entry)) safeDays[key] = entry;
  }
  const normalized = { days: safeDays };
  const appName = app?.name || 'Project';
  const monthInfoValue = month ? monthInfo(month) : null;
  const scopeLabel = all || !monthInfoValue ? 'All logged months' : monthInfoValue.label;

  const scopeKeys = all || !monthInfoValue || !monthInfo(month)
    ? Object.keys(safeDays).sort()
    : monthDateKeys(month);
  const scopeEntries = scopeKeys.map(dateKey => ({ dateKey, ...normalizeTrackerEntry(safeDays[dateKey] || {}) }));
  const totals = totalsOf(scopeEntries);

  const sheets = [
    buildSummarySheet({ appName, scopeLabel, entries: scopeEntries, totals, generatedAt }),
    buildDailySheet({ appName, monthKey: all ? null : month, all: all || !monthInfoValue, tracker: normalized, generatedAt }),
    buildLogSheet({ appName, messages, generatedAt })
  ];
  return packageWorkbook({ sheets, title: `${appName} — Project Progress Report`, generatedAt });
}

function packageWorkbook({ sheets, title, generatedAt }) {
  const sheetOverrides = sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheetOverrides}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000"/></bookViews><sheets>${sheets.map((sheet, index) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

  const isoNow = generatedAt.toISOString();
  const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escapeXml(title)}</dc:title><dc:creator>Agent Round Table</dc:creator><cp:lastModifiedBy>Agent Round Table</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${isoNow}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${isoNow}</dcterms:modified></cp:coreProperties>`;

  const appXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Agent Round Table</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop><HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Worksheets</vt:lpstr></vt:variant><vt:variant><vt:i4>${sheets.length}</vt:i4></vt:variant></vt:vector></HeadingPairs><TitlesOfParts><vt:vector size="${sheets.length}" baseType="lpstr">${sheets.map(sheet => `<vt:lpstr>${escapeXml(sheet.name)}</vt:lpstr>`).join('')}</vt:vector></TitlesOfParts><Company></Company><LinksUpToDate>false</LinksUpToDate><SharedDoc>false</SharedDoc><HyperlinksChanged>false</HyperlinksChanged><AppVersion>16.0300</AppVersion></Properties>`;

  const files = [
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'docProps/core.xml', data: coreXml },
    { name: 'docProps/app.xml', data: appXml },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
    { name: 'xl/styles.xml', data: buildStylesXml() },
    ...sheets.map((sheet, index) => ({ name: `xl/worksheets/sheet${index + 1}.xml`, data: buildSheetXml(sheet) }))
  ];
  return createZip(files, generatedAt);
}

function buildAllProjectsWorkbook({ projects = [], month = null, all = false, messages = [], generatedAt = new Date() }) {
  const list = (Array.isArray(projects) ? projects : []).map(project => {
    const safeDays = {};
    const source = project?.tracker?.days && typeof project.tracker.days === 'object' ? project.tracker.days : {};
    for (const [key, value] of Object.entries(source)) {
      if (!dayInfo(key)) continue;
      const entry = normalizeTrackerEntry(value);
      if (entryHasData(entry)) safeDays[key] = entry;
    }
    return {
      id: project?.id || '',
      name: project?.name || project?.id || 'Project',
      tracker: { days: safeDays }
    };
  });
  const monthInfoValue = month ? monthInfo(month) : null;
  const scopeLabel = all || !monthInfoValue ? 'All logged months' : monthInfoValue.label;
  const monthKeys = all || !monthInfoValue ? null : monthDateKeys(month);
  const allEntries = [];
  const projectRows = list.map(project => {
    const keys = monthKeys || Object.keys(project.tracker.days).sort();
    const entries = keys.map(dateKey => ({
      dateKey,
      appId: project.id,
      projectName: project.name,
      ...normalizeTrackerEntry(project.tracker.days[dateKey] || {})
    }));
    entries.forEach(entry => { if (entryHasData(entry)) allEntries.push(entry); });
    return { name: project.name, totals: totalsOf(entries) };
  });
  const totals = totalsOf(allEntries);
  const projectCount = list.length;
  const workbookName = `All Projects (${projectCount} project${projectCount === 1 ? '' : 's'})`;
  const projectNames = list.map(project => project.name).join(', ');
  const sheets = [
    buildSummarySheet({ appName: workbookName, scopeLabel, entries: allEntries, totals, generatedAt, projectRows }),
    buildProjectsDailySheet({ projects: list, monthKey: all ? null : month, all: all || !monthInfoValue, generatedAt }),
    buildLogSheet({ appName: list.length ? `All projects (${projectNames})` : 'All projects', messages, generatedAt })
  ];
  return packageWorkbook({ sheets, title: `${workbookName} — Project Progress Report`, generatedAt });
}
  return { buildTrackerWorkbook, buildAllProjectsWorkbook, createZip };
});
