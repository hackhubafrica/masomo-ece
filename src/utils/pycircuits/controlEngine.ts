// Pure TypeScript port of PyCircuits control engines:
// - LTI State-Space & Transfer Function conversions + Faddeev-LeVerrier (`linear_systems.py`, `analysis/plant.py`)
// - Stability verdicts, Bode Margins, Nyquist contour, Root Locus (`analysis/*.py`)
// - Ziegler-Nichols, Ackermann Pole Placement, Hamiltonian CARE LQR (`design/*.py`)
// - Block diagram interconnection engine (`interconnect.py`)

import {
  c,
  cAbs,
  cArgDeg,
  cAdd,
  cDiv,
  cMul,
  Cplx,
  cSub,
  eye,
  matAdd,
  matMul,
  matrixEigenvalues,
  matrixRank,
  matVec,
  orderRealSchurStableFirst,
  polyAdd,
  polyEvalComplex,
  polyFromRoots,
  polyMul,
  polyRoots,
  polyTrim,
  realSchur,
  solveComplex,
  solveReal,
  solveRealMulti,
  transpose,
  zeros,
} from './linalg';

// ============================================================================
// DATA MODELS & PLANT NORMALIZATION
// ============================================================================

export interface StateSpaceModel {
  A: number[][];
  B: number[][];
  C: number[][];
  D: number[][];
  stateCount: number;
}

export interface PlantReport {
  order: number;
  numerator: number[];
  denominator: number[];
  poles: Cplx[];
  zeros: Cplx[];
  dcGain: number | null;
}

export interface StabilityResult {
  biboStable: boolean;
  asymptoticStable: boolean;
  classification: 'asymptotically_stable' | 'marginally_stable' | 'unstable';
  poles: Cplx[];
  eigenvalues: Cplx[];
  maxRealPart: number;
  summary: string;
}

export interface MarginResult {
  frequenciesRadS: number[];
  magnitudeDb: number[];
  phaseDeg: number[];
  gainMargin: number | null;
  gainMarginDb: number | null;
  phaseMarginDeg: number | null;
  gainCrossoverRadS: number | null;
  phaseCrossoverRadS: number | null;
}

export interface NyquistPoint {
  omega: number;
  re: number;
  im: number;
}

export interface NyquistResult {
  positiveBranch: NyquistPoint[];
  negativeBranch: NyquistPoint[];
  encirclementsCw: number;
  hasImaginaryAxisPoles: boolean;
}

export interface RootLocusResult {
  gains: number[];
  branches: Cplx[][];
  openLoopPoles: Cplx[];
  openLoopZeros: Cplx[];
}

export interface StepTrace {
  time: number[];
  output: number[];
}

export interface PIDGains {
  kp: number;
  ki: number;
  kd: number;
}

export interface ZNTuningResult {
  variant: 'ultimate' | 'reaction_curve';
  gains: PIDGains;
  pGains: PIDGains;
  piGains: PIDGains;
  ku: number | null;
  pu: number | null;
  fopdt: { gain: number; timeConstantS: number; deadTimeS: number } | null;
  message: string;
}

export interface StateFeedbackDesignResult {
  method: 'pole_placement' | 'lqr';
  k: number[];
  nbar: number | null;
  controllabilityRank: number;
  openPoles: Cplx[];
  closedPoles: Cplx[];
  riccatiP?: number[][];
  openStep: StepTrace;
  closedStep: StepTrace;
  message: string;
}

export function createStateSpace(
  A: number[][],
  B: number[][],
  C: number[][],
  D: number[][]
): StateSpaceModel {
  const n = A.length;
  if (n === 0 || A.some((r) => r.length !== n)) {
    throw new Error('Matrix A must be non-empty and square.');
  }
  if (B.length !== n || B[0]?.length !== 1) {
    throw new Error('Matrix B must be n x 1 for SISO systems.');
  }
  if (C.length !== 1 || C[0]?.length !== n) {
    throw new Error('Matrix C must be 1 x n for SISO systems.');
  }
  if (D.length !== 1 || D[0]?.length !== 1) {
    throw new Error('Matrix D must be 1 x 1 for SISO systems.');
  }
  return {
    A: A.map((r) => [...r]),
    B: B.map((r) => [...r]),
    C: C.map((r) => [...r]),
    D: D.map((r) => [...r]),
    stateCount: n,
  };
}

export function transferFunctionToStateSpace(rawNum: number[], rawDen: number[]): StateSpaceModel {
  const denTrim = polyTrim(rawDen);
  const numTrim = polyTrim(rawNum);
  const lead = denTrim[0];
  if (Math.abs(lead) <= 1e-14) {
    throw new Error('Denominator leading coefficient cannot be zero.');
  }
  const den = denTrim.map((v) => v / lead);
  const num = numTrim.map((v) => v / lead);

  if (num.length > den.length) {
    throw new Error('Transfer function is improper (numerator degree > denominator degree).');
  }

  const order = den.length - 1;
  if (order === 0) {
    // Static gain wrapped in a decoupled observable zero-input state
    return createStateSpace([[-1]], [[0]], [[0]], [[num[0] ?? 0]]);
  }

  const numPadded = new Array<number>(den.length).fill(0);
  const offset = den.length - num.length;
  for (let i = 0; i < num.length; i++) numPadded[offset + i] = num[i];

  const b0 = numPadded[0];
  const A = zeros(order, order);
  for (let j = 0; j < order; j++) A[0][j] = -den[j + 1];
  for (let i = 1; i < order; i++) A[i][i - 1] = 1;

  const B = zeros(order, 1);
  B[0][0] = 1;

  const C = zeros(1, order);
  for (let j = 0; j < order; j++) {
    C[0][j] = numPadded[j + 1] - b0 * den[j + 1];
  }
  const D = [[b0]];

  return createStateSpace(A, B, C, D);
}

/**
 * Faddeev-LeVerrier recurrence extracts exact SISO transfer function (num, den)
 * from (A, B, C, D).
 */
export function sisoPolynomials(model: StateSpaceModel): { numerator: number[]; denominator: number[] } {
  const n = model.stateCount;
  const A = model.A;
  const B = model.B;
  const C = model.C;
  const Dval = model.D[0][0];

  const den = new Array<number>(n + 1).fill(0);
  den[0] = 1;

  // adj(sI - A) = sum_{k=0}^{n-1} M_k * s^{n-1-k}
  let M = eye(n);
  const numWithoutD = new Array<number>(n + 1).fill(0);

  for (let k = 1; k <= n; k++) {
    // Contribution of M_{k-1} to s^{n-k}: C M_{k-1} B
    const MB = matMul(M, B);
    const cmb = matMul(C, MB)[0][0];
    numWithoutD[k] = cmb;

    const AM = matMul(A, M);
    let tr = 0;
    for (let i = 0; i < n; i++) tr += AM[i][i];
    const ck = -tr / k;
    den[k] = ck;

    if (k < n) {
      const nextM = matAdd(AM, eye(n), ck);
      M = nextM;
    }
  }

  const rawNum = den.map((dCoeff, idx) => numWithoutD[idx] + Dval * dCoeff);
  return {
    numerator: polyTrim(rawNum),
    denominator: polyTrim(den),
  };
}

export function normalizePlant(model: StateSpaceModel): PlantReport {
  const { numerator, denominator } = sisoPolynomials(model);
  const poles = polyRoots(denominator).sort((a, b) => a.re - b.re || a.im - b.im);
  const zRoots = polyRoots(numerator).sort((a, b) => a.re - b.re || a.im - b.im);
  const denAtZero = denominator[denominator.length - 1];
  const numAtZero = numerator[numerator.length - 1];
  const dcGain = Math.abs(denAtZero) > 1e-12 ? numAtZero / denAtZero : null;

  return {
    order: denominator.length - 1,
    numerator,
    denominator,
    poles,
    zeros: zRoots,
    dcGain,
  };
}

export function evaluateSisoResponse(model: StateSpaceModel, omega: number): Cplx {
  const n = model.stateCount;
  const mat: Cplx[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? c(-model.A[i][j], omega) : c(-model.A[i][j], 0)))
  );
  const rhs: Cplx[] = model.B.map((r) => c(r[0], 0));
  const x = solveComplex(mat, rhs);
  let sum = c(model.D[0][0], 0);
  for (let j = 0; j < n; j++) {
    sum = cAdd(sum, cMul(c(model.C[0][j], 0), x[j]));
  }
  return sum;
}

export function simulateStateSpace(
  model: StateSpaceModel,
  timeStep: number,
  stopTime: number,
  inputFn: (t: number) => number,
  initialState?: number[]
): StepTrace {
  const stepCount = Math.min(25_000, Math.max(10, Math.ceil(stopTime / timeStep)));
  const dtActual = stopTime / stepCount;
  const n = model.stateCount;
  let states = initialState ? [...initialState] : new Array<number>(n).fill(0);

  const IminusDtA = matAdd(eye(n), model.A, -dtActual);
  const bVec = model.B.map((r) => r[0]);
  const cVec = model.C[0];
  const dVal = model.D[0][0];

  const evalY = (x: number[], u: number) => {
    let y = dVal * u;
    for (let i = 0; i < n; i++) y += cVec[i] * x[i];
    return y;
  };

  const fullTime: number[] = [0];
  const fullY: number[] = [evalY(states, inputFn(0))];

  for (let k = 0; k < stepCount; k++) {
    const t = Math.min((k + 1) * dtActual, stopTime);
    const dt = t - fullTime[fullTime.length - 1];
    const u = inputFn(t);
    const rhs = states.map((s, i) => s + dt * bVec[i] * u);
    const mat = Math.abs(dt - dtActual) < 1e-12 ? IminusDtA : matAdd(eye(n), model.A, -dt);
    states = solveReal(mat, rhs);
    fullTime.push(t);
    fullY.push(evalY(states, u));
  }

  // Downsample to <= 500 pts
  const stride = Math.max(1, Math.floor(fullTime.length / 500));
  const time: number[] = [];
  const output: number[] = [];
  for (let i = 0; i < fullTime.length; i += stride) {
    time.push(fullTime[i]);
    output.push(fullY[i]);
  }
  if (time[time.length - 1] !== fullTime[fullTime.length - 1]) {
    time.push(fullTime[fullTime.length - 1]);
    output.push(fullY[fullY.length - 1]);
  }
  return { time, output };
}

// ============================================================================
// STABILITY, BODE MARGINS, NYQUIST, ROOT LOCUS
// ============================================================================

export function analyzeStability(model: StateSpaceModel): StabilityResult {
  const report = normalizePlant(model);
  const eigenvalues = matrixEigenvalues(model.A).sort((a, b) => a.re - b.re || a.im - b.im);
  const poles = report.poles;

  const poleReals = poles.map((p) => p.re);
  const eigReals = eigenvalues.map((e) => e.re);
  const maxPoleReal = poleReals.length > 0 ? Math.max(...poleReals) : -1;
  const maxEigReal = eigReals.length > 0 ? Math.max(...eigReals) : -1;

  const biboStable = poleReals.every((re) => re < -1e-9);
  const asymptoticStable = eigReals.every((re) => re < -1e-9);

  let classification: StabilityResult['classification'] = 'asymptotically_stable';
  if (maxEigReal > 1e-9 || maxPoleReal > 1e-9) {
    classification = 'unstable';
  } else if (maxEigReal >= -1e-9 || maxPoleReal >= -1e-9) {
    classification = 'marginally_stable';
  }

  const summary =
    classification === 'asymptotically_stable'
      ? 'Strictly stable: all closed-loop poles lie in the open left-half s-plane (Re < 0).'
      : classification === 'marginally_stable'
      ? 'Marginally stable: one or more poles lie on the imaginary axis (e.g. integrator at s = 0).'
      : 'Unstable: at least one pole lies in the right-half s-plane (Re > 0).';

  return {
    biboStable,
    asymptoticStable,
    classification,
    poles,
    eigenvalues,
    maxRealPart: Math.max(maxPoleReal, maxEigReal),
    summary,
  };
}

function logspace(expMin: number, expMax: number, count: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const frac = count === 1 ? 0 : i / (count - 1);
    out.push(Math.pow(10, expMin + frac * (expMax - expMin)));
  }
  return out;
}

function unwrapDeg(rawDeg: number[]): number[] {
  if (rawDeg.length === 0) return [];
  const out = [rawDeg[0]];
  for (let i = 1; i < rawDeg.length; i++) {
    let diff = rawDeg[i] - rawDeg[i - 1];
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;
    out.push(out[i - 1] + diff);
  }
  return out;
}

function interpolatedCrossing(grid: number[], values: number[], level: number): number | null {
  for (let i = 0; i < values.length - 1; i++) {
    const a = values[i] - level;
    const b = values[i + 1] - level;
    if ((a >= 0 && b < 0) || (a < 0 && b >= 0)) {
      if (a === b) continue;
      const frac = a / (a - b);
      const log0 = Math.log(grid[i]);
      const log1 = Math.log(grid[i + 1]);
      return Math.exp(log0 + frac * (log1 - log0));
    }
  }
  return null;
}

function interpLinear(grid: number[], values: number[], target: number): number {
  if (target <= grid[0]) return values[0];
  if (target >= grid[grid.length - 1]) return values[values.length - 1];
  for (let i = 0; i < grid.length - 1; i++) {
    if (grid[i] <= target && target <= grid[i + 1]) {
      const frac = (target - grid[i]) / Math.max(1e-18, grid[i + 1] - grid[i]);
      return values[i] + frac * (values[i + 1] - values[i]);
    }
  }
  return values[values.length - 1];
}

export function bodeMargins(model: StateSpaceModel, customFreqs?: number[]): MarginResult {
  const freqs = customFreqs ?? logspace(-3, 3, 320);
  const magDb: number[] = [];
  const rawPhase: number[] = [];

  for (const w of freqs) {
    try {
      const h = evaluateSisoResponse(model, w);
      const mag = cAbs(h);
      magDb.push(Math.max(-320, 20 * Math.log10(Math.max(mag, 1e-16))));
      rawPhase.push(cArgDeg(h));
    } catch {
      magDb.push(120);
      rawPhase.push(rawPhase.length ? rawPhase[rawPhase.length - 1] : -90);
    }
  }

  const phaseDeg = unwrapDeg(rawPhase);
  // Align initial phase if near +180 instead of -180 for Type-2/Type-1 plants
  if (phaseDeg[0] > 90 && phaseDeg[phaseDeg.length - 1] < -90) {
    for (let i = 0; i < phaseDeg.length; i++) phaseDeg[i] -= 360;
  }

  const wGc = interpolatedCrossing(freqs, magDb, 0);
  const wPc = interpolatedCrossing(freqs, phaseDeg, -180);

  let gm: number | null = null;
  let gmDb: number | null = null;
  let pmDeg: number | null = null;

  if (wPc !== null) {
    const magAtPc = interpLinear(freqs, magDb, wPc);
    gmDb = -magAtPc;
    gm = Math.pow(10, gmDb / 20);
  }
  if (wGc !== null) {
    pmDeg = interpLinear(freqs, phaseDeg, wGc) + 180;
  }

  return {
    frequenciesRadS: freqs,
    magnitudeDb: magDb,
    phaseDeg,
    gainMargin: gm,
    gainMarginDb: gmDb,
    phaseMarginDeg: pmDeg,
    gainCrossoverRadS: wGc,
    phaseCrossoverRadS: wPc,
  };
}

export function nyquistResponse(model: StateSpaceModel): NyquistResult {
  const report = normalizePlant(model);
  const hasImaginaryAxisPoles = report.poles.some((p) => Math.abs(p.re) < 1e-6);
  const wMin = hasImaginaryAxisPoles ? 0.05 : 0.005;
  const freqs = logspace(Math.log10(wMin), 2.5, 220);

  const positiveBranch: NyquistPoint[] = [];
  for (const w of freqs) {
    try {
      const h = evaluateSisoResponse(model, w);
      if (Number.isFinite(h.re) && Number.isFinite(h.im)) {
        positiveBranch.push({ omega: w, re: Math.max(-50, Math.min(50, h.re)), im: Math.max(-50, Math.min(50, h.im)) });
      }
    } catch {
      // skip singular point
    }
  }
  const negativeBranch: NyquistPoint[] = [...positiveBranch]
    .reverse()
    .map((pt) => ({ omega: -pt.omega, re: pt.re, im: -pt.im }));

  // Approximate clockwise encirclements of (-1, 0) along closed contour
  const contour = [...positiveBranch, ...negativeBranch];
  let totalAngle = 0;
  for (let i = 0; i < contour.length; i++) {
    const p1 = contour[i];
    const p2 = contour[(i + 1) % contour.length];
    const a1 = Math.atan2(p1.im, p1.re + 1);
    const a2 = Math.atan2(p2.im, p2.re + 1);
    let d = a2 - a1;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    totalAngle += d;
  }
  const encirclementsCw = Math.round(-totalAngle / (2 * Math.PI));

  return {
    positiveBranch,
    negativeBranch,
    encirclementsCw,
    hasImaginaryAxisPoles,
  };
}

export function computeRootLocus(model: StateSpaceModel): RootLocusResult {
  const report = normalizePlant(model);
  const num = report.numerator;
  const den = report.denominator;
  const order = den.length - 1;
  const gains = [0, ...logspace(-2.5, 2.5, 140)];
  const openPoles = [...report.poles];
  const openZeros = [...report.zeros];

  if (order <= 0) {
    return { gains, branches: [], openLoopPoles: openPoles, openLoopZeros: openZeros };
  }

  const branches: Cplx[][] = Array.from({ length: order }, () => []);
  let prevRoots = [...openPoles];

  for (const k of gains) {
    const scaledNum = num.map((v) => v * k);
    const charPoly = polyAdd(den, scaledNum);
    const currentRoots = polyRoots(charPoly);

    if (prevRoots.length === currentRoots.length && branches[0].length > 0) {
      // Match each previous branch pole greedily to closest available new root
      const remaining = [...currentRoots];
      const matched: Cplx[] = new Array<Cplx>(order);
      for (let b = 0; b < order; b++) {
        const target = prevRoots[b];
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let idx = 0; idx < remaining.length; idx++) {
          const d = cAbs(cSub(remaining[idx], target));
          if (d < bestDist) {
            bestDist = d;
            bestIdx = idx;
          }
        }
        matched[b] = remaining.splice(bestIdx, 1)[0];
      }
      prevRoots = matched;
    } else {
      prevRoots = currentRoots.slice(0, order);
    }

    for (let b = 0; b < order; b++) {
      branches[b].push(prevRoots[b] ?? c(0, 0));
    }
  }

  return {
    gains,
    branches,
    openLoopPoles: openPoles,
    openLoopZeros: openZeros,
  };
}

// ============================================================================
// CONTROLLER DESIGN (ZIEGLER-NICHOLS, ACKERMANN, HAMILTONIAN LQR)
// ============================================================================

export function zieglerNicholsDesign(model: StateSpaceModel): ZNTuningResult {
  const margins = bodeMargins(model);
  const ku = margins.gainMargin;
  const wPc = margins.phaseCrossoverRadS;

  if (ku !== null && ku > 0 && wPc !== null && wPc > 0) {
    const pu = (2 * Math.PI) / wPc;
    const pGains: PIDGains = { kp: 0.5 * ku, ki: 0, kd: 0 };
    const piGains: PIDGains = {
      kp: 0.45 * ku,
      ki: (0.45 * ku) / (pu / 1.2),
      kd: 0,
    };
    const pidGains: PIDGains = {
      kp: 0.6 * ku,
      ki: (0.6 * ku) / (0.5 * pu),
      kd: 0.6 * ku * (0.125 * pu),
    };
    return {
      variant: 'ultimate',
      gains: pidGains,
      pGains,
      piGains,
      ku,
      pu,
      fopdt: null,
      message: `Ultimate-gain method: Ku = ${ku.toFixed(3)}, Pu = ${pu.toFixed(3)} s at ω_pc = ${wPc.toFixed(3)} rad/s.`,
    };
  }

  // Fallback to Open-Loop Reaction Curve (FOPDT tangent)
  const report = normalizePlant(model);
  const poleReals = report.poles.map((p) => p.re);
  if (poleReals.some((r) => r >= -1e-9)) {
    throw new Error(
      'Ziegler–Nichols failed: plant has no finite phase crossover AND is integrating/unstable so unit-step reaction curve has no finite steady state.'
    );
  }

  const slowest = Math.max(...poleReals);
  const stopTime = Math.max(8, Math.min(80, -10 / slowest));
  const step = simulateStateSpace(model, stopTime / 400, stopTime, () => 1);
  const times = step.time;
  const vals = step.output;
  const initial = vals[0];
  const steady = vals.slice(Math.floor(vals.length * 0.9)).reduce((s, v) => s + v, 0) / Math.max(1, Math.floor(vals.length * 0.1));
  const gain = steady - initial;
  if (Math.abs(gain) < 1e-8) {
    throw new Error('Ziegler–Nichols failed: plant DC step gain is near zero.');
  }

  let bestSlope = -Infinity;
  let bestIdx = 1;
  for (let i = 1; i < vals.length - 1; i++) {
    const slope = (vals[i + 1] - vals[i - 1]) / (times[i + 1] - times[i - 1]);
    if (slope > bestSlope) {
      bestSlope = slope;
      bestIdx = i;
    }
  }
  if (!Number.isFinite(bestSlope) || bestSlope <= 0) {
    throw new Error('Ziegler–Nichols reaction-curve fit failed: non-monotonic or negative slope.');
  }
  const yS = vals[bestIdx];
  const tS = times[bestIdx];
  const theta = Math.max(1e-3, tS - (yS - initial) / bestSlope);
  const tau = Math.max(1e-3, tS + (steady - yS) / bestSlope - theta);

  const pGains: PIDGains = { kp: tau / (gain * theta), ki: 0, kd: 0 };
  const piGains: PIDGains = {
    kp: (0.9 * tau) / (gain * theta),
    ki: (0.9 * tau) / (gain * theta) / (3.33 * theta),
    kd: 0,
  };
  const pidGains: PIDGains = {
    kp: (1.2 * tau) / (gain * theta),
    ki: (1.2 * tau) / (gain * theta) / (2 * theta),
    kd: ((1.2 * tau) / (gain * theta)) * (0.5 * theta),
  };

  return {
    variant: 'reaction_curve',
    gains: pidGains,
    pGains,
    piGains,
    ku: null,
    pu: null,
    fopdt: { gain, timeConstantS: tau, deadTimeS: theta },
    message: `FOPDT reaction-curve fit: K=${gain.toFixed(3)}, τ=${tau.toFixed(3)}s, θ=${theta.toFixed(3)}s (no finite phase crossover).`,
  };
}

function controllabilityMatrix(A: number[][], B: number[][]): number[][] {
  const n = A.length;
  const Cmat = zeros(n, n);
  let colVec = B.map((r) => r[0]);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) Cmat[i][j] = colVec[i];
    if (j < n - 1) colVec = matVec(A, colVec);
  }
  return Cmat;
}

function matrixPolyHorner(A: number[][], tailCoeffs: number[]): number[][] {
  const n = A.length;
  let res = eye(n);
  for (const coeff of tailCoeffs) {
    res = matAdd(matMul(res, A), eye(n), coeff);
  }
  return res;
}

function computeNbar(A: number[][], B: number[][], C: number[][], K: number[]): number | null {
  const n = A.length;
  const closedA = A.map((row, i) => row.map((v, j) => v - B[i][0] * K[j]));
  try {
    const x = solveReal(
      closedA,
      B.map((r) => r[0])
    );
    let denom = 0;
    for (let j = 0; j < n; j++) denom += C[0][j] * x[j];
    if (Math.abs(denom) <= 1e-11) return null;
    return -1 / denom;
  } catch {
    return null;
  }
}

function buildStateFeedbackResult(
  method: 'pole_placement' | 'lqr',
  model: StateSpaceModel,
  K: number[],
  rank: number,
  message: string,
  riccatiP?: number[][]
): StateFeedbackDesignResult {
  const n = model.stateCount;
  const closedA = model.A.map((row, i) => row.map((v, j) => v - model.B[i][0] * K[j]));
  const openPoles = matrixEigenvalues(model.A).sort((a, b) => a.re - b.re || a.im - b.im);
  const closedPoles = matrixEigenvalues(closedA).sort((a, b) => a.re - b.re || a.im - b.im);
  const nbar = computeNbar(model.A, model.B, model.C, K);

  const stableNegReals = closedPoles.filter((p) => p.re < -1e-6).map((p) => -p.re);
  const stopTime =
    stableNegReals.length > 0
      ? Math.max(2, Math.min(30, 8 / Math.min(...stableNegReals)))
      : 10;
  const dt = stopTime / 350;

  const openStep = simulateStateSpace(model, dt, stopTime, () => 1);
  const scale = nbar ?? 1;
  const closedC = [
    model.C[0].map((v, j) => v - model.D[0][0] * K[j]),
  ];
  const closedB = model.B.map((r) => [r[0] * scale]);
  const closedD = [[model.D[0][0] * scale]];
  const closedModel = createStateSpace(closedA, closedB, closedC, closedD);
  const closedStep = simulateStateSpace(closedModel, dt, stopTime, () => 1);

  return {
    method,
    k: K.slice(0, n),
    nbar,
    controllabilityRank: rank,
    openPoles,
    closedPoles,
    riccatiP,
    openStep,
    closedStep,
    message,
  };
}

export function ackermannDesign(
  model: StateSpaceModel,
  desiredPoles: Cplx[]
): StateFeedbackDesignResult {
  const n = model.stateCount;
  if (desiredPoles.length !== n) {
    throw new Error(`Provide exactly ${n} desired poles for this order-${n} plant.`);
  }
  const Cmat = controllabilityMatrix(model.A, model.B);
  const rank = matrixRank(Cmat);
  if (rank < n) {
    throw new Error(`Plant is not controllable (rank ${rank} < order ${n}).`);
  }

  const charCoeffs = polyFromRoots(desiredPoles); // [1, a_{n-1}, ..., a_0]
  const pA = matrixPolyHorner(model.A, charCoeffs.slice(1));
  const placed = solveRealMulti(Cmat, pA);
  const K = placed[n - 1];

  return buildStateFeedbackResult(
    'pole_placement',
    model,
    K,
    rank,
    `Ackermann's formula placed all ${n} closed-loop poles with controllability rank ${rank}/${n}.`
  );
}

export function lqrDesign(
  model: StateSpaceModel,
  qDiag: number[],
  rWeight: number
): StateFeedbackDesignResult {
  const n = model.stateCount;
  if (qDiag.length !== n) {
    throw new Error(`Q must have ${n} diagonal entries.`);
  }
  if (qDiag.some((v) => !Number.isFinite(v) || v < 0) || !qDiag.some((v) => v > 0)) {
    throw new Error('Q diagonal entries must be >= 0 with at least one positive weight.');
  }
  if (!Number.isFinite(rWeight) || rWeight <= 0) {
    throw new Error('Control weight R must be strictly positive.');
  }

  const Cmat = controllabilityMatrix(model.A, model.B);
  const rank = matrixRank(Cmat);
  if (rank < n) {
    throw new Error(`Plant is not controllable (rank ${rank} < order ${n}); CARE LQR requires controllability.`);
  }

  // Build 2n x 2n Hamiltonian matrix: H = [[A, -B B^T / R], [-Q, -A^T]]
  const BRinvBT = zeros(n, n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      BRinvBT[i][j] = (model.B[i][0] * model.B[j][0]) / rWeight;
    }
  }
  const negAT = transpose(model.A).map((r) => r.map((v) => -v));
  const H = zeros(2 * n, 2 * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      H[i][j] = model.A[i][j];
      H[i][n + j] = -BRinvBT[i][j];
      H[n + i][n + j] = negAT[i][j];
    }
    H[n + i][i] = -qDiag[i];
  }

  // Ordered Real Schur decomposition places all n stable eigenvalues first -> Z[:, 0..n-1]
  const schur = realSchur(H);
  const { stableDim } = orderRealSchurStableFirst(schur.T, schur.Z, 1e-10);
  if (stableDim !== n) {
    throw new Error(
      `Hamiltonian stable invariant subspace dimension ${stableDim} != ${n}; check controllability and weights.`
    );
  }

  const U1 = zeros(n, n);
  const U2 = zeros(n, n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      U1[i][j] = schur.Z[i][j];
      U2[i][j] = schur.Z[n + i][j];
    }
  }

  // Solve P U1 = U2 => U1^T P^T = U2^T
  const PT = solveRealMulti(transpose(U1), transpose(U2));
  const P = transpose(PT);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const sym = 0.5 * (P[i][j] + P[j][i]);
      P[i][j] = sym;
      P[j][i] = sym;
    }
  }

  // K = (1/R) B^T P
  const K = new Array<number>(n).fill(0);
  for (let j = 0; j < n; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += model.B[i][0] * P[i][j];
    K[j] = s / rWeight;
  }

  return buildStateFeedbackResult(
    'lqr',
    model,
    K,
    rank,
    `Hamiltonian Schur CARE solved for diag(Q)=[${qDiag.join(', ')}], R=${rWeight}; closed-loop uses N̄ DC tracking pre-gain.`,
    P
  );
}

// ============================================================================
// BLOCK DIAGRAM INTERCONNECTION ENGINE (`interconnect.py`)
// ============================================================================

export type InterconnectBlockSpec =
  | { id: string; kind: 'tf'; num: number[]; den: number[] }
  | { id: string; kind: 'ss'; A: number[][]; B: number[][]; C: number[][]; D: number[][] }
  | { id: string; kind: 'pid'; kp: number; ki: number; kd: number; derivativeFilter?: number }
  | { id: string; kind: 'gain'; k: number };

export interface InterconnectSpec {
  blocks: InterconnectBlockSpec[];
  forward: string[];
  parallel?: string[];
  feedback: 'unity' | 'none' | string[];
  stopTime?: number;
}

export interface InterconnectResult {
  compositeNum: number[];
  compositeDen: number[];
  plant: PlantReport;
  stability: StabilityResult;
  margins: MarginResult;
  nyquist: NyquistResult;
  rootLocus: RootLocusResult;
  step: StepTrace;
}

export function pidTransferFunction(
  kp: number,
  ki: number,
  kd: number,
  derivativeFilter = 20
): { num: number[]; den: number[] } {
  if (Math.abs(kd) <= 1e-14) {
    if (Math.abs(ki) <= 1e-14) {
      return { num: [kp], den: [1] };
    }
    return { num: [kp, ki], den: [1, 0] };
  }
  const N = Math.max(1e-3, derivativeFilter);
  if (Math.abs(ki) <= 1e-14) {
    // kp + kd*N*s/(s+N) = ((kp + kd*N)s + kp*N) / (s + N)
    return { num: [kp + kd * N, kp * N], den: [1, N] };
  }
  // kp + ki/s + kd*N*s/(s+N) = ((kp + kd*N)s^2 + (kp*N + ki)s + ki*N) / (s^2 + N*s)
  return {
    num: [kp + kd * N, kp * N + ki, ki * N],
    den: [1, N, 0],
  };
}

interface Rational {
  num: number[];
  den: number[];
}

function normalizeRational(num: number[], den: number[]): Rational {
  const d = polyTrim(den);
  const n = polyTrim(num);
  const lead = d[0];
  if (Math.abs(lead) <= 1e-14) {
    throw new Error('Zero denominator polynomial encountered during interconnection.');
  }
  return {
    num: n.map((v) => v / lead),
    den: d.map((v) => v / lead),
  };
}

function rationalFromBlock(block: InterconnectBlockSpec): Rational {
  if (block.kind === 'gain') {
    return { num: [block.k], den: [1] };
  }
  if (block.kind === 'tf') {
    return normalizeRational(block.num, block.den);
  }
  if (block.kind === 'pid') {
    const tf = pidTransferFunction(block.kp, block.ki, block.kd, block.derivativeFilter ?? 20);
    return normalizeRational(tf.num, tf.den);
  }
  const ss = createStateSpace(block.A, block.B, block.C, block.D);
  const { numerator, denominator } = sisoPolynomials(ss);
  return normalizeRational(numerator, denominator);
}

function seriesRational(a: Rational, b: Rational): Rational {
  return normalizeRational(polyMul(a.num, b.num), polyMul(a.den, b.den));
}

function parallelRational(a: Rational, b: Rational): Rational {
  return normalizeRational(
    polyAdd(polyMul(a.num, b.den), polyMul(b.num, a.den)),
    polyMul(a.den, b.den)
  );
}

function feedbackRational(fwd: Rational, fb: Rational): Rational {
  // G_cl = (N_f * D_h) / (D_f * D_h + N_f * N_h)
  const num = polyMul(fwd.num, fb.den);
  const den = polyAdd(polyMul(fwd.den, fb.den), polyMul(fwd.num, fb.num));
  return normalizeRational(num, den);
}

export function runInterconnect(spec: InterconnectSpec): InterconnectResult {
  if (spec.blocks.length === 0) throw new Error('Add at least one block.');
  if (spec.blocks.length > 6) throw new Error('At most 6 blocks are supported per interconnection.');
  if (spec.forward.length === 0) throw new Error('Forward path must reference at least one block.');

  const map: Record<string, Rational> = {};
  for (const b of spec.blocks) {
    if (!b.id.trim()) throw new Error('Every block requires a non-empty id.');
    if (b.id in map) throw new Error(`Duplicate block id '${b.id}'.`);
    map[b.id] = rationalFromBlock(b);
  }

  const foldSeries = (ids: string[], label: string): Rational => {
    let acc: Rational | null = null;
    for (const id of ids) {
      if (!(id in map)) throw new Error(`Unknown block '${id}' in ${label}.`);
      acc = acc ? seriesRational(acc, map[id]) : map[id];
    }
    if (!acc) throw new Error(`${label} cannot be empty.`);
    return acc;
  };

  let composite = foldSeries(spec.forward, 'forward path');
  if (spec.parallel && spec.parallel.length > 0) {
    composite = parallelRational(composite, foldSeries(spec.parallel, 'parallel path'));
  }

  if (Array.isArray(spec.feedback) && spec.feedback.length > 0) {
    composite = feedbackRational(composite, foldSeries(spec.feedback, 'feedback path'));
  } else if (spec.feedback === 'unity') {
    composite = feedbackRational(composite, { num: [1], den: [1] });
  }

  const order = composite.den.length - 1;
  if (order > 20) {
    throw new Error(`Composite system order ${order} exceeds maximum allowed order 20.`);
  }

  const model = transferFunctionToStateSpace(composite.num, composite.den);
  const stopTime = spec.stopTime ?? 12;
  const step = simulateStateSpace(model, stopTime / 350, stopTime, () => 1);

  return {
    compositeNum: composite.num,
    compositeDen: composite.den,
    plant: normalizePlant(model),
    stability: analyzeStability(model),
    margins: bodeMargins(model),
    nyquist: nyquistResponse(model),
    rootLocus: computeRootLocus(model),
    step,
  };
}
