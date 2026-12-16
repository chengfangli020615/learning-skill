export function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

export function mean(values) {
  if (values.length === 0) return Number.NaN;
  return sum(values) / values.length;
}

export function variance(values) {
  if (values.length < 2) return Number.NaN;
  const average = mean(values);
  return sum(values.map((value) => (value - average) ** 2)) / (values.length - 1);
}

export function sd(values) {
  return Math.sqrt(variance(values));
}

export function quantile(values, probability) {
  if (values.length === 0) return Number.NaN;
  const ordered = [...values].sort((a, b) => a - b);
  const position = (ordered.length - 1) * probability;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return ordered[lower];
  return ordered[lower] + (ordered[upper] - ordered[lower]) * (position - lower);
}

export function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalRandom(random) {
  let first = random();
  let second = random();
  while (first <= Number.EPSILON) first = random();
  while (second <= Number.EPSILON) second = random();
  return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * second);
}

export function shuffle(values, random) {
  const copy = [...values];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

export function logGamma(value) {
  const coefficients = [
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (value < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * value)) - logGamma(1 - value);
  const shifted = value - 1;
  let series = 0.99999999999980993;
  for (let index = 0; index < coefficients.length; index += 1) {
    series += coefficients[index] / (shifted + index + 1);
  }
  const t = shifted + coefficients.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(series);
}

function betaContinuedFraction(x, a, b) {
  const maxIterations = 300;
  const epsilon = 3e-14;
  const tiny = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < tiny) d = tiny;
  d = 1 / d;
  let h = d;
  for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
    const m = iteration;
    const m2 = 2 * m;
    let numerator = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + numerator * d;
    if (Math.abs(d) < tiny) d = tiny;
    c = 1 + numerator / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    h *= d * c;
    numerator = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + numerator * d;
    if (Math.abs(d) < tiny) d = tiny;
    c = 1 + numerator / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < epsilon) break;
  }
  return h;
}

export function incompleteBeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const logTerm = logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x);
  const term = Math.exp(logTerm);
  if (x < (a + 1) / (a + b + 2)) return (term * betaContinuedFraction(x, a, b)) / a;
  return 1 - (term * betaContinuedFraction(1 - x, b, a)) / b;
}

function incompleteBetaTail(x, a, b) {
  if (x <= 0) return 1;
  if (x >= 1) return 0;
  const logTerm = logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x);
  const term = Math.exp(logTerm);
  if (x < (a + 1) / (a + b + 2)) return 1 - (term * betaContinuedFraction(x, a, b)) / a;
  return (term * betaContinuedFraction(1 - x, b, a)) / b;
}

export function fSurvival(fValue, df1, df2) {
  if (!Number.isFinite(fValue) || fValue <= 0) return 1;
  const x = (df1 * fValue) / (df1 * fValue + df2);
  return Math.max(0, Math.min(1, incompleteBetaTail(x, df1 / 2, df2 / 2)));
}

export function tTwoSidedP(tValue, df) {
  if (!Number.isFinite(tValue)) return 0;
  const x = df / (df + tValue * tValue);
  return Math.max(0, Math.min(1, incompleteBeta(x, df / 2, 0.5)));
}

export function transpose(matrix) {
  return matrix[0].map((_, column) => matrix.map((row) => row[column]));
}

export function matMul(left, right) {
  const rightColumns = right[0].length;
  const shared = right.length;
  return left.map((row) => {
    const result = new Array(rightColumns).fill(0);
    for (let k = 0; k < shared; k += 1) {
      const coefficient = row[k];
      for (let j = 0; j < rightColumns; j += 1) result[j] += coefficient * right[k][j];
    }
    return result;
  });
}

export function matVec(matrix, vector) {
  return matrix.map((row) => row.reduce((total, value, index) => total + value * vector[index], 0));
}

export function invert(matrix) {
  const size = matrix.length;
  const augmented = matrix.map((row, index) => [
    ...row.map(Number),
    ...Array.from({ length: size }, (_, column) => (column === index ? 1 : 0)),
  ]);

  for (let pivot = 0; pivot < size; pivot += 1) {
    let bestRow = pivot;
    for (let row = pivot + 1; row < size; row += 1) {
      if (Math.abs(augmented[row][pivot]) > Math.abs(augmented[bestRow][pivot])) bestRow = row;
    }
    if (Math.abs(augmented[bestRow][pivot]) < 1e-11) throw new Error('Design matrix is singular');
    [augmented[pivot], augmented[bestRow]] = [augmented[bestRow], augmented[pivot]];
    const divisor = augmented[pivot][pivot];
    augmented[pivot] = augmented[pivot].map((value) => value / divisor);
    for (let row = 0; row < size; row += 1) {
      if (row === pivot) continue;
      const factor = augmented[row][pivot];
      if (factor === 0) continue;
      augmented[row] = augmented[row].map((value, column) => value - factor * augmented[pivot][column]);
    }
  }

  return augmented.map((row) => row.slice(size));
}

export function prepareOLS(design) {
  const rows = design.length;
  const columns = design[0].length;
  const transposed = transpose(design);
  const xtx = matMul(transposed, design);
  const inverse = invert(xtx);
  return {
    design,
    inverse,
    projector: matMul(inverse, transposed),
    n: rows,
    p: columns,
    df: rows - columns,
  };
}

export function fitPrepared(prepared, response) {
  const coefficients = matVec(prepared.projector, response);
  let sse = 0;
  for (let row = 0; row < prepared.n; row += 1) {
    const prediction = prepared.design[row].reduce((total, value, column) => total + value * coefficients[column], 0);
    const residual = response[row] - prediction;
    sse += residual * residual;
  }
  return {
    coefficients,
    sse,
    df: prepared.df,
    mse: prepared.df > 0 ? sse / prepared.df : Number.NaN,
  };
}

export function nestedF(fullFit, reducedFit) {
  const numeratorDf = reducedFit.df - fullFit.df;
  if (numeratorDf <= 0) return { f: Number.NaN, df1: 0, df2: fullFit.df, p: Number.NaN, partialEtaSquared: Number.NaN };
  const numerator = (reducedFit.sse - fullFit.sse) / numeratorDf;
  const denominator = fullFit.mse;
  const fValue = Math.max(0, numerator / denominator);
  return {
    f: fValue,
    df1: numeratorDf,
    df2: fullFit.df,
    p: fSurvival(fValue, numeratorDf, fullFit.df),
    partialEtaSquared: numeratorDf * fValue / (numeratorDf * fValue + fullFit.df),
  };
}

function uniqueInOrder(values) {
  return [...new Set(values)];
}

export function buildOneWayRCBD(records, treatmentKey = 'treatment', blockKey = 'block') {
  const treatments = uniqueInOrder(records.map((record) => record[treatmentKey]));
  const blocks = uniqueInOrder(records.map((record) => record[blockKey]));
  const columns = [['intercept']];
  for (let index = 1; index < treatments.length; index += 1) columns.push(['treatment', treatments[index]]);
  const treatmentColumns = columns.map((_, index) => index).slice(1, treatments.length);
  for (let index = 1; index < blocks.length; index += 1) columns.push(['block', blocks[index]]);
  const blockColumns = columns.map((_, index) => index).slice(treatments.length);

  const design = records.map((record) => {
    const row = [1];
    for (let index = 1; index < treatments.length; index += 1) row.push(record[treatmentKey] === treatments[index] ? 1 : 0);
    for (let index = 1; index < blocks.length; index += 1) row.push(record[blockKey] === blocks[index] ? 1 : 0);
    return row;
  });
  const response = records.map((record) => record.value);
  const full = prepareOLS(design);
  const noTreatment = prepareOLS(design.map((row) => row.filter((_, index) => !treatmentColumns.includes(index))));
  const noBlock = prepareOLS(design.map((row) => row.filter((_, index) => !blockColumns.includes(index))));
  return { treatments, blocks, design, response, full, noTreatment, noBlock };
}

export function analyzeOneWayRCBD(records, options = {}) {
  const { treatmentKey = 'treatment', blockKey = 'block', labels = null } = options;
  const prepared = buildOneWayRCBD(records, treatmentKey, blockKey);
  const fullFit = fitPrepared(prepared.full, prepared.response);
  const reducedFit = fitPrepared(prepared.noTreatment, prepared.response);
  const blockFit = fitPrepared(prepared.noBlock, prepared.response);

  const groups = prepared.treatments.map((treatment) => ({
    treatment,
    label: labels?.[treatment] ?? treatment,
    values: records.filter((record) => record[treatmentKey] === treatment).map((record) => record.value),
  }));
  groups.forEach((group) => {
    group.n = group.values.length;
    group.mean = mean(group.values);
    group.sd = group.values.length > 1 ? sd(group.values) : 0;
    group.se = group.n > 1 ? group.sd / Math.sqrt(group.n) : 0;
  });

  const mse = fullFit.mse;
  const errorDf = fullFit.df;
  const totalMean = mean(prepared.response);
  const totalSs = sum(prepared.response.map((value) => (value - totalMean) ** 2));
  const pairs = [];
  for (let i = 0; i < groups.length; i += 1) {
    for (let j = i + 1; j < groups.length; j += 1) {
      const difference = groups[i].mean - groups[j].mean;
      const standardError = Math.sqrt(mse * (1 / groups[i].n + 1 / groups[j].n));
      const tValue = standardError > 0 ? difference / standardError : 0;
      pairs.push({ left: groups[i].treatment, right: groups[j].treatment, difference, standardError, t: tValue, p: tTwoSidedP(tValue, errorDf) });
    }
  }
  const ordered = [...pairs].sort((a, b) => a.p - b.p);
  let runningAdjusted = 0;
  ordered.forEach((pair, index) => {
    runningAdjusted = Math.max(runningAdjusted, Math.min(1, pair.p * (ordered.length - index)));
    pair.pHolm = runningAdjusted;
  });

  const treatmentTest = nestedF(fullFit, reducedFit);
  return {
    model: 'RCBD one-way ANOVA',
    n: records.length,
    treatments: groups,
    treatmentTest: {
      ...treatmentTest,
      omegaSquared: Math.max(0, (treatmentTest.f * treatmentTest.df1 * (fullFit.mse) - treatmentTest.df1 * fullFit.mse) / (totalSs + fullFit.mse)),
    },
    blockTest: nestedF(fullFit, blockFit),
    errorMse: mse,
    errorDf,
    pairwise: pairs,
  };
}

export function buildFactorialRCBD(records, factorAKey = 'disinfection', factorBKey = 'inoculant', blockKey = 'block') {
  const levelsA = uniqueInOrder(records.map((record) => record[factorAKey]));
  const levelsB = uniqueInOrder(records.map((record) => record[factorBKey]));
  const blocks = uniqueInOrder(records.map((record) => record[blockKey]));
  const groups = { intercept: [0], A: [], B: [], interaction: [], block: [] };
  let columnIndex = 1;

  for (let index = 1; index < levelsA.length; index += 1) groups.A.push(columnIndex++);
  for (let index = 1; index < levelsB.length; index += 1) groups.B.push(columnIndex++);
  for (let a = 1; a < levelsA.length; a += 1) {
    for (let b = 1; b < levelsB.length; b += 1) groups.interaction.push(columnIndex++);
  }
  for (let index = 1; index < blocks.length; index += 1) groups.block.push(columnIndex++);

  const design = records.map((record) => {
    const row = [1];
    for (let index = 1; index < levelsA.length; index += 1) row.push(record[factorAKey] === levelsA[index] ? 1 : 0);
    for (let index = 1; index < levelsB.length; index += 1) row.push(record[factorBKey] === levelsB[index] ? 1 : 0);
    for (let a = 1; a < levelsA.length; a += 1) {
      for (let b = 1; b < levelsB.length; b += 1) {
        row.push(record[factorAKey] === levelsA[a] && record[factorBKey] === levelsB[b] ? 1 : 0);
      }
    }
    for (let index = 1; index < blocks.length; index += 1) row.push(record[blockKey] === blocks[index] ? 1 : 0);
    return row;
  });
  const response = records.map((record) => record.value);
  const drop = (indices) => prepareOLS(design.map((row) => row.filter((_, index) => !indices.includes(index))));
  return {
    levelsA,
    levelsB,
    blocks,
    design,
    response,
    full: prepareOLS(design),
    noA: drop([...groups.A, ...groups.interaction]),
    noB: drop([...groups.B, ...groups.interaction]),
    noInteraction: drop(groups.interaction),
    noBlock: drop(groups.block),
  };
}

export function analyzeFactorialRCBD(records, options = {}) {
  const { factorAKey = 'disinfection', factorBKey = 'inoculant', blockKey = 'block' } = options;
  const prepared = buildFactorialRCBD(records, factorAKey, factorBKey, blockKey);
  const fullFit = fitPrepared(prepared.full, prepared.response);
  const cells = [];
  for (const levelA of prepared.levelsA) {
    for (const levelB of prepared.levelsB) {
      const values = records
        .filter((record) => record[factorAKey] === levelA && record[factorBKey] === levelB)
        .map((record) => record.value);
      cells.push({ levelA, levelB, n: values.length, mean: mean(values), sd: values.length > 1 ? sd(values) : 0 });
    }
  }
  return {
    model: 'RCBD factorial ANOVA (Type III nested F tests)',
    n: records.length,
    levelsA: prepared.levelsA,
    levelsB: prepared.levelsB,
    blocks: prepared.blocks,
    cells,
    factorA: nestedF(fullFit, fitPrepared(prepared.noA, prepared.response)),
    factorB: nestedF(fullFit, fitPrepared(prepared.noB, prepared.response)),
    interaction: nestedF(fullFit, fitPrepared(prepared.noInteraction, prepared.response)),
    block: nestedF(fullFit, fitPrepared(prepared.noBlock, prepared.response)),
    errorMse: fullFit.mse,
    errorDf: fullFit.df,
  };
}

export function oneWayANOVA(groups) {
  const all = groups.flat();
  const grandMean = mean(all);
  const ssBetween = sum(groups.map((group) => group.length * (mean(group) - grandMean) ** 2));
  const ssWithin = sum(groups.map((group) => sum(group.map((value) => (value - mean(group)) ** 2))));
  const dfBetween = groups.length - 1;
  const dfWithin = all.length - groups.length;
  const msBetween = ssBetween / dfBetween;
  const msWithin = ssWithin / dfWithin;
  const fValue = msWithin === 0 ? Number.POSITIVE_INFINITY : msBetween / msWithin;
  return {
    f: fValue,
    df1: dfBetween,
    df2: dfWithin,
    p: fSurvival(fValue, dfBetween, dfWithin),
    msBetween,
    msWithin,
    ssBetween,
    ssWithin,
    etaSquared: ssBetween / (ssBetween + ssWithin),
  };
}

export function hedgesG(treatment, control) {
  const { mean: mean1, sd: sd1, n: n1 } = treatment;
  const { mean: mean2, sd: sd2, n: n2 } = control;
  const pooledVariance = ((n1 - 1) * sd1 ** 2 + (n2 - 1) * sd2 ** 2) / (n1 + n2 - 2);
  const correction = 1 - 3 / (4 * (n1 + n2) - 9);
  const g = correction * (mean1 - mean2) / Math.sqrt(pooledVariance);
  const varianceG = (n1 + n2) / (n1 * n2) + (g * g) / (2 * (n1 + n2));
  const standardError = Math.sqrt(varianceG);
  return {
    g,
    se: standardError,
    ci95Low: g - 1.96 * standardError,
    ci95High: g + 1.96 * standardError,
    pooledSd: Math.sqrt(pooledVariance),
    correction,
  };
}

export function pearsonCorrelation(xs, ys) {
  const xMean = mean(xs);
  const yMean = mean(ys);
  let numerator = 0;
  let xSum = 0;
  let ySum = 0;
  for (let index = 0; index < xs.length; index += 1) {
    const dx = xs[index] - xMean;
    const dy = ys[index] - yMean;
    numerator += dx * dy;
    xSum += dx * dx;
    ySum += dy * dy;
  }
  return numerator / Math.sqrt(xSum * ySum);
}

export function randomizeRCBD(treatments, blocks, seed) {
  const random = mulberry32(seed);
  const layout = [];
  for (let block = 1; block <= blocks; block += 1) {
    const order = shuffle(treatments, random);
    order.forEach((treatment, position) => {
      layout.push({ block: `B${String(block).padStart(2, '0')}`, position: position + 1, plotId: `B${String(block).padStart(2, '0')}-${position + 1}`, treatment });
    });
  }
  return layout;
}

export function randomizeFactorial(cells, blocks, seed) {
  const random = mulberry32(seed);
  const layout = [];
  for (let block = 1; block <= blocks; block += 1) {
    const order = shuffle(cells, random);
    order.forEach((cell, position) => {
      layout.push({
        block: `B${String(block).padStart(2, '0')}`,
        position: position + 1,
        plotId: `B${String(block).padStart(2, '0')}-${position + 1}`,
        disinfection: cell.disinfection,
        inoculant: cell.inoculant,
        cell: `${cell.disinfection}×${cell.inoculant}`,
      });
    });
  }
  return layout;
}

export function simulateOneWayRCBD({ blocks, effects, cv, sims = 1200, alpha = 0.05, seed = 20261216 }) {
  const treatments = effects.map((_, index) => `T${index + 1}`);
  const records = [];
  for (let block = 1; block <= blocks; block += 1) {
    treatments.forEach((treatment) => records.push({ treatment, block: `B${block}`, value: 0 }));
  }
  const prepared = buildOneWayRCBD(records);
  const random = mulberry32(seed);
  let significant = 0;
  const blockSd = cv * 100 * 0.5;
  const errorSd = cv * 100;
  for (let simulation = 0; simulation < sims; simulation += 1) {
    const blockEffects = Array.from({ length: blocks }, () => normalRandom(random) * blockSd);
    const response = prepared.response.map((_, index) => {
      const blockIndex = Math.floor(index / treatments.length);
      const treatmentIndex = index % treatments.length;
      return 100 * effects[treatmentIndex] + blockEffects[blockIndex] + normalRandom(random) * errorSd;
    });
    const full = fitPrepared(prepared.full, response);
    const reduced = fitPrepared(prepared.noTreatment, response);
    if (nestedF(full, reduced).p < alpha) significant += 1;
  }
  return { power: significant / sims, sims, significant };
}

export function simulateFactorialRCBD({ blocks, maxLift, cv, sims = 1200, alpha = 0.05, seed = 20261217 }) {
  const levelsA = ['D0', 'D1'];
  const levelsB = ['M0', 'M1', 'M2'];
  const cellEffects = {
    'D0|M0': 1,
    'D0|M1': 1 + 0.5 * maxLift,
    'D0|M2': 1 + 0.6 * maxLift,
    'D1|M0': 1 + 0.6 * maxLift,
    'D1|M1': 1 + 0.6 * maxLift + 0.5 * maxLift + 0.35 * maxLift,
    'D1|M2': 1 + 0.6 * maxLift + 0.6 * maxLift + 0.42 * maxLift,
  };
  const records = [];
  for (let block = 1; block <= blocks; block += 1) {
    for (const disinfection of levelsA) {
      for (const inoculant of levelsB) records.push({ disinfection, inoculant, block: `B${block}`, value: 0 });
    }
  }
  const prepared = buildFactorialRCBD(records);
  const random = mulberry32(seed);
  const counts = { disinfection: 0, inoculant: 0, interaction: 0 };
  const blockSd = cv * 100 * 0.5;
  const errorSd = cv * 100;
  for (let simulation = 0; simulation < sims; simulation += 1) {
    const blockEffects = Array.from({ length: blocks }, () => normalRandom(random) * blockSd);
    const response = records.map((record, index) => {
      const blockIndex = Math.floor(index / 6);
      const base = 100 * cellEffects[`${record.disinfection}|${record.inoculant}`];
      return base + blockEffects[blockIndex] + normalRandom(random) * errorSd;
    });
    const full = fitPrepared(prepared.full, response);
    if (nestedF(full, fitPrepared(prepared.noA, response)).p < alpha) counts.disinfection += 1;
    if (nestedF(full, fitPrepared(prepared.noB, response)).p < alpha) counts.inoculant += 1;
    if (nestedF(full, fitPrepared(prepared.noInteraction, response)).p < alpha) counts.interaction += 1;
  }
  return {
    disinfection: counts.disinfection / sims,
    inoculant: counts.inoculant / sims,
    interaction: counts.interaction / sims,
    sims,
  };
}

