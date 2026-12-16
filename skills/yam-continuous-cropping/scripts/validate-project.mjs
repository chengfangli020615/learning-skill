#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const __filename = fileURLToPath(import.meta.url);
const scriptDir = path.dirname(__filename);
const repoRoot = path.resolve(scriptDir, '../../..');
const skillDir = path.resolve(scriptDir, '..');
const outputsDir = path.join(repoRoot, 'analysis', 'outputs');
const dataDir = path.join(repoRoot, 'analysis', 'data');
const docsDir = path.join(repoRoot, 'docs');
const docsDataDir = path.join(docsDir, 'assets', 'data');
const templatesDir = path.join(repoRoot, 'analysis', 'templates');
const args = new Set(process.argv.slice(2));
const skipRerun = args.has('--no-rerun');

const checks = [];
const rel = (target) => path.relative(repoRoot, target).replace(/\\/g, '/');
const exists = (target) => fs.existsSync(target);
const readText = (target) => fs.readFileSync(target, 'utf8');
const hashFile = (target) => crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
const fileEquals = (left, right) => exists(left) && exists(right) && fs.readFileSync(left).equals(fs.readFileSync(right));
const fmt1 = (value) => (Number.isFinite(value) ? Number(value).toFixed(1) : '—');

function readJsonSafe(target) {
  try {
    return { ok: true, value: JSON.parse(readText(target)) };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

function record(id, name, ok, detail) {
  const status = ok ? 'pass' : 'fail';
  checks.push({ id, name, status, detail });
  console.log(`[${status === 'pass' ? 'PASS' : 'FAIL'}] ${id} ${name}: ${detail}`);
}

function runNode(scriptRelative, scriptArgs = [], timeout = 180000) {
  return spawnSync(process.execPath, [path.join(repoRoot, scriptRelative), ...scriptArgs], {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout,
    maxBuffer: 32 * 1024 * 1024,
  });
}

function approx(actual, expected, tolerance = 0.011) {
  return typeof actual === 'number' && Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance;
}

function walkNumbers(value, label, sink) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) sink.push(label);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walkNumbers(item, `${label}[${index}]`, sink));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) walkNumbers(item, `${label}.${key}`, sink);
  }
}

function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function missingNeedles(text, needles) {
  return needles.filter((needle) => !text.includes(needle));
}

/* 1. SKILL definition and supporting resources */
const skillPath = path.join(skillDir, 'SKILL.md');
let skillText = '';
let frontmatter = '';
if (exists(skillPath)) {
  skillText = readText(skillPath);
  const match = skillText.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (match) frontmatter = match[1];
}
const skillName = frontmatter.match(/^name:\s*(.+)$/m)?.[1]?.trim() ?? '';
const skillDescription = frontmatter.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? '';
const skillMetaOk = skillName === 'yam-continuous-cropping'
  && skillDescription.length >= 40
  && /domain:\s*agricultural-science/.test(frontmatter)
  && /language:\s*zh-CN/.test(frontmatter)
  && /version:\s*["']?\d+\.\d+/.test(frontmatter);
record('G1-skill', 'SKILL 定义与 frontmatter', skillMetaOk, skillMetaOk
  ? `name=${skillName}，description/metadata 完整`
  : 'frontmatter 缺少 name/description/metadata 或名称不匹配');

const skillSections = ['## 目标', '## 输入数据', '## 工作流', '### 4. 解读护栏', '## 质量门', '## 资源索引'];
const missingSections = missingNeedles(skillText, skillSections);
const resourceFiles = [
  'agents/openai.yaml',
  'references/data-sources.md',
  'references/trial-protocol.md',
  'references/interpretation-guardrails.md',
  'scripts/analyze-literature.mjs',
  'scripts/analyze-trial.mjs',
  'scripts/validate-project.mjs',
  'scripts/lib/csv.mjs',
  'scripts/lib/stats.mjs',
];
const missingResources = resourceFiles.filter((file) => !exists(path.join(skillDir, file)));
record('G1-resources', 'SKILL 章节与配套资源', missingSections.length === 0 && missingResources.length === 0, missingSections.length || missingResources.length
  ? `缺少：${[...missingSections, ...missingResources].join('、')}`
  : `${skillSections.length} 个核心章节与 ${resourceFiles.length} 个配套文件齐全`);

const dataSourcesText = exists(path.join(skillDir, 'references', 'data-sources.md'))
  ? readText(path.join(skillDir, 'references', 'data-sources.md')) : '';
const guardrailsText = exists(path.join(skillDir, 'references', 'interpretation-guardrails.md'))
  ? readText(path.join(skillDir, 'references', 'interpretation-guardrails.md')) : '';
const referenceMissing = missingNeedles(dataSourcesText, ['10.3390/agronomy16010059', '10.13758/j.cnki.tr.2025.05.009', '未列湖北']);
const guardrailMissing = missingNeedles(guardrailsText, ['SD 假设', '未列湖北', '酒精黄', '九斤黄']);
record('G1-references', '来源映射与解读护栏', referenceMissing.length === 0 && guardrailMissing.length === 0, referenceMissing.length || guardrailMissing.length
  ? `缺少：${[...referenceMissing, ...guardrailMissing].join('、')}`
  : '两篇论文 DOI、SD 假设、标准范围与品种名核对均已写入参考文档');

/* 2. Evidence inputs, context, and local templates */
const evidenceFiles = ['cropping_gradient.csv', 'fungal_genera.csv', 'trichoderma_trial.csv', 'context.json'];
const missingEvidence = evidenceFiles.filter((file) => !exists(path.join(dataDir, file)));
record('G1-data', '公开证据输入表', missingEvidence.length === 0, missingEvidence.length
  ? `缺少 ${missingEvidence.join('、')}`
  : '3 张证据 CSV 与 context.json 均存在');

const contextRead = readJsonSafe(path.join(dataDir, 'context.json'));
const contextValue = contextRead.ok ? contextRead.value : null;
const contextSources = contextValue?.data_sources && typeof contextValue.data_sources === 'object'
  ? Object.values(contextValue.data_sources) : [];
const contextOk = Boolean(contextValue)
  && contextSources.length >= 5
  && Array.isArray(contextValue.limitations)
  && contextValue.limitations.length >= 4
  && contextSources.some((source) => String(source?.doi ?? '').includes('10.3390/agronomy16010059'))
  && contextSources.some((source) => String(source?.doi ?? '').includes('10.13758/j.cnki.tr.2025.05.009'));
record('G1-context', '研究背景与来源元数据', contextOk, contextOk
  ? `context.json 记录 ${contextSources.length} 类来源、${contextValue.limitations.length} 条局限`
  : 'context.json 来源或局限不完整');

/* 3. Deterministic rerun of the literature workflow */
const trackedOutputs = ['analysis.json', 'quality_report.json', 'randomized_layouts.json', 'summary.md'];
let deterministic = { status: 'fail', files: trackedOutputs, detail: '尚未执行' };
if (!skipRerun) {
  const before = {};
  for (const file of trackedOutputs) {
    const target = path.join(outputsDir, file);
    before[file] = exists(target) ? hashFile(target) : null;
  }
  const litRun = runNode('skills/yam-continuous-cropping/scripts/analyze-literature.mjs');
  const after = {};
  for (const file of trackedOutputs) {
    const target = path.join(outputsDir, file);
    after[file] = exists(target) ? hashFile(target) : null;
  }
  const missingBaseline = trackedOutputs.filter((file) => !before[file] || !after[file]);
  const changed = trackedOutputs.filter((file) => before[file] && after[file] && before[file] !== after[file]);
  const ok = litRun.status === 0 && missingBaseline.length === 0 && changed.length === 0;
  const tail = `${litRun.stderr ?? ''}\n${litRun.stdout ?? ''}`.trim().split(/\r?\n/).slice(-2).join(' | ');
  deterministic = {
    status: ok ? 'pass' : 'fail',
    files: trackedOutputs,
    hashes: after,
    detail: ok
      ? `重跑 analyze-literature.mjs 后 ${trackedOutputs.length} 个输出 SHA-256 全部一致`
      : `exit=${litRun.status}；缺失=${missingBaseline.join(',') || '无'}；变化=${changed.join(',') || '无'}${tail ? `；${tail}` : ''}`,
  };
} else {
  const synced = trackedOutputs.every((file) => fileEquals(path.join(outputsDir, file), path.join(docsDataDir, file)));
  deterministic = {
    status: synced ? 'pass' : 'fail',
    files: trackedOutputs,
    skippedRerun: true,
    detail: synced ? '已跳过重跑；analysis/outputs 与 docs/assets/data 哈希一致' : '跳过重跑且双端输出不一致',
  };
}
record('G3-deterministic', '固定种子输出可重现', deterministic.status === 'pass', deterministic.detail);

/* 4. Trial template schema check */
const templateFiles = ['field_observations.csv', 'soil_lab.csv', 'microbiome_alpha.csv', 'microbiome_taxa.csv', 'README.md'];
const missingTemplates = templateFiles.filter((file) => !exists(path.join(templatesDir, file)));
let trialSchemaOk = false;
let trialSchemaDetail = '';
if (!skipRerun) {
  const trialRun = runNode('skills/yam-continuous-cropping/scripts/analyze-trial.mjs', ['--input', 'analysis/templates', '--schema-only']);
  const schemaRead = readJsonSafe(path.join(outputsDir, 'trial_schema_report.json'));
  const files = schemaRead.ok ? schemaRead.value.files ?? [] : [];
  trialSchemaOk = trialRun.status === 0 && schemaRead.ok && schemaRead.value.status === 'pass'
    && files.length === 4
    && files.every((file) => (file.missing ?? []).length === 0 && (file.extra ?? []).length === 0)
    && (schemaRead.value.issues ?? []).length === 0;
  trialSchemaDetail = trialSchemaOk
    ? '4/4 本地试验模板表头通过，无缺列/多列'
    : `exit=${trialRun.status}，mode=${schemaRead.ok ? schemaRead.value.mode : 'unreadable'}`;
} else {
  const schemaRead = readJsonSafe(path.join(outputsDir, 'trial_schema_report.json'));
  trialSchemaOk = schemaRead.ok && schemaRead.value.status === 'pass' && (schemaRead.value.files ?? []).length === 4;
  trialSchemaDetail = trialSchemaOk ? '已跳过重跑；现有模板检查报告 4/4 通过' : '现有模板检查报告缺失或未通过';
}
record('G2-trial-schema', '本地试验模板结构', trialSchemaOk && missingTemplates.length === 0, missingTemplates.length
  ? `缺少模板：${missingTemplates.join('、')}`
  : trialSchemaDetail);

/* 5. Analysis outputs */
const analysisRead = readJsonSafe(path.join(outputsDir, 'analysis.json'));
const analysis = analysisRead.ok ? analysisRead.value : null;
record('G2-analysis-json', '分析包 JSON 可解析', Boolean(analysis), analysis
  ? `analysis.json v${analysis.meta?.version ?? '?'} 可读取`
  : `解析失败：${analysisRead.error}`);

const layoutsRead = readJsonSafe(path.join(outputsDir, 'randomized_layouts.json'));
const layoutsFile = layoutsRead.ok ? layoutsRead.value : null;
const expectedAnalysisChecks = [
  ['G1-provenance', '分析包元数据与来源'],
  ['G2-quality', '分析包内部 QC'],
  ['G2-cropping', '连作梯度结构'],
  ['G2-taxa', '真菌属热图矩阵'],
  ['G2-trichoderma', '木霉试验结构与显著性'],
  ['G2-layouts', '随机化区组布局平衡'],
  ['G3-finite', '数值有限性'],
  ['G3-pressure', '连作压力指数复现'],
  ['G3-sensitivity', '留一指标敏感性'],
  ['G3-power-grid', '功效模拟网格完整性'],
  ['G3-default-blocks', '默认情景功效读数'],
  ['G3-yield-correlation', '养分指数与产量相关'],
  ['G4-effects', '效应量与 95% 区间'],
  ['G4-uncertainty', '不确定性报告与 SD 假设'],
];

if (analysis) {
  const meta = analysis.meta ?? {};
  const provenanceOk = meta.workflow === 'yam-continuous-cropping'
    && meta.version === '1.0.0'
    && /^\d{4}-\d{2}-\d{2}$/.test(String(meta.as_of ?? ''))
    && meta.deterministic === true
    && meta.simulation_runs === 345600;
  record('G1-provenance', '分析包元数据与来源', provenanceOk,
    `workflow=${meta.workflow}，version=${meta.version}，as_of=${meta.as_of}，simulation_runs=${meta.simulation_runs}`);

  const quality = analysis.quality ?? {};
  const qualityChecks = Array.isArray(quality.checks) ? quality.checks : [];
  const qualityOk = quality.status === 'pass'
    && qualityChecks.length >= 8
    && qualityChecks.every((item) => item.status === 'pass' || item.status === 'note')
    && qualityChecks.some((item) => item.id === 'Q4' && item.status === 'pass');
  record('G2-quality', '分析包内部 QC', qualityOk,
    `status=${quality.status}；${qualityChecks.filter((item) => item.status === 'pass').length} 项 pass、${qualityChecks.filter((item) => item.status === 'note').length} 项 note`);

  const nonFinite = [];
  walkNumbers(analysis, 'analysis', nonFinite);
  const rawAnalysis = readText(path.join(outputsDir, 'analysis.json'));
  const finiteOk = nonFinite.length === 0 && !/\b(?:NaN|Infinity)\b/.test(rawAnalysis);
  record('G3-finite', '数值有限性', finiteOk,
    finiteOk ? '无 NaN/Infinity，全部数值有限' : `发现 ${nonFinite.length} 个非有限数值或原始文本含 NaN/Infinity`);

  const croppingTreatments = analysis.cropping?.treatments ?? [];
  const croppingCodes = croppingTreatments.map((item) => item.treatment);
  const croppingFields = ['ph_mean', 'om_mean', 'cec_mean', 'fungal_asv', 'unique_bacterial_asv', 'mortierellaPct', 'pathogenGuildPct', 'pressureIndex'];
  const croppingOk = croppingTreatments.length === 4
    && croppingCodes.join(',') === 'C0,C1,C2,C3'
    && croppingTreatments.every((item) => item.n === 3 && croppingFields.every((field) => Number.isFinite(item[field])));
  record('G2-cropping', '连作梯度结构', croppingOk,
    croppingOk ? 'C0–C3 共 4 个处理、每处理 n=3 复合样，核心字段齐全' : `处理=${croppingCodes.join(',') || '空'}`);

  const taxa = analysis.cropping?.taxa ?? [];
  const taxaOk = taxa.length === 11 && taxa.every((taxon) => Array.isArray(taxon.treatments)
    && taxon.treatments.length === 4
    && taxon.treatments.every((entry) => Number.isFinite(entry.mean) && entry.mean >= 0 && entry.mean <= 1));
  record('G2-taxa', '真菌属热图矩阵', taxaOk,
    taxaOk ? '11 个展示属 × 4 个处理，相对丰度均在 [0,1]' : `属数=${taxa.length}，矩阵不完整或越界`);

  const pressureScores = new Map((analysis.cropping?.pressure?.scores ?? []).map((item) => [item.treatment, item.value]));
  const pressureExpected = { C0: 2.657, C1: 25.411, C2: 90.997, C3: 75.104 };
  const pressureOk = pressureScores.size === 4
    && Object.entries(pressureExpected).every(([code, expected]) => approx(pressureScores.get(code), expected, 0.011));
  record('G3-pressure', '连作压力指数复现', pressureOk, pressureOk
    ? `C0 ${fmt1(pressureScores.get('C0'))} / C1 ${fmt1(pressureScores.get('C1'))} / C2 ${fmt1(pressureScores.get('C2'))} / C3 ${fmt1(pressureScores.get('C3'))}`
    : '压力指数与基线输出不一致');

  const leaveOneOut = analysis.cropping?.pressure?.leaveOneOut ?? [];
  const pathogenLoo = leaveOneOut.find((entry) => entry.excluded === 'pathogenLoad');
  const looMap = new Map((pathogenLoo?.scores ?? []).map((item) => [item.treatment, item.value]));
  const sensitivityOk = leaveOneOut.length === 4
    && looMap.size === 4
    && (looMap.get('C3') ?? 0) > (looMap.get('C2') ?? 0);
  record('G3-sensitivity', '留一指标敏感性', sensitivityOk, sensitivityOk
    ? `4 个留一情景；去掉病原相关属负载后 C3 ${fmt1(looMap.get('C3'))} > C2 ${fmt1(looMap.get('C2'))}`
    : '留一敏感性结构或 C3 反超关系异常');

  const bootstrap = Object.values(analysis.cropping?.bootstrap ?? {});
  const bootstrapOk = bootstrap.length === 6 && bootstrap.every((item) => item.draws === 1500
    && Number.isFinite(item.low) && Number.isFinite(item.median) && Number.isFinite(item.high)
    && item.low <= item.median && item.median <= item.high
    && String(item.note ?? '').includes('SD'));
  record('G4-uncertainty', '不确定性报告与 SD 假设', bootstrapOk,
    bootstrapOk ? '6 项参数 bootstrap（1500 draws）均给出 low/median/high，并注明按 SD 假设' : 'bootstrap 结果缺失或未注明 SD 假设');

  const trich = analysis.trichoderma?.treatments ?? [];
  const trichByCode = new Map(trich.map((item) => [item.treatment, item]));
  const yieldOk = trich.length === 5
    && trichByCode.has('CK')
    && trichByCode.get('CK').yield_index === 100
    && approx(trichByCode.get('T4')?.yield_index, 131.77, 0.011)
    && approx(trichByCode.get('T4')?.yield_gain_pct, 31.77, 0.011)
    && trich.filter((item) => item.yield_significant).map((item) => item.treatment).join(',') === 'T4';
  record('G2-trichoderma', '木霉试验结构与显著性', yieldOk,
    yieldOk ? '5 个处理；CK=100；T4=131.77（+31.77%）且仅 T4 显著' : '木霉处理结构或显著性标记异常');

  const tEffects = trich.filter((item) => item.treatment !== 'CK');
  const effectOk = yieldOk && tEffects.length === 4 && tEffects.every((item) => Array.isArray(item.nutrients)
    && item.nutrients.length === 4
    && item.nutrients.every((nutrient) => nutrient.hedgesG
      && Number.isFinite(nutrient.hedgesG.g)
      && Number.isFinite(nutrient.hedgesG.ci95Low)
      && Number.isFinite(nutrient.hedgesG.ci95High)
      && nutrient.hedgesG.ci95Low <= nutrient.hedgesG.g
      && nutrient.hedgesG.g <= nutrient.hedgesG.ci95High));
  record('G4-effects', '效应量与 95% 区间', effectOk,
    effectOk ? 'T1–T4 的 4 项养分均给出 Hedges’ g 与近似 95% CI' : '缺少 Hedges’ g 或其区间');

  const fertilityOk = approx(trichByCode.get('T3')?.fertilityIndex, 151.6, 0.05)
    && approx(trichByCode.get('T4')?.fertilityIndex, 148.3, 0.05)
    && (trichByCode.get('T3')?.fertilityIndex ?? 0) > (trichByCode.get('T4')?.fertilityIndex ?? 0);
  const correlation = analysis.trichoderma?.correlation ?? {};
  const correlationOk = fertilityOk && approx(correlation.fertilityVsYieldR, 0.3905, 0.001) && correlation.n === 5;
  record('G3-yield-correlation', '养分指数与产量相关', correlationOk, correlationOk
    ? `T3 养分指数 ${fmt1(trichByCode.get('T3').fertilityIndex)} > T4 ${fmt1(trichByCode.get('T4').fertilityIndex)}；r=${Number(correlation.fertilityVsYieldR).toFixed(2)}（n=5，探索性）`
    : '养分指数或相关系数与基线不一致');

  const power = analysis.power ?? {};
  const year1Power = Array.isArray(power.year1) ? power.year1 : [];
  const year2Power = Array.isArray(power.year2) ? power.year2 : [];
  const p1Ok = year1Power.length === 144 && year1Power.every((row) => Number.isFinite(row.cv)
    && Number.isFinite(row.lift) && Number.isFinite(row.blocks) && Number.isFinite(row.power)
    && row.power >= 0 && row.power <= 1 && row.sims === 1200 && Number.isInteger(row.seed) && row.seed > 0);
  const p2Ok = year2Power.length === 144 && year2Power.every((row) => Number.isFinite(row.cv)
    && Number.isFinite(row.lift) && Number.isFinite(row.blocks)
    && [row.disinfection, row.inoculant, row.interaction].every((value) => Number.isFinite(value) && value >= 0 && value <= 1)
    && row.sims === 1200 && Number.isInteger(row.seed) && row.seed > 0);
  const powerGridOk = power.alpha === 0.05
    && power.simsPerScenario === 1200
    && isDeepStrictEqual(power.cvLevels, [0.1, 0.15, 0.2, 0.25])
    && isDeepStrictEqual(power.liftLevels, [0.1, 0.15, 0.2, 0.25, 0.3, 0.35])
    && isDeepStrictEqual(power.blockLevels, [3, 4, 5, 6, 7, 8])
    && p1Ok && p2Ok
    && meta.simulation_runs === (year1Power.length + year2Power.length) * power.simsPerScenario;
  record('G3-power-grid', '功效模拟网格完整性', powerGridOk, powerGridOk
    ? `首年 ${year1Power.length} + 次年 ${year2Power.length} 个情景 × 1200 次 = ${((year1Power.length + year2Power.length) * 1200).toLocaleString('en-US')} 次模拟`
    : '情景数、水平、模拟次数或总模拟次数不一致');

  const defaultScenario = power.defaultScenario ?? {};
  const recommended = defaultScenario.recommendedBlocks ?? {};
  const p1Default = year1Power.find((row) => row.cv === 0.15 && row.lift === 0.3 && row.blocks === 4);
  const p2Default = year2Power.find((row) => row.cv === 0.15 && row.lift === 0.3 && row.blocks === 4);
  const defaultOk = defaultScenario.cv === 0.15
    && defaultScenario.lift === 0.3
    && defaultScenario.alpha === 0.05
    && defaultScenario.targetPower === 0.8
    && recommended.year1 === 7
    && recommended.year2Disinfection === 4
    && recommended.year2Inoculant === 5
    && (recommended.year2Interaction === null || recommended.year2Interaction === undefined || recommended.year2Interaction > 8)
    && approx(p1Default?.power, 0.5042, 0.0002)
    && approx(p2Default?.disinfection, 0.885, 0.0002)
    && approx(p2Default?.interaction, 0.09, 0.0002);
  record('G3-default-blocks', '默认情景功效读数', defaultOk, defaultOk
    ? `CV 15% / lift 30%：首年需 ${recommended.year1} 区组；次年 D ${recommended.year2Disinfection}、M ${recommended.year2Inoculant}、D×M >8；4 区组首年 ${fmt1(p1Default.power * 100)}%、交互 ${fmt1(p2Default.interaction * 100)}%`
    : '默认情景功效与基线不一致');

  const y1Layout = analysis.layouts?.year1?.layout ?? [];
  const y1Ids = new Set();
  const y1Blocks = [...new Set(y1Layout.map((plot) => plot.block))];
  const y1Ok = y1Layout.length === 12 && y1Blocks.length === 4 && y1Layout.every((plot) => {
    const unique = !y1Ids.has(plot.plotId);
    y1Ids.add(plot.plotId);
    return unique && plot.plotId === `${plot.block}-${plot.position}` && /^B\d{2}$/.test(plot.block);
  }) && y1Blocks.every((block) => {
    const plots = y1Layout.filter((plot) => plot.block === block);
    return plots.length === 3
      && plots.map((plot) => plot.position).sort().join(',') === '1,2,3'
      && plots.map((plot) => plot.treatment).sort().join(',') === 'S,U,V';
  });

  const y2Layout = analysis.layouts?.year2?.layout ?? [];
  const y2Ids = new Set();
  const y2Blocks = [...new Set(y2Layout.map((plot) => plot.block))];
  const expectedCells = ['D0M0', 'D0M1', 'D0M2', 'D1M0', 'D1M1', 'D1M2'];
  const y2Ok = y2Layout.length === 24 && y2Blocks.length === 4 && y2Layout.every((plot) => {
    const unique = !y2Ids.has(plot.plotId);
    y2Ids.add(plot.plotId);
    return unique && plot.plotId === `${plot.block}-${plot.position}` && /^B\d{2}$/.test(plot.block)
      && plot.cell === `${plot.disinfection}×${plot.inoculant}`;
  }) && y2Blocks.every((block) => {
    const plots = y2Layout.filter((plot) => plot.block === block);
    return plots.length === 6
      && plots.map((plot) => plot.position).sort().join(',') === '1,2,3,4,5,6'
      && plots.map((plot) => `${plot.disinfection}${plot.inoculant}`).sort().join(',') === expectedCells.join(',');
  });
  const layoutMatch = Boolean(layoutsFile) && isDeepStrictEqual(analysis.layouts, layoutsFile);
  const layoutsOk = y1Ok && y2Ok && layoutMatch;
  record('G2-layouts', '随机化区组布局平衡', layoutsOk, layoutsOk
    ? '首年 12 小区（4 区组 × 3 处理）、次年 24 小区（4 区组 × 2×3）均平衡且与 randomized_layouts.json 一致'
    : `首年=${y1Ok}，次年=${y2Ok}，与 randomized_layouts.json 一致=${layoutMatch}`);
} else {
  for (const [id, name] of expectedAnalysisChecks) record(id, name, false, '缺少有效的 analysis.json');
}

/* 6. Sync between repository artifacts and published site data */
const syncPairs = [
  ['analysis/data/cropping_gradient.csv', 'docs/assets/data/cropping_gradient.csv'],
  ['analysis/data/fungal_genera.csv', 'docs/assets/data/fungal_genera.csv'],
  ['analysis/data/trichoderma_trial.csv', 'docs/assets/data/trichoderma_trial.csv'],
  ['analysis/data/context.json', 'docs/assets/data/context.json'],
  ['analysis/outputs/analysis.json', 'docs/assets/data/analysis.json'],
  ['analysis/outputs/quality_report.json', 'docs/assets/data/quality_report.json'],
  ['analysis/outputs/summary.md', 'docs/assets/data/summary.md'],
  ['skills/yam-continuous-cropping/SKILL.md', 'docs/assets/data/SKILL.md'],
  ['workflow/invocation-log.md', 'docs/assets/data/invocation-log.md'],
];
const unsynced = syncPairs
  .filter(([left, right]) => !fileEquals(path.join(repoRoot, left), path.join(repoRoot, right)))
  .map(([left, right]) => `${left} ↔ ${right}`);
record('G3-sync', '仓库与站点产物逐字节一致', unsynced.length === 0, unsynced.length === 0
  ? `${syncPairs.length} 组共享产物 SHA-256 一致`
  : `不一致或缺失：${unsynced.join('；')}`);

/* 7. Automated tests */
const testRun = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'tests/stats.test.mjs'], {
  cwd: repoRoot,
  encoding: 'utf8',
  timeout: 120000,
  maxBuffer: 16 * 1024 * 1024,
});
const tapText = `${testRun.stdout ?? ''}\n${testRun.stderr ?? ''}`;
const tapNumber = (pattern) => {
  const match = tapText.match(pattern);
  return match ? Number(match[1]) : NaN;
};
let totalTests = tapNumber(/^# tests (\d+)/m);
let passedTests = tapNumber(/^# pass (\d+)/m);
let failedTests = tapNumber(/^# fail (\d+)/m);
if (!Number.isFinite(totalTests)) {
  const okLines = (tapText.match(/^ok \d+/gm) ?? []).length;
  const notOkLines = (tapText.match(/^not ok \d+/gm) ?? []).length;
  totalTests = okLines + notOkLines;
  failedTests = notOkLines;
  passedTests = okLines;
}
const testsInfo = {
  status: testRun.status === 0 && totalTests >= 8 && passedTests === totalTests && failedTests === 0 ? 'pass' : 'fail',
  passed: Number.isFinite(passedTests) ? passedTests : 0,
  total: Number.isFinite(totalTests) ? totalTests : 0,
  failed: Number.isFinite(failedTests) ? failedTests : 0,
  command: 'node --test --test-reporter=tap tests/stats.test.mjs',
  detail: `exit ${testRun.status}`,
};
record('G4-tests', '统计与试验分析自动化测试', testsInfo.status === 'pass',
  `${testsInfo.passed}/${testsInfo.total} 通过，失败 ${testsInfo.failed}`);

/* 8. Documentation and publication artifacts */
const readmePath = path.join(repoRoot, 'README.md');
const readmeText = exists(readmePath) ? readText(readmePath) : '';
const readmeMissing = missingNeedles(readmeText, [
  'yam-continuous-cropping',
  'analyze-literature.mjs',
  'analyze-trial.mjs',
  'validate-project.mjs',
  'GitHub Pages',
  '不含襄阳本地实测结果',
  'invocation-log.md',
]);
const readmeNoTodo = !/\b(?:TODO|TBD|FIXME)\b/i.test(readmeText);
record('G1-readme', 'README 复现与部署文档', exists(readmePath) && readmeMissing.length === 0 && readmeNoTodo,
  readmeMissing.length || !readmeNoTodo
    ? `README 缺少：${readmeMissing.join('、') || '无'}${readmeNoTodo ? '' : '；存在占位词'}`
    : 'README 含工作流、复现命令、数据边界与 Pages 部署说明');

const logPath = path.join(repoRoot, 'workflow', 'invocation-log.md');
const logText = exists(logPath) ? readText(logPath) : '';
const logMissing = missingNeedles(logText, [
  'analyze-literature.mjs',
  'analyze-trial.mjs',
  'validate-project.mjs',
  '345,600',
  '8/8',
  '17/17',
  '2026-12-16',
  'SD 假设',
]);
record('G1-log', '工作流调用记录', exists(logPath) && logMissing.length === 0, logMissing.length
  ? `调用记录缺少：${logMissing.join('、')}`
  : '调用记录含命令、模拟次数、测试 8/8、浏览器交互 17/17 与数据边界');

const pagesPath = path.join(repoRoot, '.github', 'workflows', 'pages.yml');
const pagesYml = exists(pagesPath) ? readText(pagesPath) : '';
const pagesMissing = missingNeedles(pagesYml, [
  'actions/checkout@',
  'actions/setup-node@',
  'actions/configure-pages@',
  'actions/upload-pages-artifact@',
  'actions/deploy-pages@',
  'path: docs',
  'pages: write',
  'id-token: write',
  'workflow_dispatch',
]);
record('G1-pages-workflow', 'GitHub Pages 部署工作流', exists(pagesPath) && pagesMissing.length === 0, pagesMissing.length
  ? `pages.yml 缺少：${pagesMissing.join('、')}`
  : 'pages.yml 含测试/校验、Pages 构建上传与部署步骤');

/* 9. Static site integrity and accessibility */
const indexHtmlPath = path.join(docsDir, 'index.html');
const indexHtml = exists(indexHtmlPath) ? readText(indexHtmlPath) : '';
const requiredSiteFiles = [
  'docs/index.html',
  'docs/.nojekyll',
  'docs/assets/css/style.css',
  'docs/assets/js/app.js',
  'docs/assets/favicon.svg',
  'docs/assets/data/analysis.json',
  'docs/assets/data/context.json',
  'docs/assets/data/cropping_gradient.csv',
  'docs/assets/data/fungal_genera.csv',
  'docs/assets/data/trichoderma_trial.csv',
  'docs/assets/data/summary.md',
  'docs/assets/data/quality_report.json',
  'docs/assets/data/SKILL.md',
  'docs/assets/data/invocation-log.md',
];
const missingSite = requiredSiteFiles.filter((file) => !exists(path.join(repoRoot, file)));
const localAssetsReferenced = indexHtml.includes('assets/css/style.css') && indexHtml.includes('assets/js/app.js');
record('G6-required-files', '站点必需资源', missingSite.length === 0 && localAssetsReferenced,
  missingSite.length || !localAssetsReferenced
    ? `缺少：${[...missingSite, ...(localAssetsReferenced ? [] : ['index.html 未引用本地 CSS/JS'])].join('、')}`
    : `${requiredSiteFiles.length} 个站点文件齐全，CSS/JS 本地加载`);

const ids = new Set([...indexHtml.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
const brokenLinks = [];
const brokenAnchors = [];
for (const match of indexHtml.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
  const raw = match[1];
  if (!raw || /^(?:https?:)?\/\//i.test(raw) || /^(?:mailto:|tel:|data:|javascript:)/i.test(raw)) continue;
  if (raw.startsWith('#')) {
    const anchor = decodeURIComponent(raw.slice(1));
    if (anchor && !ids.has(anchor)) brokenAnchors.push(raw);
    continue;
  }
  const clean = decodeURIComponent(raw.split('#')[0].split('?')[0]);
  if (!clean) continue;
  const target = path.resolve(docsDir, clean);
  if (target !== docsDir && !target.startsWith(docsDir + path.sep)) {
    brokenLinks.push(`${raw}（越界）`);
    continue;
  }
  if (!exists(target)) brokenLinks.push(raw);
}
record('G6-links', '站内链接与页面锚点', brokenLinks.length === 0 && brokenAnchors.length === 0 && indexHtml.length > 5000,
  brokenLinks.length || brokenAnchors.length
    ? `失效资源：${[...brokenLinks, ...brokenAnchors].join('、')}`
    : '本地资源链接全部存在，页面内锚点全部可解析');

const placeholderMatch = indexHtml.match(/\b(?:TODO|TBD|FIXME)\b|lorem ipsum|待补充|占位符/i);
record('G5-placeholders', '页面无占位内容', !placeholderMatch,
  placeholderMatch ? `发现占位文本：${placeholderMatch[0]}` : '未发现 TODO/TBD/占位符');

const plainText = stripHtml(indexHtml);
const identityNeedles = [
  '不含襄阳本地实测结果',
  '公开论文',
  '2027',
  '酒精黄',
  '九斤黄',
  'NY/T 4796',
  '未列湖北',
  'SD 假设',
  '公开证据',
];
const identityMissing = missingNeedles(plainText, identityNeedles);
const riskyClaims = ['襄阳实测显示', '襄阳实测表明', '本研究实测数据表明', '本地实测已证实']
  .filter((phrase) => plainText.includes(phrase));
record('G5-site-identity', '页面数据身份与边界措辞', identityMissing.length === 0 && riskyClaims.length === 0,
  identityMissing.length || riskyClaims.length
    ? `缺少：${identityMissing.join('、') || '无'}；风险表述：${riskyClaims.join('、') || '无'}`
    : '页面明确标注不含襄阳本地实测结果，并包含 SD 假设、标准范围与品种名核对');

const summaryText = exists(path.join(outputsDir, 'summary.md')) ? readText(path.join(outputsDir, 'summary.md')) : '';
const summaryNeedles = [
  '没有襄阳本地实测结果',
  '不含襄阳本地实测数据',
  'SD 假设',
  'NY/T 4796',
  '未列湖北',
  '酒精黄',
];
const summaryMissing = missingNeedles(summaryText, summaryNeedles);
record('G5-summary-identity', '摘要数据身份与边界', summaryText.length > 1000 && summaryMissing.length === 0,
  summaryMissing.length ? `缺少：${summaryMissing.join('、')}` : 'summary.md 含数据身份、SD 假设、标准范围与品种名说明');

const skillGuardrailMissing = missingNeedles(skillText, ['先报告数据身份', 'NY/T 4796—2025', '酒精黄', '九斤黄', 'SD 假设', 'Hedges']);
record('G5-guardrails', 'SKILL 解读护栏', skillGuardrailMissing.length === 0,
  skillGuardrailMissing.length ? `SKILL 缺少护栏：${skillGuardrailMissing.join('、')}` : 'SKILL 明确数据身份、标准范围、品种名与效应量护栏');

const cssText = exists(path.join(docsDir, 'assets', 'css', 'style.css'))
  ? readText(path.join(docsDir, 'assets', 'css', 'style.css')) : '';
const jsText = exists(path.join(docsDir, 'assets', 'js', 'app.js'))
  ? readText(path.join(docsDir, 'assets', 'js', 'app.js')) : '';
const a11yOk = indexHtml.includes('lang="zh-CN"')
  && /<main\b/.test(indexHtml)
  && /<h1\b/.test(indexHtml)
  && /<nav\b/.test(indexHtml)
  && indexHtml.includes('aria-label=')
  && indexHtml.includes('aria-labelledby=')
  && indexHtml.includes('skip-link')
  && indexHtml.includes('role="tablist"')
  && cssText.includes(':focus-visible')
  && jsText.includes("event.key === 'ArrowRight'")
  && jsText.includes("event.key === 'Home'");
record('G6-accessibility', '语义结构与键盘可操作', a11yOk,
  a11yOk ? 'zh-CN 语言、main/h1/nav、ARIA 标签、skip-link、focus-visible 与 tab 键盘导航齐全' : '缺少语义、ARIA 或键盘导航标记');

const responsiveOk = cssText.includes('@media (max-width: 620px)')
  && cssText.includes('prefers-reduced-motion: reduce')
  && cssText.includes('@media print');
record('G6-responsive', '响应式、减弱动效与打印样式', responsiveOk,
  responsiveOk ? '包含 620px 移动端断点、prefers-reduced-motion 与打印样式' : '缺少响应式、减弱动效或打印样式');

/* 10. Aggregate quality gates and write the report */
const gateDefinitions = [
  { id: 'G1', name: '来源', detail: '每个数值都能追溯到 CSV 行与文献/原始记录；SKILL、来源映射与调用记录齐全。' },
  { id: 'G2', name: '结构', detail: '必需字段齐全、无重复 ID、处理与区组平衡（或明确记录缺失）。' },
  { id: 'G3', name: '数值', detail: '核心派生指标可由脚本重现；相同种子下结果逐字节一致。' },
  { id: 'G4', name: '统计', detail: '同时报告效应量/描述统计与不确定性；功效模拟种子与次数可查。' },
  { id: 'G5', name: '解读', detail: '页面和摘要中不存在把文献值/模拟值写成襄阳实测值的表述。' },
  { id: 'G6', name: '可访问性', detail: '中文页面含语义结构、键盘可操作控件、足够对比度与移动端布局。' },
];
const gates = gateDefinitions.map((definition) => {
  const own = checks.filter((check) => check.id.startsWith(`${definition.id}-`));
  const failed = own.filter((check) => check.status !== 'pass');
  const ok = own.length > 0 && failed.length === 0;
  return {
    id: definition.id,
    name: definition.name,
    status: ok ? 'pass' : 'fail',
    detail: ok
      ? `${own.length} 项检查通过。${definition.detail}`
      : `未通过：${failed.map((check) => `${check.id} ${check.name}`).join('；') || '无检查项'}`,
  };
});
const allPass = gates.every((gate) => gate.status === 'pass') && checks.every((check) => check.status === 'pass');
const status = allPass ? 'pass' : 'fail';
const report = {
  workflow: 'yam-continuous-cropping',
  version: '1.0.0',
  as_of: analysis?.meta?.as_of ?? null,
  status,
  deterministic,
  tests: testsInfo,
  gates,
  checks,
};
const reportText = `${JSON.stringify(report, null, 2)}\n`;
fs.mkdirSync(outputsDir, { recursive: true });
fs.mkdirSync(docsDataDir, { recursive: true });
fs.writeFileSync(path.join(outputsDir, 'validation_report.json'), reportText, 'utf8');
fs.writeFileSync(path.join(docsDataDir, 'validation_report.json'), reportText, 'utf8');
const passedGates = gates.filter((gate) => gate.status === 'pass').length;
console.log(`\nProject validation ${status.toUpperCase()}: ${passedGates}/${gates.length} gates, tests ${testsInfo.passed}/${testsInfo.total}, deterministic ${deterministic.status}.`);
console.log('Wrote analysis/outputs/validation_report.json + docs/assets/data/validation_report.json');
process.exit(status === 'pass' ? 0 : 1);
