/* Xiangyang yam continuous-cropping AI4S workflow — zero-dependency UI */

const SVG_NS = 'http://www.w3.org/2000/svg';

const COLORS = {
  ink: '#18271f',
  ink2: '#30463a',
  ink3: '#40584a',
  paper: '#f7f2e7',
  card: '#fffdf8',
  cardSoft: '#faf6ec',
  muted: '#65756a',
  clay: '#b44d2f',
  clay2: '#8a371f',
  claySoft: '#f5e1d7',
  ochre: '#d89b3d',
  ochre2: '#a36c1f',
  ochreSoft: '#f4e7ca',
  sage: '#748b51',
  sage2: '#4d6b50',
  sageSoft: '#e6ecd9',
};

const GUILDS = {
  pathogen_associated: { label: '病原相关属', short: '病原相关', color: '#b44d2f' },
  potential_beneficial: { label: '潜在有益 / 生防相关', short: '潜在有益', color: '#748b51' },
  context: { label: '情境类群', short: '情境类群', color: '#d89b3d' },
};

const TREATMENT_COLORS = {
  CK: '#87978d',
  T1: '#b68b58',
  T2: '#bb9751',
  T3: '#d0a048',
  T4: '#b44d2f',
};

const LAYOUT_COLORS = {
  V: '#b44d2f',
  U: '#748b51',
  S: '#d89b3d',
};

const FACTORIAL_COLORS = {
  'D0|M0': '#839287',
  'D0|M1': '#91a179',
  'D0|M2': '#b39e68',
  'D1|M0': '#a1624b',
  'D1|M1': '#748e5f',
  'D1|M2': '#446d57',
};

const POWER_META = {
  year1: { source: 'year1', metric: 'power', label: '首年 · 槽型处理总体差异', color: '#b44d2f', metricLabel: '槽型总体差异' },
  year2D: { source: 'year2', metric: 'disinfection', label: '次年 · 土壤消杀主效应', color: '#4d6b50', metricLabel: '消杀主效应' },
  year2M: { source: 'year2', metric: 'inoculant', label: '次年 · 菌肥主效应', color: '#c28a2f', metricLabel: '菌肥主效应' },
  year2I: { source: 'year2', metric: 'interaction', label: '次年 · 消杀 × 菌肥交互', color: '#7b4b3e', metricLabel: 'D×M 交互作用' },
};

const state = {
  data: null,
  validation: null,
  heatMode: 'raw',
  layoutDesign: 'year1',
  layoutSeed: null,
  powerDesign: 'year1',
  powerCv: 0.15,
  powerLift: 0.30,
  activeStage: 'year1',
};

/* --------------------------------------------------------------------------
   Basic helpers
   -------------------------------------------------------------------------- */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ESCAPES[character]);

const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const isNumber = (value) => Number.isFinite(Number(value));

function fmt(value, digits = 1) {
  return isNumber(value) ? Number(value).toFixed(digits) : '—';
}

function fmtSigned(value, digits = 1, suffix = '%') {
  if (!isNumber(value)) return '—';
  const number = Number(value);
  return `${number > 0 ? '+' : ''}${number.toFixed(digits)}${suffix}`;
}

function fmtPct(value, digits = 1) {
  return isNumber(value) ? `${(Number(value) * 100).toFixed(digits)}%` : '—';
}

function fmtRelative(value) {
  if (!isNumber(value)) return '—';
  const number = Number(value);
  const digits = Math.abs(number) >= 100 ? 0 : 1;
  return fmtSigned(number, digits, '%');
}

function fmtInteger(value) {
  return Math.round(Number(value)).toLocaleString('en-US');
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function svgEl(tag, attributes = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || value === null) continue;
    node.setAttribute(key, String(value));
  }
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function addSvg(parent, tag, attributes = {}, text) {
  const node = svgEl(tag, attributes, text);
  parent.appendChild(node);
  return node;
}

function hexToRgb(hex) {
  const normalized = String(hex).replace('#', '');
  const full = normalized.length === 3
    ? normalized.split('').map((character) => character + character).join('')
    : normalized;
  const integer = Number.parseInt(full, 16);
  return { r: (integer >> 16) & 255, g: (integer >> 8) & 255, b: integer & 255 };
}

function mixRgb(colorA, colorB, amount) {
  const first = hexToRgb(colorA);
  const second = hexToRgb(colorB);
  const ratio = clamp(amount, 0, 1);
  return {
    r: Math.round(first.r + (second.r - first.r) * ratio),
    g: Math.round(first.g + (second.g - first.g) * ratio),
    b: Math.round(first.b + (second.b - first.b) * ratio),
  };
}

function rgbString({ r, g, b }) {
  return `rgb(${r}, ${g}, ${b})`;
}

function readableTextColor({ r, g, b }) {
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance < 0.5 ? '#fffdf8' : '#18271f';
}

function mean(values) {
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function sampleSd(values) {
  if (values.length < 2) return 0;
  const average = mean(values);
  const variance = values.reduce((total, value) => total + (value - average) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/* --------------------------------------------------------------------------
   Tooltip
   -------------------------------------------------------------------------- */
let tooltipNode = null;

function tipHTML(title, rows, footer) {
  const rowsMarkup = rows
    .map(([label, value]) => `<div class="tip-row"><span class="tip-muted">${esc(label)}</span><span>${esc(value)}</span></div>`)
    .join('');
  const footerMarkup = footer ? `<div class="tip-muted">${esc(footer)}</div>` : '';
  return `<strong>${esc(title)}</strong>${rowsMarkup}${footerMarkup}`;
}

function positionTooltip(clientX, clientY) {
  if (!tooltipNode || tooltipNode.hidden) return;
  const margin = 12;
  const rect = tooltipNode.getBoundingClientRect();
  let left = clientX + 14;
  let top = clientY + 14;
  if (left + rect.width > window.innerWidth - margin) left = clientX - rect.width - 14;
  if (top + rect.height > window.innerHeight - margin) top = clientY - rect.height - 14;
  left = clamp(left, margin, window.innerWidth - rect.width - margin);
  top = clamp(top, margin, window.innerHeight - rect.height - margin);
  tooltipNode.style.left = `${left}px`;
  tooltipNode.style.top = `${top}px`;
}

function showTooltip(html, clientX, clientY, anchor = null) {
  if (!tooltipNode) return;
  tooltipNode.innerHTML = html;
  tooltipNode.hidden = false;
  if (anchor) {
    const rect = anchor.getBoundingClientRect();
    positionTooltip(rect.left + rect.width / 2, rect.top);
  } else {
    positionTooltip(clientX, clientY);
  }
}

function hideTooltip() {
  if (tooltipNode) tooltipNode.hidden = true;
}

function attachTooltip(node, html, ariaLabel) {
  node.classList.add('has-tooltip');
  node.tabIndex = 0;
  if (ariaLabel) node.setAttribute('aria-label', ariaLabel);
  node.addEventListener('pointerenter', (event) => showTooltip(html, event.clientX, event.clientY));
  node.addEventListener('pointermove', (event) => positionTooltip(event.clientX, event.clientY));
  node.addEventListener('pointerleave', hideTooltip);
  node.addEventListener('focus', () => showTooltip(html, 0, 0, node));
  node.addEventListener('blur', hideTooltip);
}

/* --------------------------------------------------------------------------
   Boot & error handling
   -------------------------------------------------------------------------- */
function renderLoadError(error) {
  console.error('Analysis data failed to load:', error);
  const message = '无法加载分析数据。请通过本地 HTTP 服务打开本页（不要直接双击 file:// 文件），并确认 docs/assets/data/analysis.json 存在。';
  ['gradient-small-multiples', 'pressure-chart', 'pressure-sensitivity', 'taxa-heatmap', 'yield-chart', 'nutrient-matrix', 'fertility-scatter', 'roadmap-panel', 'layout-grid', 'power-chart'].forEach((id) => {
    const target = document.getElementById(id);
    if (!target) return;
    target.replaceChildren(make('div', 'chart-error', message));
  });
  const qcText = $('#qc-text');
  if (qcText) qcText.textContent = '数据加载失败';
  const pill = $('#qc-pill');
  if (pill) pill.classList.add('is-fail');
  const validationStatus = $('#workflow-validation-status');
  if (validationStatus) validationStatus.textContent = '数据加载失败，尚未完成质量门检查';
}

function guardRender(containerId, label, renderer) {
  try {
    renderer();
  } catch (error) {
    console.error(`[${label}] render failed:`, error);
    const target = typeof containerId === 'string' ? document.getElementById(containerId) : containerId;
    if (target) {
      target.replaceChildren(make('div', 'chart-error', `${label} 渲染失败：${error.message || error}`));
      hideTooltip();
    }
  }
}

function applyQualityStatus() {
  const status = state.data?.quality?.status;
  const pill = $('#qc-pill');
  const text = $('#qc-text');
  const isPass = status === 'pass';
  if (pill) {
    pill.classList.toggle('is-pass', isPass);
    pill.classList.toggle('is-fail', !isPass);
  }
  if (text) text.textContent = isPass ? 'QC 通过' : 'QC 需复核';

  const validationStatus = $('#workflow-validation-status');
  if (!validationStatus) return;
  if (state.validation?.status === 'pass') {
    const gates = Array.isArray(state.validation.gates) ? state.validation.gates : [];
    const gatesPassed = gates.filter((gate) => gate.status === 'pass').length;
    const testsPassed = state.validation.tests?.passed;
    const testsTotal = state.validation.tests?.total;
    const hashText = state.validation.deterministic?.status === 'pass' ? '输出哈希一致' : '输出待复核';
    validationStatus.textContent = `质量门 ${gatesPassed}/${gates.length} 通过 · 测试 ${testsPassed ?? '—'}/${testsTotal ?? '—'} 通过 · ${hashText}`;
  } else {
    validationStatus.textContent = isPass ? '分析包内部 QC 通过 · 等待运行 validate-project.mjs' : '分析包 QC 存在待处理项';
  }
}

/* --------------------------------------------------------------------------
   1. Cropping gradient small multiples
   -------------------------------------------------------------------------- */
const GRADIENT_METRICS = [
  { key: 'ph_mean', sdKey: 'ph_sd', title: '土壤 pH', unit: '', decimals: 2, color: COLORS.clay, higherIsBetter: null },
  { key: 'om_mean', sdKey: 'om_sd', title: '有机质', unit: 'g/kg', decimals: 2, color: COLORS.sage2, higherIsBetter: true },
  { key: 'cec_mean', sdKey: 'cec_sd', title: '阳离子交换量 CEC', unit: 'cmol/kg', decimals: 2, color: COLORS.sage, higherIsBetter: true },
  { key: 'fungal_asv', title: '真菌 ASV 丰富度', unit: 'ASVs', decimals: 0, color: COLORS.clay, higherIsBetter: true },
  { key: 'unique_bacterial_asv', title: '细菌特有 ASV', unit: 'ASVs', decimals: 0, color: COLORS.sage2, higherIsBetter: true },
  { key: 'pathogenGuildPct', title: '病原相关属占比', unit: '%', decimals: 1, color: COLORS.ochre2, higherIsBetter: false },
];

function metricValueLabel(value, metric) {
  if (!isNumber(value)) return '—';
  const number = Number(value);
  if (metric.unit === '%') return `${number.toFixed(metric.decimals)}%`;
  return `${number.toFixed(metric.decimals)}${metric.unit ? ` ${metric.unit}` : ''}`;
}

function renderGradientSmallMultiples() {
  const container = $('#gradient-small-multiples');
  if (!container) return;
  const treatments = state.data.cropping.treatments;
  const first = treatments[0];
  const last = treatments[treatments.length - 1];
  container.replaceChildren();

  GRADIENT_METRICS.forEach((metric) => {
    const values = treatments.map((treatment) => Number(treatment[metric.key]));
    const firstValue = Number(first[metric.key]);
    const lastValue = Number(last[metric.key]);
    const relative = Math.abs(firstValue) > 1e-12 ? ((lastValue - firstValue) / Math.abs(firstValue)) * 100 : null;

    const card = make('article', 'mini-card');
    const head = make('div', 'mini-head');
    const titleWrap = make('div');
    titleWrap.appendChild(make('p', 'mini-title', metric.title));

    if (relative !== null) {
      let upClass = '';
      if (metric.higherIsBetter === true && relative >= 0) upClass = ' is-up';
      if (metric.higherIsBetter === false && relative <= 0) upClass = ' is-up';
      const delta = make('span', `mini-delta${upClass}`, `C3 较 C0 ${fmtRelative(relative)}`);
      titleWrap.appendChild(delta);
    }
    head.appendChild(titleWrap);
    head.appendChild(make('span', 'mini-value', metricValueLabel(lastValue, metric)));
    card.appendChild(head);

    const width = 250;
    const height = 132;
    const margin = { left: 40, right: 10, top: 10, bottom: 22 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const spread = rawMax - rawMin || Math.max(Math.abs(rawMax), 1) * 0.2;
    const yMin = rawMin - spread * 0.16;
    const yMax = rawMax + spread * 0.16;
    const x = (index) => margin.left + (treatments.length === 1 ? innerWidth / 2 : (innerWidth * index) / (treatments.length - 1));
    const y = (value) => margin.top + innerHeight * (1 - (value - yMin) / (yMax - yMin));

    const svg = svgEl('svg', {
      viewBox: `0 0 ${width} ${height}`,
      class: 'viz-svg mini-svg',
      role: 'group',
      'aria-label': `${metric.title}：${treatments.map((treatment, index) => `${treatment.treatment} ${metricValueLabel(values[index], metric)}`).join('，')}`,
    });

    [0, 0.5, 1].forEach((fraction) => {
      const value = yMax - (yMax - yMin) * fraction;
      const yPosition = y(value);
      addSvg(svg, 'line', { x1: margin.left, x2: width - margin.right, y1: yPosition, y2: yPosition, class: 'grid-line' });
      addSvg(svg, 'text', { x: margin.left - 5, y: yPosition + 3, 'text-anchor': 'end', class: 'tick-text' }, metric.decimals === 0 ? Math.round(value).toLocaleString('en-US') : value.toFixed(metric.decimals === 2 && rawMax - rawMin > 10 ? 1 : metric.decimals));
    });

    const linePoints = values.map((value, index) => `${x(index)},${y(value)}`).join(' ');
    const baseline = margin.top + innerHeight;
    const areaPath = `M ${x(0)} ${baseline} L ${values.map((value, index) => `${x(index)} ${y(value)}`).join(' L ')} L ${x(values.length - 1)} ${baseline} Z`;
    addSvg(svg, 'path', { d: areaPath, fill: metric.color, class: 'area-path' });
    addSvg(svg, 'polyline', { points: linePoints, fill: 'none', stroke: metric.color, 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    addSvg(svg, 'line', { x1: margin.left, x2: width - margin.right, y1: baseline, y2: baseline, class: 'axis-line' });

    treatments.forEach((treatment, index) => {
      const value = values[index];
      addSvg(svg, 'text', { x: x(index), y: height - 6, 'text-anchor': 'middle', class: 'tick-text' }, treatment.treatment);
      const point = addSvg(svg, 'circle', {
        cx: x(index),
        cy: y(value),
        r: index === values.length - 1 ? 4.7 : 4,
        fill: metric.color,
        class: 'point',
        role: 'img',
      });
      const sd = metric.sdKey ? Number(treatment[metric.sdKey]) : null;
      const rowDelta = Math.abs(firstValue) > 1e-12 ? ((value - firstValue) / Math.abs(firstValue)) * 100 : null;
      const tooltip = tipHTML(`${treatment.treatment} · ${metric.title}`, [
        ['连作年限', treatment.label],
        ['均值', metricValueLabel(value, metric)],
        ...(sd !== null && Number.isFinite(sd) ? [['离散度 (SD)', metricValueLabel(sd, { ...metric, decimals: Math.max(metric.decimals, 2) })]] : []),
        ['较 C0 变化', index === 0 ? '基线' : fmtRelative(rowDelta)],
      ]);
      attachTooltip(point, tooltip, `${treatment.treatment} ${metric.title} ${metricValueLabel(value, metric)}`);
    });

    card.appendChild(svg);
    container.appendChild(card);
  });
}

/* --------------------------------------------------------------------------
   2. Cropping pressure index & leave-one-out sensitivity
   -------------------------------------------------------------------------- */
function renderPressureChart() {
  const container = $('#pressure-chart');
  if (!container) return;
  const { scores } = state.data.cropping.pressure;
  const treatmentLookup = new Map(state.data.cropping.treatments.map((treatment) => [treatment.treatment, treatment]));
  const width = 520;
  const height = 320;
  const margin = { left: 42, right: 16, top: 34, bottom: 46 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const y = (value) => margin.top + innerHeight * (1 - clamp(value, 0, 100) / 100);
  const band = innerWidth / scores.length;
  const barWidth = Math.min(54, band * 0.52);

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'viz-svg',
    role: 'group',
    'aria-label': `连作压力指数：${scores.map((score) => `${score.treatment} ${fmt(score.value, 1)}`).join('，')}`,
  });

  addSvg(svg, 'text', { x: 2, y: 12, class: 'axis-title' }, '指数（0–100）· 仅数据集内相对比较');
  [0, 25, 50, 75, 100].forEach((tick) => {
    const yPosition = y(tick);
    addSvg(svg, 'line', { x1: margin.left, x2: width - margin.right, y1: yPosition, y2: yPosition, class: tick === 0 ? 'axis-line' : 'grid-line' });
    addSvg(svg, 'text', { x: margin.left - 7, y: yPosition + 3.5, 'text-anchor': 'end', class: 'tick-text' }, tick);
  });

  scores.forEach((score, index) => {
    const center = margin.left + band * (index + 0.5);
    const value = Number(score.value);
    const top = y(value);
    const fill = value >= 80 ? COLORS.clay : value >= 45 ? COLORS.ochre : value >= 15 ? COLORS.sage : '#91a096';
    const treatment = treatmentLookup.get(score.treatment);
    const bar = addSvg(svg, 'rect', {
      x: center - barWidth / 2,
      y: top,
      width: barWidth,
      height: Math.max(1, margin.top + innerHeight - top),
      rx: 7,
      fill,
      opacity: 0.94,
      class: 'bar-rect',
      role: 'img',
    });
    addSvg(svg, 'text', { x: center, y: Math.max(margin.top + 12, top - 7), 'text-anchor': 'middle', class: 'bar-value' }, fmt(value, 1));
    addSvg(svg, 'text', { x: center, y: height - 24, 'text-anchor': 'middle', style: 'font-size:12px;font-weight:800;fill:#18271f' }, score.treatment);
    addSvg(svg, 'text', { x: center, y: height - 9, 'text-anchor': 'middle', class: 'tick-text' }, treatment?.is_unplanted_control ? '未种植对照' : `连作 ${treatment?.crop_years ?? '—'} 年`);

    const tooltip = tipHTML(`${score.treatment} · ${treatment?.label ?? ''}`, [
      ['压力指数', `${fmt(value, 1)} / 100`],
      ['pH', fmt(treatment?.ph_mean, 2)],
      ['真菌 ASV', fmt(treatment?.fungal_asv, 0)],
      ['Mortierella', `${fmt(treatment?.mortierellaPct, 1)}%`],
      ['病原相关属', `${fmt(treatment?.pathogenGuildPct, 1)}%`],
    ], '探索性综合指标，不是绝对土壤健康诊断。');
    attachTooltip(bar, tooltip, `${score.treatment} 连作压力指数 ${fmt(value, 1)}`);
  });

  container.replaceChildren(svg);
}

/* --------------------------------------------------------------------------
   5. Nutrient response matrix
   -------------------------------------------------------------------------- */
function renderNutrientMatrix() {
  const container = $('#nutrient-matrix');
  if (!container) return;
  const treatments = state.data.trichoderma.treatments;
  const baseline = treatments.find((treatment) => treatment.treatment === 'CK') ?? treatments[0];
  const definitions = baseline.nutrients.map(({ key, label, unit }) => ({ key, label, unit }));
  const baselineByKey = new Map(baseline.nutrients.map((nutrient) => [nutrient.key, nutrient]));
  const allRelative = treatments.flatMap((treatment) => treatment.nutrients.map((nutrient) => Math.abs(Number(nutrient.relativeToCkPct))));
  const maxAbsRelative = Math.max(35, ...allRelative);
  const highlights = state.data.trichoderma.highlights;
  const records = new Map();
  const fertilityRecords = new Map();

  const header = `
    <tr>
      <th scope="col">处理</th>
      ${definitions.map((definition) => `<th scope="col">${esc(definition.label)}<small>${esc(definition.key.toUpperCase())} · ${esc(definition.unit)}</small></th>`).join('')}
      <th scope="col">养分综合指数<small>CK = 100</small></th>
    </tr>
  `;

  const rows = treatments.map((treatment) => {
    const isCk = treatment.treatment === 'CK';
    const isBestYield = treatment.treatment === highlights.bestYieldTreatment;
    const isBestFertility = treatment.treatment === highlights.bestFertilityTreatment;
    const badgeNote = isBestYield ? '最高产量' : isBestFertility ? '最高养分' : '';
    const strainNote = [treatment.strain_label, badgeNote].filter(Boolean).join(' · ');

    const nutrientCells = definitions.map((definition) => {
      const nutrient = treatment.nutrients.find((entry) => entry.key === definition.key);
      if (!nutrient) return '<td class="nutrient-cell">—</td>';
      const relative = Number(nutrient.relativeToCkPct);
      const meanValue = Number(nutrient.mean);
      let rgb = hexToRgb(COLORS.card);
      if (!isCk) {
        const strength = clamp(Math.abs(relative) / maxAbsRelative, 0, 1);
        const baseColor = relative >= 0 ? COLORS.sage : COLORS.clay;
        rgb = mixRgb(COLORS.card, baseColor, 0.045 + strength * 0.31);
      } else {
        rgb = hexToRgb(COLORS.cardSoft);
      }
      const textColor = readableTextColor(rgb);
      const mainText = isCk ? '基准' : fmtSigned(relative, 1);
      const rawText = `${fmt(meanValue, 2)} ${definition.unit}`;
      records.set(`${treatment.treatment}|${definition.key}`, {
        treatment,
        nutrient,
        baseline: baselineByKey.get(definition.key),
        textColor,
      });
      return `<td class="nutrient-cell" tabindex="0" data-nutrient="${treatment.treatment}|${definition.key}" style="background-color:${rgbString(rgb)};color:${textColor}"><span class="nutrient-main">${esc(mainText)}</span><span class="nutrient-raw">${esc(rawText)}</span></td>`;
    }).join('');

    const fertilityValue = Number(treatment.fertilityIndex);
    const fertilityStrength = clamp((fertilityValue - 100) / 55, 0, 1);
    const fertilityRgb = mixRgb(COLORS.card, COLORS.ochre, 0.1 + fertilityStrength * 0.22);
    const fertilityTextColor = readableTextColor(fertilityRgb);
    fertilityRecords.set(treatment.treatment, { treatment, fertilityValue, textColor: fertilityTextColor });
    const fertilityCells = `<td class="fertility-cell" tabindex="0" data-fertility="${treatment.treatment}" style="background-color:${rgbString(fertilityRgb)};color:${fertilityTextColor}"><span class="nutrient-main">${fmt(fertilityValue, 1)}</span><span class="nutrient-raw">${isCk ? '参照 100' : `较 CK ${fmtSigned(fertilityValue - 100, 1)}`}</span></td>`;

    return `
      <tr>
        <th scope="row" class="treatment-cell${isBestYield ? ' is-highlight' : ''}">
          <span class="treatment-badge"><i></i>${esc(treatment.treatment)}</span>
          <small>${esc(strainNote)}</small>
        </th>
        ${nutrientCells}
        ${fertilityCells}
      </tr>
    `;
  }).join('');

  container.innerHTML = `
    <div class="matrix-scroll">
      <table class="nutrient-table" aria-label="木霉试验土壤理化响应矩阵">
        <thead>${header}</thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <div class="matrix-legend"><span>相对 CK 下降</span><i class="scale-bar"></i><span>相对 CK 上升</span><span>· 悬停查看 Hedges’ g</span></div>
  `;

  $$('[data-nutrient]', container).forEach((cell) => {
    const record = records.get(cell.dataset.nutrient);
    if (!record) return;
    const { treatment, nutrient, baseline: ckNutrient } = record;
    const isCk = treatment.treatment === 'CK';
    const rowsForTip = [
      ['处理均值', `${fmt(nutrient.mean, 2)} ${definitionUnit(nutrient)}`],
      ['CK 均值', `${fmt(ckNutrient?.mean, 2)} ${definitionUnit(ckNutrient)}`],
      ['相对 CK', isCk ? '参照' : fmtSigned(nutrient.relativeToCkPct, 1)],
    ];
    if (!isCk && nutrient.hedgesG) {
      rowsForTip.push(['Hedges’ g', fmt(nutrient.hedgesG.g, 2)]);
      rowsForTip.push(['近似 95% CI', `${fmt(nutrient.hedgesG.ci95Low, 2)} ~ ${fmt(nutrient.hedgesG.ci95High, 2)}`]);
    }
    const tooltip = tipHTML(`${treatment.treatment} · ${nutrient.label}`, rowsForTip, isCk ? '对照处理，作为相对变化基准。' : '按论文表格离散度为 SD 的假设计算，仅展示效应量级。');
    attachTooltip(cell, tooltip);
  });

  function definitionUnit(nutrient) {
    return nutrient?.unit ?? '';
  }

  $$('[data-fertility]', container).forEach((cell) => {
    const record = fertilityRecords.get(cell.dataset.fertility);
    if (!record) return;
    const tooltip = tipHTML(`${record.treatment.treatment} · 土壤养分综合指数`, [
      ['综合指数', fmt(record.fertilityValue, 1)],
      ['相对 CK', record.treatment.treatment === 'CK' ? '参照' : fmtSigned(record.fertilityValue - 100, 1)],
      ['计算口径', 'OM、TN、AP、AK 相对 CK 百分比等权平均'],
    ], 'pH 不纳入该综合指数；处理级 n = 4，仅作描述。');
    attachTooltip(cell, tooltip);
  });
}

/* --------------------------------------------------------------------------
   6. Fertility vs marketable yield scatter
   -------------------------------------------------------------------------- */
function renderFertilityScatter() {
  const container = $('#fertility-scatter');
  if (!container) return;
  const treatments = state.data.trichoderma.treatments;
  const correlation = state.data.trichoderma.correlation;
  const xs = treatments.map((treatment) => Number(treatment.fertilityIndex));
  const ys = treatments.map((treatment) => Number(treatment.yield_index));
  const xMean = mean(xs);
  const yMean = mean(ys);
  const sdX = sampleSd(xs);
  const sdY = sampleSd(ys);
  const r = Number(correlation.fertilityVsYieldR);
  const slope = sdX > 0 ? (r * sdY) / sdX : 0;
  const intercept = yMean - slope * xMean;

  const width = 520;
  const height = 340;
  const margin = { left: 54, right: 20, top: 36, bottom: 52 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const xMin = 95;
  const xMax = 160;
  const yMin = 95;
  const yMax = 140;
  const x = (value) => margin.left + ((value - xMin) / (xMax - xMin)) * innerWidth;
  const y = (value) => margin.top + ((yMax - value) / (yMax - yMin)) * innerHeight;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'viz-svg',
    role: 'group',
    'aria-label': `土壤养分综合指数与商品薯产量指数散点图；Pearson r=${fmt(r, 2)}，n=${correlation.n}；${treatments.map((treatment) => `${treatment.treatment} 养分 ${fmt(treatment.fertilityIndex, 1)}、产量 ${fmt(treatment.yield_index, 1)}`).join('；')}`,
  });

  [100, 110, 120, 130, 140, 150, 160].forEach((tick) => {
    const xPosition = x(tick);
    addSvg(svg, 'line', { x1: xPosition, x2: xPosition, y1: margin.top, y2: margin.top + innerHeight, class: 'grid-line' });
    addSvg(svg, 'text', { x: xPosition, y: margin.top + innerHeight + 17, 'text-anchor': 'middle', class: 'tick-text' }, tick);
  });
  [100, 110, 120, 130, 140].forEach((tick) => {
    const yPosition = y(tick);
    addSvg(svg, 'line', { x1: margin.left, x2: margin.left + innerWidth, y1: yPosition, y2: yPosition, class: 'grid-line' });
    addSvg(svg, 'text', { x: margin.left - 8, y: yPosition + 3.5, 'text-anchor': 'end', class: 'tick-text' }, tick);
  });
  addSvg(svg, 'line', { x1: margin.left, x2: margin.left + innerWidth, y1: margin.top + innerHeight, y2: margin.top + innerHeight, class: 'axis-line' });
  addSvg(svg, 'line', { x1: margin.left, x2: margin.left, y1: margin.top, y2: margin.top + innerHeight, class: 'axis-line' });

  addSvg(svg, 'text', { x: margin.left + innerWidth / 2, y: height - 10, 'text-anchor': 'middle', class: 'axis-title' }, '土壤养分综合指数（CK = 100）');
  addSvg(svg, 'text', {
    x: 14,
    y: margin.top + innerHeight / 2,
    'text-anchor': 'middle',
    transform: `rotate(-90 14 ${margin.top + innerHeight / 2})`,
    class: 'axis-title',
  }, '商品薯产量指数（CK = 100）');

  const lineStart = { x: x(xMin), y: y(intercept + slope * xMin) };
  const lineEnd = { x: x(xMax), y: y(intercept + slope * xMax) };
  addSvg(svg, 'line', { x1: lineStart.x, y1: lineStart.y, x2: lineEnd.x, y2: lineEnd.y, stroke: COLORS.clay, 'stroke-width': 1.5, 'stroke-dasharray': '5 5', opacity: 0.34 });

  addSvg(svg, 'rect', { x: margin.left + 9, y: margin.top + 8, width: 180, height: 42, rx: 11, fill: COLORS.card, stroke: 'rgba(24,39,31,0.13)' });
  addSvg(svg, 'text', { x: margin.left + 19, y: margin.top + 24, style: 'font-size:10.5px;font-weight:800;fill:#18271f' }, `Pearson r = ${fmt(r, 2)} · n = ${correlation.n}`);
  addSvg(svg, 'text', { x: margin.left + 19, y: margin.top + 39, style: 'font-size:9px;fill:#65756a' }, '虚线为线性趋势 · 仅作假设生成');

  const labelOffsets = {
    CK: { dx: 9, dy: 4, anchor: 'start' },
    T1: { dx: -9, dy: 4, anchor: 'end' },
    T2: { dx: 9, dy: 15, anchor: 'start' },
    T3: { dx: 9, dy: 4, anchor: 'start' },
    T4: { dx: 11, dy: -8, anchor: 'start' },
  };

  treatments.forEach((treatment) => {
    const cx = x(Number(treatment.fertilityIndex));
    const cy = y(Number(treatment.yield_index));
    const color = TREATMENT_COLORS[treatment.treatment] ?? COLORS.sage;
    const isT4 = treatment.treatment === 'T4';
    if (isT4) addSvg(svg, 'circle', { cx, cy, r: 16, fill: 'none', stroke: COLORS.clay, 'stroke-width': 1.5, opacity: 0.24 });
    const point = addSvg(svg, 'circle', {
      cx,
      cy,
      r: isT4 ? 9.5 : treatment.treatment === 'T3' ? 8 : 7,
      fill: color,
      class: 'point',
      role: 'img',
    });
    const offset = labelOffsets[treatment.treatment] ?? { dx: 8, dy: 4, anchor: 'start' };
    addSvg(svg, 'text', {
      x: cx + offset.dx,
      y: clamp(cy + offset.dy, margin.top + 12, margin.top + innerHeight - 4),
      'text-anchor': offset.anchor,
      style: `font-size:11px;font-weight:800;fill:${isT4 || treatment.treatment === 'T3' ? color : COLORS.ink}`,
    }, treatment.treatment);
    const tooltip = tipHTML(`${treatment.treatment} · ${treatment.strain_label}`, [
      ['土壤养分综合指数', fmt(treatment.fertilityIndex, 1)],
      ['商品薯产量指数', fmt(treatment.yield_index, 2)],
      ['相对 CK 增产', treatment.treatment === 'CK' ? '参照' : fmtSigned(treatment.yield_gain_pct, 2)],
      ['统计显著性（论文）', treatment.yield_significant ? '显著' : '未达显著'],
      ['重复数', `n = ${treatment.n} 小区`],
    ], '处理级探索性相关（n=5），仅作假设生成。');
    attachTooltip(point, tooltip, `${treatment.treatment} 养分指数 ${fmt(treatment.fertilityIndex, 1)}，产量指数 ${fmt(treatment.yield_index, 2)}`);
  });

  container.replaceChildren(svg);
}

/* --------------------------------------------------------------------------
   7. Roadmap tabs
   -------------------------------------------------------------------------- */
function selectStage(stage, shouldFocus = false) {
  if (!['year1', 'year2', 'long_term'].includes(stage)) return;
  state.activeStage = stage;
  $$('[data-stage]').forEach((tab) => {
    const active = tab.dataset.stage === stage;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active && shouldFocus) tab.focus();
  });
  const panel = $('#roadmap-panel');
  if (panel) panel.setAttribute('aria-labelledby', `tab-${stage}`);
  guardRender('roadmap-panel', '试验路线图', renderRoadmap);
}

function initRoadmap() {
  const tabs = $$('[data-stage]');
  if (!tabs.length) return;
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectStage(tab.dataset.stage));
    tab.addEventListener('keydown', (event) => {
      let nextIndex = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = tabs.length - 1;
      if (nextIndex === null) return;
      event.preventDefault();
      selectStage(tabs[nextIndex].dataset.stage, true);
    });
  });
  selectStage(state.activeStage);
}

function defaultPowerRow(blocks) {
  return state.data.power.year2.find((row) => Math.abs(row.cv - 0.15) < 1e-9 && Math.abs(row.lift - 0.30) < 1e-9 && row.blocks === blocks);
}

function renderRoadmap() {
  const panel = $('#roadmap-panel');
  if (!panel) return;
  const plan = state.data.context.trial_plan;
  let markup = '';

  if (state.activeStage === 'year1') {
    const stage = plan.year1;
    const fourBlocks = state.data.power.year1.find((row) => Math.abs(row.cv - 0.15) < 1e-9 && Math.abs(row.lift - 0.30) < 1e-9 && row.blocks === 4);
    const eightBlocks = state.data.power.year1.find((row) => Math.abs(row.cv - 0.15) < 1e-9 && Math.abs(row.lift - 0.30) < 1e-9 && row.blocks === 8);
    const codes = ['V', 'U', 'S'];
    markup = `
      <span class="roadmap-label">首年 · 槽型本地适配性</span>
      <p class="roadmap-question">${esc(stage.question)}</p>
      <div class="roadmap-chips">
        <span class="chip"><b>设计</b>${esc(stage.design)}</span>
        <span class="chip"><b>数据身份</b>本地规划 · 尚无本地实测</span>
      </div>
      <div class="roadmap-grid">
        <div class="roadmap-card">
          <h4>3 个处理 · 区组内随机</h4>
          <ul class="roadmap-list">
            ${stage.treatments.map((treatment, index) => `<li><b>${codes[index] ?? `M${index + 1}`}</b> · ${esc(treatment)}</li>`).join('')}
          </ul>
        </div>
        <div class="roadmap-card">
          <h4>一级终点与次要监测</h4>
          <p><b>一级：</b>${esc(stage.primary_endpoint)}</p>
          <ul class="roadmap-list">${stage.secondary_endpoints.map((endpoint) => `<li>${esc(endpoint)}</li>`).join('')}</ul>
        </div>
        <div class="roadmap-card roadmap-card-wide">
          <h4>首季 Go / No-Go 建议门槛（需预注册）</h4>
          <ul class="roadmap-list is-gates">
            <li><b>农艺关：</b>商品薯产量 ≥ 对照的 90%；商品率 ≥ 对照 − 5 个百分点；畸形率 ≤ 对照 + 5 个百分点；根结线虫病情指数不高于对照。</li>
            <li><b>操作关：</b>收获用工与破薯率有可量化改善，槽体材料与铺设成本可被人工和损耗节省部分解释；具体阈值按当地报价预注册。</li>
            <li><b>风险关：</b>监测槽内高温、畸形、积水与病害；斜槽未达标而 U 型槽达标时，次年仅沿用 U 型槽；均未达标则先改槽型/覆盖再复测。</li>
          </ul>
        </div>
      </div>
      <p class="roadmap-footer-note">${esc(stage.suggested_area)}。默认功效情景下，4 区组功效约 ${fmtPct(fourBlocks?.power)}，8 区组约 ${fmtPct(eightBlocks?.power)}；首季结束后用实测 CV 更新次年区组数。</p>
    `;
  } else if (state.activeStage === 'year2') {
    const stage = plan.year2;
    const fourBlocks = defaultPowerRow(4);
    const fiveBlocks = defaultPowerRow(5);
    markup = `
      <span class="roadmap-label">次年 · 土壤消杀 × 微生态重建</span>
      <p class="roadmap-question">${esc(stage.question)}</p>
      <div class="roadmap-chips">
        <span class="chip"><b>设计</b>${esc(stage.design)}</span>
        <span class="chip"><b>前置条件</b>使用首年胜出槽型</span>
      </div>
      <div class="roadmap-grid">
        <div class="roadmap-card">
          <h4>因子 D · 土壤消杀（2 水平）</h4>
          <ul class="roadmap-list">${stage.disinfection_levels.map((level) => `<li>${esc(level)}</li>`).join('')}</ul>
        </div>
        <div class="roadmap-card">
          <h4>因子 M · 菌肥重建（3 水平）</h4>
          <ul class="roadmap-list">${stage.inoculant_levels.map((level) => `<li>${esc(level)}</li>`).join('')}</ul>
        </div>
        <div class="roadmap-card roadmap-card-wide">
          <h4>剂量验证与机制读数</h4>
          <p><b>剂量梯度：</b>${esc(stage.dose_trial)}</p>
          <p style="margin-top:5px"><b>一级终点：</b>${esc(stage.primary_endpoint)}；<b>微生态：</b>${esc(stage.microbiome)}。</p>
        </div>
        <div class="roadmap-card roadmap-card-wide">
          <h4>功效提醒 · 默认情景 CV 15% / 最大提升 30%</h4>
          <p>4 区组（24 小区）时：D 主效应约 <b>${fmtPct(fourBlocks?.disinfection)}</b>，M 主效应约 <b>${fmtPct(fourBlocks?.inoculant)}</b>，D×M 交互仅约 <b>${fmtPct(fourBlocks?.interaction)}</b>。5 区组（30 小区）时菌肥主效应约 ${fmtPct(fiveBlocks?.inoculant)}。建议把主效应作为确证目标、交互作为探索性假设；所有消杀药剂、剂量与安全间隔由本地植保书面确认。</p>
        </div>
      </div>
      <p class="roadmap-footer-note">4 剂量梯度在胜出菌肥组合上另做 4 区组 × 4 剂量 = 16 小区；微生态分析包含 α 多样性、Bray–Curtis PCoA、PERMANOVA 与关键属 qPCR。</p>
    `;
  } else {
    const stage = plan.long_term;
    markup = `
      <span class="roadmap-label">长期 · 连作障碍持续试验与种质创新</span>
      <p class="roadmap-question">把连作障碍变成可测的年限问题，把本地种质变成持续产出的品种管线。</p>
      <div class="roadmap-chips">
        <span class="chip"><b>时间尺度</b>连续 3–5 个生产季</span>
        <span class="chip"><b>种质骨干</b>本地‘酒精黄’</span>
        <span class="chip"><b>引种来源</b>河南 / 山东资源库</span>
      </div>
      <div class="roadmap-grid">
        <div class="roadmap-card roadmap-card-wide">
          <h4>连作障碍持续试验</h4>
          <p>${esc(stage.continuous_trials)}</p>
          <ul class="roadmap-list" style="margin-top:8px">
            <li>连续追踪产量稳定性、商品率、病害回弹与土壤微生态恢复轨迹，测算可复种年限与风险预警阈值。</li>
            <li>建立经济阈值：新增处理成本 vs 减少休耕/增产收益，计算每 100 亩有效种植面积与净收益变化。</li>
          </ul>
        </div>
        <div class="roadmap-card">
          <h4>种质资源与杂交选育</h4>
          <p>${esc(stage.germplasm)}</p>
        </div>
        <div class="roadmap-card">
          <h4>三步选育路线</h4>
          <ul class="roadmap-list is-gates">
            <li><b>01 种质圃：</b>引种检疫、来源协议、无性系标签与 SSR/SNP 遗传多样性评估。</li>
            <li><b>02 杂交组合：</b>互补亲本配制、配合力测定与后代分离，筛选耐连作、抗病、商品薯率高与加工适配株系。</li>
            <li><b>03 多环境品比：</b>基地 × 年份随机区组品比，至少 3 重复，优异材料进入区域试验/登记流程。</li>
          </ul>
        </div>
      </div>
      <p class="roadmap-footer-note">长期目标不是宣称“永久不再休耕”，而是测出可复种年限、产量稳定性与需要补充处理的触发指标，并形成论文、专利/标准与推广规程。</p>
    `;
  }

  panel.innerHTML = markup;
}

/* --------------------------------------------------------------------------
   8. Land turnover scenario calculator
   -------------------------------------------------------------------------- */
function initLandCalculator() {
  const baseInput = $('#land-base');
  const fallowInput = $('#target-fallow');
  if (!baseInput || !fallowInput) return;
  const calculator = state.data.context.field_calculator ?? {};
  const traditionalFallow = Number(calculator.fallow_traditional_years ?? 6.5);
  const yieldPerMu = Number(calculator.baseline_yield_kg_per_mu ?? 4000);
  const initialTarget = Number(calculator.fallow_target_years ?? 1.5);
  if (Number.isFinite(initialTarget)) fallowInput.value = String(clamp(initialTarget, Number(fallowInput.min), Number(fallowInput.max)));

  function setText(id, text) {
    const node = document.getElementById(id);
    if (node) node.textContent = text;
  }

  function update() {
    const baseArea = Number(baseInput.value);
    const targetFallow = Number(fallowInput.value);
    const traditionalActive = baseArea / (1 + traditionalFallow);
    const targetActive = baseArea / (1 + targetFallow);
    const traditionalFraction = 1 / (1 + traditionalFallow);
    const targetFraction = 1 / (1 + targetFallow);
    const extraArea = targetActive - traditionalActive;
    const extraOutputTonnes = (extraArea * yieldPerMu) / 1000;
    const fallowLabel = targetFallow.toFixed(1);

    setText('land-base-value', `${fmtInteger(baseArea)} 亩`);
    setText('target-fallow-value', `${fallowLabel} 年`);
    setText('fallow-label', fallowLabel);
    setText('traditional-active', `${fmtInteger(traditionalActive)} 亩 / 年`);
    setText('traditional-fraction', `${(traditionalFraction * 100).toFixed(1)}%`);
    setText('target-active', `${fmtInteger(targetActive)} 亩 / 年`);
    setText('target-fraction', `${(targetFraction * 100).toFixed(1)}%`);
    setText('extra-area', `${fmtInteger(extraArea)} 亩`);
    setText('extra-output', `${fmtInteger(extraOutputTonnes)} 吨`);
    $$('.target-years').forEach((node) => { node.textContent = fallowLabel; });

    const traditionalPlanted = $('#traditional-planted');
    const traditionalFallowBar = traditionalPlanted?.parentElement?.querySelector('.stack-fallow');
    if (traditionalPlanted) traditionalPlanted.style.width = `${(traditionalFraction * 100).toFixed(2)}%`;
    if (traditionalFallowBar) traditionalFallowBar.style.width = `${((1 - traditionalFraction) * 100).toFixed(2)}%`;
    const targetPlanted = $('#target-planted');
    const targetFallowBar = targetPlanted?.parentElement?.querySelector('.stack-fallow-target');
    if (targetPlanted) targetPlanted.style.width = `${(targetFraction * 100).toFixed(2)}%`;
    if (targetFallowBar) targetFallowBar.style.width = `${((1 - targetFraction) * 100).toFixed(2)}%`;

    baseInput.setAttribute('aria-valuetext', `${fmtInteger(baseArea)} 亩`);
    fallowInput.setAttribute('aria-valuetext', `${fallowLabel} 年`);
  }

  baseInput.addEventListener('input', update);
  fallowInput.addEventListener('input', update);
  update();
}

/* --------------------------------------------------------------------------
   9. Reproducible randomized layout generator
   -------------------------------------------------------------------------- */
function mulberry32(seed) {
  let generatorState = seed >>> 0;
  return () => {
    generatorState += 0x6D2B79F5;
    let value = generatorState;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(values, random) {
  const copy = [...values];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

function randomizeRCBD(treatments, blocks, seed) {
  const random = mulberry32(seed);
  const layout = [];
  for (let block = 1; block <= blocks; block += 1) {
    const order = shuffle(treatments, random);
    order.forEach((treatment, position) => {
      const blockLabel = `B${String(block).padStart(2, '0')}`;
      layout.push({ block: blockLabel, position: position + 1, plotId: `${blockLabel}-${position + 1}`, treatment });
    });
  }
  return layout;
}

function randomizeFactorial(cells, blocks, seed) {
  const random = mulberry32(seed);
  const layout = [];
  for (let block = 1; block <= blocks; block += 1) {
    const order = shuffle(cells, random);
    order.forEach((cell, position) => {
      const blockLabel = `B${String(block).padStart(2, '0')}`;
      layout.push({
        block: blockLabel,
        position: position + 1,
        plotId: `${blockLabel}-${position + 1}`,
        disinfection: cell.disinfection,
        inoculant: cell.inoculant,
        cell: `${cell.disinfection}×${cell.inoculant}`,
      });
    });
  }
  return layout;
}

function normalizeSeed(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(4294967295, Math.floor(parsed));
}

function buildLayoutForDesign(design, seed) {
  const definition = state.data.layouts[design];
  if (Number(seed) === Number(definition.seed)) {
    return {
      seed: Number(definition.seed),
      design: definition.design,
      labels: definition.labels,
      layout: definition.layout.map((row) => ({ ...row })),
    };
  }
  if (design === 'year1') {
    return {
      seed,
      design: definition.design,
      labels: definition.labels,
      layout: randomizeRCBD(['V', 'U', 'S'], 4, seed),
    };
  }
  const cells = [
    { disinfection: 'D0', inoculant: 'M0' },
    { disinfection: 'D0', inoculant: 'M1' },
    { disinfection: 'D0', inoculant: 'M2' },
    { disinfection: 'D1', inoculant: 'M0' },
    { disinfection: 'D1', inoculant: 'M1' },
    { disinfection: 'D1', inoculant: 'M2' },
  ];
  return {
    seed,
    design: definition.design,
    labels: definition.labels,
    layout: randomizeFactorial(cells, 4, seed),
  };
}

const FACTORIAL_SHORT_LABELS = {
  'D0|M0': '双不处理',
  'D0|M1': '单用复合木霉',
  'D0|M2': '单用芽孢 + 木霉',
  'D1|M0': '只消杀不补菌',
  'D1|M1': '消杀 + 复合木霉',
  'D1|M2': '消杀 + 芽孢木霉',
};

function syncLayoutButtons() {
  $$('[data-layout-design]').forEach((button) => {
    const active = button.dataset.layoutDesign === state.layoutDesign;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function renderLayout() {
  const grid = $('#layout-grid');
  const meta = $('#layout-meta');
  const legend = $('#layout-legend');
  if (!grid || !meta || !legend) return;
  const current = buildLayoutForDesign(state.layoutDesign, state.layoutSeed);
  state.currentLayout = current;
  const labels = current.labels;
  const groups = new Map();
  current.layout.forEach((row) => {
    if (!groups.has(row.block)) groups.set(row.block, []);
    groups.get(row.block).push(row);
  });
  const blocks = Array.from(groups.keys());
  const plotsPerBlock = current.layout.length / blocks.length;
  const expectedCodes = state.layoutDesign === 'year1'
    ? ['S', 'U', 'V']
    : ['D0×M0', 'D0×M1', 'D0×M2', 'D1×M0', 'D1×M1', 'D1×M2'].sort();

  const balanced = blocks.every((block) => {
    const codes = groups.get(block).map((row) => (state.layoutDesign === 'year1' ? row.treatment : row.cell)).sort();
    return codes.length === expectedCodes.length && codes.every((code, index) => code === expectedCodes[index]);
  });

  const blocksMarkup = blocks.map((block) => {
    const rows = [...groups.get(block)].sort((first, second) => first.position - second.position);
    const tiles = rows.map((row) => {
      let code;
      let color;
      let label;
      if (state.layoutDesign === 'year1') {
        code = row.treatment;
        color = LAYOUT_COLORS[code] ?? COLORS.sage;
        label = labels[code] ?? code;
      } else {
        code = row.cell;
        color = FACTORIAL_COLORS[`${row.disinfection}|${row.inoculant}`] ?? COLORS.sage;
        label = `${labels[row.disinfection] ?? row.disinfection} · ${labels[row.inoculant] ?? row.inoculant}`;
      }
      return `
        <div class="plot-tile" style="--tile-color:${color}" title="${esc(`${row.plotId} · ${code} · ${label}`)}">
          <span class="plot-id">${esc(row.plotId)}</span>
          <span class="plot-code">${esc(code)}</span>
          <span class="plot-label">${esc(label)}</span>
        </div>
      `;
    }).join('');
    return `
      <div class="layout-block">
        <div class="layout-block-title">${esc(block)}</div>
        <div class="layout-plots${rows.length === 6 ? ' plots-6' : ''}">${tiles}</div>
      </div>
    `;
  }).join('');
  grid.innerHTML = blocksMarkup;

  meta.innerHTML = `
    <span class="meta-item"><b>设计</b>${esc(current.design)}</span>
    <span class="meta-item"><b>随机种子</b>${esc(current.seed)}</span>
    <span class="meta-item"><b>小区数</b>${current.layout.length} 个（每区组 ${plotsPerBlock} 个）</span>
    <span class="meta-item"><b>平衡检查</b>${balanced ? '通过 · 每区组处理齐全' : '异常'}</span>
  `;

  let legendItems;
  if (state.layoutDesign === 'year1') {
    legendItems = ['V', 'U', 'S'].map((code) => `
      <span class="legend-item"><i class="legend-dot" style="--tile-color:${LAYOUT_COLORS[code]}"></i><b>${code}</b> · ${esc(labels[code] ?? code)}</span>
    `).join('');
  } else {
    legendItems = ['D0|M0', 'D0|M1', 'D0|M2', 'D1|M0', 'D1|M1', 'D1|M2'].map((key) => {
      const [disinfection, inoculant] = key.split('|');
      return `<span class="legend-item"><i class="legend-dot" style="--tile-color:${FACTORIAL_COLORS[key]}"></i><b>${disinfection}×${inoculant}</b> · ${FACTORIAL_SHORT_LABELS[key]}</span>`;
    }).join('');
  }
  legend.innerHTML = legendItems;
}

function csvEscape(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function exportCurrentLayoutCsv() {
  const current = state.currentLayout ?? buildLayoutForDesign(state.layoutDesign, state.layoutSeed);
  let header;
  let rows;
  if (state.layoutDesign === 'year1') {
    header = ['block', 'position', 'plot_id', 'treatment', 'treatment_label'];
    rows = current.layout.map((row) => [row.block, row.position, row.plotId, row.treatment, current.labels[row.treatment] ?? row.treatment]);
  } else {
    header = ['block', 'position', 'plot_id', 'disinfection', 'inoculant', 'cell', 'disinfection_label', 'inoculant_label'];
    rows = current.layout.map((row) => [
      row.block,
      row.position,
      row.plotId,
      row.disinfection,
      row.inoculant,
      row.cell,
      current.labels[row.disinfection] ?? row.disinfection,
      current.labels[row.inoculant] ?? row.inoculant,
    ]);
  }
  const csv = `\uFEFF${[header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n')}\r\n`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `xiangyang-yam-layout-${state.layoutDesign}-seed-${current.seed}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function initLayoutTool() {
  const seedInput = $('#layout-seed');
  if (!seedInput || !$('#layout-grid')) return;
  state.layoutDesign = 'year1';
  state.layoutSeed = normalizeSeed(state.data.layouts.year1.seed, 20261216);
  seedInput.max = '4294967295';
  seedInput.value = String(state.layoutSeed);

  $$('[data-layout-design]').forEach((button) => {
    button.addEventListener('click', () => {
      const design = button.dataset.layoutDesign === 'year2' ? 'year2' : 'year1';
      state.layoutDesign = design;
      state.layoutSeed = normalizeSeed(state.data.layouts[design].seed, design === 'year1' ? 20261216 : 20261217);
      seedInput.value = String(state.layoutSeed);
      syncLayoutButtons();
      guardRender('layout-grid', '随机区组布局', renderLayout);
    });
  });

  seedInput.addEventListener('change', () => {
    const normalized = normalizeSeed(seedInput.value, state.layoutSeed);
    state.layoutSeed = normalized;
    seedInput.value = String(normalized);
    guardRender('layout-grid', '随机区组布局', renderLayout);
  });

  $('#reroll-layout')?.addEventListener('click', () => {
    let randomValue;
    if (window.crypto?.getRandomValues) {
      const buffer = new Uint32Array(1);
      window.crypto.getRandomValues(buffer);
      randomValue = buffer[0];
    } else {
      randomValue = Math.floor(Math.random() * 4294967295);
    }
    const nextSeed = (randomValue % 89999999) + 10000001;
    state.layoutSeed = nextSeed;
    seedInput.value = String(nextSeed);
    guardRender('layout-grid', '随机区组布局', renderLayout);
  });

  $('#download-layout')?.addEventListener('click', exportCurrentLayoutCsv);
  syncLayoutButtons();
  renderLayout();
}

/* --------------------------------------------------------------------------
   10. Power planner
   -------------------------------------------------------------------------- */
function renderPower() {
  const container = $('#power-chart');
  if (!container) return;
  const meta = POWER_META[state.powerDesign] ?? POWER_META.year1;
  const rows = state.data.power[meta.source]
    .filter((row) => Math.abs(row.cv - state.powerCv) < 1e-9 && Math.abs(row.lift - state.powerLift) < 1e-9)
    .sort((first, second) => first.blocks - second.blocks);
  if (!rows.length) throw new Error('未找到对应的功效模拟情景');
  const values = rows.map((row) => ({ blocks: row.blocks, plots: row.plots, power: Number(row[meta.metric]), row }));
  const blockMap = new Map(values.map((value) => [value.blocks, value]));
  const plotsPerBlock = rows[0].plots / rows[0].blocks;
  const needed = values.find((value) => value.power >= 0.8) ?? null;
  const minBlock = values[0].blocks;
  const maxBlock = values[values.length - 1].blocks;

  const width = 560;
  const height = 342;
  const margin = { left: 48, right: 22, top: 38, bottom: 50 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const x = (block) => margin.left + (maxBlock === minBlock ? innerWidth / 2 : ((block - minBlock) / (maxBlock - minBlock)) * innerWidth);
  const y = (power) => margin.top + innerHeight * (1 - clamp(power, 0, 1));
  const baseline = margin.top + innerHeight;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'viz-svg',
    role: 'group',
    'aria-label': `${meta.label}功效曲线：${values.map((value) => `${value.blocks} 区组 ${fmtPct(value.power)}`).join('，')}`,
  });
  const defs = addSvg(svg, 'defs');
  const gradient = addSvg(defs, 'linearGradient', { id: 'powerAreaGradient', x1: 0, y1: 0, x2: 0, y2: 1 });
  addSvg(gradient, 'stop', { offset: '0%', 'stop-color': meta.color, 'stop-opacity': 0.25 });
  addSvg(gradient, 'stop', { offset: '100%', 'stop-color': meta.color, 'stop-opacity': 0.02 });
  addSvg(svg, 'text', { x: 2, y: 13, class: 'axis-title' }, `${meta.label} · 检验功效（%）`);

  [0, 0.2, 0.4, 0.6, 0.8, 1].forEach((tick) => {
    const yPosition = y(tick);
    addSvg(svg, 'line', { x1: margin.left, x2: margin.left + innerWidth, y1: yPosition, y2: yPosition, class: tick === 0 ? 'axis-line' : 'grid-line' });
    addSvg(svg, 'text', { x: margin.left - 7, y: yPosition + 3.5, 'text-anchor': 'end', class: 'tick-text' }, `${Math.round(tick * 100)}%`);
  });

  const yTarget = y(0.8);
  addSvg(svg, 'line', { x1: margin.left, x2: margin.left + innerWidth, y1: yTarget, y2: yTarget, stroke: COLORS.ochre2, 'stroke-width': 1.4, 'stroke-dasharray': '6 5', opacity: 0.9 });
  addSvg(svg, 'text', { x: margin.left + innerWidth - 2, y: yTarget - 6, 'text-anchor': 'end', style: 'font-size:10px;font-weight:800;fill:#a36c1f' }, '80% 目标功效');

  for (let block = minBlock; block <= maxBlock; block += 1) {
    const xPosition = x(block);
    addSvg(svg, 'line', { x1: xPosition, x2: xPosition, y1: baseline, y2: baseline + 4, class: 'axis-line' });
    addSvg(svg, 'text', { x: xPosition, y: baseline + 18, 'text-anchor': 'middle', class: 'tick-text' }, block);
  }
  addSvg(svg, 'text', { x: margin.left + innerWidth / 2, y: height - 8, 'text-anchor': 'middle', class: 'axis-title' }, `区组数（每区组 ${plotsPerBlock} 个小区）`);

  const points = values.map((value) => ({ ...value, x: x(value.blocks), y: y(value.power) }));
  const lineString = points.map((point) => `${point.x},${point.y}`).join(' ');
  const areaPath = `M ${points[0].x} ${baseline} L ${points.map((point) => `${point.x} ${point.y}`).join(' L ')} L ${points[points.length - 1].x} ${baseline} Z`;
  addSvg(svg, 'path', { d: areaPath, fill: 'url(#powerAreaGradient)' });
  addSvg(svg, 'polyline', { points: lineString, fill: 'none', stroke: meta.color, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });

  points.forEach((point) => {
    const reached = point.power >= 0.8;
    const isNeeded = needed && point.blocks === needed.blocks;
    if (isNeeded) addSvg(svg, 'circle', { cx: point.x, cy: point.y, r: 10.5, fill: 'none', stroke: meta.color, 'stroke-width': 1.6, opacity: 0.28 });
    const node = addSvg(svg, 'circle', {
      cx: point.x,
      cy: point.y,
      r: isNeeded ? 6.3 : 4.8,
      fill: reached ? meta.color : COLORS.card,
      class: 'point',
      role: 'img',
      style: reached ? `stroke:${COLORS.card};stroke-width:2.2` : `stroke:${meta.color};stroke-width:2.2`,
    });
    const labelY = point.y - 10 < margin.top + 3 ? point.y + 16 : point.y - 10;
    addSvg(svg, 'text', {
      x: point.x,
      y: labelY,
      'text-anchor': 'middle',
      class: 'tick-text',
      style: `font-size:9.5px;font-weight:${reached ? 800 : 600};fill:${reached ? meta.color : COLORS.muted}`,
    }, `${Math.round(point.power * 100)}%`);

    const rowsForTip = [
      ['检验目标', meta.metricLabel],
      ['检验功效', fmtPct(point.power)],
      ['小区总数', `${point.plots} 个（每区组 ${plotsPerBlock} 个）`],
    ];
    if (meta.source === 'year2') {
      rowsForTip.push(['消杀主效应', fmtPct(point.row.disinfection)]);
      rowsForTip.push(['菌肥主效应', fmtPct(point.row.inoculant)]);
      rowsForTip.push(['D×M 交互', fmtPct(point.row.interaction)]);
    }
    rowsForTip.push(['模拟假设', `CV ${Math.round(point.row.cv * 100)}% · 最大提升 ${Math.round(point.row.lift * 100)}%`]);
    rowsForTip.push(['模拟设置', `${point.row.sims} 次 · α=${point.row.alpha} · 种子 ${point.row.seed}`]);
    attachTooltip(node, tipHTML(`${meta.label} · ${point.blocks} 区组`, rowsForTip, 'Monte Carlo 规划结果，不是田间观测值。'), `${meta.label} ${point.blocks} 区组功效 ${fmtPct(point.power)}`);
  });

  container.replaceChildren(svg);

  const neededNode = $('#power-needed');
  if (neededNode) neededNode.textContent = needed ? `${needed.blocks} 个区组` : '> 8 个区组';
  const neededNote = $('#power-needed-note');
  if (neededNote) {
    neededNote.textContent = needed
      ? `${needed.plots} 个小区 · 每区组 ${plotsPerBlock} 个小区`
      : `8 区组仅 ${fmtPct(blockMap.get(8)?.power)} · 目标 80%`;
  }

  [4, 5, 6].forEach((block) => {
    const node = document.getElementById(`power-b${block}`);
    if (!node) return;
    const value = blockMap.get(block)?.power;
    node.textContent = fmtPct(value);
    node.classList.toggle('stat-good', isNumber(value) && value >= 0.8);
    node.classList.toggle('stat-low', !isNumber(value) || value < 0.8);
  });

  const interpretation = $('#power-interpretation');
  if (interpretation) {
    const cvTxt = `${Math.round(state.powerCv * 100)}%`;
    const liftTxt = `${Math.round(state.powerLift * 100)}`;
    const b4 = blockMap.get(4)?.power;
    const b8 = blockMap.get(8)?.power;
    let text;
    if (state.powerDesign === 'year2I' && !needed) {
      text = `在 CV=${cvTxt}、最大提升 ${liftTxt}% 下，交互作用到 8 区组仍只有 ${fmtPct(b8)}，低于 80%。建议把交互作为探索性假设；若协同是核心科学问题，应改用 2×2 聚焦设计、增加区组或跨年重复，而不是过度解读 24 小区中的“协同显著”。`;
    } else if (needed) {
      text = `达到 80% 功效约需 <b>${needed.blocks} 个区组</b>（${needed.plots} 个小区）。4 区组时功效约 ${fmtPct(b4)}，${isNumber(b4) && b4 >= 0.8 ? '可作为确证性检验起点' : '更适合方向筛选与估计本地方差'}。当前假设为 CV=${cvTxt}、最大提升 ${liftTxt}%；首季结束后请用实测 CV 重算。`;
    } else {
      text = `在 CV=${cvTxt}、最大提升 ${liftTxt}% 下，8 区组功效仅 ${fmtPct(b8)}，仍低于 80%。建议增加区组、改用更聚焦的设计，或把该效应明确降级为探索性目标。`;
    }
    interpretation.innerHTML = text;
  }

  const modelNote = $('#power-model-note');
  if (modelNote) {
    modelNote.textContent = `${state.data.power.defaultScenario.note} 当前选择：${meta.label}，CV=${Math.round(state.powerCv * 100)}%，最大处理提升=${Math.round(state.powerLift * 100)}%；每情景 ${rows[0].sims} 次 Monte Carlo（α=${rows[0].alpha}，固定种子）。`;
  }
}

function initPower() {
  const designSelect = $('#power-design');
  const cvSelect = $('#power-cv');
  const liftSelect = $('#power-lift');
  if (!designSelect || !cvSelect || !liftSelect) return;
  state.powerDesign = designSelect.value || 'year1';
  state.powerCv = Number(cvSelect.value || 0.15);
  state.powerLift = Number(liftSelect.value || 0.30);
  const update = () => {
    state.powerDesign = designSelect.value;
    state.powerCv = Number(cvSelect.value);
    state.powerLift = Number(liftSelect.value);
    guardRender('power-chart', '功效规划', renderPower);
  };
  [designSelect, cvSelect, liftSelect].forEach((select) => select.addEventListener('change', update));
  renderPower();
}

/* --------------------------------------------------------------------------
   11. Shell: mobile nav, reveal, scrollspy, active section
   -------------------------------------------------------------------------- */
function initShell() {
  const toggle = $('.nav-toggle');
  const nav = $('#site-nav');
  const setMenuOpen = (open) => {
    if (!toggle || !nav) return;
    toggle.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
  };
  toggle?.addEventListener('click', () => setMenuOpen(!nav.classList.contains('is-open')));
  nav?.addEventListener('click', (event) => {
    if (event.target.closest('a')) setMenuOpen(false);
  });
  document.addEventListener('click', (event) => {
    if (!nav || !nav.classList.contains('is-open')) return;
    if (!nav.contains(event.target) && !toggle?.contains(event.target)) setMenuOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      setMenuOpen(false);
      hideTooltip();
    }
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 940) setMenuOpen(false);
  });

  const revealNodes = $$('.reveal');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    revealNodes.forEach((node) => observer.observe(node));
  } else {
    revealNodes.forEach((node) => node.classList.add('is-visible'));
  }

  const navLinks = $$('#site-nav a[href^="#"]');
  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute('href')))
    .filter(Boolean);
  const toTop = $('.to-top');
  let ticking = false;

  const updateOnScroll = () => {
    ticking = false;
    const scrollY = window.scrollY;
    if (toTop) toTop.classList.toggle('is-visible', scrollY > 560);
    let currentId = null;
    sections.forEach((section) => {
      if (section.getBoundingClientRect().top <= 150) currentId = section.id;
    });
    navLinks.forEach((link) => {
      const active = currentId !== null && link.getAttribute('href') === `#${currentId}`;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };
  const requestScrollUpdate = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(updateOnScroll);
  };
  window.addEventListener('scroll', requestScrollUpdate, { passive: true });
  window.addEventListener('resize', requestScrollUpdate);
  window.addEventListener('scroll', hideTooltip, { passive: true });
  updateOnScroll();
}

/* --------------------------------------------------------------------------
   App startup
   -------------------------------------------------------------------------- */
function renderAll() {
  guardRender('gradient-small-multiples', '连作梯度六联图', renderGradientSmallMultiples);
  guardRender('pressure-chart', '连作压力指数', renderPressureChart);
  guardRender('pressure-sensitivity', '留一敏感性分析', renderPressureSensitivity);
  initHeatmapControls();
  guardRender('taxa-heatmap', '真菌属热图', renderHeatmap);
  guardRender('yield-chart', '商品薯产量图', renderYieldChart);
  guardRender('nutrient-matrix', '养分矩阵', renderNutrientMatrix);
  guardRender('fertility-scatter', '相关散点图', renderFertilityScatter);
  guardRender('roadmap-panel', '试验路线图', initRoadmap);
  guardRender('land-results', '土地周转演算', initLandCalculator);
  guardRender('layout-grid', '随机区组布局', initLayoutTool);
  guardRender('power-chart', '功效规划', initPower);
}

async function loadValidationReport() {
  try {
    const response = await fetch('assets/data/validation_report.json', { cache: 'no-store' });
    if (response.ok) state.validation = await response.json();
  } catch (error) {
    console.warn('Validation report was not available:', error);
  }
}

async function boot() {
  tooltipNode = $('#viz-tooltip');
  initShell();
  try {
    const response = await fetch('assets/data/analysis.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.data = await response.json();
  } catch (error) {
    renderLoadError(error);
    return;
  }
  applyQualityStatus();
  renderAll();
  loadValidationReport().then(() => applyQualityStatus());
}

boot();

function renderPressureSensitivity() {
  const container = $('#pressure-sensitivity');
  if (!container) return;
  const { scores, leaveOneOut } = state.data.cropping.pressure;
  const fullMap = new Map(scores.map((score) => [score.treatment, Number(score.value)]));
  const treatments = scores.map((score) => score.treatment);
  const wrap = make('div', 'sensitivity-wrap');
  wrap.innerHTML = `
    <div class="sens-legend">
      <span><i></i>去掉该指标后的指数</span>
      <span><i class="is-full"></i>完整指数参照</span>
    </div>
    <div class="sensitivity-grid"></div>
  `;
  const grid = $('.sensitivity-grid', wrap);

  leaveOneOut.forEach((entry) => {
    const item = make('div', 'sensitivity-item');
    const looMap = new Map(entry.scores.map((score) => [score.treatment, Number(score.value)]));
    const reverse = (looMap.get('C3') ?? 0) > (looMap.get('C2') ?? 0);
    const badgeText = reverse ? 'C3 反超 C2' : 'C2 仍最高';

    const head = make('div', 'sensitivity-head');
    head.appendChild(make('span', 'sensitivity-title', `去掉：${entry.excludedLabel}`));
    head.appendChild(make('span', `sensitivity-rank${reverse ? ' is-reverse' : ''}`, badgeText));
    item.appendChild(head);

    const width = 232;
    const height = 108;
    const margin = { left: 22, right: 34, top: 8, bottom: 18 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const x = (index) => margin.left + (treatments.length === 1 ? innerWidth / 2 : (innerWidth * index) / (treatments.length - 1));
    const y = (value) => margin.top + innerHeight * (1 - clamp(value, 0, 100) / 100);

    const svg = svgEl('svg', {
      viewBox: `0 0 ${width} ${height}`,
      class: 'sens-svg',
      role: 'group',
      'aria-label': `去掉 ${entry.excludedLabel}：${treatments.map((code) => `${code} ${fmt(looMap.get(code), 1)}`).join('，')}`,
    });
    [0, 50, 100].forEach((tick) => {
      addSvg(svg, 'line', { x1: margin.left, x2: width - margin.right, y1: y(tick), y2: y(tick), stroke: 'rgba(24,39,31,0.09)', 'stroke-width': 1 });
    });
    const fullPoints = treatments.map((code, index) => `${x(index)},${y(fullMap.get(code) ?? 0)}`).join(' ');
    const looPoints = treatments.map((code, index) => `${x(index)},${y(looMap.get(code) ?? 0)}`).join(' ');
    addSvg(svg, 'polyline', { points: fullPoints, class: 'full-path' });
    addSvg(svg, 'polyline', { points: looPoints, class: 'loo-path' });

    const maxCode = treatments.reduce((best, code) => ((looMap.get(code) ?? -1) > (looMap.get(best) ?? -1) ? code : best), treatments[0]);
    treatments.forEach((code, index) => {
      const value = looMap.get(code) ?? 0;
      addSvg(svg, 'text', { x: x(index), y: height - 4, 'text-anchor': 'middle', class: 'tick-text', style: 'font-size:8.5px' }, code);
      const point = addSvg(svg, 'circle', {
        cx: x(index),
        cy: y(value),
        r: code === maxCode ? 4.2 : 2.8,
        fill: code === maxCode ? COLORS.clay : COLORS.card,
        stroke: COLORS.clay,
        'stroke-width': 1.7,
        class: 'point',
        role: 'img',
      });
      const fullValue = fullMap.get(code) ?? 0;
      const tooltip = tipHTML(`去掉：${entry.excludedLabel}`, [
        ['处理', code],
        ['留一指数', fmt(value, 1)],
        ['完整指数', fmt(fullValue, 1)],
        ['变化', fmtSigned(value - fullValue, 1, '')],
      ], '敏感性分析：观察排序是否依赖单一指标。');
      attachTooltip(point, tooltip, `去掉 ${entry.excludedLabel}，${code} 指数 ${fmt(value, 1)}`);
    });
    const lastCode = treatments[treatments.length - 1];
    addSvg(svg, 'text', {
      x: width - margin.right + 7,
      y: clamp(y(looMap.get(lastCode) ?? 0) + 3, margin.top + 7, height - margin.bottom),
      class: 'tick-text',
      style: 'font-size:9px;font-weight:800;fill:#8a371f',
    }, fmt(looMap.get(lastCode), 1));
    item.appendChild(svg);
    grid.appendChild(item);
  });

  container.replaceChildren(wrap);
}

/* --------------------------------------------------------------------------
   3. Fungal taxa heatmap
   -------------------------------------------------------------------------- */
function initHeatmapControls() {
  const buttons = $$('[data-heat-mode]');
  buttons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.heatMode === state.heatMode));
    button.addEventListener('click', () => {
      state.heatMode = button.dataset.heatMode === 'normalized' ? 'normalized' : 'raw';
      buttons.forEach((candidate) => {
        const active = candidate.dataset.heatMode === state.heatMode;
        candidate.classList.toggle('is-active', active);
        candidate.setAttribute('aria-pressed', String(active));
      });
      guardRender('taxa-heatmap', '真菌属热图', renderHeatmap);
    });
  });
}

function renderHeatmap() {
  const container = $('#taxa-heatmap');
  if (!container) return;
  const taxa = state.data.cropping.taxa;
  const treatments = state.data.cropping.treatments;
  const maxPct = Math.max(...taxa.flatMap((taxon) => taxon.treatments.map((entry) => Number(entry.mean) * 100)));
  const cellRecords = new Map();
  const headerCells = treatments.map((treatment) => `<th scope="col">${esc(treatment.treatment)} · ${esc(treatment.crop_years)} 年</th>`).join('');

  const rows = taxa.map((taxon, rowIndex) => {
    const guild = GUILDS[taxon.guild] ?? GUILDS.context;
    const treatmentMap = new Map(taxon.treatments.map((entry) => [entry.treatment, entry]));
    const cells = treatments.map((treatment, columnIndex) => {
      const entry = treatmentMap.get(treatment.treatment);
      if (!entry) return '<td class="heatmap-cell">—</td>';
      const meanPct = Number(entry.mean) * 100;
      const sdPct = Number(entry.sd) * 100;
      const relativeToMax = clamp(Number(entry.relativeToMax), 0, 1);
      const rawStrength = clamp(meanPct / (maxPct || 1), 0, 1);
      const strength = state.heatMode === 'normalized'
        ? Math.pow(relativeToMax, 0.82)
        : Math.pow(rawStrength, 0.62);
      const blend = meanPct <= 0 ? 0.025 : 0.09 + strength * 0.85;
      const rgb = mixRgb(COLORS.card, guild.color, blend);
      const textColor = readableTextColor(rgb);
      const normalizedSub = state.heatMode === 'normalized' ? `<small>${Math.round(relativeToMax * 100)}% 峰值</small>` : '';
      cellRecords.set(`${rowIndex}-${columnIndex}`, { taxon: taxon.taxon, guild, treatment: treatment.treatment, meanPct, sdPct, relativeToMax });
      return `<td class="heatmap-cell" tabindex="0" data-cell-key="${rowIndex}-${columnIndex}" style="background-color:${rgbString(rgb)};color:${textColor}">${meanPct.toFixed(1)}%${normalizedSub}</td>`;
    }).join('');
    return `
      <tr>
        <th scope="row" class="heatmap-taxon">
          <span class="guild-dot" style="background:${guild.color}"></span><em>${esc(taxon.taxon)}</em>
          <small>${esc(guild.label)}</small>
        </th>
        ${cells}
      </tr>
    `;
  }).join('');

  const colgroup = `<colgroup><col class="taxon-col">${treatments.map(() => '<col>').join('')}</colgroup>`;
  container.innerHTML = `
    <table class="heatmap-table" aria-label="真菌属相对丰度热图">
      ${colgroup}
      <thead><tr><th scope="col">真菌属（${taxa.length} 个）· ${state.heatMode === 'normalized' ? '颜色：属内峰值归一' : '颜色：原始占比'}</th>${headerCells}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;

  $$('.heatmap-cell[data-cell-key]', container).forEach((cell) => {
    const record = cellRecords.get(cell.dataset.cellKey);
    if (!record) return;
    const tooltip = tipHTML(`${record.taxon} · ${record.treatment}`, [
      ['探索性分组', record.guild.label],
      ['平均相对丰度', `${fmt(record.meanPct, 1)}%`],
      ['论文表格离散度 (SD)', `${fmt(record.sdPct, 1)}%`],
      ['属内峰值占比', `${Math.round(record.relativeToMax * 100)}%`],
    ], '颜色按属内峰值或原始占比压缩显示；格内数字为原始平均相对丰度。');
    attachTooltip(cell, tooltip);
  });
}

/* --------------------------------------------------------------------------
   4. Trichoderma yield chart
   -------------------------------------------------------------------------- */
function renderYieldChart() {
  const container = $('#yield-chart');
  if (!container) return;
  const treatments = state.data.trichoderma.treatments;
  const width = 560;
  const height = 352;
  const margin = { left: 44, right: 18, top: 44, bottom: 64 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const maxObserved = Math.max(...treatments.map((treatment) => Number(treatment.yield_index)));
  const yMax = Math.max(140, Math.ceil((maxObserved * 1.12) / 10) * 10);
  const yTicks = Array.from({ length: Math.floor(yMax / 25) + 1 }, (_, index) => index * 25);
  const y = (value) => margin.top + innerHeight * (1 - Number(value) / yMax);
  const baseline = y(0);
  const band = innerWidth / treatments.length;
  const barWidth = Math.min(52, band * 0.52);

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'viz-svg',
    role: 'group',
    'aria-label': `商品薯产量指数：${treatments.map((treatment) => `${treatment.treatment} ${fmt(treatment.yield_index, 2)}`).join('，')}`,
  });
  addSvg(svg, 'text', { x: 2, y: 13, class: 'axis-title' }, '商品薯产量指数（CK = 100）');

  yTicks.forEach((tick) => {
    const yPosition = y(tick);
    addSvg(svg, 'line', { x1: margin.left, x2: width - margin.right, y1: yPosition, y2: yPosition, class: tick === 0 ? 'axis-line' : 'grid-line' });
    addSvg(svg, 'text', { x: margin.left - 7, y: yPosition + 3.5, 'text-anchor': 'end', class: 'tick-text' }, tick);
  });

  const y100 = y(100);
  addSvg(svg, 'line', { x1: margin.left, x2: width - margin.right, y1: y100, y2: y100, class: 'ref-line' });
  addSvg(svg, 'text', { x: margin.left + 4, y: y100 - 6, 'text-anchor': 'start', class: 'ref-label' }, 'CK = 100');

  treatments.forEach((treatment, index) => {
    const center = margin.left + band * (index + 0.5);
    const value = Number(treatment.yield_index);
    const top = y(value);
    const isT4 = treatment.treatment === 'T4';
    const fill = TREATMENT_COLORS[treatment.treatment] ?? COLORS.sage;
    const bar = addSvg(svg, 'rect', {
      x: center - barWidth / 2,
      y: top,
      width: barWidth,
      height: Math.max(1, baseline - top),
      rx: 6,
      fill,
      opacity: isT4 ? 1 : treatment.treatment === 'CK' ? 0.68 : 0.86,
      class: 'bar-rect',
      role: 'img',
    });
    addSvg(svg, 'text', { x: center, y: Math.max(margin.top + 10, top - 6), 'text-anchor': 'middle', class: 'bar-value' }, value.toFixed(2));
    addSvg(svg, 'text', { x: center, y: baseline + 18, 'text-anchor': 'middle', style: 'font-size:12px;font-weight:800;fill:#18271f' }, treatment.treatment);
    const shortLabel = treatment.treatment === 'CK'
      ? '不接种'
      : treatment.treatment === 'T4'
        ? '3 株复合'
        : treatment.strain_label.split(' ').slice(-1)[0];
    addSvg(svg, 'text', { x: center, y: baseline + 33, 'text-anchor': 'middle', class: 'tick-text' }, shortLabel);

    if (isT4) {
      const annotationY = Math.max(31, top - 34);
      addSvg(svg, 'line', { x1: center, x2: center, y1: annotationY + 10, y2: top - 2, class: 'annotation-line' });
      addSvg(svg, 'rect', { x: center - 52, y: annotationY - 11, width: 104, height: 21, rx: 10.5, fill: COLORS.clay });
      addSvg(svg, 'text', { x: center, y: annotationY + 3.5, 'text-anchor': 'middle', style: 'fill:#fffdf8;font-size:10px;font-weight:800' }, `显著 · ${fmtSigned(treatment.yield_gain_pct, 2)}`);
    }

    const tooltip = tipHTML(`${treatment.treatment} · ${treatment.strain_label}`, [
      ['完整菌株', treatment.strain_full],
      ['商品薯产量指数', fmt(value, 2)],
      ['相对 CK', treatment.treatment === 'CK' ? '参照' : fmtSigned(treatment.yield_gain_pct, 2)],
      ['统计显著性（论文）', treatment.yield_significant ? '显著' : '未达显著'],
      ['重复数', `n = ${treatment.n} 小区`],
    ], '柱高从 0 起算；采用论文正文报告的商品薯产量指数。');
    attachTooltip(bar, tooltip, `${treatment.treatment} 商品薯产量指数 ${fmt(value, 2)}，${treatment.yield_significant ? '显著' : '未达显著'}`);
  });

  container.replaceChildren(svg);
}
