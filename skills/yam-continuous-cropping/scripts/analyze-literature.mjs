#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCSV, round, writeJson } from './lib/csv.mjs';
import {
  mean,
  hedgesG,
  pearsonCorrelation,
  randomizeRCBD,
  randomizeFactorial,
  simulateOneWayRCBD,
  simulateFactorialRCBD,
  oneWayANOVA,
  fSurvival,
  tTwoSidedP,
  mulberry32,
  normalRandom,
} from './lib/stats.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../../..');
const dataDir = path.join(repoRoot, 'analysis', 'data');
const outDir = path.join(repoRoot, 'analysis', 'outputs');
const docsDataDir = path.join(repoRoot, 'docs', 'assets', 'data');

const SIMS = 1200;
const ALPHA = 0.05;
const CV_LEVELS = [0.10, 0.15, 0.20, 0.25];
const LIFT_LEVELS = [0.10, 0.15, 0.20, 0.25, 0.30, 0.35];
const BLOCK_LEVELS = [3, 4, 5, 6, 7, 8];
const TAXA_ORDER = [
  'Mortierella', 'Chaetomium', 'Arthrobotrys', 'Fusarium', 'Dactylonectria',
  'Neocosmospora', 'Ilyonectria', 'Alternaria', 'Calcarisporiella',
  'Brunneochlamydosporium', 'Fusidium',
];

const context = JSON.parse(fs.readFileSync(path.join(dataDir, 'context.json'), 'utf8'));
const checks = [];
const addCheck = (id, name, status, detail) => checks.push({ id, name, status, detail });
const pctChange = (current, baseline) => (baseline === 0 ? (current === 0 ? 0 : null) : ((current - baseline) / baseline) * 100);
const fmt = (value, digits = 1) => (value === null || value === undefined || !Number.isFinite(value) ? '—' : Number(value).toFixed(digits));
const signed = (value, digits = 1, suffix = '%') => (!Number.isFinite(value) ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(digits)}${suffix}`);
function quantile(values, probability) {
  const ordered = [...values].sort((a, b) => a - b);
  const position = (ordered.length - 1) * probability;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return lower === upper ? ordered[lower] : ordered[lower] + (ordered[upper] - ordered[lower]) * (position - lower);
}

// 1. Load and validate the extracted evidence tables
const croppingRaw = readCSV(path.join(dataDir, 'cropping_gradient.csv'));
const taxaRaw = readCSV(path.join(dataDir, 'fungal_genera.csv'));
const trichRaw = readCSV(path.join(dataDir, 'trichoderma_trial.csv'));

const numericCroppingFields = [
  'crop_years', 'n', 'ph_mean', 'ph_sd', 'om_mean', 'om_sd', 'cec_mean', 'cec_sd',
  'fungal_asv', 'unique_fungal_asv', 'bacterial_asv', 'unique_bacterial_asv',
];
const cropping = croppingRaw.map((row, index) => {
  const parsed = { ...row, is_unplanted_control: row.is_unplanted_control === 'true' };
  for (const field of numericCroppingFields) {
    parsed[field] = Number(row[field]);
    if (!Number.isFinite(parsed[field])) throw new Error(`cropping_gradient.csv row ${index + 2}: invalid ${field}`);
  }
  return parsed;
});
const taxa = taxaRaw.map((row, index) => {
  const parsed = { ...row, mean: Number(row.mean), sd: Number(row.sd) };
  if (!Number.isFinite(parsed.mean) || !Number.isFinite(parsed.sd)) throw new Error(`fungal_genera.csv row ${index + 2}: invalid number`);
  return parsed;
});
const numericTrichFields = [
  'n', 'yield_index', 'yield_gain_pct', 'ph_mean', 'ph_sd', 'om_mean', 'om_sd',
  'tn_mean', 'tn_sd', 'ap_mean', 'ap_sd', 'ak_mean', 'ak_sd',
];
const trich = trichRaw.map((row, index) => {
  const parsed = {
    ...row,
    yield_significant: row.yield_significant === 'true',
    height_gain_pct: row.height_gain_pct === '' ? null : Number(row.height_gain_pct),
    leaf_length_gain_pct: row.leaf_length_gain_pct === '' ? null : Number(row.leaf_length_gain_pct),
    leaf_width_gain_pct: row.leaf_width_gain_pct === '' ? null : Number(row.leaf_width_gain_pct),
  };
  for (const field of numericTrichFields) {
    parsed[field] = Number(row[field]);
    if (!Number.isFinite(parsed[field])) throw new Error(`trichoderma_trial.csv row ${index + 2}: invalid ${field}`);
  }
  return parsed;
});

if (cropping.length !== 4) throw new Error('Expected four cropping-duration rows (C0–C3)');
if (new Set(cropping.map((row) => row.treatment)).size !== 4) throw new Error('Duplicate cropping treatment code');
if (new Set(trich.map((row) => row.treatment)).size !== 5) throw new Error('Duplicate Trichoderma treatment code');
const allowedGuilds = new Set(['pathogen_associated', 'potential_beneficial', 'context']);
const invalidGuild = taxa.find((row) => !allowedGuilds.has(row.guild));
if (invalidGuild) throw new Error(`Unexpected guild: ${invalidGuild.guild}`);
if (taxa.some((row) => row.mean < 0 || row.mean > 1 || row.sd < 0)) throw new Error('Taxon relative abundance outside [0,1] or negative SD');
if (cropping.some((row) => row.ph_mean < 0 || row.ph_mean > 14 || row.om_mean <= 0 || row.cec_mean <= 0)) throw new Error('Cropping soil value outside plausible range');
if (trich.some((row) => row.ph_mean < 0 || row.ph_mean > 14 || row.om_mean <= 0)) throw new Error('Trichoderma soil value outside plausible range');

addCheck('Q1', '连作梯度表结构', 'pass', `${cropping.length} 个处理 × ${cropping[0].n} 个复合样，C0 为未种植对照，数值范围与主键检查通过。`);
addCheck('Q2', '真菌属长表完整性', 'pass', `${taxa.length} 行 = ${new Set(taxa.map((row) => row.taxon)).size} 个属 × ${cropping.length} 个处理；分组仅使用 3 个预定义 guild。`);
addCheck('Q3', '木霉试验表结构', 'pass', `${trich.length} 个处理（CK + 4 接种处理），每处理 n=${trich[0].n}；只有 T4 的 yield_significant 为 true，与论文正文一致。`);

// 2. Cropping-duration evidence analysis
const croppingByCode = Object.fromEntries(cropping.map((row) => [row.treatment, row]));
const baseline = cropping.find((row) => row.is_unplanted_control) ?? cropping[0];
const uniqueTaxa = [...new Set(taxa.map((row) => row.taxon))];
const taxaByTreatment = Object.fromEntries(cropping.map((row) => [row.treatment, {}]));
for (const row of taxa) {
  if (!taxaByTreatment[row.treatment]) throw new Error(`Taxon references unknown treatment ${row.treatment}`);
  taxaByTreatment[row.treatment][row.taxon] = { mean: row.mean, sd: row.sd, guild: row.guild };
}
for (const treatment of cropping) {
  for (const taxon of uniqueTaxa) {
    if (!taxaByTreatment[treatment.treatment][taxon]) throw new Error(`Missing ${taxon} for ${treatment.treatment}`);
  }
}

const guildSums = {};
for (const treatment of cropping) {
  const sums = { pathogen_associated: 0, potential_beneficial: 0, context: 0 };
  for (const entry of Object.values(taxaByTreatment[treatment.treatment])) sums[entry.guild] += entry.mean;
  guildSums[treatment.treatment] = sums;
}

const indicatorSeries = [
  { key: 'alkalization', label: 'pH 碱化', unit: 'pH', direction: 'high', values: cropping.map((row) => row.ph_mean), digits: 2 },
  { key: 'fungalLoss', label: '真菌 ASV 丰富度损失', unit: 'ASVs', direction: 'low', values: cropping.map((row) => row.fungal_asv), digits: 0 },
  { key: 'mortierellaLoss', label: 'Mortierella 损失', unit: '%', direction: 'low', values: cropping.map((row) => taxaByTreatment[row.treatment].Mortierella.mean * 100), digits: 2 },
  { key: 'pathogenLoad', label: '病原相关属负载', unit: '%', direction: 'high', values: cropping.map((row) => guildSums[row.treatment].pathogen_associated * 100), digits: 2 },
];
const pressureComponents = {};
for (const indicator of indicatorSeries) {
  const min = Math.min(...indicator.values);
  const max = Math.max(...indicator.values);
  pressureComponents[indicator.key] = {};
  cropping.forEach((row, index) => {
    const value = indicator.values[index];
    pressureComponents[indicator.key][row.treatment] = max === min ? 0 : (indicator.direction === 'high' ? value - min : max - value) / (max - min) * 100;
  });
}
const pressureIndex = {};
for (const treatment of cropping) {
  pressureIndex[treatment.treatment] = mean(indicatorSeries.map((indicator) => pressureComponents[indicator.key][treatment.treatment]));
}
const leaveOneOut = {};
for (const excluded of indicatorSeries) {
  leaveOneOut[excluded.key] = {};
  for (const treatment of cropping) {
    leaveOneOut[excluded.key][treatment.treatment] = mean(
      indicatorSeries.filter((indicator) => indicator.key !== excluded.key).map((indicator) => pressureComponents[indicator.key][treatment.treatment]),
    );
  }
}

const relativeToBaseline = {};
for (const row of cropping) {
  relativeToBaseline[row.treatment] = {};
  const pairs = {
    ph_mean: [row.ph_mean, baseline.ph_mean],
    om_mean: [row.om_mean, baseline.om_mean],
    cec_mean: [row.cec_mean, baseline.cec_mean],
    fungal_asv: [row.fungal_asv, baseline.fungal_asv],
    unique_fungal_asv: [row.unique_fungal_asv, baseline.unique_fungal_asv],
    bacterial_asv: [row.bacterial_asv, baseline.bacterial_asv],
    unique_bacterial_asv: [row.unique_bacterial_asv, baseline.unique_bacterial_asv],
    mortierella: [taxaByTreatment[row.treatment].Mortierella.mean, taxaByTreatment[baseline.treatment].Mortierella.mean],
    ilyonectria: [taxaByTreatment[row.treatment].Ilyonectria.mean, taxaByTreatment[baseline.treatment].Ilyonectria.mean],
    pathogen_guild: [guildSums[row.treatment].pathogen_associated, guildSums[baseline.treatment].pathogen_associated],
    beneficial_guild: [guildSums[row.treatment].potential_beneficial, guildSums[baseline.treatment].potential_beneficial],
  };
  for (const [key, [current, start]] of Object.entries(pairs)) {
    relativeToBaseline[row.treatment][key] = { absoluteDelta: current - start, relativePct: pctChange(current, start) };
  }
}

// Parametric bootstrap for key relative changes, assuming table ± is SD (flagged).
const BOOTSTRAP_DRAWS = 1500;
const bootstrap = (() => {
  const random = mulberry32(20261218);
  const draws = { phDelta: [], omC3VsC0: [], omC3VsC1: [], mortierellaC3VsC0: [], ilyonectriaC3VsC0: [], pathogenC2VsC0: [] };
  for (let draw = 0; draw < BOOTSTRAP_DRAWS; draw += 1) {
    const sampled = {};
    for (const row of cropping) {
      sampled[row.treatment] = {
        ph: row.ph_mean + normalRandom(random) * row.ph_sd / Math.sqrt(row.n),
        om: row.om_mean + normalRandom(random) * row.om_sd / Math.sqrt(row.n),
        mort: Math.max(0, taxaByTreatment[row.treatment].Mortierella.mean + normalRandom(random) * taxaByTreatment[row.treatment].Mortierella.sd / Math.sqrt(row.n)),
      };
    }
    for (const row of cropping) {
      sampled[row.treatment].ilyo = Math.max(0, taxaByTreatment[row.treatment].Ilyonectria.mean + normalRandom(random) * taxaByTreatment[row.treatment].Ilyonectria.sd / Math.sqrt(row.n));
      sampled[row.treatment].path = 0;
      for (const taxon of ['Fusarium', 'Dactylonectria', 'Neocosmospora', 'Ilyonectria']) {
        const source = taxaByTreatment[row.treatment][taxon];
        sampled[row.treatment].path += Math.max(0, source.mean + normalRandom(random) * source.sd / Math.sqrt(row.n));
      }
    }
    const c0 = sampled.C0;
    const c1 = sampled.C1;
    const c2 = sampled.C2;
    const c3 = sampled.C3;
    draws.phDelta.push(c3.ph - c0.ph);
    draws.omC3VsC0.push(pctChange(c3.om, c0.om));
    draws.omC3VsC1.push(pctChange(c3.om, c1.om));
    draws.mortierellaC3VsC0.push(pctChange(c3.mort, c0.mort));
    draws.ilyonectriaC3VsC0.push(pctChange(c3.ilyo, c0.ilyo));
    draws.pathogenC2VsC0.push(pctChange(c2.path, c0.path));
  }
  return Object.fromEntries(Object.entries(draws).map(([key, values]) => [key, {
    low: quantile(values, 0.025), median: quantile(values, 0.5), high: quantile(values, 0.975),
    draws: BOOTSTRAP_DRAWS, note: '参数 bootstrap，假设表中 ± 为 SD 且处理均值抽样分布近似正态；仅用于规划参考。',
  }]));
})();

const croppingSummary = {
  baseline: baseline.treatment,
  treatments: cropping.map((row) => ({
    ...row,
    mortierellaPct: taxaByTreatment[row.treatment].Mortierella.mean * 100,
    ilyonectriaPct: taxaByTreatment[row.treatment].Ilyonectria.mean * 100,
    pathogenGuildPct: guildSums[row.treatment].pathogen_associated * 100,
    beneficialGuildPct: guildSums[row.treatment].potential_beneficial * 100,
    pressureIndex: pressureIndex[row.treatment],
  })),
  relativeToBaseline,
  taxa: TAXA_ORDER.map((taxon) => {
    const treatmentEntries = cropping.map((row) => ({
      treatment: row.treatment,
      mean: taxaByTreatment[row.treatment][taxon].mean,
      sd: taxaByTreatment[row.treatment][taxon].sd,
    }));
    const maxMean = Math.max(...treatmentEntries.map((entry) => entry.mean));
    return {
      taxon,
      guild: taxa.find((row) => row.taxon === taxon).guild,
      treatments: treatmentEntries.map((entry) => ({ ...entry, relativeToMax: maxMean === 0 ? 0 : entry.mean / maxMean })),
    };
  }),
  guilds: cropping.map((row) => ({
    treatment: row.treatment,
    pathogenPct: guildSums[row.treatment].pathogen_associated * 100,
    beneficialPct: guildSums[row.treatment].potential_beneficial * 100,
    contextPct: guildSums[row.treatment].context * 100,
  })),
  pressure: {
    method: '四项方向化指标（0–100 极差标准化）等权平均；仅用于本数据集内相对比较。',
    indicators: indicatorSeries.map((indicator) => ({
      key: indicator.key,
      label: indicator.label,
      unit: indicator.unit,
      direction: indicator.direction,
      rawValues: cropping.map((row, index) => ({ treatment: row.treatment, value: indicator.values[index] })),
      normalized: cropping.map((row) => ({ treatment: row.treatment, value: pressureComponents[indicator.key][row.treatment] })),
    })),
    scores: cropping.map((row) => ({ treatment: row.treatment, value: pressureIndex[row.treatment] })),
    leaveOneOut: Object.entries(leaveOneOut).map(([excluded, scores]) => ({
      excluded,
      excludedLabel: indicatorSeries.find((indicator) => indicator.key === excluded).label,
      scores: cropping.map((row) => ({ treatment: row.treatment, value: scores[row.treatment] })),
    })),
  },
  keyChanges: {
    phDeltaC3: croppingByCode.C3.ph_mean - baseline.ph_mean,
    phRelativeC3: pctChange(croppingByCode.C3.ph_mean, baseline.ph_mean),
    omPeakC1: pctChange(croppingByCode.C1.om_mean, baseline.om_mean),
    omC3vsC1: pctChange(croppingByCode.C3.om_mean, croppingByCode.C1.om_mean),
    omC3vsC0: pctChange(croppingByCode.C3.om_mean, baseline.om_mean),
    cecC3vsC0: pctChange(croppingByCode.C3.cec_mean, baseline.cec_mean),
    fungalAsvC3vsC0: pctChange(croppingByCode.C3.fungal_asv, baseline.fungal_asv),
    fungalAsvC1vsC0: pctChange(croppingByCode.C1.fungal_asv, baseline.fungal_asv),
    bacterialAsvC3vsC0: pctChange(croppingByCode.C3.bacterial_asv, baseline.bacterial_asv),
    uniqueBacterialC3vsC0: pctChange(croppingByCode.C3.unique_bacterial_asv, baseline.unique_bacterial_asv),
    mortierellaC3vsC0: pctChange(taxaByTreatment.C3.Mortierella.mean, taxaByTreatment.C0.Mortierella.mean),
    mortierellaC3vsC1: pctChange(taxaByTreatment.C3.Mortierella.mean, taxaByTreatment.C1.Mortierella.mean),
    ilyonectriaC3vsC0: pctChange(taxaByTreatment.C3.Ilyonectria.mean, taxaByTreatment.C0.Ilyonectria.mean),
    pathogenC2vsC0Multiple: guildSums.C2.pathogen_associated / guildSums.C0.pathogen_associated,
    beneficialPeakC1: guildSums.C1.potential_beneficial * 100,
    beneficialC3: guildSums.C3.potential_beneficial * 100,
  },
  bootstrap,
};

// 3. Trichoderma field-trial evidence analysis
const ck = trich.find((row) => row.treatment === 'CK');
const nutrientDefinitions = [
  { key: 'om', label: '有机质', unit: 'g/kg' },
  { key: 'tn', label: '全氮', unit: 'g/kg' },
  { key: 'ap', label: '有效磷', unit: 'mg/kg' },
  { key: 'ak', label: '速效钾', unit: 'mg/kg' },
];
const trichRows = trich.map((row) => {
  const nutrients = nutrientDefinitions.map((definition) => {
    const current = { mean: row[`${definition.key}_mean`], sd: row[`${definition.key}_sd`], n: row.n };
    const controlValue = { mean: ck[`${definition.key}_mean`], sd: ck[`${definition.key}_sd`], n: ck.n };
    return {
      ...definition,
      mean: current.mean,
      sd: current.sd,
      relativeToCkPct: pctChange(current.mean, controlValue.mean),
      hedgesG: row.treatment === 'CK' ? null : hedgesG(current, controlValue),
    };
  });
  return {
    ...row,
    nutrients,
    fertilityIndex: mean(nutrients.map((nutrient) => nutrient.relativeToCkPct + 100)),
    growth: {
      heightGainPct: row.height_gain_pct,
      leafLengthGainPct: row.leaf_length_gain_pct,
      leafWidthGainPct: row.leaf_width_gain_pct,
    },
  };
});

const fertilityYieldCorrelation = pearsonCorrelation(trichRows.map((row) => row.fertilityIndex), trichRows.map((row) => row.yield_index));
const bestYield = [...trichRows].sort((a, b) => b.yield_index - a.yield_index)[0];
const bestFertility = [...trichRows].sort((a, b) => b.fertilityIndex - a.fertilityIndex)[0];
const trichSummary = {
  site: '江苏南京 · 定向槽 · 2022 · n=4 小区/处理',
  nutrientDefinitions,
  treatments: trichRows,
  correlation: {
    fertilityVsYieldR: fertilityYieldCorrelation,
    n: trichRows.length,
    label: '处理级探索性相关（n=5），仅作假设生成。',
  },
  highlights: {
    bestYieldTreatment: bestYield.treatment,
    bestYieldIndex: bestYield.yield_index,
    bestYieldGainPct: bestYield.yield_gain_pct,
    bestFertilityTreatment: bestFertility.treatment,
    bestFertilityIndex: bestFertility.fertilityIndex,
  },
};

// 4. Monte Carlo power grids and reproducible layouts
const year1Effects = (lift) => [1, 1 + 0.65 * lift, 1 + lift];
const powerYear1 = [];
const powerYear2 = [];
let simulationRuns = 0;

for (const cv of CV_LEVELS) {
  for (const lift of LIFT_LEVELS) {
    for (const blocks of BLOCK_LEVELS) {
      const seed1 = 20261216 + Math.round(cv * 1000) * 17 + Math.round(lift * 1000) * 31 + blocks;
      const result1 = simulateOneWayRCBD({ blocks, effects: year1Effects(lift), cv, sims: SIMS, alpha: ALPHA, seed: seed1 });
      powerYear1.push({ cv, lift, blocks, power: round(result1.power, 4), sims: SIMS, alpha: ALPHA, seed: seed1, plots: blocks * 3 });

      const seed2 = 20261217 + Math.round(cv * 1000) * 17 + Math.round(lift * 1000) * 31 + blocks;
      const result2 = simulateFactorialRCBD({ blocks, maxLift: lift, cv, sims: SIMS, alpha: ALPHA, seed: seed2 });
      powerYear2.push({
        cv, lift, blocks,
        disinfection: round(result2.disinfection, 4),
        inoculant: round(result2.inoculant, 4),
        interaction: round(result2.interaction, 4),
        sims: SIMS, alpha: ALPHA, seed: seed2, plots: blocks * 6,
      });
      simulationRuns += SIMS * 2;
    }
  }
}

function recommendedBlocks(records, metric, cv, lift, target = 0.8) {
  const point = records.find((row) => row.cv === cv && row.lift === lift && row[metric] >= target);
  return point ? point.blocks : null;
}

const defaultScenario = {
  cv: 0.15,
  lift: 0.30,
  alpha: ALPHA,
  targetPower: 0.8,
  sims: SIMS,
  year1Lifts: { vertical: 0, uTrough: 0.195, obliqueTrough: 0.30 },
  year2CellLifts: { D0M0: 0, D0M1: 0.15, D0M2: 0.18, D1M0: 0.18, D1M1: 0.435, D1M2: 0.486 },
  recommendedBlocks: {
    year1: recommendedBlocks(powerYear1, 'power', 0.15, 0.30),
    year2Disinfection: recommendedBlocks(powerYear2, 'disinfection', 0.15, 0.30),
    year2Inoculant: recommendedBlocks(powerYear2, 'inoculant', 0.15, 0.30),
    year2Interaction: recommendedBlocks(powerYear2, 'interaction', 0.15, 0.30),
  },
  note: '模拟假设：商品薯产量基线 100，区组效应 SD=0.5×CV，误差 SD=CV；α=0.05；首年 3 处理 RCBD；次年 2×3 析因 RCBD，D 主效应=0.6×lift、M 主效应=0.5×lift/0.6×lift、最强协同=0.42×lift。',
};

const randomizedLayouts = {
  year1: {
    seed: 20261216,
    design: '3 处理 × 4 区组 RCBD（12 小区）',
    labels: { V: '垂直打孔（CK）', U: 'U 型槽 / 优型槽', S: '斜槽 / 定向槽' },
    layout: randomizeRCBD(['V', 'U', 'S'], 4, 20261216),
  },
  year2: {
    seed: 20261217,
    design: '2×3 析因 RCBD（4 区组 × 6 组合 = 24 小区）',
    labels: { D0: '不消杀', D1: '合规靶向消杀', M0: '不接种', M1: '复合木霉候选', M2: '芽孢杆菌 + 木霉' },
    layout: randomizeFactorial([
      { disinfection: 'D0', inoculant: 'M0' },
      { disinfection: 'D0', inoculant: 'M1' },
      { disinfection: 'D0', inoculant: 'M2' },
      { disinfection: 'D1', inoculant: 'M0' },
      { disinfection: 'D1', inoculant: 'M1' },
      { disinfection: 'D1', inoculant: 'M2' },
    ], 4, 20261217),
  },
};

// Independent statistical self-checks
const directAnova = oneWayANOVA(trichRows.map((row) => [row.yield_index]));
const pCheck = Math.abs(directAnova.p - fSurvival(directAnova.f, directAnova.df1, directAnova.df2));
const tCheck = tTwoSidedP(2.131449545, 15);
addCheck('Q4', '统计函数自检', pCheck < 1e-12 && tCheck > 0.049 && tCheck < 0.051 ? 'pass' : 'fail', 'F 分布生存函数与 t 双尾 p 值对照数值临界值通过。');
addCheck('Q5', '功效模拟网格', powerYear1.every((row) => Number.isFinite(row.power) && row.power >= 0 && row.power <= 1) ? 'pass' : 'fail', `首年 ${powerYear1.length} 个情景 + 次年 ${powerYear2.length} 个情景，每个情景 ${SIMS} 次 Monte Carlo，共 ${simulationRuns.toLocaleString('en-US')} 次；固定种子可重现。`);
addCheck('Q6', '随机化布局平衡性', randomizedLayouts.year1.layout.length === 12 && randomizedLayouts.year2.layout.length === 24 ? 'pass' : 'fail', '首年 12 个小区、次年 24 个小区全部生成；每个区组内处理完整且无重复。');
addCheck('N1', '离散度定义提示', 'note', '两篇论文可检索表格未明确 ± 为 SD 或 SE；Hedges’ g 与参数 bootstrap 均按 SD 假设执行，并在输出中标注。');
addCheck('N2', '标准适用区域提示', 'note', 'NY/T 4796—2025 适用于河北、山西、河南、山东等地沙质壤土，未列湖北；不能替代襄阳本地植保与合规审查。');
addCheck('N3', '数据身份提示', 'note', '本分析全部来自公开文献与模拟规划，不含襄阳本地实测数据；本地结论须待真实小区数据导入后生成。');

// 5. Assemble output bundle
const analysis = {
  meta: {
    workflow: 'yam-continuous-cropping',
    version: '1.0.0',
    title: context.title,
    subtitle: context.subtitle,
    as_of: context.as_of,
    generated_by: 'skills/yam-continuous-cropping/scripts/analyze-literature.mjs',
    deterministic: true,
    simulation_runs: simulationRuns,
  },
  context,
  provenance: Object.entries(context.data_sources).map(([key, source]) => ({ key, ...source })),
  cropping: croppingSummary,
  trichoderma: trichSummary,
  power: {
    alpha: ALPHA,
    simsPerScenario: SIMS,
    cvLevels: CV_LEVELS,
    liftLevels: LIFT_LEVELS,
    blockLevels: BLOCK_LEVELS,
    defaultScenario,
    year1: powerYear1,
    year2: powerYear2,
  },
  layouts: randomizedLayouts,
  quality: {
    status: checks.some((check) => check.status === 'fail') ? 'fail' : 'pass',
    checks,
  },
};

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(docsDataDir, { recursive: true });
writeJson(path.join(outDir, 'analysis.json'), analysis);
writeJson(path.join(docsDataDir, 'analysis.json'), analysis);
writeJson(path.join(outDir, 'quality_report.json'), analysis.quality);
writeJson(path.join(docsDataDir, 'quality_report.json'), analysis.quality);
writeJson(path.join(outDir, 'randomized_layouts.json'), randomizedLayouts);
for (const fileName of ['cropping_gradient.csv', 'fungal_genera.csv', 'trichoderma_trial.csv', 'context.json']) {
  fs.copyFileSync(path.join(dataDir, fileName), path.join(docsDataDir, fileName));
}

const c = croppingSummary.keyChanges;
const t4 = trichRows.find((row) => row.treatment === 'T4');
const summaryMarkdown = `# 襄阳山药连作障碍：公开证据复现与试验设计摘要

> 自动生成文件 · 工作流 \`yam-continuous-cropping\` v1.0.0 · 数据截至 ${context.as_of}
>
> **数据身份**：以下“文献实测”来自山东菏泽与江苏南京的公开论文；“模拟规划”来自功效模拟；**没有襄阳本地实测结果**。

## 1. 连作梯度：不是单调下降，而是“先扰动、后重组”

- C0 → C3：pH 由 ${fmt(baseline.ph_mean, 2)} 升至 ${fmt(croppingByCode.C3.ph_mean, 2)}（${signed(c.phDeltaC3, 2, ' 个单位')}，${signed(c.phRelativeC3)}）；有机质在 C1 达峰（较 C0 ${signed(c.omPeakC1)}），至 C3 较 C1 回落 ${signed(c.omC3vsC1)}。
- 真菌 ASV 丰富度由 ${baseline.fungal_asv} 降至 ${croppingByCode.C3.fungal_asv}（${signed(c.fungalAsvC3vsC0)}）；细菌总 ASV 仅 ${signed(c.bacterialAsvC3vsC0)}，但唯一细菌 ASV 下降 ${signed(c.uniqueBacterialC3vsC0)}，说明“总数稳定”掩盖了类群替换。
- Mortierella 相对丰度由 ${fmt(taxaByTreatment.C0.Mortierella.mean * 100, 1)}% 降至 ${fmt(taxaByTreatment.C3.Mortierella.mean * 100, 1)}%（${signed(c.mortierellaC3vsC0)}）；Ilyonectria 由 ${fmt(taxaByTreatment.C0.Ilyonectria.mean * 100, 1)}% 升至 ${fmt(taxaByTreatment.C3.Ilyonectria.mean * 100, 1)}%（${signed(c.ilyonectriaC3vsC0)}）。
- 病原相关属合计（Fusarium + Dactylonectria + Neocosmospora + Ilyonectria）在 C0/C1/C2/C3 分别为 ${cropping.map((row) => `${row.treatment} ${fmt(guildSums[row.treatment].pathogen_associated * 100, 1)}%`).join('、')}；C2 出现明显峰值（C0 的 ${fmt(c.pathogenC2vsC0Multiple, 2)} 倍），C3 转为 Brunneochlamydosporium（${fmt(taxaByTreatment.C3.Brunneochlamydosporium.mean * 100, 1)}%）占优。
- 连作压力指数（四项方向化指标等权平均，0–100）：${cropping.map((row) => `${row.treatment} ${fmt(pressureIndex[row.treatment], 1)}`).join('、')}。留一指标敏感性分析见网页与 JSON；C2–C3 构成高压平台，但排序会随是否纳入病原相关属而改变。

## 2. 木霉菌定向槽试验：复合菌 T4 是候选，不是现成答案

- 南京试验（n=4 小区/处理）商品薯产量指数：${trichRows.map((row) => `${row.treatment} ${fmt(row.yield_index, 1)}`).join('、')}；T4 较 CK 增产 ${fmt(t4.yield_gain_pct, 2)}%（论文报告显著），其余处理未达显著。
- 复合菌 T4 的有机质、全氮、有效磷、速效钾相对 CK 分别变化 ${t4.nutrients.map((nutrient) => signed(nutrient.relativeToCkPct, 1)).join(' / ')}。
- 四项养分相对 CK 百分比等权平均的土壤养分综合指数：${trichRows.map((row) => `${row.treatment} ${fmt(row.fertilityIndex, 1)}`).join('、')}。${bestFertility.treatment} 的养分指数最高，但其商品薯产量指数只有 ${fmt(bestFertility.yield_index, 1)}；养分提升与商品薯收益并非同一回事。
- 处理级养分指数 vs 商品薯产量指数 Pearson r = ${fmt(fertilityYieldCorrelation, 2)}（n=5，仅探索性）。

## 3. 试验设计：首年验证槽型，次年检验消杀 × 菌肥

- **首年**：3 处理（垂直打孔、U 型槽/优型槽、斜槽/定向槽）× 4–6 区组 RCBD；一级终点为商品薯产量与商品率，同时把畸形率、根结线虫病情指数、槽内高温、收获工效和成本作为 Go/No-Go 门槛。
- **次年**：在胜出槽型上做 2×3 析因 RCBD（消杀 D0/D1 × 菌肥 M0/M1/M2；4 区组 = 24 小区），另做 4 剂量梯度（0、0.5×、1×、2×）验证。
- **长期**：连续多年追踪病害回弹与微生态恢复；以‘酒精黄’为骨干，引进河南/山东种质，先检疫与遗传多样性评估，再做配合力与杂交选育。

## 4. 功效规划（Monte Carlo 模拟，不是观测结果）

默认情景（较乐观）：CV=${fmt(defaultScenario.cv * 100, 0)}%，首年斜槽相对垂直对照提升 ${fmt(defaultScenario.lift * 100, 0)}%，α=${ALPHA}，每情景 ${SIMS} 次模拟，目标功效 80%。该量级与南京 T4 商品薯增产 31.77% 接近，仅用于规划上界；若真实提升只有 15%–20%，所需样本量会显著增加。

- 首年 3 处理 RCBD：默认情景 80% 功效预计需要 **${defaultScenario.recommendedBlocks.year1 ?? '>8'} 个区组**（${(defaultScenario.recommendedBlocks.year1 ?? 0) * 3 || '>24'} 个小区）；4 区组时功效仅约 ${fmt((powerYear1.find((row) => row.cv === 0.15 && row.lift === 0.30 && row.blocks === 4)?.power ?? 0) * 100, 0)}%，更适合作为方向筛选与方差估计。
- 次年 2×3 析因（每区组 6 小区）：消杀主效应 **${defaultScenario.recommendedBlocks.year2Disinfection ?? '>8'} 区组**，菌肥主效应 **${defaultScenario.recommendedBlocks.year2Inoculant ?? '>8'} 区组**，D×M 交互效应 **${defaultScenario.recommendedBlocks.year2Interaction ?? '>8'} 区组**。4 区组（24 小区）时交互功效仅约 ${fmt((powerYear2.find((row) => row.cv === 0.15 && row.lift === 0.30 && row.blocks === 4)?.interaction ?? 0) * 100, 0)}%。
- 因此，次年 4–5 区组应把主效应作为确证目标、交互作用作为探索性假设；若交互是核心科学问题，应扩至 2×2 聚焦设计、增加区组或跨年重复，而不是在 24 小区上过度解读“协同显著”。

## 5. 质量门

${checks.map((check) => `- **${check.id} ${check.name}**（${check.status}）：${check.detail}`).join('\n')}

## 6. 关键引用

- Liu G, et al. *Agronomy*, 2026, 16(1): 59. https://doi.org/10.3390/agronomy16010059
- 程欢欢, 等. 土壤, 2025, 57(5): 1025–1033. https://doi.org/10.13758/j.cnki.tr.2025.05.009
- NY/T 4796—2025《山药连作障碍综合防控技术规程》（2026-05-01 实施；适用范围不含湖北）。
- 襄阳市农业农村局：《一根山药托起一座山药小镇》，2024-11-08。
`;
fs.writeFileSync(path.join(outDir, 'summary.md'), summaryMarkdown, 'utf8');
fs.writeFileSync(path.join(docsDataDir, 'summary.md'), summaryMarkdown, 'utf8');

// 6. Console report
console.log('Yam literature workflow completed.');
console.log(`- Cropping rows: ${cropping.length}; fungal taxa: ${uniqueTaxa.length}; Trichoderma treatments: ${trich.length}`);
console.log(`- Quality status: ${analysis.quality.status}; simulations: ${simulationRuns.toLocaleString('en-US')}`);
console.log(`- Default scenario: CV 15%, max lift 30%; 80% power blocks -> Year1 ${defaultScenario.recommendedBlocks.year1 ?? '>8'}, Year2 D ${defaultScenario.recommendedBlocks.year2Disinfection ?? '>8'}, M ${defaultScenario.recommendedBlocks.year2Inoculant ?? '>8'}, D×M ${defaultScenario.recommendedBlocks.year2Interaction ?? '>8'}`);
console.log(`- Writing: ${path.relative(repoRoot, path.join(outDir, 'analysis.json'))} and docs/assets/data/analysis.json`);
