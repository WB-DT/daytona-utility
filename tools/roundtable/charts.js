// Tracker charts: daily savings, daily work mix, and month mix SVG charts.
(function (RT) {
  'use strict';

  const { TRACKER_METRICS, SVG_NS, dateKeyLocal, el, formatCount, formatMoney } = RT;

  function niceScale(maxValue, targetTicks = 4, integer = false) {
    if (!(maxValue > 0)) return { max: 1, ticks: [0, 1] };
    const rawStep = maxValue / targetTicks;
    const magnitude = 10 ** Math.floor(Math.log10(rawStep));
    const residual = rawStep / magnitude;
    let step = (residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 2.5 ? 2.5 : residual <= 5 ? 5 : 10) * magnitude;
    if (integer) step = Math.max(1, Math.ceil(step));
    const steps = Math.max(1, Math.ceil(maxValue / step - 1e-9));
    const ticks = [];
    for (let index = 0; index <= steps; index += 1) ticks.push(Math.round(step * index * 1000) / 1000);
    return { max: step * steps, ticks };
  }

  function shortMoney(value) {
    const number = Number(value) || 0;
    if (Math.abs(number) >= 1000) return `$${(number / 1000).toFixed(number % 1000 === 0 ? 0 : 1)}k`;
    if (Math.abs(number) < 10 && number % 1) return `$${number.toFixed(1)}`;
    return `$${Math.round(number).toLocaleString('en-US')}`;
  }

  function svgNode(tag, attrs = {}, text) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([key, value]) => {
      if (value === undefined || value === null) return;
      node.setAttribute(key, String(value));
    });
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function chartSvg(container, width, height, label, description) {
    const svg = svgNode('svg', {
      viewBox: `0 0 ${width} ${height}`, class: 'chart-svg', role: 'img',
      'aria-label': label, preserveAspectRatio: 'xMidYMid meet'
    });
    svg.append(svgNode('title', {}, label));
    if (description) svg.append(svgNode('desc', {}, description));
    container.replaceChildren(svg);
    return svg;
  }

  function chartEmpty(container, message) {
    container.replaceChildren();
    const wrap = document.createElement('div');
    wrap.className = 'chart-empty';
    wrap.innerHTML = `<svg viewBox='0 0 64 64' aria-hidden='true' focusable='false'><circle cx='32' cy='32' r='28' fill='#E1EEE6'/><path d='M19 38c5-10 14-16 27-18' fill='none' stroke='#7AA894' stroke-width='3' stroke-linecap='round'/><circle cx='45' cy='21' r='4.5' fill='#E2AC35'/><path d='M18 45h28' stroke='#9FC0B0' stroke-width='2.5' stroke-dasharray='3 5' stroke-linecap='round'/></svg>`;
    const span = document.createElement('span');
    span.textContent = message;
    wrap.appendChild(span);
    container.appendChild(wrap);
  }

  function chartLegend(items) {
    const legend = document.createElement('div');
    legend.className = 'chart-legend';
    items.forEach(item => {
      const row = document.createElement('span');
      row.className = 'legend-item';
      if (item.line) {
        const swatch = document.createElement('span');
        swatch.className = 'legend-line';
        swatch.setAttribute('aria-hidden', 'true');
        row.appendChild(swatch);
      } else {
        const swatch = document.createElement('span');
        swatch.className = 'legend-swatch';
        swatch.style.background = item.color;
        row.appendChild(swatch);
      }
      row.append(item.label);
      legend.appendChild(row);
    });
    return legend;
  }

  function dayAxisLabels(svg, rows, left, band, height, top, plotH) {
    const total = rows.length;
    const today = dateKeyLocal();
    const todayIndex = rows.findIndex(row => row.key === today);
    if (todayIndex >= 0) {
      const x = left + band * (todayIndex + 0.5);
      svg.append(svgNode('line', { x1: x, y1: top, x2: x, y2: top + plotH, class: 'today-line' }));
    }
    const stride = total <= 16 ? 1 : Math.ceil(total / 15);
    rows.forEach((row, index) => {
      if (index % stride !== 0 && index !== total - 1) return;
      const x = left + band * (index + 0.5);
      svg.append(svgNode('text', {
        x, y: height - 11, 'text-anchor': 'middle',
        style: row.key === today ? 'fill:#17352D' : ''
      }, String(row.day)));
    });
  }

  function renderSavingsChart(rows, totals, monthName) {
    const container = el.chartSavings;
    el.chartSavingsNote.textContent = totals.costSavings > 0 ? `${formatMoney(totals.costSavings)} this month` : '';
    if (!(totals.costSavings > 0)) {
      chartEmpty(container, `No cost savings logged for ${monthName} yet.`);
      return;
    }
    const width = 460, height = 236, left = 62, right = 60, top = 18, bottom = 32;
    const plotW = width - left - right, plotH = height - top - bottom;
    const band = plotW / rows.length;
    const leftScale = niceScale(Math.max(...rows.map(row => row.entry.costSavings)), 3);
    const rightScale = niceScale(totals.costSavings, 3);
    const svg = chartSvg(container, width, height, `Cost savings by day for ${monthName}`,
      `Daily cost savings bars with a cumulative line. Month total ${formatMoney(totals.costSavings)}.`);
    const defs = svgNode('defs');
    const gradient = svgNode('linearGradient', { id: 'savingsFill', x1: '0', y1: '0', x2: '0', y2: '1' });
    gradient.append(
      svgNode('stop', { offset: '0%', 'stop-color': '#E9B24A' }),
      svgNode('stop', { offset: '100%', 'stop-color': '#D08B58' })
    );
    defs.appendChild(gradient);
    svg.appendChild(defs);
    const yLeft = value => top + plotH - (value / leftScale.max) * plotH;
    const yRight = value => top + plotH - (value / rightScale.max) * plotH;
    leftScale.ticks.forEach(tick => {
      const y = yLeft(tick);
      if (tick > 0) svg.append(svgNode('line', { x1: left, y1: y, x2: left + plotW, y2: y, class: 'grid-line' }));
      svg.append(svgNode('text', { x: left - 7, y: y + 6, 'text-anchor': 'end' }, shortMoney(tick)));
    });
    [0, rightScale.max].forEach(tick => {
      svg.append(svgNode('text', { x: left + plotW + 7, y: yRight(tick) + 6, 'text-anchor': 'start', style: 'fill:#1B6E63' }, shortMoney(tick)));
    });
    svg.append(svgNode('line', { x1: left, y1: top + plotH, x2: left + plotW, y2: top + plotH, class: 'axis-line' }));
    const barWidth = Math.max(3, Math.min(20, band * 0.58));
    let cumulative = 0;
    const points = [];
    rows.forEach((row, index) => {
      const value = row.entry.costSavings;
      const xCenter = left + band * (index + 0.5);
      if (value > 0) {
        const y = yLeft(value);
        const bar = svgNode('rect', {
          x: xCenter - barWidth / 2, y, width: barWidth,
          height: Math.max(1.5, top + plotH - y), rx: Math.min(4, barWidth / 2),
          fill: 'url(#savingsFill)', class: 'bar', style: `animation-delay:${Math.min(index * 18, 360)}ms`
        });
        bar.append(svgNode('title', {}, `${row.shortLabel}: ${formatMoney(value)} saved`));
        svg.appendChild(bar);
      }
      cumulative += value;
      points.push({ x: xCenter, y: yRight(cumulative), total: cumulative, label: row.shortLabel });
    });
    if (points.length > 1) {
      const path = points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
      svg.append(svgNode('path', { d: path, fill: 'none', stroke: '#1B6E63', 'stroke-width': 2.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    }
    points.forEach(point => {
      if (point.total <= 0) return;
      const dot = svgNode('circle', { cx: point.x, cy: point.y, r: 3, fill: '#FFFDF7', stroke: '#1B6E63', 'stroke-width': 2 });
      dot.append(svgNode('title', {}, `Cumulative through ${point.label}: ${formatMoney(point.total)}`));
      svg.appendChild(dot);
    });
    dayAxisLabels(svg, rows, left, band, height, top, plotH);
    container.appendChild(chartLegend([
      { color: 'linear-gradient(180deg,#E9B24A,#D08B58)', label: 'Daily savings' },
      { line: true, label: 'Cumulative' }
    ]));
  }

  function renderActivityChart(rows, totals, monthName) {
    const container = el.chartActivity;
    const metrics = TRACKER_METRICS.slice(0, 3);
    const activityTotal = totals.work + totals.bugFixes + totals.aiIntegrations;
    el.chartActivityNote.textContent = activityTotal > 0 ? `${formatCount(activityTotal)} activities` : '';
    if (!(activityTotal > 0)) {
      chartEmpty(container, 'No work, bug fixes or AI integrations logged yet.');
      return;
    }
    const width = 460, height = 236, left = 40, right = 12, top = 18, bottom = 32;
    const plotW = width - left - right, plotH = height - top - bottom;
    const band = plotW / rows.length;
    const maxStack = Math.max(...rows.map(row => metrics.reduce((sum, metric) => sum + row.entry[metric.key], 0)));
    const scale = niceScale(maxStack, 4, true);
    const svg = chartSvg(container, width, height, `Daily work mix for ${monthName}`,
      'Stacked bars per day for work items, bug fixes and AI integrations.');
    const yOf = value => top + plotH - (value / scale.max) * plotH;
    scale.ticks.forEach(tick => {
      const y = yOf(tick);
      if (tick > 0) svg.append(svgNode('line', { x1: left, y1: y, x2: left + plotW, y2: y, class: 'grid-line' }));
      svg.append(svgNode('text', { x: left - 7, y: y + 6, 'text-anchor': 'end' }, String(tick)));
    });
    svg.append(svgNode('line', { x1: left, y1: top + plotH, x2: left + plotW, y2: top + plotH, class: 'axis-line' }));
    const barWidth = Math.max(3, Math.min(20, band * 0.58));
    rows.forEach((row, index) => {
      const stack = metrics.reduce((sum, metric) => sum + row.entry[metric.key], 0);
      if (!stack) return;
      const xCenter = left + band * (index + 0.5);
      let cursor = top + plotH;
      metrics.forEach(metric => {
        const value = row.entry[metric.key];
        if (!value) return;
        const segmentHeight = (value / scale.max) * plotH;
        const rect = svgNode('rect', {
          x: xCenter - barWidth / 2, y: cursor - segmentHeight, width: barWidth,
          height: Math.max(1.5, segmentHeight), rx: Math.min(2.5, barWidth / 4),
          fill: metric.color, class: 'bar', style: `animation-delay:${Math.min(index * 18, 360)}ms`
        });
        rect.append(svgNode('title', {}, `${row.shortLabel} — ${metric.label}: ${formatCount(value)}`));
        svg.appendChild(rect);
        cursor -= segmentHeight;
      });
    });
    dayAxisLabels(svg, rows, left, band, height, top, plotH);
    container.appendChild(chartLegend(
      metrics.map(metric => ({ color: metric.color, label: metric.label }))
    ));
  }

  function renderMixChart(totals, monthName) {
    const container = el.chartMix;
    el.chartMixNote.textContent = totals.activity > 0 ? `${formatCount(totals.activity)} items` : '';
    if (!(totals.activity > 0)) {
      chartEmpty(container, 'The month mix appears when you log work.');
      return;
    }
    container.replaceChildren();
    const layout = document.createElement('div');
    layout.className = 'mix-layout';
    const radius = 74, circumference = 2 * Math.PI * radius, center = 110;
    const svg = svgNode('svg', {
      viewBox: '0 0 220 220', class: 'chart-svg mix-donut', role: 'img',
      'aria-label': `${monthName} work mix`, preserveAspectRatio: 'xMidYMid meet'
    });
    svg.append(svgNode('title', {}, `${monthName} work mix`));
    svg.append(svgNode('desc', {}, 'Share of work items, bug fixes, AI integrations and checks passed logged this month.'));
    svg.append(svgNode('circle', { cx: center, cy: center, r: radius, fill: 'none', stroke: '#EDF3EE', 'stroke-width': 26 }));
    let offset = 0;
    TRACKER_METRICS.forEach(metric => {
      const value = totals[metric.key];
      if (!value) return;
      const portion = value / totals.activity;
      const length = portion * circumference;
      const segment = svgNode('circle', {
        cx: center, cy: center, r: radius, fill: 'none', stroke: metric.color, 'stroke-width': 26,
        'stroke-dasharray': `${Math.max(0.5, length - (portion < 1 ? 1.5 : 0))} ${circumference}`,
        'stroke-dashoffset': -offset, transform: `rotate(-90 ${center} ${center})`
      });
      segment.append(svgNode('title', {}, `${metric.label}: ${formatCount(value)} (${Math.round(portion * 100)}%)`));
      svg.appendChild(segment);
      offset += length;
    });
    svg.append(svgNode('text', {
      x: center, y: center + 4, 'text-anchor': 'middle',
      style: 'font-family:var(--display);font-size:32px;fill:#17352D;font-weight:700'
    }, formatCount(totals.activity)));
    svg.append(svgNode('text', {
      x: center, y: center + 24, 'text-anchor': 'middle', style: 'font-size:21px;letter-spacing:.05em'
    }, 'ITEMS'));
    const legend = document.createElement('div');
    legend.className = 'mix-legend';
    TRACKER_METRICS.forEach(metric => {
      const value = totals[metric.key];
      const row = document.createElement('div');
      row.className = 'mix-row';
      const swatch = document.createElement('span');
      swatch.className = 'mix-swatch';
      swatch.style.background = metric.color;
      swatch.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.textContent = metric.label;
      const count = document.createElement('span');
      count.className = 'mix-count';
      count.textContent = `${formatCount(value)} · ${totals.activity ? Math.round((value / totals.activity) * 100) : 0}%`;
      row.append(swatch, label, count);
      legend.appendChild(row);
    });
    layout.append(svg, legend);
    container.appendChild(layout);
  }

  Object.assign(RT, {
    renderSavingsChart, renderActivityChart, renderMixChart
  });
})(window.RoundTable);
