import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mean, sd, quantile, fSurvival, tTwoSidedP, hedgesG, analyzeOneWayRCBD,
  analyzeFactorialRCBD, randomizeRCBD, randomizeFactorial, oneWayANOVA,
} from '../skills/yam-continuous-cropping/scripts/lib/stats.mjs';
import { analyzeTrialRows } from '../skills/yam-continuous-cropping/scripts/analyze-trial.mjs';

const closeTo = (actual, expected, tolerance = 1e-8) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} not within ${tolerance} of ${expected}`);

test('descriptive statistics are exact on a small sample', () => {
  const values = [2, 4, 4, 4, 5, 5, 7, 9];
  closeTo(mean(values), 5);
  closeTo(sd(values), Math.sqrt(32 / 7));
  closeTo(quantile(values, 0.25), 4);
  closeTo(quantile(values, 0.5), 4.5);
  closeTo(quantile(values, 0.75), 5.5);
});

test('F and t survival functions match published critical values', () => {
  closeTo(fSurvival(3.682320344, 2, 15), 0.05, 2e-7);
  closeTo(fSurvival(4.102821015, 2, 10), 0.05, 2e-7);
  closeTo(tTwoSidedP(2.131449546, 15), 0.05, 2e-7);
  closeTo(tTwoSidedP(1.96, 100000), 0.05, 2e-4);
});

test('Hedges g applies small-sample correction and gives a symmetric interval', () => {
  const result = hedgesG({ mean: 10, sd: 2, n: 4 }, { mean: 8, sd: 2, n: 4 });
  const correction = 1 - 3 / (4 * 8 - 9);
  closeTo(result.g, correction);
  closeTo(result.pooledSd, 2);
  closeTo((result.ci95Low + result.ci95High) / 2, result.g);
  assert.ok(result.ci95Low < result.g && result.g < result.ci95High);
});

function makeRCBD(treatments, blocks, effectFn, noiseSeed = 0) {
  const rows = [];
  let counter = 0;
  for (let b = 0; b < blocks; b += 1) {
    for (let t = 0; t < treatments; t += 1) {
      counter += 1;
      const noise = Math.sin(noiseSeed + counter * 1.7) * 0.6;
      rows.push({ block: `B${b + 1}`, treatment: `T${t + 1}`, value: 50 + effectFn(t, b) + noise });
    }
  }
  return rows;
}

test('RCBD one-way analysis recovers treatment differences and balanced block effects', () => {
  const rows = makeRCBD(3, 4, (treatment, block) => treatment * 12 + block * 3);
  const result = analyzeOneWayRCBD(rows);
  assert.equal(result.treatments.length, 3);
  assert.equal(result.n, 12);
  closeTo(result.treatments[0].mean, mean(rows.filter((row) => row.treatment === 'T1').map((row) => row.value)));
  assert.ok(result.treatmentTest.p < 0.001);
  assert.ok(result.treatmentTest.f > 100);
  assert.ok(result.treatmentTest.partialEtaSquared > 0.9);
  assert.equal(result.pairwise.length, 3);
  for (const pair of result.pairwise) {
    assert.ok(pair.pHolm >= pair.p && pair.pHolm <= 1);
  }
  const direct = oneWayANOVA(['T1', 'T2', 'T3'].map((treatment) => rows.filter((row) => row.treatment === treatment).map((row) => row.value)));
  assert.ok(direct.f > 0);
});

test('2x3 factorial analysis performs Type III nested tests', () => {
  const rows = [];
  let counter = 0;
  const effects = { 'D0|M0': 100, 'D0|M1': 112, 'D0|M2': 115, 'D1|M0': 114, 'D1|M1': 137, 'D1|M2': 143 };
  for (let block = 0; block < 4; block += 1) {
    for (const disinfection of ['D0', 'D1']) {
      for (const inoculant of ['M0', 'M1', 'M2']) {
        counter += 1;
        rows.push({
          block: `B${block + 1}`,
          disinfection,
          inoculant,
          value: effects[`${disinfection}|${inoculant}`] + block * 2 + Math.sin(counter) * 0.5,
        });
      }
    }
  }
  const result = analyzeFactorialRCBD(rows);
  assert.equal(result.n, 24);
  assert.equal(result.cells.length, 6);
  assert.ok(result.factorA.p < 0.001);
  assert.ok(result.factorB.p < 0.001);
  assert.ok(result.factorA.partialEtaSquared > 0.8);
  assert.ok(result.interaction.df1 === 2);
});

test('randomized layouts are reproducible and balanced within every block', () => {
  const first = randomizeRCBD(['V', 'U', 'S'], 4, 20261216);
  const second = randomizeRCBD(['V', 'U', 'S'], 4, 20261216);
  assert.deepEqual(first, second);
  for (let block = 1; block <= 4; block += 1) {
    const codes = first.filter((plot) => plot.block === `B0${block}`).map((plot) => plot.treatment).sort();
    assert.deepEqual(codes, ['S', 'U', 'V']);
  }
  const cells = ['D0|M0', 'D0|M1', 'D0|M2', 'D1|M0', 'D1|M1', 'D1|M2'].map((cell) => {
    const [disinfection, inoculant] = cell.split('|');
    return { disinfection, inoculant };
  });
  const factorial = randomizeFactorial(cells, 4, 20261217);
  assert.deepEqual(factorial, randomizeFactorial(cells, 4, 20261217));
  for (let block = 1; block <= 4; block += 1) {
    const blockCells = factorial.filter((plot) => plot.block === `B0${block}`).map((plot) => plot.cell).sort();
    assert.deepEqual(blockCells, ['D0×M0', 'D0×M1', 'D0×M2', 'D1×M0', 'D1×M1', 'D1×M2'].sort());
  }
});

function syntheticFieldRows() {
  const rows = [];
  const yields = { V: [4200, 4380, 4010, 4260], U: [4850, 5120, 4700, 4980], S: [5130, 5410, 4890, 5260] };
  const codes = ['V', 'U', 'S'];
  for (let block = 0; block < 4; block += 1) {
    for (const code of codes) {
      const yieldValue = yields[code][block];
      rows.push({
        plot_id: `B0${block + 1}-${code}`,
        block: `B0${block + 1}`,
        treatment: code,
        year: '2027',
        cultivar: '酒精黄',
        cultivation_mode: code,
        disinfection: '',
        inoculant: '',
        inoculant_dose: '',
        marketable_yield_kg_per_mu: String(yieldValue),
        total_yield_kg_per_mu: String(yieldValue + 500),
        commodity_rate_pct: String((yieldValue / (yieldValue + 500)) * 100),
        malformation_rate_pct: code === 'V' ? '8.0' : '4.0',
        root_knot_index: code === 'V' ? '18.5' : '11.0',
        plant_height_cm: '210',
        harvest_labor_h: code === 'V' ? '18' : '12',
        notes: 'synthetic test fixture',
      });
    }
  }
  return rows;
}

test('local trial analyzer returns RCBD results for a synthetic balanced field book', () => {
  const rows = syntheticFieldRows();
  const { analysis, quality } = analyzeTrialRows(rows);
  assert.equal(quality.status, 'pass');
  assert.equal(analysis.design.treatments.length, 3);
  assert.equal(analysis.design.blocks.length, 4);
  assert.ok(analysis.outcomes.marketable_yield_kg_per_mu.treatmentTest.p < 0.01);
  assert.equal(analysis.outcomes.marketable_yield_kg_per_mu.treatments.find((group) => group.treatment === 'S').mean, 5172.5);
  assert.deepEqual(analysis.outliers, []);
});

test('local trial analyzer blocks unbalanced or incomplete data', () => {
  const rows = syntheticFieldRows().slice(0, -1);
  const { quality } = analyzeTrialRows(rows);
  assert.equal(quality.status, 'fail');
  assert.ok(quality.issues.some((issue) => issue.startsWith('Unbalanced design')));
});

