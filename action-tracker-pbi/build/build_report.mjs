// Build the Action Tracker PBIR report pages for the converted PBIP.
// Canvas: 1280 x 720, light canvas, navy header, white visual cards.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPORT = join(ROOT, 'Action Tracker.Report', 'definition');
const PAGES_DIR = join(REPORT, 'pages');
const NAVY = '#0F2A43';
const TEAL = '#0E7C7B';
const BLUE = '#2F6FED';
const AMBER = '#D99A22';
const CORAL = '#E4634B';
const INK = '#1F2937';
const MUTED = '#5B6B7C';
const CANVAS = '#F3F5F8';
const BORDER = '#DCE3EA';
const WHITE = '#FFFFFF';
const FONT = 'Segoe UI';
const FONT_SEMI = 'Segoe UI Semibold';

const PAGE_SCHEMA = 'https://developer.microsoft.com/json-schemas/fabric/item/report/definition/page/2.1.0/schema.json';
const VISUAL_SCHEMA = 'https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.9.0/schema.json';
const PAGES_META_SCHEMA = 'https://developer.microsoft.com/json-schemas/fabric/item/report/definition/pagesMetadata/1.1.0/schema.json';

let visualSeq = 0;
function nextVisualName() {
  visualSeq += 1;
  return visualSeq.toString(16).padStart(20, '0');
}

function esc(value) {
  return String(value).replace(/'/g, "''");
}
function strLit(value) { return `'${esc(value)}'`; }
function lit(value) {
  if (typeof value === 'boolean') return { expr: { Literal: { Value: String(value) } } };
  if (typeof value === 'number') return { expr: { Literal: { Value: `${value}D` } } };
  return { expr: { Literal: { Value: strLit(value) } } };
}
function rawLit(value) { return { expr: { Literal: { Value: value } } }; }
function colorFill(hex) { return { solid: { color: rawLit(strLit(hex)) } }; }
function col(entity, prop) {
  return {
    field: { Column: { Expression: { SourceRef: { Entity: entity } }, Property: prop } },
    queryRef: `${entity}.${prop}`,
    nativeQueryRef: prop
  };
}
function meas(entity, prop) {
  return {
    field: { Measure: { Expression: { SourceRef: { Entity: entity } }, Property: prop } },
    queryRef: `${entity}.${prop}`,
    nativeQueryRef: prop
  };
}
function position(x, y, w, h, z) {
  return { x, y, width: w, height: h, z, tabOrder: z };
}
function cardVco(extra = {}) {
  return {
    background: [{ properties: { show: lit(true), color: colorFill(WHITE), transparency: lit(0) } }],
    border: [{ properties: { show: lit(true), color: colorFill(BORDER), radius: lit(8), width: lit(1) } }],
    padding: [{ properties: { top: lit(10), bottom: lit(10), left: lit(12), right: lit(12) } }],
    visualHeader: [{ properties: { show: lit(false) } }],
    ...extra
  };
}
function titleVco(text, color = INK, size = 12) {
  return {
    title: [{ properties: { show: lit(true), text: lit(text), fontColor: colorFill(color), fontSize: lit(size), bold: lit(true) } }]
  };
}
function headerVisuals(title, subtitle) {
  const hdr = {
    name: nextVisualName(),
    position: position(0, 0, 1280, 64, 0),
    visual: {
      visualType: 'shape',
      objects: {
        shape: [{ properties: { tileShape: rawLit("'rectangle'") } }],
        fill: [{ properties: { fillColor: colorFill(NAVY), transparency: lit(0) } }],
        outline: [{ properties: { show: lit(false) } }]
      }
    }
  };
  const accent = {
    name: nextVisualName(),
    position: position(0, 62, 1280, 3, 1),
    visual: {
      visualType: 'shape',
      objects: {
        shape: [{ properties: { tileShape: rawLit("'rectangle'") } }],
        fill: [{ properties: { fillColor: colorFill(TEAL), transparency: lit(0) } }],
        outline: [{ properties: { show: lit(false) } }]
      }
    }
  };
  const titleBox = textbox(24, 6, 760, 30, [{ runs: [{ text: title, size: 19, color: WHITE, family: FONT_SEMI }] }], { noChrome: true, pad: 0 });
  const subBox = textbox(24, 36, 960, 20, [{ runs: [{ text: subtitle, size: 11, color: '#BFD0E2', family: FONT }] }], { noChrome: true, pad: 0 });
  const badge = textbox(1020, 14, 236, 34, [{ runs: [{ text: 'POWER BI  ·  LOCAL TEST DATA', size: 10, color: '#D7F3EF', family: FONT_SEMI }], align: 'right' }], { noChrome: true, pad: 0 });
  return [hdr, accent, titleBox, subBox, badge];
}

function textbox(x, y, w, h, paragraphs, opts = {}) {
  const { z = 1000, noChrome = false, pad = 10, fill = WHITE, border = BORDER } = opts;
  const paras = paragraphs.map(p => ({
    textRuns: (p.runs || [{ text: p.text || '', size: p.size || 11, color: p.color || INK, family: p.family || FONT }]).map(r => ({
      value: r.text,
      textStyle: {
        fontFamily: r.family || FONT,
        fontSize: `${r.size || 11}px`,
        color: r.color || INK
      }
    })),
    horizontalTextAlignment: p.align || 'left'
  }));
  const vco = noChrome
    ? { padding: [{ properties: { top: lit(0), bottom: lit(0), left: lit(0), right: lit(0) } }] }
    : {
        background: [{ properties: { show: lit(true), color: colorFill(fill), transparency: lit(0) } }],
        border: [{ properties: { show: lit(true), color: colorFill(border), radius: lit(8), width: lit(1) } }],
        padding: [{ properties: { top: lit(pad), bottom: lit(pad), left: lit(pad + 2), right: lit(pad + 2) } }],
        visualHeader: [{ properties: { show: lit(false) } }]
      };
  return {
    name: nextVisualName(),
    position: position(x, y, w, h, z),
    visual: {
      visualType: 'textbox',
      objects: { general: [{ properties: { paragraphs: paras } }] },
      visualContainerObjects: vco
    }
  };
}

function card(x, y, w, h, entity, measureName, opts = {}) {
  const { accent = BLUE, valueSize = 25, format = null, compact = false } = opts;
  const valueProps = { fontSize: lit(valueSize) };
  if (format) {
    valueProps.customFormatString = lit(format);
    valueProps.labelDisplayUnits = rawLit('1D');
    valueProps.labelPrecision = lit(0);
  }
  const contentPad = compact ? 4 : 6;
  const vco = compact
    ? cardVco({ padding: [{ properties: { top: lit(4), bottom: lit(4), left: lit(8), right: lit(8) } }] })
    : cardVco();
  return {
    name: nextVisualName(),
    position: position(x, y, w, h, 1000),
    visual: {
      visualType: 'cardVisual',
      query: {
        queryState: {
          Data: { projections: [meas(entity, measureName)] }
        }
      },
      objects: {
        value: [{ properties: valueProps, selector: { id: 'default' } }],
        label: [{ properties: { fontSize: lit(8) }, selector: { id: 'default' } }],
        padding: [{ properties: { paddingUniform: lit(contentPad) }, selector: { id: 'default' } }],
        layout: [{ properties: { paddingUniform: lit(0) }, selector: { id: 'default' } }]
      },
      visualContainerObjects: {
        ...vco
      }
    }
  };
}

function shapeAccent(x, y, w, h, fill = TEAL) {
  return {
    name: nextVisualName(),
    position: position(x, y, w, h, 900),
    visual: {
      visualType: 'shape',
      objects: {
        shape: [{ properties: { tileShape: rawLit("'rectangle'") } }],
        fill: [{ properties: { fillColor: colorFill(fill), transparency: lit(0) } }],
        outline: [{ properties: { show: lit(false) } }]
      }
    }
  };
}

function slicer(x, y, w, h, entity, columnName, headerText) {
  return {
    name: nextVisualName(),
    position: position(x, y, w, h, 1000),
    visual: {
      visualType: 'slicer',
      query: { queryState: { Values: { projections: [col(entity, columnName)] } } },
      objects: {
        data: [{ properties: { mode: rawLit("'Dropdown'") } }],
        header: [{ properties: { show: lit(true), text: lit(headerText) } }]
      },
      visualContainerObjects: {
        background: [{ properties: { show: lit(true), color: colorFill(WHITE), transparency: lit(0) } }],
        border: [{ properties: { show: lit(true), color: colorFill(BORDER), radius: lit(8), width: lit(1) } }],
        padding: [{ properties: { top: lit(8), bottom: lit(8), left: lit(8), right: lit(8) } }],
        visualHeader: [{ properties: { show: lit(false) } }]
      }
    }
  };
}

function chart(x, y, w, h, type, title, category, yProjections, opts = {}) {
  const { colors = [BLUE, TEAL, AMBER, CORAL], showLabels = true, exactLabels = false, axisFont = null } = opts;
  const obj = {};
  if (showLabels) {
    const labelProps = { show: lit(true), fontSize: lit(9), color: colorFill(INK) };
    if (exactLabels) {
      labelProps.labelDisplayUnits = rawLit('1D');
      labelProps.labelPrecision = lit(0);
    }
    obj.labels = [{ properties: labelProps }];
  }
  if (axisFont) obj.categoryAxis = [{ properties: { fontSize: lit(axisFont) } }];
  const vco = { ...cardVco(), ...titleVco(title), subTitle: [{ properties: { show: lit(false) } }] };
  if (yProjections.length > 1) {
    obj.legend = [{ properties: { show: lit(true), position: rawLit("'Bottom'"), fontSize: lit(9) } }];
  }
  obj.dataPoint = yProjections.map((p, i) => ({
    properties: { fill: colorFill(colors[i % colors.length]) },
    selector: { metadata: p.queryRef }
  }));
  return {
    name: nextVisualName(),
    position: position(x, y, w, h, 1000),
    visual: {
      visualType: type,
      query: { queryState: { Category: { projections: [category] }, Y: { projections: yProjections } } },
      objects: obj,
      visualContainerObjects: vco
    }
  };
}

function table(x, y, w, h, title, projections, opts = {}) {
  const { firstColWidth = 150, font = 9 } = opts;
  return {
    name: nextVisualName(),
    position: position(x, y, w, h, 1000),
    visual: {
      visualType: 'tableEx',
      query: { queryState: { Values: { projections } } },
      objects: {
        columnHeaders: [{
          properties: {
            columnAdjustment: rawLit("'growToFit'"),
            autoSizeColumnWidth: lit(true),
            fontColor: colorFill(WHITE),
            backColor: colorFill(NAVY),
            bold: lit(true),
            fontSize: lit(font)
          }
        }],
        values: [{
          properties: {
            backColorPrimary: colorFill(WHITE),
            backColorSecondary: colorFill('#F7F9FC'),
            fontColorPrimary: colorFill(INK),
            fontColorSecondary: colorFill(INK),
            fontSize: lit(font)
          }
        }],
        grid: [{
          properties: {
            gridHorizontal: lit(true),
            gridHorizontalColor: colorFill('#E3E9F0'),
            gridVertical: lit(false)
          }
        }]
      },
      visualContainerObjects: {
        ...cardVco(),
        ...titleVco(title),
        stylePreset: [{ properties: { name: rawLit("'None'") } }]
      }
    }
  };
}

function matrix(x, y, w, h, title, rows, values, opts = {}) {
  const { font = 9 } = opts;
  return {
    name: nextVisualName(),
    position: position(x, y, w, h, 1000),
    visual: {
      visualType: 'pivotTable',
      query: { queryState: { Rows: { projections: rows }, Values: { projections: values } } },
      objects: {
        columnHeaders: [{
          properties: {
            columnAdjustment: rawLit("'growToFit'"),
            autoSizeColumnWidth: lit(true),
            fontColor: colorFill(WHITE),
            backColor: colorFill(NAVY),
            bold: lit(true),
            fontSize: lit(font)
          }
        }],
        rowHeaders: [{ properties: { fontColor: colorFill(INK), backColor: colorFill('#F1F5F9'), fontSize: lit(font) } }],
        values: [{
          properties: {
            backColorPrimary: colorFill(WHITE),
            backColorSecondary: colorFill('#F7F9FC'),
            fontColorPrimary: colorFill(INK),
            fontColorSecondary: colorFill(INK),
            fontSize: lit(font)
          }
        }],
        rowTotal: [{ properties: { fontColor: colorFill(WHITE), backColor: colorFill(TEAL) } }],
        columnTotal: [{ properties: { fontColor: colorFill(WHITE), backColor: colorFill(TEAL) } }]
      },
      visualContainerObjects: {
        ...cardVco(),
        ...titleVco(title),
        stylePreset: [{ properties: { name: rawLit("'None'") } }]
      }
    }
  };
}

function guideBox(x, y, w, h, title, lines) {
  return textbox(x, y, w, h, [
    { runs: [{ text: title, size: 12, color: NAVY, family: FONT_SEMI }] },
    ...lines.map(line => ({ text: line, size: 10, color: MUTED })),
  ], { pad: 10 });
}

// ---------------------------------------------------------------------------
// Page definitions
// ---------------------------------------------------------------------------

const pages = [];

function addPage(name, displayName, visuals) {
  pages.push({ name, displayName, visuals });
}

// 01 Executive Summary
{
  const v = [
    ...headerVisuals('Action Tracker | Action Counts', 'Action fields first: total assigned, emails sent, notes saved, effective action and audit coverage'),
    slicer(24, 76, 196, 72, 'ACT_Facts', 'FactAction', 'Action'),
    slicer(230, 76, 196, 72, 'ACT_Facts', 'FactActionFromNoteTag', 'Action tag'),
    slicer(436, 76, 196, 72, 'ACT_Facts', 'FactEffectiveAction', 'Effective action'),
    slicer(642, 76, 196, 72, 'ACT_Org_Hierarchy', 'Rep', 'Rep'),
    textbox(856, 76, 400, 72, [
      { runs: [{ text: 'Per action counts', size: 12, color: NAVY, family: FONT_SEMI }] },
      { text: 'Action is the fact action field. Action tag is parsed from the saved note. Effective action is the finish value.', size: 10, color: MUTED }
    ], { pad: 8 }),
    card(24, 154, 302, 64, 'ACT_Facts', 'Total Assigned', { accent: BLUE, valueSize: 18, compact: true }),
    card(334, 154, 302, 64, 'ACT_Facts', 'Emails Sent', { accent: TEAL, valueSize: 18, compact: true }),
    card(644, 154, 302, 64, 'ACT_Facts', 'Notes Saved', { accent: AMBER, valueSize: 18, compact: true }),
    card(954, 154, 302, 64, 'ACT_Facts', 'Actions Completed', { accent: TEAL, valueSize: 18, compact: true }),
    card(24, 224, 302, 64, 'ACT_Facts', 'Actions In Progress', { accent: AMBER, valueSize: 18, compact: true }),
    card(334, 224, 302, 64, 'ACT_Facts', 'Actions Pending', { accent: CORAL, valueSize: 18, compact: true }),
    card(644, 224, 302, 64, 'ACT_Facts', 'Audit Coverage %', { accent: BLUE, valueSize: 18, compact: true }),
    card(954, 224, 302, 64, 'ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions', { accent: TEAL, valueSize: 18, compact: true }),
    chart(24, 296, 400, 144, 'clusteredColumnChart', 'Action counts by action', col('ACT_Facts', 'FactAction'), [meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Emails Sent'), meas('ACT_Facts', 'Notes Saved')], { colors: [BLUE, TEAL, AMBER] }),
    chart(440, 296, 400, 144, 'clusteredColumnChart', 'Action counts by effective action', col('ACT_Facts', 'FactEffectiveAction'), [meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Emails Sent'), meas('ACT_Facts', 'Notes Saved')], { colors: [BLUE, TEAL, AMBER] }),
    chart(856, 296, 400, 144, 'clusteredColumnChart', 'Action counts by action tag', col('ACT_Facts', 'FactActionFromNoteTag'), [meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Emails Sent'), meas('ACT_Facts', 'Notes Saved')], { colors: [BLUE, TEAL, AMBER] }),
    matrix(24, 448, 1232, 258, 'Per action scorecard', [
      col('ACT_Facts', 'FactAction')
    ], [
      meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Emails Sent'), meas('ACT_Facts', 'Notes Saved'),
      meas('ACT_Facts', 'Actions Completed'), meas('ACT_Facts', 'Actions with Audit'),
      meas('ACT_Facts', 'Audit Coverage %'), meas('ACT_Facts', 'Actions with Finish Value'),
      meas('ACT_Facts', 'Avg Start to Finish Days')
    ])
  ];
  addPage('a0000000000000000001', 'Executive Summary', v);
}

// 02 Audit vs Fact
{
  const v = [
    ...headerVisuals('Audit vs Fact | Action-Level Reconciliation', 'Audit log reconciliation by action, action tag and effective action with per action coverage counts'),
    card(24, 80, 232, 92, 'ACT_Audits_Prepared', 'Audit Log Rows', { accent: BLUE }),
    card(272, 80, 232, 92, 'ACT_Audits_Prepared', 'Audited Actions', { accent: TEAL }),
    card(520, 80, 232, 92, 'ACT_Audits_Prepared', 'Audit Rows Missing in Fact', { accent: CORAL }),
    card(768, 80, 232, 92, 'ACT_Audits_Prepared', 'Audit Match Rate %', { accent: TEAL }),
    card(1016, 80, 240, 92, 'ACT_Facts', 'Actions without Audit', { accent: AMBER }),
    chart(24, 188, 404, 206, 'clusteredColumnChart', 'Assigned vs audited by action', col('ACT_Facts', 'FactAction'), [meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Actions with Audit')], { colors: [BLUE, TEAL] }),
    chart(440, 188, 404, 206, 'clusteredColumnChart', 'Audit gaps by action', col('ACT_Facts', 'FactAction'), [meas('ACT_Facts', 'Actions with Audit'), meas('ACT_Facts', 'Actions without Audit')], { colors: [TEAL, CORAL] }),
    chart(856, 188, 400, 206, 'clusteredColumnChart', 'Audit coverage by action tag', col('ACT_Facts', 'FactActionFromNoteTag'), [meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Actions with Audit')], { colors: [BLUE, TEAL] }),
    matrix(24, 406, 640, 290, 'Audit by action and effective action', [
      col('ACT_Facts', 'FactAction'), col('ACT_Facts', 'FactEffectiveAction')
    ], [
      meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Actions with Audit'),
      meas('ACT_Facts', 'Actions without Audit'), meas('ACT_Facts', 'Audit Coverage %')
    ]),
    matrix(676, 406, 580, 290, 'Action tag counts and audit coverage', [
      col('ACT_Facts', 'FactActionFromNoteTag')
    ], [
      meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Emails Sent'), meas('ACT_Facts', 'Notes Saved'),
      meas('ACT_Facts', 'Audit Coverage %')
    ])
  ];
  addPage('a0000000000000000002', 'Audit vs Fact', v);
}

// 03 Action Lifecycle
{
  const v = [
    ...headerVisuals('Action Lifecycle | Action Field Changes', 'Action, action tag and effective action changes, finish values and cycle time by action'),
    slicer(24, 76, 196, 72, 'ACT_Facts', 'FactAction', 'Action'),
    slicer(230, 76, 196, 72, 'ACT_Facts', 'FactActionFromNoteTag', 'Action tag'),
    slicer(436, 76, 196, 72, 'ACT_Facts', 'FactEffectiveAction', 'Effective action'),
    slicer(642, 76, 196, 72, 'ACT_Facts', 'ActivityType', 'Activity type'),
    textbox(856, 76, 400, 72, [
      { runs: [{ text: 'Three action fields', size: 12, color: NAVY, family: FONT_SEMI }] },
      { text: 'Action is the trigger field. Action tag is parsed from the note. Effective action is the finish value.', size: 10, color: MUTED }
    ], { pad: 8 }),
    card(24, 160, 232, 84, 'ACT_Audit_Changes', 'Action Change Events', { accent: BLUE }),
    card(272, 160, 232, 84, 'ACT_Audit_Changes', 'Actions with Action Changes', { accent: TEAL }),
    card(520, 160, 232, 84, 'ACT_Facts', 'Actions with Finish Value', { accent: AMBER }),
    card(768, 160, 232, 84, 'ACT_Facts', 'Finish Coverage %', { accent: CORAL }),
    card(1016, 160, 240, 84, 'ACT_Facts', 'Avg Start to Finish Days', { accent: TEAL }),
    chart(24, 254, 404, 176, 'clusteredColumnChart', 'Audit changes by action field', col('ACT_Audit_Changes', 'Field Label'), [meas('ACT_Audit_Changes', 'Action Change Events')], { colors: [BLUE] }),
    chart(440, 254, 404, 176, 'clusteredColumnChart', 'Assigned and finished actions by action', col('ACT_Facts', 'FactAction'), [meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Actions with Finish Value'), meas('ACT_Facts', 'Actions Completed')], { colors: [BLUE, AMBER, TEAL] }),
    chart(856, 254, 400, 176, 'clusteredColumnChart', 'Assigned actions by effective action', col('ACT_Facts', 'FactEffectiveAction'), [meas('ACT_Facts', 'Total Assigned')], { colors: [CORAL] }),
    matrix(24, 440, 800, 264, 'Action lifecycle detail', [
      col('ACT_Facts', 'FactAction')
    ], [
      meas('ACT_Facts', 'Total Assigned'),
      meas('ACT_Facts', 'Actions with Finish Value'), meas('ACT_Facts', 'Finish Coverage %'),
      meas('ACT_Audit_Changes', 'Action Change Events'), meas('ACT_Facts', 'Avg Start to Finish Days')
    ], { font: 8 }),
    guideBox(836, 440, 420, 264, 'What this page answers', [
      '• Which action fields change most often in the audit log?',
      '• How do total assigned and finished counts split by action?',
      '• How many actions have a finish value and how long do they take?',
      '• Which action has the slowest start-to-finish cycle?',
      '• Start = first audit row. Finish = last audit row. Finish value = Effective Action.'
    ])
  ];
  addPage('a0000000000000000003', 'Action Lifecycle', v);
}

// 04 Rep Performance
{
  const v = [
    ...headerVisuals('Rep Performance | Action Counts by Rep', 'Per rep action counts: total assigned, emails sent, notes saved, completion and audit coverage'),
    slicer(24, 76, 196, 72, 'ACT_Facts', 'FactAction', 'Action'),
    slicer(230, 76, 196, 72, 'ACT_Facts', 'FactActionFromNoteTag', 'Action tag'),
    slicer(436, 76, 196, 72, 'ACT_Facts', 'FactEffectiveAction', 'Effective action'),
    slicer(642, 76, 196, 72, 'ACT_Org_Hierarchy', 'Department', 'Department'),
    textbox(856, 76, 400, 72, [
      { runs: [{ text: 'Action counts by rep', size: 12, color: NAVY, family: FONT_SEMI }] },
      { text: 'Rep action counts are computed on fact rows after the action and org filters apply.', size: 10, color: MUTED }
    ], { pad: 8 }),
    card(24, 160, 293, 84, 'ACT_Facts', 'Total Assigned', { accent: BLUE }),
    card(329, 160, 293, 84, 'ACT_Facts', 'Emails Sent', { accent: TEAL }),
    card(634, 160, 293, 84, 'ACT_Facts', 'Notes Saved', { accent: AMBER }),
    card(939, 160, 293, 84, 'ACT_Facts', 'Active Reps', { accent: CORAL }),
    chart(24, 254, 404, 150, 'clusteredColumnChart', 'Action counts by rep', col('ACT_Org_Hierarchy', 'Rep'), [meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Emails Sent'), meas('ACT_Facts', 'Notes Saved')], { colors: [BLUE, TEAL, AMBER], showLabels: false, axisFont: 8 }),
    chart(440, 254, 404, 150, 'clusteredColumnChart', 'Emails sent by rep', col('ACT_Org_Hierarchy', 'Rep'), [meas('ACT_Facts', 'Emails Sent')], { colors: [TEAL], axisFont: 8 }),
    chart(856, 254, 400, 150, 'clusteredColumnChart', 'Notes saved by rep', col('ACT_Org_Hierarchy', 'Rep'), [meas('ACT_Facts', 'Notes Saved')], { colors: [AMBER], axisFont: 8 }),
    table(24, 412, 1232, 298, 'Rep action scorecard', [
      col('ACT_Org_Hierarchy', 'Rep'), col('ACT_Org_Hierarchy', 'Department'),
      meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Emails Sent'), meas('ACT_Facts', 'Notes Saved'),
      meas('ACT_Facts', 'Actions Completed'), meas('ACT_Facts', 'Audit Coverage %'),
      meas('ACT_Facts', 'Finish Coverage %'), meas('ACT_Facts', 'Avg Start to Finish Days')
    ], { font: 7 })
  ];
  addPage('a0000000000000000004', 'Rep Performance', v);
}

// 05 Org Rollup
{
  const v = [
    ...headerVisuals('Org Rollup | Action Counts by Team', 'Action counts rolled up by department, manager and SR manager with per action counts'),
    card(24, 80, 232, 84, 'ACT_Facts', 'Total Assigned', { accent: BLUE }),
    card(272, 80, 232, 84, 'ACT_Facts', 'Emails Sent', { accent: TEAL }),
    card(520, 80, 232, 84, 'ACT_Facts', 'Notes Saved', { accent: AMBER }),
    card(768, 80, 232, 84, 'ACT_Facts', 'Actions Completed', { accent: CORAL }),
    card(1016, 80, 240, 84, 'ACT_Facts', 'Avg Start to Finish Days', { accent: TEAL }),
    chart(24, 176, 404, 260, 'clusteredBarChart', 'Action counts by department', col('ACT_Org_Hierarchy', 'Department'), [meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Emails Sent'), meas('ACT_Facts', 'Notes Saved')], { colors: [BLUE, TEAL, AMBER] }),
    chart(440, 176, 404, 260, 'clusteredBarChart', 'Action counts by manager', col('ACT_Org_Hierarchy', 'Manager'), [meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Emails Sent'), meas('ACT_Facts', 'Notes Saved')], { colors: [BLUE, TEAL, AMBER] }),
    chart(856, 176, 400, 260, 'clusteredBarChart', 'Action counts by SR manager', col('ACT_Org_Hierarchy', 'SR Manager'), [meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Emails Sent'), meas('ACT_Facts', 'Notes Saved')], { colors: [BLUE, TEAL, AMBER] }),
    matrix(24, 448, 640, 256, 'Action by department counts', [
      col('ACT_Facts', 'FactAction'), col('ACT_Org_Hierarchy', 'Department')
    ], [
      meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Emails Sent'), meas('ACT_Facts', 'Notes Saved'),
      meas('ACT_Facts', 'Actions with Audit'), meas('ACT_Facts', 'Audit Coverage %')
    ]),
    matrix(676, 448, 580, 256, 'Manager action rollup', [
      col('ACT_Org_Hierarchy', 'Manager')
    ], [
      meas('ACT_Facts', 'Total Assigned'), meas('ACT_Facts', 'Emails Sent'), meas('ACT_Facts', 'Notes Saved'),
      meas('ACT_Facts', 'Actions Completed'), meas('ACT_Facts', 'Audit Coverage %')
    ], { font: 8 })
  ];
  addPage('a0000000000000000005', 'Org Rollup', v);
}

// 06 Upcoming 3 Months
{
  const v = [
    ...headerVisuals('Upcoming 3 Months | Actions and Counts', 'Upcoming 3-month actions by action, action tag and effective action with audit coverage and contact counts'),
    card(24, 80, 232, 92, 'ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions', { accent: CORAL }),
    card(272, 80, 232, 92, 'ACT_Facts_3Month_Only', 'Upcoming 3 Month with Audit', { accent: TEAL }),
    card(520, 80, 232, 92, 'ACT_Facts_3Month_Only', 'Upcoming 3 Month without Audit', { accent: AMBER }),
    card(768, 80, 232, 92, 'ACT_Facts_3Month_Only', 'Upcoming Audit Coverage %', { accent: TEAL }),
    card(1016, 80, 240, 92, 'ACT_Facts_3Month_Only', 'Upcoming Share of Actions %', { accent: BLUE }),
    chart(24, 188, 360, 212, 'clusteredColumnChart', 'Upcoming actions by action', col('ACT_Facts_3Month_Only', 'FactAction'), [meas('ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions')], { colors: [CORAL] }),
    chart(400, 188, 360, 212, 'clusteredColumnChart', 'Upcoming actions by action tag', col('ACT_Facts_3Month_Only', 'FactActionFromNoteTag'), [meas('ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions')], { colors: [BLUE] }),
    chart(776, 188, 480, 212, 'clusteredColumnChart', 'Upcoming actions by effective action', col('ACT_Facts_3Month_Only', 'FactEffectiveAction'), [meas('ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions')], { colors: [TEAL] }),
    table(24, 412, 860, 292, 'Upcoming 3-month actions by action', [
      col('ACT_Facts_3Month_Only', 'FactAction'),
      meas('ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions'), meas('ACT_Facts_3Month_Only', 'Upcoming 3 Month with Audit'),
      meas('ACT_Facts_3Month_Only', 'Upcoming Audit Coverage %'),
      meas('ACT_Facts_3Month_Only', 'Upcoming Emails Sent'), meas('ACT_Facts_3Month_Only', 'Upcoming Notes Saved')
    ], { font: 8 }),
    guideBox(900, 412, 356, 292, 'What this page answers', [
      '• Which actions fall in the upcoming three calendar months?',
      '• Do those upcoming actions already have audit evidence?',
      '• How many upcoming actions are emails or saved notes by action?',
      '• The 3-month table is current month plus the next two months, filtered by activity date.'
    ])
  ];
  addPage('a0000000000000000006', 'Upcoming 3 Months', v);
}

// 07 How to Use / Page Guide
{
  const v = [
    ...headerVisuals('How to Use This Report | Page Guide', 'What each page answers, how the measures are defined, and how to refresh the data'),
    textbox(24, 84, 560, 380, [
      { runs: [{ text: 'Page-by-page guide', size: 14, color: NAVY, family: FONT_SEMI }] },
      { text: '01 Executive Summary — Per action counts first: Total Assigned, Emails Sent, Notes Saved, then effective action and audit coverage. Filter by Action, Action tag, Effective action or Rep.', size: 11, color: INK },
      { text: '02 Audit vs Fact — Reconciles audit rows with fact actions by Action, Action Tag and Effective Action. Shows assigned vs audited counts and the audit gap for each action.', size: 11, color: INK },
      { text: '03 Action Lifecycle — Tracks changes to Action, Action Tag and Effective Action. Shows assigned, finished and completed counts by action plus start-to-finish cycle time.', size: 11, color: INK },
      { text: '04 Rep Performance — Per rep action scorecard: total assigned, emails sent, notes saved, completed actions, audit coverage, finish coverage and average days.', size: 11, color: INK },
      { text: '05 Org Rollup — Rolls action counts (assigned, emails sent, notes saved, completed) up to Department, Manager and SR Manager, with an action by department matrix.', size: 11, color: INK },
      { text: '06 Upcoming 3 Months — Upcoming action counts by action, action tag and effective action, with audit coverage, upcoming emails sent and upcoming notes saved.', size: 11, color: INK },
      { text: '07 How to Use — This page. Definitions, data sources, refresh checklist and the guided demo entry point.', size: 11, color: INK },
      { text: '08-15 Reporting Suite — Sales, Calls & Avaya, Login / Logout, Logistics & Leads, Workforce, MVGO & Prospecting (page 14, MVGO first) and Data Sources & Field Dictionary.', size: 11, color: INK },
    ], { pad: 14 }),
    textbox(604, 84, 360, 380, [
      { runs: [{ text: 'Metric definitions', size: 14, color: NAVY, family: FONT_SEMI }] },
      { text: '• Total Assigned = COUNTROWS(ACT_Facts). Also shown as Total Actions.', size: 10, color: INK },
      { text: '• Emails Sent = fact rows with an email activity, email status or email flag.', size: 10, color: INK },
      { text: '• Notes Saved = non-email fact rows with saved note text or a note activity.', size: 10, color: INK },
      { text: '• Actions Completed / In Progress / Pending = fact rows by Effective Action value.', size: 10, color: INK },
      { text: '• Actions with Audit = fact rows with at least one matching audit row on FactRecordID.', size: 10, color: INK },
      { text: '• Audit Coverage % = Actions with Audit ÷ Total Assigned. Audit Match Rate % = matched audit rows ÷ all audit rows.', size: 10, color: INK },
      { text: '• Finish Coverage % = facts with a nonblank Effective Action ÷ Total Assigned.', size: 10, color: INK },
      { text: '• Avg Start to Finish Days = average days from first audit row to last audit row.', size: 10, color: INK },
      { text: '• Upcoming 3 Month Actions = rows in ACT_Facts_3Month_Only; window = current month plus two months.', size: 10, color: INK },
      { text: '• Upcoming Emails Sent and Upcoming Notes Saved use the same email and note rules on the 3-month table.', size: 10, color: INK },
    ], { pad: 14 }),
    textbox(984, 84, 272, 380, [
      { runs: [{ text: 'Data sources and refresh', size: 14, color: NAVY, family: FONT_SEMI }] },
      { text: 'Sources in the Power BI project:', size: 10, color: MUTED, family: FONT_SEMI },
      { text: '• ACT_Facts_Raw → Dataverse ACT fact table, including saved note text and email flag.', size: 10, color: INK },
      { text: '• ACT_Audits_Raw / ACT_Audits_Prepared → Dataverse audits for the fact table.', size: 10, color: INK },
      { text: '• ACT_Audit_Changes → flattened action-field changes parsed from the audit log.', size: 10, color: INK },
      { text: '• ACT_Facts_3Month_Only → upcoming 3-month window from the fact source.', size: 10, color: INK },
      { text: '• ACT_Org_Hierarchy → employee info entity with manager, SR manager and department.', size: 10, color: INK },
      { text: '• Reporting suite tables → local test JSON built from Employee HUB, Garage, Avaya, Login Logout and Excel examples.', size: 10, color: INK },
      { text: 'Refresh: open Action Tracker.pbip in Power BI Desktop, sign in to Dataverse, then Refresh. This demo uses synthetic local test data; no sign-in is needed.', size: 10, color: MUTED },
    ], { pad: 14 }),
    textbox(24, 476, 760, 228, [
      { runs: [{ text: 'How to read the numbers', size: 14, color: NAVY, family: FONT_SEMI }] },
      { text: '1. Start with the Executive Summary. Read Total Assigned, Emails Sent and Notes Saved first, then the per action scorecard for each Action value.', size: 11, color: INK },
      { text: '2. Use Action, Action tag and Effective action slicers to change the fact context. Every count updates for the selected action fields.', size: 11, color: INK },
      { text: '3. Open Audit vs Fact to see which actions lack audit evidence, then Action Lifecycle for action field changes and cycle time.', size: 11, color: INK },
      { text: '4. Use Rep Performance and Org Rollup to compare assigned, emails sent, notes saved and completed actions by rep, manager and department.', size: 11, color: INK },
      { text: '5. Use Upcoming 3 Months for the forward action count, then open page 14 for MVGO requests, concerns, categories and prospecting.', size: 11, color: INK },
      { text: 'This local demo mirrors the Power BI report with synthetic test data so you can try every page without signing in. The packaged project includes the PBIP, semantic model, report pages, measures, test data and this guide.', size: 10, color: MUTED },
    ], { pad: 14 }),
    guideBox(800, 476, 456, 228, 'Refresh checklist and packaging', [
      '1. Open Action Tracker.pbip in Power BI Desktop and sign in to the Dataverse org URL.',
      '2. Confirm the employee org columns map to Manager, SR Manager and Department. If a column name differs, edit the candidate list in ACT_Org_Hierarchy_Raw.',
      '3. Refresh the model. The 3-month window uses the current UTC month plus the next two months.',
      '4. Check Total Assigned, Emails Sent, Notes Saved, Audit Coverage % and Audit Match Rate % before sharing. On page 14, check MVGO Requests, MVGO Notes Saved, action mix, primary concern and primary category counts.',
      '5. Save as .pbix if you need a single-file build; the PBIP stays the source for version control.',
      '6. This package is local only. Nothing was published to Power BI Service.'
    ])
  ];
  addPage('a0000000000000000007', 'How to Use', v);
}

// ---------------------------------------------------------------------------
// Reporting suite pages
// ---------------------------------------------------------------------------

// 08 Sales Performance
{
  const v = [
    ...headerVisuals('Sales Performance | 12-Month Tracking', 'Trailing 12 months of sales and gross profit from the Employee HUB sales schema, tied to actions, accounts and reps'),
    slicer(24, 76, 196, 80, 'ACT_Org_Hierarchy', 'Rep', 'Rep'),
    slicer(230, 76, 196, 80, 'Customers', 'Classification', 'Account class'),
    slicer(436, 76, 196, 80, 'Sales', 'Action', 'Action'),
    slicer(642, 76, 196, 80, 'Sales', 'Status', 'Status'),
    textbox(856, 76, 400, 80, [
      { runs: [{ text: 'Local test sales: 12 months ending 11/30/2026', size: 12, color: NAVY, family: FONT_SEMI }] },
      { text: 'Sales tables in the HUB are live connections with no local cache. These rows use the same schema and relationships so every page can be tested.', size: 10, color: MUTED }
    ], { pad: 8 }),
    card(24, 168, 195, 92, 'Sales', '12M Sales', { accent: BLUE }),
    card(229, 168, 195, 92, 'Sales', '12M Gross Profit', { accent: TEAL }),
    card(434, 168, 195, 92, 'Sales', 'Gross Margin %', { accent: TEAL }),
    card(639, 168, 195, 92, 'Sales', 'Active Accounts', { accent: AMBER }),
    card(844, 168, 195, 92, 'Sales', 'Avg Order Value', { accent: CORAL }),
    card(1049, 168, 195, 92, 'Sales', 'Sales per Rep', { accent: BLUE }),
    chart(24, 272, 392, 190, 'clusteredColumnChart', '12M sales by month', col('Calendar', 'Month Key'), [meas('Sales', '12M Sales')], { colors: [BLUE] }),
    chart(432, 272, 392, 190, 'clusteredBarChart', '12M sales by rep', col('ACT_Org_Hierarchy', 'Rep'), [meas('Sales', '12M Sales')], { colors: [TEAL] }),
    chart(840, 272, 416, 190, 'clusteredColumnChart', '12M sales by action', col('Sales', 'Action'), [meas('Sales', '12M Sales')], { colors: [AMBER] }),
    chart(24, 474, 392, 230, 'clusteredColumnChart', '12M sales by status', col('Sales', 'Status'), [meas('Sales', '12M Sales')], { colors: [CORAL] }),
    chart(432, 474, 392, 230, 'clusteredBarChart', '12M sales by item group', col('Items', 'Item Group'), [meas('Sales', '12M Sales')], { colors: [TEAL] }),
    table(840, 474, 416, 230, 'Top accounts by sales', [
      col('Customers', 'Account Name'), meas('Sales', '12M Sales'), meas('Sales', 'Gross Margin %')
    ], { font: 8 })
  ];
  addPage('a0000000000000000008', 'Sales Performance', v);
}

// 09 Sales by Action & Account
{
  const v = [
    ...headerVisuals('Sales by Action, Account, Rep and Status', 'One view for per-action, per-account, per-rep and per-status sales tracking'),
    slicer(24, 76, 196, 80, 'ACT_Org_Hierarchy', 'Rep', 'Rep'),
    slicer(230, 76, 196, 80, 'Customers', 'Account Name', 'Account'),
    slicer(436, 76, 196, 80, 'Sales', 'Action', 'Action'),
    slicer(642, 76, 196, 80, 'Sales', 'Status', 'Status'),
    card(24, 168, 232, 92, 'Sales', '12M Sales', { accent: BLUE }),
    card(272, 168, 232, 92, 'Sales', 'Sales Orders', { accent: TEAL }),
    card(520, 168, 232, 92, 'Sales', 'Gross Margin %', { accent: AMBER }),
    card(768, 168, 232, 92, 'Sales', 'Sales Last 30 Days', { accent: CORAL }),
    card(1016, 168, 240, 92, 'Sales', 'Sales per Account', { accent: BLUE }),
    matrix(24, 272, 560, 190, 'Sales by action and status', [
      col('Sales', 'Action'), col('Sales', 'Status')
    ], [meas('Sales', '12M Sales'), meas('Sales', 'Gross Margin %')]),
    chart(604, 272, 652, 190, 'clusteredBarChart', '12M sales by rep and action', col('ACT_Org_Hierarchy', 'Rep'), [
      meas('Sales', '12M Sales'), meas('Sales', '12M Gross Profit')
    ], { colors: [BLUE, TEAL] }),
    table(24, 474, 1232, 230, 'Account, rep, action and status detail', [
      col('Customers', 'Account Name'), col('ACT_Org_Hierarchy', 'Rep'), col('Sales', 'Action'), col('Sales', 'Status'),
      meas('Sales', '12M Sales'), meas('Sales', '12M Gross Profit'), meas('Sales', 'Gross Margin %'), meas('Sales', 'Sales Orders')
    ], { font: 8 })
  ];
  addPage('a0000000000000000009', 'Sales by Action & Account', v);
}

// 10 Calls & Avaya
{
  const v = [
    ...headerVisuals('Calls & Avaya | Call Detail', 'Call volume, direction, result and hourly pattern from CSW Calls plus the Avaya Phone Call Details catalog'),
    slicer(24, 76, 196, 80, 'Calls', 'RepName', 'Rep'),
    slicer(230, 76, 196, 80, 'Calls', 'Direction', 'Direction'),
    slicer(436, 76, 196, 80, 'Calls', 'Result', 'Result'),
    card(24, 168, 195, 92, 'Calls', 'Total Calls', { accent: BLUE }),
    card(229, 168, 195, 92, 'Calls', 'Inbound Calls', { accent: TEAL }),
    card(434, 168, 195, 92, 'Calls', 'Outbound Calls', { accent: TEAL }),
    card(639, 168, 195, 92, 'Calls', 'Established Calls', { accent: AMBER }),
    card(844, 168, 195, 92, 'Calls', 'Answer Rate %', { accent: CORAL }),
    card(1049, 168, 195, 92, 'Calls', 'Call Minutes', { accent: BLUE }),
    chart(24, 272, 400, 190, 'clusteredColumnChart', 'Calls by month', col('Calls', 'CallMonth'), [meas('Calls', 'Total Calls')], { colors: [BLUE] }),
    chart(440, 272, 400, 190, 'clusteredColumnChart', 'Calls by hour (all calls)', col('Call Hours', 'CallHour'), [meas('Call Hours', 'Hour Calls')], { colors: [TEAL] }),
    chart(856, 272, 400, 190, 'clusteredBarChart', 'Calls by result', col('Calls', 'Result'), [meas('Calls', 'Total Calls')], { colors: [AMBER] }),
    table(24, 474, 760, 230, 'Calls by rep and month', [
      col('Calls', 'RepName'), col('Calls', 'CallMonth'), col('Calls', 'Direction'), col('Calls', 'Result'),
      meas('Calls', 'Total Calls'), meas('Calls', 'Call Minutes'), meas('Calls', 'Avg Call Minutes')
    ], { font: 8 }),
    guideBox(800, 474, 456, 230, 'Avaya Phone Call Details', [
      '• Avaya PBIX: 8 call pages and 45 measures ingested into the source catalog.',
      '• Avaya table rows could not be decoded from the local cache, so call facts use CSW Calls in the Employee HUB.',
      '• CSW Calls range: 2026-01 to 2026-08 in this local extract.',
      '• Calls by hour uses the Call Hours month x hour aggregate. It follows Calendar dates only and ignores the rep, direction and result slicers.'
    ])
  ];
  addPage('a0000000000000000010', 'Calls & Avaya', v);
}

// 11 Login / Logout
{
  const v = [
    ...headerVisuals('Login / Logout | Logged In Today', 'Who is logged in on the latest data day, plus login volume, hours and short or extended shifts'),
    slicer(24, 76, 196, 80, 'Logins', 'ShiftFlag', 'Shift'),
    slicer(230, 76, 196, 80, 'Logins', 'IsLatestDay', 'Latest day only'),
    textbox(436, 84, 820, 72, [
      { runs: [{ text: 'Logged In Today shows the latest data day in local test data', size: 12, color: NAVY, family: FONT_SEMI }] },
      { text: 'Local latest day: 2026-07-29. In a live refresh, the same measure uses today. Monthly charts use Logins rows so the slicers filter them.', size: 10, color: MUTED }
    ], { pad: 8 }),
    card(24, 168, 195, 92, 'Logins', 'Logged In Today', { accent: TEAL }),
    card(229, 168, 195, 92, 'Logins', 'Latest Login Date', { accent: BLUE, valueSize: 18 }),
    card(434, 168, 195, 92, 'Logins', 'Avg Hours Worked', { accent: AMBER }),
    card(639, 168, 195, 92, 'Logins', 'Short Shifts', { accent: CORAL }),
    card(844, 168, 195, 92, 'Logins', 'Still Logged In', { accent: TEAL }),
    card(1049, 168, 195, 92, 'Logins', 'Login Rows', { accent: BLUE }),
    chart(24, 272, 392, 190, 'clusteredColumnChart', 'Monthly logins', col('Logins', 'LoginMonth'), [meas('Logins', 'Login Rows')], { colors: [BLUE] }),
    chart(432, 272, 392, 190, 'clusteredColumnChart', 'Avg hours by month', col('Logins', 'LoginMonth'), [meas('Logins', 'Avg Hours Worked')], { colors: [TEAL] }),
    chart(840, 272, 416, 190, 'clusteredColumnChart', 'Logins by shift flag', col('Logins', 'ShiftFlag'), [meas('Logins', 'Login Rows')], { colors: [AMBER] }),
    table(24, 474, 1232, 230, 'Agent login detail (use Latest day only slicer for today)', [
      col('Logins', 'AgentName'), col('Logins', 'LoginDate'), col('Logins', 'LoginTime'), col('Logins', 'LogoutTime'),
      col('Logins', 'HoursWorked'), col('Logins', 'ShiftFlag'), col('Logins', 'IsLatestDay')
    ], { font: 8 })
  ];
  addPage('a0000000000000000011', 'Login / Logout', v);
}

// 12 Logistics & Leads
{
  const v = [
    ...headerVisuals('Logistics & Leads | Issue Flow and Lead Conversion', 'Logistics status and completion time plus lead volume, quote flags and conversion by rep'),
    card(24, 168, 232, 92, 'Logistics', 'Logistics Logs', { accent: BLUE }),
    card(272, 168, 232, 92, 'Logistics', 'Completion Rate %', { accent: TEAL }),
    card(520, 168, 232, 92, 'Logistics', 'Avg Completion Hours', { accent: AMBER }),
    card(768, 168, 232, 92, 'Leads', 'Total Leads', { accent: CORAL }),
    card(1016, 168, 240, 92, 'Leads', 'Lead Conversion %', { accent: TEAL }),
    chart(24, 272, 392, 190, 'clusteredBarChart', 'Logistics by status', col('Logistics', 'Status'), [meas('Logistics', 'Logistics Logs')], { colors: [BLUE] }),
    chart(432, 272, 392, 190, 'clusteredBarChart', 'Logistics by issue type', col('Logistics', 'IssueType'), [meas('Logistics', 'Logistics Logs')], { colors: [TEAL] }),
    chart(840, 272, 416, 190, 'clusteredColumnChart', 'Leads by assigned rep', col('Leads', 'AssignedRep'), [meas('Leads', 'Total Leads')], { colors: [AMBER] }),
    table(24, 474, 760, 230, 'Recent logistics logs', [
      col('Logistics', 'LogDate'), col('Logistics', 'Rep'), col('Logistics', 'AccountNumber'), col('Logistics', 'Status'),
      col('Logistics', 'IssueType'), col('Logistics', 'Warehouse'), col('Logistics', 'CompletionHours')
    ], { font: 8 }),
    table(800, 474, 456, 230, 'Leads by rep', [
      col('Leads', 'AssignedRep'), meas('Leads', 'Total Leads'), meas('Leads', 'Converted Leads'), meas('Leads', 'Quoted Leads'), meas('Leads', 'Lead Conversion %')
    ], { font: 8 })
  ];
  addPage('a0000000000000000012', 'Logistics & Leads', v);
}

// 13 Workforce
{
  const v = [
    ...headerVisuals('Workforce | Employees, Time Off, Approvals and Reviews', 'Employee roster, time-off requests, approval outcomes and performance review ratings'),
    card(24, 168, 195, 92, 'Employees', 'Active Employees', { accent: TEAL }),
    card(229, 168, 195, 92, 'Employees', 'Employees', { accent: BLUE }),
    card(434, 168, 195, 92, 'Time Off', 'Time Off Requests', { accent: AMBER }),
    card(639, 168, 195, 92, 'Time Off', 'PTO Hours', { accent: CORAL }),
    card(844, 168, 195, 92, 'Approvals', 'Approvals', { accent: BLUE }),
    card(1049, 168, 195, 92, 'Performance Reviews', 'Performance Reviews', { accent: TEAL }),
    chart(24, 272, 392, 190, 'clusteredBarChart', 'Employees by department', col('Employees', 'Department'), [meas('Employees', 'Employees')], { colors: [BLUE] }),
    chart(432, 272, 392, 190, 'clusteredBarChart', 'Time off by leave type', col('Time Off', 'LeaveType'), [meas('Time Off', 'Time Off Requests')], { colors: [TEAL] }),
    chart(840, 272, 416, 190, 'clusteredBarChart', 'Approvals by result', col('Approvals', 'Result'), [meas('Approvals', 'Approvals')], { colors: [AMBER] }),
    table(24, 474, 760, 230, 'Recent time off requests', [
      col('Time Off', 'CreatedOn'), col('Time Off', 'EmployeeName'), col('Time Off', 'Department'), col('Time Off', 'LeaveType'),
      col('Time Off', 'PTOHours'), col('Time Off', 'ManagerApproval'), col('Time Off', 'Completed')
    ], { font: 8 }),
    table(800, 474, 456, 230, 'Performance reviews', [
      col('Performance Reviews', 'EmployeeName'), col('Performance Reviews', 'ReviewDate'), col('Performance Reviews', 'ReviewType'),
      col('Performance Reviews', 'OverallRating'), col('Performance Reviews', 'OutboundCalls')
    ], { font: 8 })
  ];
  addPage('a0000000000000000013', 'Workforce', v);
}

// 14 MVGO & Prospecting
{
  const v = [
    ...headerVisuals('MVGO & Prospecting | Requests, Action Mix and Account Actions', 'MVGO is the focus: recent 5,000 requests with requested action, concern and category counts plus prospect coverage'),
    card(24, 76, 195, 84, 'MVGO Requests', 'MVGO Requests', { accent: BLUE, format: '#,0' }),
    card(229, 76, 195, 84, 'MVGO Requests', 'MVGO Action Requests', { accent: TEAL, format: '#,0' }),
    card(434, 76, 195, 84, 'MVGO Requests', 'MVGO Category Requests', { accent: AMBER, format: '#,0' }),
    card(639, 76, 195, 84, 'MVGO Requests', 'MVGO Notes Saved', { accent: CORAL, format: '#,0' }),
    card(844, 76, 195, 84, 'MVGO Requests', 'MVGO Pricing Concerns', { accent: TEAL, format: '#,0' }),
    card(1049, 76, 195, 84, 'MVGO Requests', 'MVGO Reps', { accent: BLUE, format: '#,0' }),
    slicer(24, 166, 280, 76, 'MVGO Requests', 'RequestedAction', 'MVGO requested action'),
    slicer(316, 166, 280, 76, 'MVGO Requests', 'PrimaryConcern', 'MVGO primary concern'),
    slicer(608, 166, 280, 76, 'MVGO Requests', 'PrimaryCategory', 'MVGO primary category'),
    textbox(900, 166, 356, 76, [
      { runs: [{ text: 'MVGO normalized view', size: 12, color: NAVY, family: FONT_SEMI }] },
      { text: 'Normalized view: reps, requested actions, categories and concerns are standardized. Pricing Concerns counts Pricing anywhere in the concern field; the chart uses primary concern only.', size: 8, color: MUTED }
    ], { pad: 6 }),
    chart(24, 248, 396, 224, 'clusteredBarChart', 'MVGO requests by requested action', col('MVGO Requests', 'RequestedAction'), [meas('MVGO Requests', 'MVGO Requests')], { colors: [BLUE], exactLabels: true }),
    chart(432, 248, 396, 224, 'clusteredBarChart', 'MVGO requests by primary concern', col('MVGO Requests', 'PrimaryConcern'), [meas('MVGO Requests', 'MVGO Requests')], { colors: [TEAL], exactLabels: true }),
    chart(840, 248, 416, 224, 'clusteredColumnChart', 'MVGO requests by primary category', col('MVGO Requests', 'PrimaryCategory'), [meas('MVGO Requests', 'MVGO Requests')], { colors: [AMBER], exactLabels: true }),
    chart(24, 476, 300, 228, 'clusteredColumnChart', 'MVGO requests by month', col('MVGO Requests', 'RequestMonth'), [meas('MVGO Requests', 'MVGO Requests'), meas('MVGO Requests', 'MVGO Notes Saved')], { colors: [BLUE, TEAL] }),
    table(336, 476, 320, 228, 'MVGO by rep', [
      col('MVGO Requests', 'EmployeeName'), meas('MVGO Requests', 'MVGO Requests'),
      meas('MVGO Requests', 'MVGO Action Requests')
    ], { font: 7 }),
    table(668, 476, 300, 228, 'Recent MVGO', [
      col('MVGO Requests', 'RequestDate'), col('MVGO Requests', 'EmployeeName'),
      col('MVGO Requests', 'RequestedAction')
    ], { font: 7 }),
    table(980, 476, 276, 228, 'Prospects', [
      col('Prospecting', 'Rep'), meas('Prospecting', 'Prospecting Accounts')
    ], { font: 7 })
  ];
  addPage('a0000000000000000014', 'MVGO & Prospecting', v);
}

// 15 Data Sources & Field Dictionary
{
  const v = [
    ...headerVisuals('Data Sources & Field Dictionary', 'What was ingested, how each table is used, and the normalized field names shown in the report. Catalog: 108 items (22 Garage pages, 32 fields, 1 measure, 8 Avaya pages, 45 measures).'),
    table(24, 80, 760, 420, 'Source catalog', [
      col('Data Sources', 'Source'), col('Data Sources', 'File'), col('Data Sources', 'Table'), col('Data Sources', 'Rows'), col('Data Sources', 'Refresh')
    ], { font: 8 }),
    textbox(804, 80, 452, 420, [
      { runs: [{ text: 'Normalized field names', size: 14, color: NAVY, family: FONT_SEMI }] },
      { text: 'Audit field changes: Action, Action Tag, Effective Action. Raw logical names are hidden in the model.', size: 10, color: INK },
      { text: 'Sales: Invoice Date, Invoice Month, Order Account, Sales Rep, Action, Status, Sales, Gross Profit, Margin %.', size: 10, color: INK },
      { text: 'Accounts: Account Number, Account Name, Address, City, State, Zip, Phone, Email, Classification, Sales Rep, Rep Group.', size: 10, color: INK },
      { text: 'Logins: Login Date, Login Month, Agent Name, Login Time, Logout Time, Hours Worked, Shift Flag, Latest Day.', size: 10, color: INK },
      { text: 'Calls: Call Month, Call Date, Rep Name, Direction, Result, Calls, Duration Minutes, Ring Seconds, Wrap Seconds, Call Hour.', size: 10, color: INK },
      { text: 'Logistics: Log Date, Rep, Account Number, Status, Issue Type, Process, Warehouse, Completion Hours, Coaching Opp.', size: 10, color: INK },
      { text: 'Leads: Upload Date, Assigned Rep, Action, Region, Quote, Large Opp, Converted, Leads.', size: 10, color: INK },
      { text: 'Workforce: Employee Name, Login Name, Status, Manager, SR Manager, Department, Title, Shift, Leave Type, PTO Hours, Approval Status, Result, Overall Rating.', size: 10, color: INK },
      { text: 'Action counts: Action, Action Tag and Effective Action split Total Assigned, Emails Sent, Notes Saved, Completed, In Progress, Pending and Audit Coverage %.', size: 10, color: INK },
      { text: 'MVGO: Request Date, Request Month, Employee Name, Company, Account Number, Requested Action, Primary Category, Category Opportunity, Primary Concern, Concern, Status, Notes.', size: 10, color: INK },
      { text: 'MVGO counts: MVGO Requests, Reps, Accounts, Notes Saved, Action Requests, Category Requests, Pricing Concerns, Completed, Completion %, Active. Local view keeps the latest 5,000 requests.', size: 10, color: INK },
      { text: 'Prospecting: Account Number, Account Name, Rep, Action, Action Message, Help Status, Record Status, Follow Up, Team, Classification.', size: 10, color: INK }
    ], { pad: 12 }),
    table(24, 512, 520, 192, 'Data source notes', [
      col('Data Sources', 'Source'), col('Data Sources', 'Columns'), col('Data Sources', 'Notes')
    ], { font: 7 }),
    table(560, 512, 696, 192, 'Garage and Avaya report catalog', [
      col('Report Catalog', 'Report'), col('Report Catalog', 'Kind'), col('Report Catalog', 'Name'), col('Report Catalog', 'Detail')
    ], { font: 7 })
  ];
  addPage('a0000000000000000015', 'Data Sources & Field Dictionary', v);
}

// ---------------------------------------------------------------------------
// Write files
// ---------------------------------------------------------------------------

rmSync(PAGES_DIR, { recursive: true, force: true });
mkdirSync(PAGES_DIR, { recursive: true });
for (const page of pages) {
  const dir = join(PAGES_DIR, page.name, 'visuals');
  mkdirSync(dir, { recursive: true });
  const pageJson = {
    $schema: PAGE_SCHEMA,
    name: page.name,
    displayName: page.displayName,
    displayOption: 'FitToPage',
    height: 720,
    width: 1280,
    objects: {
      background: [{
        properties: {
          color: colorFill(CANVAS),
          transparency: lit(0)
        }
      }]
    }
  };
  writeFileSync(join(PAGES_DIR, page.name, 'page.json'), JSON.stringify(pageJson, null, 2) + '\n', 'utf8');
  for (const visual of page.visuals) {
    if (!visual) continue;
    const vdir = join(dir, visual.name);
    mkdirSync(vdir, { recursive: true });
    const visualJson = { $schema: VISUAL_SCHEMA, ...visual };
    writeFileSync(join(vdir, 'visual.json'), JSON.stringify(visualJson, null, 2) + '\n', 'utf8');
  }
}
writeFileSync(join(PAGES_DIR, 'pages.json'), JSON.stringify({
  $schema: PAGES_META_SCHEMA,
  pageOrder: pages.map(p => p.name),
  activePageName: pages[0].name
}, null, 2) + '\n', 'utf8');

console.log(JSON.stringify({
  pages: pages.length,
  visuals: pages.map(p => ({ page: p.displayName, name: p.name, visuals: p.visuals.filter(Boolean).length }))
}, null, 2));
