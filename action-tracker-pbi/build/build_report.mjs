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
  const subBox = textbox(24, 36, 820, 20, [{ runs: [{ text: subtitle, size: 11, color: '#BFD0E2', family: FONT }] }], { noChrome: true, pad: 0 });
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
  const { accent = BLUE } = opts;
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
        value: [{ properties: { fontSize: lit(25) }, selector: { id: 'default' } }],
        label: [{ properties: { fontSize: lit(8) }, selector: { id: 'default' } }],
        padding: [{ properties: { paddingUniform: lit(6) }, selector: { id: 'default' } }],
        layout: [{ properties: { paddingUniform: lit(0) }, selector: { id: 'default' } }]
      },
      visualContainerObjects: {
        ...cardVco()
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
  const { colors = [BLUE, TEAL, AMBER, CORAL], showLabels = true } = opts;
  const obj = {};
  if (showLabels) {
    obj.labels = [{ properties: { show: lit(true), fontSize: lit(9), color: colorFill(INK) } }];
  }
  const vco = { ...cardVco(), ...titleVco(title) };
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

function matrix(x, y, w, h, title, rows, values) {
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
            fontSize: lit(9)
          }
        }],
        rowHeaders: [{ properties: { fontColor: colorFill(INK), backColor: colorFill('#F1F5F9'), fontSize: lit(9) } }],
        values: [{
          properties: {
            backColorPrimary: colorFill(WHITE),
            backColorSecondary: colorFill('#F7F9FC'),
            fontColorPrimary: colorFill(INK),
            fontColorSecondary: colorFill(INK),
            fontSize: lit(9)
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
    ...headerVisuals('Action Tracker | Executive Summary', 'Actions start to finish: audit coverage, lifecycle and the upcoming 3-month view'),
    slicer(24, 76, 196, 80, 'ACT_Org_Hierarchy', 'Department', 'Department'),
    slicer(230, 76, 196, 80, 'ACT_Org_Hierarchy', 'SR Manager', 'SR Manager'),
    slicer(436, 76, 196, 80, 'ACT_Org_Hierarchy', 'Manager', 'Manager'),
    slicer(642, 76, 196, 80, 'ACT_Org_Hierarchy', 'Rep', 'Rep'),
    textbox(856, 84, 400, 64, [
      { runs: [{ text: 'One report for the full action journey', size: 12, color: NAVY, family: FONT_SEMI }] },
      { text: 'Filter by org or rep. Every page reads the same model and updates together.', size: 10, color: MUTED },
    ], { pad: 8 }),
    card(24, 168, 232, 92, 'ACT_Facts', 'Total Actions', { accent: BLUE }),
    card(272, 168, 232, 92, 'ACT_Facts', 'Audit Coverage %', { accent: TEAL }),
    card(520, 168, 232, 92, 'ACT_Facts', 'Actions with Audit', { accent: TEAL }),
    card(768, 168, 232, 92, 'ACT_Facts', 'Avg Start to Finish Days', { accent: AMBER }),
    card(1016, 168, 240, 92, 'ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions', { accent: CORAL }),
    chart(24, 280, 392, 186, 'clusteredBarChart', 'Actions by department', col('ACT_Org_Hierarchy', 'Department'), [meas('ACT_Facts', 'Total Actions')], { colors: [BLUE] }),
    chart(432, 280, 392, 186, 'clusteredBarChart', 'Actions by activity type', col('ACT_Facts', 'ActivityType'), [meas('ACT_Facts', 'Total Actions')], { colors: [TEAL] }),
    chart(840, 280, 416, 186, 'clusteredColumnChart', 'Top reps by actions', col('ACT_Org_Hierarchy', 'Rep'), [meas('ACT_Facts', 'Total Actions')], { colors: [AMBER] }),
    table(24, 476, 1232, 228, 'Rep snapshot', [
      col('ACT_Org_Hierarchy', 'Rep'), col('ACT_Org_Hierarchy', 'Department'),
      meas('ACT_Facts', 'Total Actions'), meas('ACT_Facts', 'Audit Coverage %'),
      meas('ACT_Facts', 'Actions with Finish Value'), meas('ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions'),
      meas('Sales', '12M Sales')
    ])
  ];
  addPage('a0000000000000000001', 'Executive Summary', v);
}

// 02 Audit vs Fact
{
  const v = [
    ...headerVisuals('Audit vs Fact | Reconciliation', 'Dataverse audit log compared with the ACT fact table by record and by rep'),
    card(24, 80, 232, 92, 'ACT_Audits_Prepared', 'Audit Log Rows', { accent: BLUE }),
    card(272, 80, 232, 92, 'ACT_Audits_Prepared', 'Audited Actions', { accent: TEAL }),
    card(520, 80, 232, 92, 'ACT_Audits_Prepared', 'Audit Rows Missing in Fact', { accent: CORAL }),
    card(768, 80, 232, 92, 'ACT_Audits_Prepared', 'Audit Match Rate %', { accent: TEAL }),
    card(1016, 80, 240, 92, 'ACT_Facts', 'Actions without Audit', { accent: AMBER }),
    chart(24, 188, 620, 206, 'clusteredColumnChart', 'Audit coverage by rep: all actions vs audited', col('ACT_Org_Hierarchy', 'Rep'), [
      meas('ACT_Facts', 'Total Actions'), meas('ACT_Facts', 'Actions with Audit')
    ], { colors: [BLUE, TEAL] }),
    chart(660, 188, 596, 206, 'clusteredColumnChart', 'Fact actions without an audit by rep', col('ACT_Org_Hierarchy', 'Rep'), [meas('ACT_Facts', 'Actions without Audit')], { colors: [CORAL] }),
    table(24, 404, 1232, 300, 'Rep reconciliation detail', [
      col('ACT_Org_Hierarchy', 'Rep'), col('ACT_Org_Hierarchy', 'Manager'), col('ACT_Org_Hierarchy', 'Department'),
      meas('ACT_Facts', 'Total Actions'), meas('ACT_Facts', 'Actions with Audit'), meas('ACT_Facts', 'Actions without Audit'),
      meas('ACT_Facts', 'Audit Coverage %'), meas('ACT_Facts', 'Finish Coverage %')
    ]),
    guideBox(24, 80, 0, 0, '', [])
  ];
  v.pop();
  addPage('a0000000000000000002', 'Audit vs Fact', v);
}

// 03 Action Lifecycle
{
  const v = [
    ...headerVisuals('Action Lifecycle | Start to Finish', 'Audit field changes, finish coverage and days from first audit event to last'),
    card(24, 80, 232, 92, 'ACT_Audit_Changes', 'Action Change Events', { accent: BLUE }),
    card(272, 80, 232, 92, 'ACT_Audit_Changes', 'Actions with Action Changes', { accent: TEAL }),
    card(520, 80, 232, 92, 'ACT_Facts', 'Actions with Finish Value', { accent: AMBER }),
    card(768, 80, 232, 92, 'ACT_Facts', 'Finish Coverage %', { accent: CORAL }),
    card(1016, 80, 240, 92, 'ACT_Facts', 'Avg Start to Finish Days', { accent: TEAL }),
    chart(24, 188, 420, 214, 'clusteredColumnChart', 'Audit field changes by field', col('ACT_Audit_Changes', 'Field Label'), [meas('ACT_Audit_Changes', 'Action Change Events')], { colors: [BLUE] }),
    chart(456, 188, 280, 214, 'clusteredColumnChart', 'Avg start-to-finish days by activity type', col('ACT_Facts', 'ActivityType'), [meas('ACT_Facts', 'Avg Start to Finish Days')], { colors: [AMBER] }),
    table(748, 188, 508, 214, 'Lifecycle by activity type', [
      col('ACT_Facts', 'ActivityType'), meas('ACT_Facts', 'Total Actions'),
      meas('ACT_Facts', 'Actions with Finish Value'), meas('ACT_Facts', 'Avg Start to Finish Days')
    ]),
    table(24, 414, 860, 290, 'Rep lifecycle detail', [
      col('ACT_Org_Hierarchy', 'Rep'), col('ACT_Org_Hierarchy', 'Department'),
      meas('ACT_Facts', 'Total Actions'), meas('ACT_Audit_Changes', 'Actions with Action Changes'),
      meas('ACT_Facts', 'Actions with Finish Value'), meas('ACT_Facts', 'Avg Start to Finish Days')
    ]),
    guideBox(900, 414, 356, 290, 'What this page answers', [
      '• Which action fields change most often in the audit log?',
      '• How many actions have a finish value recorded?',
      '• How long does an action take from first audit event to last?',
      '• Which activity types and reps take longest?',
      '• Start = first audit row. Finish = last audit row. Finish value = FactEffectiveAction.'
    ])
  ];
  addPage('a0000000000000000003', 'Action Lifecycle', v);
}

// 04 Rep Performance
{
  const v = [
    ...headerVisuals('Rep Performance | By Rep and Team', 'Action volume, audit coverage, finish coverage and cycle time for each rep'),
    slicer(24, 76, 196, 80, 'ACT_Org_Hierarchy', 'Department', 'Department'),
    slicer(230, 76, 196, 80, 'ACT_Org_Hierarchy', 'SR Manager', 'SR Manager'),
    slicer(436, 76, 196, 80, 'ACT_Org_Hierarchy', 'Manager', 'Manager'),
    slicer(642, 76, 196, 80, 'ACT_Facts', 'ActivityType', 'Activity type'),
    card(24, 168, 293, 92, 'ACT_Facts', 'Active Reps', { accent: BLUE }),
    card(329, 168, 293, 92, 'ACT_Facts', 'Avg Actions per Rep', { accent: TEAL }),
    card(634, 168, 293, 92, 'ACT_Facts', 'Total Actions', { accent: AMBER }),
    card(939, 168, 293, 92, 'ACT_Facts', 'Audit Coverage %', { accent: CORAL }),
    chart(24, 276, 620, 168, 'clusteredColumnChart', 'Actions by rep', col('ACT_Org_Hierarchy', 'Rep'), [meas('ACT_Facts', 'Total Actions')], { colors: [BLUE] }),
    chart(660, 276, 596, 168, 'clusteredColumnChart', 'Audit vs finish coverage by rep', col('ACT_Org_Hierarchy', 'Rep'), [
      meas('ACT_Facts', 'Audit Coverage %'), meas('ACT_Facts', 'Finish Coverage %')
    ], { colors: [TEAL, AMBER] }),
    table(24, 454, 1232, 250, 'Rep performance detail', [
      col('ACT_Org_Hierarchy', 'Rep'), col('ACT_Org_Hierarchy', 'Manager'), col('ACT_Org_Hierarchy', 'SR Manager'), col('ACT_Org_Hierarchy', 'Department'),
      meas('ACT_Facts', 'Total Actions'), meas('ACT_Facts', 'Actions with Audit'), meas('ACT_Facts', 'Audit Coverage %'),
      meas('ACT_Facts', 'Actions with Finish Value'), meas('ACT_Facts', 'Finish Coverage %'), meas('ACT_Facts', 'Avg Start to Finish Days'),
      meas('Sales', '12M Sales'), meas('Sales', 'Gross Margin %')
    ])
  ];
  addPage('a0000000000000000004', 'Rep Performance', v);
}

// 05 Org Rollup
{
  const v = [
    ...headerVisuals('Org Rollup | Managers, SR Managers and Departments', 'Roll action totals and quality measures up the org hierarchy'),
    card(24, 80, 293, 92, 'ACT_Facts', 'Active Reps', { accent: BLUE }),
    card(329, 80, 293, 92, 'ACT_Facts', 'Avg Actions per Rep', { accent: TEAL }),
    card(634, 80, 293, 92, 'ACT_Org_Hierarchy', 'Reps with Upcoming Actions', { accent: CORAL }),
    card(939, 80, 293, 92, 'ACT_Facts', 'Avg Start to Finish Days', { accent: AMBER }),
    chart(24, 188, 392, 244, 'clusteredBarChart', 'Actions by manager', col('ACT_Org_Hierarchy', 'Manager'), [meas('ACT_Facts', 'Total Actions')], { colors: [BLUE] }),
    chart(432, 188, 392, 244, 'clusteredBarChart', 'Actions by SR manager', col('ACT_Org_Hierarchy', 'SR Manager'), [meas('ACT_Facts', 'Total Actions')], { colors: [TEAL] }),
    chart(840, 188, 416, 244, 'clusteredBarChart', 'Actions by department', col('ACT_Org_Hierarchy', 'Department'), [meas('ACT_Facts', 'Total Actions')], { colors: [AMBER] }),
    matrix(24, 448, 620, 256, 'Department and activity type', [
      col('ACT_Org_Hierarchy', 'Department'), col('ACT_Facts', 'ActivityType')
    ], [
      meas('ACT_Facts', 'Total Actions'), meas('ACT_Facts', 'Audit Coverage %'), meas('ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions')
    ]),
    matrix(660, 448, 596, 256, 'Manager rollup', [
      col('ACT_Org_Hierarchy', 'Manager')
    ], [
      meas('ACT_Facts', 'Total Actions'),
      meas('ACT_Facts', 'Audit Coverage %'), meas('ACT_Facts', 'Finish Coverage %'), meas('ACT_Facts', 'Avg Start to Finish Days')
    ])
  ];
  addPage('a0000000000000000005', 'Org Rollup', v);
}

// 06 Upcoming 3 Months
{
  const v = [
    ...headerVisuals('Upcoming 3 Months | Forward View', 'Upcoming 3 Month Only Fact Table compared with the audit log and the full fact table'),
    card(24, 80, 232, 92, 'ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions', { accent: CORAL }),
    card(272, 80, 232, 92, 'ACT_Facts_3Month_Only', 'Upcoming 3 Month with Audit', { accent: TEAL }),
    card(520, 80, 232, 92, 'ACT_Facts_3Month_Only', 'Upcoming 3 Month without Audit', { accent: AMBER }),
    card(768, 80, 232, 92, 'ACT_Facts_3Month_Only', 'Upcoming Audit Coverage %', { accent: TEAL }),
    card(1016, 80, 240, 92, 'ACT_Facts_3Month_Only', 'Upcoming Share of Actions %', { accent: BLUE }),
    chart(24, 188, 360, 212, 'clusteredColumnChart', 'Upcoming actions by month', col('ACT_Facts_3Month_Only', 'HorizonMonth'), [meas('ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions')], { colors: [TEAL] }),
    chart(400, 188, 360, 212, 'clusteredColumnChart', 'Upcoming actions by activity type', col('ACT_Facts_3Month_Only', 'ActivityType'), [meas('ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions')], { colors: [CORAL] }),
    chart(776, 188, 480, 212, 'clusteredColumnChart', 'All actions vs upcoming 3 months by rep', col('ACT_Org_Hierarchy', 'Rep'), [
      meas('ACT_Facts', 'Total Actions'), meas('ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions')
    ], { colors: [BLUE, CORAL] }),
    table(24, 412, 860, 292, 'Upcoming 3-month actions by rep', [
      col('ACT_Org_Hierarchy', 'Rep'), col('ACT_Org_Hierarchy', 'Manager'), col('ACT_Org_Hierarchy', 'Department'),
      meas('ACT_Facts_3Month_Only', 'Upcoming 3 Month Actions'), meas('ACT_Facts_3Month_Only', 'Upcoming 3 Month with Audit'),
      meas('ACT_Facts_3Month_Only', 'Upcoming Audit Coverage %')
    ]),
    guideBox(900, 412, 356, 292, 'What this page answers', [
      '• Which actions fall in the upcoming three calendar months?',
      '• Do those upcoming actions already have audit evidence?',
      '• Which reps carry the most upcoming work?',
      '• The 3-month table is current month plus the next two months, filtered by activity date.'
    ])
  ];
  addPage('a0000000000000000006', 'Upcoming 3 Months', v);
}

// 07 How to Use / Page Guide
{
  const v = [
    ...headerVisuals('How to Use This Report | Page Guide', 'What each page answers, how the measures are defined, and how to refresh the data'),
    textbox(24, 84, 608, 296, [
      { runs: [{ text: 'Page-by-page guide', size: 14, color: NAVY, family: FONT_SEMI }] },
      { text: '01 Executive Summary — Headline totals: actions, audit coverage, finish coverage, average start-to-finish days and upcoming 3-month actions. Use the org and rep slicers to focus the page.', size: 11, color: INK },
      { text: '02 Audit vs Fact — Reconciles the Dataverse audit log with the fact table. Shows audit rows matched or missing in the fact table, actions with no audit row, and coverage by rep.', size: 11, color: INK },
      { text: '03 Action Lifecycle — Tracks changes to Action, Action Tag and Effective Action. Shows finish coverage, average days from first audit row to last, and activity type detail.', size: 11, color: INK },
      { text: '04 Rep Performance — One table and two charts per rep: action volume, audit coverage, finish coverage and average start-to-finish days.', size: 11, color: INK },
      { text: '05 Org Rollup — Rolls actions and quality measures up to Manager, SR Manager and Department, with a department by activity type matrix.', size: 11, color: INK },
      { text: '06 Upcoming 3 Months — Compares the upcoming 3 Month Only Fact Table (current month plus next two months) with the audit log and the full fact table.', size: 11, color: INK },
      { text: '07 How to Use — This page. Definitions, data sources, refresh checklist and the guided demo entry point.', size: 11, color: INK },
      { text: '08-15 Reporting Suite — Sales Performance, Sales by Action & Account, Calls & Avaya, Login / Logout, Logistics & Leads, Workforce, MVGO & Prospecting, Data Sources & Field Dictionary.', size: 11, color: INK },
    ], { pad: 14 }),
    textbox(652, 84, 296, 296, [
      { runs: [{ text: 'Metric definitions', size: 14, color: NAVY, family: FONT_SEMI }] },
      { text: '• Total Actions = COUNTROWS(ACT_Facts).', size: 10, color: INK },
      { text: '• Actions with Audit = fact rows with at least one matching audit row on FactRecordID.', size: 10, color: INK },
      { text: '• Audit Coverage % = Actions with Audit ÷ Total Actions.', size: 10, color: INK },
      { text: '• Audit Match Rate % = audit rows matched to Fact ÷ all audit rows.', size: 10, color: INK },
      { text: '• Finish Coverage % = facts with a nonblank FactEffectiveAction ÷ Total Actions.', size: 10, color: INK },
      { text: '• Avg Start to Finish Days = average DATEDIFF(first audit createdon, last audit createdon) in days.', size: 10, color: INK },
      { text: '• Upcoming 3 Month Actions = rows in ACT_Facts_3Month_Only; window = current month plus two months.', size: 10, color: INK },
      { text: '• Upcoming Audit Coverage % = upcoming facts with a matching audit row ÷ upcoming facts.', size: 10, color: INK },
    ], { pad: 14 }),
    textbox(968, 84, 288, 296, [
      { runs: [{ text: 'Data sources and refresh', size: 14, color: NAVY, family: FONT_SEMI }] },
      { text: 'Sources in the Power BI project:', size: 10, color: MUTED, family: FONT_SEMI },
      { text: '• ACT_Facts_Raw → Dataverse ACT fact table.', size: 10, color: INK },
      { text: '• ACT_Audits_Raw / ACT_Audits_Prepared → Dataverse audits for the fact table.', size: 10, color: INK },
      { text: '• ACT_Audit_Changes → flattened action-field changes parsed from the audit log.', size: 10, color: INK },
      { text: '• ACT_Facts_3Month_Only → upcoming 3-month window from the fact source.', size: 10, color: INK },
      { text: '• ACT_Org_Hierarchy → employee info entity with manager, SR manager and department.', size: 10, color: INK },
      { text: '• Reporting suite tables → local test JSON built from Employee HUB, Garage, Avaya, Login Logout and Excel examples.', size: 10, color: INK },
      { text: 'Refresh: open Action Tracker.pbip in Power BI Desktop, sign in to Dataverse, then Refresh. This demo uses synthetic local test data; no sign-in is needed.', size: 10, color: MUTED },
    ], { pad: 14 }),
    textbox(24, 400, 760, 304, [
      { runs: [{ text: 'How to read the numbers', size: 14, color: NAVY, family: FONT_SEMI }] },
      { text: '1. Start with the Executive Summary. Check Total Actions and Audit Coverage % first. A coverage gap means fact actions exist without audit evidence.', size: 11, color: INK },
      { text: '2. Open Audit vs Fact to see whether the gap is on the audit side (audit rows not in the fact table) or the fact side (facts with no audit row).', size: 11, color: INK },
      { text: '3. Open Action Lifecycle to see which fields change and how long actions take from the first audit row to the last. Long cycle times point to stalled actions.', size: 11, color: INK },
      { text: '4. Use Rep Performance and Org Rollup to find which reps, managers, SR managers and departments carry the gaps. The slicers apply across pages.', size: 11, color: INK },
      { text: '5. Use Upcoming 3 Months before the next planning cycle. Upcoming actions without audit evidence need attention now.', size: 11, color: INK },
      { text: 'This local demo mirrors the Power BI report with synthetic test data so you can try every page without signing in. The packaged project includes the PBIP, semantic model, report pages, measures, test data and this guide.', size: 10, color: MUTED },
    ], { pad: 14 }),
    guideBox(800, 400, 456, 304, 'Refresh checklist and packaging', [
      '1. Open Action Tracker.pbip in Power BI Desktop and sign in to the Dataverse org URL.',
      '2. Confirm the employee org columns map to Manager, SR Manager and Department. If a column name differs, edit the candidate list in ACT_Org_Hierarchy_Raw.',
      '3. Refresh the model. The 3-month window uses the current UTC month plus the next two months.',
      '4. Check Audit Coverage % and Audit Match Rate % before sharing.',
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
    slicer(24, 76, 196, 80, 'Sales Reps', 'Rep Name', 'Rep'),
    slicer(230, 76, 196, 80, 'Customers', 'Classification', 'Account class'),
    slicer(436, 76, 196, 80, 'Sales', 'Action', 'Action'),
    slicer(642, 76, 196, 80, 'Sales', 'Status', 'Status'),
    textbox(856, 84, 400, 64, [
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
    chart(432, 272, 392, 190, 'clusteredBarChart', '12M sales by rep', col('Sales Reps', 'Rep Name'), [meas('Sales', '12M Sales')], { colors: [TEAL] }),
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
    slicer(24, 76, 196, 80, 'Sales Reps', 'Rep Name', 'Rep'),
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
    chart(604, 272, 652, 190, 'clusteredBarChart', '12M sales by rep and action', col('Sales Reps', 'Rep Name'), [
      meas('Sales', '12M Sales'), meas('Sales', '12M Gross Profit')
    ], { colors: [BLUE, TEAL] }),
    table(24, 474, 1232, 230, 'Account, rep, action and status detail', [
      col('Customers', 'Account Name'), col('Sales Reps', 'Rep Name'), col('Sales', 'Action'), col('Sales', 'Status'),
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
    chart(440, 272, 400, 190, 'clusteredColumnChart', 'Calls by hour', col('Call Hours', 'CallHour'), [meas('Call Hours', 'Hour Calls')], { colors: [TEAL] }),
    chart(856, 272, 400, 190, 'clusteredBarChart', 'Calls by result', col('Calls', 'Result'), [meas('Calls', 'Total Calls')], { colors: [AMBER] }),
    table(24, 474, 760, 230, 'Calls by rep and month', [
      col('Calls', 'RepName'), col('Calls', 'CallMonth'), col('Calls', 'Direction'), col('Calls', 'Result'),
      meas('Calls', 'Total Calls'), meas('Calls', 'Call Minutes'), meas('Calls', 'Avg Call Minutes')
    ], { font: 8 }),
    guideBox(800, 474, 456, 230, 'Avaya Phone Call Details', [
      '• Avaya PBIX: 8 call pages and 45 measures ingested into the source catalog.',
      '• Avaya table rows could not be decoded from the local cache, so call facts use CSW Calls in the Employee HUB.',
      '• CSW Calls range: 2026-01 to 2026-08 in this local extract.',
      '• Direction, result, rep, hour and monthly trends are all available on this page.'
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
    textbox(436, 84, 820, 64, [
      { runs: [{ text: 'Logged In Today shows the latest data day in local test data', size: 12, color: NAVY, family: FONT_SEMI }] },
      { text: 'Local latest day: 2026-07-29. In a live refresh, the same measure uses today.', size: 10, color: MUTED }
    ], { pad: 8 }),
    card(24, 168, 195, 92, 'Logins', 'Logged In Today', { accent: TEAL }),
    card(229, 168, 195, 92, 'Logins', 'Latest Login Date', { accent: BLUE }),
    card(434, 168, 195, 92, 'Logins', 'Avg Hours Worked', { accent: AMBER }),
    card(639, 168, 195, 92, 'Logins', 'Short Shifts', { accent: CORAL }),
    card(844, 168, 195, 92, 'Logins', 'Still Logged In', { accent: TEAL }),
    card(1049, 168, 195, 92, 'Logins', 'Login Rows', { accent: BLUE }),
    chart(24, 272, 392, 190, 'clusteredColumnChart', 'Monthly logins', col('Login Monthly', 'MonthKey'), [meas('Login Monthly', 'Monthly Logins')], { colors: [BLUE] }),
    chart(432, 272, 392, 190, 'clusteredColumnChart', 'Avg hours by month', col('Login Monthly', 'MonthKey'), [meas('Login Monthly', 'Monthly Avg Hours')], { colors: [TEAL] }),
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
    ...headerVisuals('MVGO & Prospecting | Requests and Account Actions', 'MVGO manual requests and prospecting actions from the supplied Excel examples'),
    card(24, 168, 195, 92, 'MVGO Requests', 'MVGO Requests', { accent: BLUE }),
    card(229, 168, 195, 92, 'MVGO Requests', 'MVGO Completed', { accent: TEAL }),
    card(434, 168, 195, 92, 'MVGO Requests', 'MVGO Completion %', { accent: AMBER }),
    card(639, 168, 195, 92, 'Prospecting', 'Prospecting Accounts', { accent: CORAL }),
    card(844, 168, 195, 92, 'Prospecting', 'Prospecting Reps', { accent: TEAL }),
    card(1049, 168, 195, 92, 'Prospecting', 'Prospecting Actions', { accent: BLUE }),
    chart(24, 272, 392, 190, 'clusteredBarChart', 'MVGO requests by requested action', col('MVGO Requests', 'RequestedAction'), [meas('MVGO Requests', 'MVGO Requests')], { colors: [BLUE] }),
    chart(432, 272, 392, 190, 'clusteredBarChart', 'MVGO requests by concern', col('MVGO Requests', 'Concern'), [meas('MVGO Requests', 'MVGO Requests')], { colors: [TEAL] }),
    chart(840, 272, 416, 190, 'clusteredBarChart', 'Prospecting by action', col('Prospecting', 'Action'), [meas('Prospecting', 'Prospecting Accounts')], { colors: [AMBER] }),
    table(24, 474, 760, 230, 'Recent MVGO manual requests', [
      col('MVGO Requests', 'RequestDate'), col('MVGO Requests', 'EmployeeName'), col('MVGO Requests', 'Company'),
      col('MVGO Requests', 'RequestedAction'), col('MVGO Requests', 'Concern'), col('MVGO Requests', 'Status')
    ], { font: 8 }),
    table(800, 474, 456, 230, 'Recent prospecting rows', [
      col('Prospecting', 'AccountName'), col('Prospecting', 'Rep'), col('Prospecting', 'Action'), col('Prospecting', 'HelpStatus')
    ], { font: 8 })
  ];
  addPage('a0000000000000000014', 'MVGO & Prospecting', v);
}

// 15 Data Sources & Field Dictionary
{
  const v = [
    ...headerVisuals('Data Sources & Field Dictionary', 'What was ingested, how each table is used, and the normalized field names shown in the report'),
    table(24, 80, 760, 420, 'Source catalog', [
      col('Data Sources', 'Source'), col('Data Sources', 'File'), col('Data Sources', 'Table'), col('Data Sources', 'Rows'), col('Data Sources', 'Refresh')
    ], { font: 8 }),
    textbox(804, 80, 452, 420, [
      { runs: [{ text: 'Normalized field names', size: 14, color: NAVY, family: FONT_SEMI }] },
      { text: 'Audit field changes: Action, Action Tag, Effective Action. Raw logical names are hidden in the model.', size: 10, color: INK },
      { text: 'Sales: Invoice Date, Invoice Month, Order Account, Sales Rep, Action, Status, Sales, Gross Profit, Margin %.', size: 10, color: INK },
      { text: 'Accounts: Account Number, Account Name, Address, City, State, Zip, Phone, Email, Classification, Sales Rep, Rep Group.', size: 10, color: INK },
      { text: 'Logins: Login Date, Login Month, Agent Name, Login Time, Logout Time, Hours Worked, Shift Flag, Latest Day.', size: 10, color: INK },
      { text: 'Calls: Call Month, Rep Name, Direction, Result, Calls, Duration Minutes, Ring Seconds, Wrap Seconds, Call Hour.', size: 10, color: INK },
      { text: 'Logistics: Log Date, Rep, Account Number, Status, Issue Type, Process, Warehouse, Completion Hours, Coaching Opp.', size: 10, color: INK },
      { text: 'Leads: Upload Date, Assigned Rep, Action, Region, Quote, Large Opp, Converted, Leads.', size: 10, color: INK },
      { text: 'Workforce: Employee Name, Login Name, Status, Manager, SR Manager, Department, Title, Shift, Leave Type, PTO Hours, Approval Status, Result, Overall Rating.', size: 10, color: INK },
      { text: 'MVGO: Request Date, Employee Name, Company, Account Number, Requested Action, Category Opportunity, Concern, Status.', size: 10, color: INK },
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
