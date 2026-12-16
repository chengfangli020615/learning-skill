#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCSV, writeJson, toNumber, round } from './lib/csv.mjs';
import { analyzeOneWayRCBD, analyzeFactorialRCBD, quantile } from './lib/stats.mjs';

const REQUIRED_FIELD_COLUMNS = [
  'plot_id', 'block', 'treatment', 'year', 'marketable_yield_kg_per_mu',
  'commodity_rate_pct', 'malformation_rate_pct', 'root_knot_index',
];
const EXPECTED_TEMPLATE_COLUMNS = {
  'field_observations.csv': [
    'plot_id', 'block', 'treatment', 'year', 'cultivar', 'cultivation_mode', 'disinfection',
    'inoculant', 'inoculant_dose', 'marketable_yield_kg_per_mu', 'total_yield_kg_per_mu',
    'commodity_rate_pct', 'malformation_rate_pct', 'root_knot_index', 'plant_height_cm',
    'harvest_labor_h', 'notes',
  ],
  'soil_lab.csv': [
    'sample_id', 'plot_id', 'block', 'treatment', 'date', 'compartment', 'ph', 'ec', 'om',
    'an', 'ap', 'ak', 'urease', 'sucrase', 'cat', 'alp', 'quality_flag',
  ],
  'microbiome_alpha.csv': [
    'sample_id', 'plot_id', 'block', 'treatment', 'date', 'compartment', 'marker',
    'shannon', 'chao1', 'observed_asv', 'quality_flag',
  ],
  'microbiome_taxa.csv': [
    'sample_id', 'plot_id', 'block', 'treatment', 'date', 'compartment', 'marker',
    'kingdom', 'phylum', 'genus', 'rel_abundance', 'quality_flag',
  ],
};
const OUTCOMES = [
  { key: 'marketable_yield_kg_per_mu', label: '商品薯产量', unit: 'kg/667 m²', required: true },
  { key: 'commodity_rate_pct', label: '商品率', unit: '%', required: true },
  { key: 'malformation_rate_pct', label: '畸形率', unit: '%', required: true },
  { key: 'root_knot_index', label: '根结线虫病情指数', unit: 'index', required: true },
  { key: 'total_yield_kg_per_mu', label: '总可收产量', unit: 'kg/667 m²', required: false },
  { key: 'plant_height_cm', label: '株高', unit: 'cm', required: false },
  { key: 'harvest_labor_h', label: '收获用工', unit: 'h/plot', required: false },
];

function csvHeader(filePath) {
  const text = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  return text.split(/\r?\n/, 1)[0].split(',').map((value) => value.trim());
}

function checkTemplateSchema(inputDir) {
  const files = [];
  const issues = [];
  for (const [fileName, expected] of Object.entries(EXPECTED_TEMPLATE_COLUMNS)) {
    const filePath = path.join(inputDir, fileName);
    if (!fs.existsSync(filePath)) {
      issues.push(`${fileName}: file missing`);
      continue;
    }
    const actual = csvHeader(filePath);
    const missing = expected.filter((column) => !actual.includes(column));
    const extra = actual.filter((column) => !expected.includes(column));
    files.push({ fileName, columns: actual.length, missing, extra });
    if (missing.length > 0) issues.push(`${fileName}: missing columns ${missing.join(', ')}`);
  }
  return { status: issues.length === 0 ? 'pass' : 'fail', mode: 'schema-only', files, issues };
}

function parseFieldRows(rawRows) {
  const issues = [];
  const parsed = [];
  const seenIds = new Set();
  rawRows.forEach((row, index) => {
    const line = index + 2;
    for (const column of REQUIRED_FIELD_COLUMNS) {
      if (row[column] === undefined) issues.push(`${fileNameForIssue}: line ${line}: missing required column ${column}`);
    }
    const plotId = (row.plot_id ?? '').trim();
    if (!plotId) issues.push(`line ${line}: empty plot_id`);
    if (seenIds.has(plotId)) issues.push(`line ${line}: duplicate plot_id ${plotId}`);
    seenIds.add(plotId);
    const record = {
      ...row,
      plot_id: plotId,
      block: (row.block ?? '').trim(),
      treatment: (row.treatment ?? '').trim(),
      year: toNumber(row.year),
    };
    for (const outcome of OUTCOMES) {
      record[outcome.key] = toNumber(row[outcome.key]);
      if (outcome.required && record[outcome.key] === null) issues.push(`line ${line}: missing or invalid ${outcome.key}`);
      if (record[outcome.key] !== null && record[outcome.key] < 0) issues.push(`line ${line}: negative ${outcome.key}`);
    }
    if (record.commodity_rate_pct !== null && record.commodity_rate_pct > 100) issues.push(`line ${line}: commodity_rate_pct > 100`);
    if (record.malformation_rate_pct !== null && record.malformation_rate_pct > 100) issues.push(`line ${line}: malformation_rate_pct > 100`);
    if (!record.block) issues.push(`line ${line}: empty block`);
    if (!record.treatment) issues.push(`line ${line}: empty treatment`);
    parsed.push(record);
  });
  return { parsed, issues };
}

const fileNameForIssue = 'field_observations.csv';

function iqrOutliers(rows, outcomeKey) {
  const flags = [];
  const treatments = [...new Set(rows.map((row) => row.treatment))];
  for (const treatment of treatments) {
    const subset = rows.filter((row) => row.treatment === treatment && row[outcomeKey] !== null);
    const values = subset.map((row) => row[outcomeKey]);
    if (values.length < 4) continue;
    const q1 = quantile(values, 0.25);
    const q3 = quantile(values, 0.75);
    const iqr = q3 - q1;
    const low = q1 - 1.5 * iqr;
    const high = q3 + 1.5 * iqr;
    for (const row of subset) {
      if (row[outcomeKey] < low || row[outcomeKey] > high) {
        flags.push({ plot_id: row.plot_id, treatment, outcome: outcomeKey, value: row[outcomeKey], low, high, action: 'flag-only' });
      }
    }
  }
  return flags;
}

function validateOptionalTables(soilRows, alphaRows, taxaRows) {
  const issues = [];
  const notes = [];
  soilRows.forEach((row, index) => {
    const ph = toNumber(row.ph);
    if (ph !== null && (ph < 0 || ph > 14)) issues.push(`soil_lab.csv line ${index + 2}: pH outside 0–14`);
  });
  taxaRows.forEach((row, index) => {
    const abundance = toNumber(row.rel_abundance);
    if (abundance !== null && (abundance < 0 || abundance > 1)) issues.push(`microbiome_taxa.csv line ${index + 2}: rel_abundance outside 0–1`);
  });
  if (soilRows.length > 0 || alphaRows.length > 0 || taxaRows.length > 0) {
    notes.push(`辅助表行数：soil_lab=${soilRows.length}, microbiome_alpha=${alphaRows.length}, microbiome_taxa=${taxaRows.length}；本脚本仅做范围校验，不替代专门微生物组管线。`);
  }
  return { issues, notes };
}

export function analyzeTrialRows(rawRows, { soilRows = [], alphaRows = [], taxaRows = [] } = {}) {
  const { parsed, issues } = parseFieldRows(rawRows);
  const parsedForBalance = parsed;
  const treatments = [...new Set(parsedForBalance.map((row) => row.treatment))];
  const blocks = [...new Set(parsedForBalance.map((row) => row.block))];
  const balance = [];
  for (const block of blocks) {
    for (const treatment of treatments) {
      const count = parsedForBalance.filter((row) => row.block === block && row.treatment === treatment).length;
      balance.push({ block, treatment, count });
      if (count !== 1) issues.push(`Unbalanced design: block ${block}, treatment ${treatment} has ${count} plots (expected 1)`);
    }
  }
  const optional = validateOptionalTables(soilRows, alphaRows, taxaRows);
  issues.push(...optional.issues);
  if (rawRows.length === 0) issues.push('field_observations.csv contains no data rows');

  const outliers = [];
  for (const outcome of OUTCOMES) {
    if (outcome.required && parsed.some((row) => row[outcome.key] === null)) continue;
    if (parsed.length > 0) outliers.push(...iqrOutliers(parsed, outcome.key));
  }

  const outcomes = {};
  if (issues.length === 0) {
    for (const outcome of OUTCOMES) {
      const records = parsed
        .filter((row) => row[outcome.key] !== null)
        .map((row) => ({ block: row.block, treatment: row.treatment, value: row[outcome.key] }));
      if (records.length === 0) continue;
      outcomes[outcome.key] = { ...outcome, ...analyzeOneWayRCBD(records) };
    }
  }

  let factorial = null;
  const hasFactorialColumns = parsed.length > 0 && parsed.every((row) => (row.disinfection ?? '').trim() !== '' && (row.inoculant ?? '').trim() !== '');
  if (issues.length === 0 && hasFactorialColumns) {
    const levelA = new Set(parsed.map((row) => row.disinfection.trim()));
    const levelB = new Set(parsed.map((row) => row.inoculant.trim()));
    const cellCounts = new Map();
    for (const row of parsed) {
      const key = `${row.disinfection.trim()}|${row.inoculant.trim()}`;
      cellCounts.set(key, (cellCounts.get(key) ?? 0) + 1);
    }
    const balancedFactorial = cellCounts.size === levelA.size * levelB.size && [...cellCounts.values()].every((count) => count === blocks.length);
    if (balancedFactorial && levelA.size >= 2 && levelB.size >= 2) {
      const records = parsed.map((row) => ({
        block: row.block,
        disinfection: row.disinfection.trim(),
        inoculant: row.inoculant.trim(),
        value: row.marketable_yield_kg_per_mu,
      }));
      factorial = { outcome: 'marketable_yield_kg_per_mu', ...analyzeFactorialRCBD(records) };
    }
  }

  const analysis = {
    meta: {
      workflow: 'yam-continuous-cropping',
      mode: 'local-trial',
      generated_by: 'skills/yam-continuous-cropping/scripts/analyze-trial.mjs',
      rows: rawRows.length,
    },
    design: { treatments, blocks, balance, plotsPerCell: 1, isBalanced: issues.every((issue) => !issue.startsWith('Unbalanced')) },
    outcomes,
    factorial,
    outliers,
  };
  const quality = {
    status: issues.length === 0 ? 'pass' : 'fail',
    checks: [
      { id: 'L1', name: '关键字段与数值范围', status: issues.length === 0 ? 'pass' : 'fail', detail: issues.length === 0 ? `${rawRows.length} 个小区全部通过必填、范围、唯一 ID 与 0–100% 检查。` : issues.join('; ') },
      { id: 'L2', name: 'RCBD 处理×区组平衡', status: balance.every((cell) => cell.count === 1) ? 'pass' : 'fail', detail: `${treatments.length} 处理 × ${blocks.length} 区组；每格 1 小区。` },
      { id: 'L3', name: '离群值处理', status: 'note', detail: `IQR 规则仅标记 ${outliers.length} 条记录，未自动删除；需结合田间记录复核。` },
      { id: 'L4', name: '辅助表', status: optional.issues.length === 0 ? 'pass' : 'fail', detail: optional.notes[0] ?? '未提供辅助表；仅分析 field_observations.csv。' },
    ],
    issues,
  };
  return { analysis, quality };
}

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--schema-only') args.schemaOnly = true;
    else if (token === '--input') args.input = argv[++index];
    else if (token === '--out') args.out = argv[++index];
  }
  return args;
}

function main() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(scriptDir, '../../..');
  const args = parseArgs(process.argv.slice(2));
  const inputDir = path.resolve(args.input ?? path.join(repoRoot, 'analysis', 'templates'));
  const outDir = path.resolve(args.out ?? path.join(repoRoot, 'analysis', 'outputs'));
  const schema = checkTemplateSchema(inputDir);
  if (args.schemaOnly) {
    const reportPath = path.join(outDir, 'trial_schema_report.json');
    writeJson(reportPath, schema);
    console.log(`Trial template schema check: ${schema.status} (${schema.files.length}/4 files)`);
    if (schema.issues.length > 0) console.log(schema.issues.join('\n'));
    process.exit(schema.status === 'pass' ? 0 : 1);
  }

  const fieldPath = path.join(inputDir, 'field_observations.csv');
  if (!fs.existsSync(fieldPath)) throw new Error(`Missing ${fieldPath}`);
  const fieldRows = readCSV(fieldPath);
  const optionalRead = (fileName) => (fs.existsSync(path.join(inputDir, fileName)) ? readCSV(path.join(inputDir, fileName)) : []);
  const { analysis, quality } = analyzeTrialRows(fieldRows, {
    soilRows: optionalRead('soil_lab.csv'),
    alphaRows: optionalRead('microbiome_alpha.csv'),
    taxaRows: optionalRead('microbiome_taxa.csv'),
  });
  writeJson(path.join(outDir, 'trial_analysis.json'), analysis);
  writeJson(path.join(outDir, 'trial_quality_report.json'), quality);
  console.log(`Local trial analysis: ${quality.status}; rows=${fieldRows.length}; outliers flagged=${analysis.outliers.length}`);
  for (const issue of quality.issues) console.log(`- ${issue}`);
  process.exit(quality.status === 'pass' ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}

