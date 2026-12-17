(function (global) {
  'use strict';

  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const num = value => Number(value) || 0;
  const fmtInt = value => Math.round(num(value)).toLocaleString('en-US');
  const fmtMoney = value => '$' + Math.round(num(value)).toLocaleString('en-US');
  const fmtMoney2 = value => '$' + num(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtPct = value => (num(value) * 100).toFixed(1) + '%';
  const fmtNum1 = value => num(value).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fmtNum2 = value => num(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function kpi(label, value, sub, tone, testid) {
    return `<div class="kpi ${tone || ''}"${testid ? ` data-testid="${esc(testid)}"` : ''}>
      <div class="k-label">${esc(label)}</div>
      <div class="k-value">${esc(value)}</div>
      <div class="k-sub">${sub || ''}</div>
    </div>`;
  }

  function bars(items, opts) {
    const list = (items || []).filter(x => num(x.value) > 0).slice(0, opts.limit || 8);
    if (!list.length) return '<p class="card-sub">No rows for this view.</p>';
    const max = Math.max(...list.map(x => num(x.value)), 1);
    const fmt = opts.format || fmtInt;
    return '<div class="bars">' + list.map((x, i) => {
      const pct = Math.max(1.5, (num(x.value) / max) * 100);
      const color = Array.isArray(opts.colors) ? opts.colors[i % opts.colors.length] : (opts.color || 'var(--teal)');
      return `<div class="bar-row" title="${esc(x.label)}: ${esc(fmt(x.value))}">
        <span class="b-label">${esc(x.label)}</span>
        <span class="b-track"><span class="b-fill" style="--w:${pct.toFixed(1)}%;--bar:${color};animation-delay:${i * 35}ms"></span></span>
        <span class="b-val">${esc(fmt(x.value))}</span>
      </div>`;
    }).join('') + '</div>';
  }

  function columns(items, opts) {
    const list = items || [];
    if (!list.length) return '<p class="card-sub">No rows for this view.</p>';
    const max = Math.max(...list.map(x => num(x.value)), 1);
    const fmt = opts.format || fmtInt;
    return '<div class="cols" role="img" aria-label="' + esc(opts.aria || 'Column chart') + '">' + list.map((x, i) => {
      const pct = Math.max(2, (num(x.value) / max) * 100);
      return `<div class="col-item" title="${esc(x.label)}: ${esc(fmt(x.value))}">
        <span class="col-bar" style="--h:${pct.toFixed(1)}%;--bar:${opts.color || 'var(--teal)'};animation-delay:${i * 35}ms"></span>
        <span class="col-label">${esc(x.label)}</span>
      </div>`;
    }).join('') + '</div>';
  }

  function lineChart(items, opts) {
    const list = items || [];
    if (!list.length) return '<p class="card-sub">No rows for this view.</p>';
    const W = 640, H = 210, padL = 54, padR = 16, padT = 16, padB = 38;
    const vals = list.map(x => num(x.value));
    const max = Math.max(...vals, 1);
    const min = Math.min(...vals, 0);
    const span = Math.max(max - min, 1);
    const x = i => padL + (list.length === 1 ? (W - padL - padR) / 2 : (i * (W - padL - padR)) / (list.length - 1));
    const y = v => padT + (1 - (v - min) / span) * (H - padT - padB);
    const pts = list.map((d, i) => [x(i), y(num(d.value))]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const area = line + ` L ${pts[pts.length - 1][0].toFixed(1)} ${H - padB} L ${pts[0][0].toFixed(1)} ${H - padB} Z`;
    const fmt = opts.format || fmtInt;
    const grid = [0, 0.5, 1].map(t => {
      const gy = padT + t * (H - padT - padB);
      const val = max - t * span;
      return `<line class="grid-line" x1="${padL}" y1="${gy.toFixed(1)}" x2="${W - padR}" y2="${gy.toFixed(1)}"></line><text class="axis-text" x="${padL - 8}" y="${(gy + 3).toFixed(1)}" text-anchor="end">${esc(fmt(val))}</text>`;
    }).join('');
    const step = Math.max(1, Math.ceil(list.length / 7));
    const labels = list.map((d, i) => (i % step === 0 || i === list.length - 1) ? `<text class="axis-text" x="${x(i).toFixed(1)}" y="${H - 12}" text-anchor="middle">${esc(opts.label ? opts.label(d) : d.label)}</text>` : '').join('');
    const dots = list.map((d, i) => `<circle class="point" cx="${x(i).toFixed(1)}" cy="${y(num(d.value)).toFixed(1)}" r="3.4"><title>${esc(d.label)}: ${esc(fmt(d.value))}</title></circle>`).join('');
    return `<div class="chart-box"><svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.aria || 'Trend chart')}">${grid}<path class="area-path" d="${area}"></path><path class="line-path" d="${line}"></path>${dots}${labels}</svg></div>`;
  }

  function setCard(id, html) { const el = document.getElementById(id); if (el) el.innerHTML = html; }

  function tableInner(opts) {
    const { caption = '', captionSrOnly = false, headers = [], rows = [], numeric = [], empty = 'No rows.', emptyCols } = opts;
    const isNum = i => numeric.includes(i);
    const cap = caption ? `<caption${captionSrOnly ? ' class="sr-only"' : ''}>${esc(caption)}</caption>` : '';
    const thead = `<thead><tr>${headers.map((h, i) => `<th${isNum(i) ? ' class="num"' : ''}>${esc(h)}</th>`).join('')}</tr></thead>`;
    const body = rows.length
      ? rows.map(r => '<tr>' + r.map((cell, i) => `<td${isNum(i) ? ' class="num"' : ''}>${cell}</td>`).join('') + '</tr>').join('')
      : `<tr><td colspan="${emptyCols || headers.length}">${esc(empty)}</td></tr>`;
    return `${cap}${thead}<tbody>${body}</tbody>`;
  }

  function fillTable(id, opts) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = tableInner(opts);
  }

  function tableBlock(headers, rows, opts = {}) {
    const scroll = opts.scroll !== false;
    return `<div class="${scroll ? 'table-scroll' : 'table-wrap'}"><table>${tableInner({ headers, rows, ...opts })}</table></div>`;
  }

  global.ReportingUI = {
    esc, num, fmtInt, fmtMoney, fmtMoney2, fmtPct, fmtNum1, fmtNum2,
    kpi, bars, columns, lineChart, setCard, fillTable, tableBlock
  };
})(window);
