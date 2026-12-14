// Pure TypeScript port of PyCircuits signal processing engines:
// - Butterworth & Chebyshev Type I analog filter design (`signal/filter_design.py`)
// - Sanathanan-Koerner frequency-response rational transfer-function identification (`signal/system_id.py`)

import {
  c,
  cAbs,
  cAdd,
  cArgDeg,
  cDiv,
  Cplx,
  cMul,
  cSub,
  lstsqComplex,
  polyEvalComplex,
  polyFromRoots,
  polyRoots,
  polyTrim,
} from './linalg';

// ============================================================================
// 1. ANALOG FILTER DESIGN (BUTTERWORTH & CHEBYSHEV TYPE I, LOWPASS & HIGHPASS)
// ============================================================================

export type FilterPrototype = 'butterworth' | 'chebyshev1';
export type FilterBandType = 'lowpass' | 'highpass';

export interface FilterSpec {
  filterType: FilterPrototype;
  kind: FilterBandType;
  order: number;
  cutoffRadS: number;
  rippleDb: number;
}

export interface FilterSosSection {
  num: number[];
  den: number[];
}

export interface FilterDesignResult {
  spec: FilterSpec;
  numerator: number[];
  denominator: number[];
  poles: Cplx[];
  zeros: Cplx[];
  sos: FilterSosSection[];
  frequenciesRadS: number[];
  magnitudeDb: number[];
  phaseDeg: number[];
}

function butterworthNormPoles(order: number): Cplx[] {
  const poles: Cplx[] = [];
  for (let k = 0; k < order; k++) {
    const angle = ((2 * k + order + 1) * Math.PI) / (2 * order);
    poles.push(c(Math.cos(angle), Math.sin(angle)));
  }
  return poles;
}

function chebyshev1NormPoles(order: number, rippleDb: number): Cplx[] {
  const eps = Math.sqrt(Math.pow(10, rippleDb / 10) - 1);
  const xi = Math.asinh(1 / eps) / order;
  const sinhXi = Math.sinh(xi);
  const coshXi = Math.cosh(xi);
  const poles: Cplx[] = [];
  for (let k = 0; k < order; k++) {
    const beta = ((2 * k + 1) * Math.PI) / (2 * order);
    poles.push(c(-sinhXi * Math.sin(beta), coshXi * Math.cos(beta)));
  }
  return poles;
}

function sosFromPoles(poles: Cplx[], overallGain: number, kind: FilterBandType): FilterSosSection[] {
  const remaining = poles.map((p) => ({ ...p }));
  const sections: FilterSosSection[] = [];

  while (remaining.length > 0) {
    const pivot = remaining.shift()!;
    if (Math.abs(pivot.im) < 1e-9) {
      const den = [1, -pivot.re];
      const num = kind === 'lowpass' ? [1] : [1, 0];
      sections.push({ num, den });
    } else {
      const conjIdx = remaining.findIndex(
        (p) => Math.abs(p.re - pivot.re) < 1e-6 && Math.abs(p.im + pivot.im) < 1e-6
      );
      if (conjIdx >= 0) remaining.splice(conjIdx, 1);
      const den = [1, -2 * pivot.re, pivot.re * pivot.re + pivot.im * pivot.im];
      const num = kind === 'lowpass' ? [1] : [1, 0, 0];
      sections.push({ num, den });
    }
  }

  if (sections.length > 0 && overallGain !== 1) {
    sections[0] = {
      num: sections[0].num.map((v) => v * overallGain),
      den: sections[0].den,
    };
  }
  return sections;
}

export function designAnalogFilter(spec: FilterSpec): FilterDesignResult {
  const order = Math.max(1, Math.min(8, Math.round(spec.order)));
  const wc = spec.cutoffRadS;
  if (!Number.isFinite(wc) || wc <= 0) {
    throw new Error('Cutoff frequency ω_c must be > 0.');
  }
  if (spec.filterType === 'chebyshev1' && (!Number.isFinite(spec.rippleDb) || spec.rippleDb <= 0)) {
    throw new Error('Chebyshev passband ripple must be > 0 dB.');
  }

  const normPoles =
    spec.filterType === 'butterworth'
      ? butterworthNormPoles(order)
      : chebyshev1NormPoles(order, spec.rippleDb);

  // Compute passband normalization factor for prototype at DC (or high-freq after LP->HP transform)
  const denNorm = polyFromRoots(normPoles);
  const prodNormPoles = denNorm[denNorm.length - 1];
  const eps =
    spec.filterType === 'chebyshev1' ? Math.sqrt(Math.pow(10, spec.rippleDb / 10) - 1) : 0;
  // For Chebyshev Type I, DC gain = 1/sqrt(1+eps^2) for even order, 1 for odd order -> peak passband is 1 (0 dB)
  const chebDcScale =
    spec.filterType === 'chebyshev1' && order % 2 === 0
      ? prodNormPoles / Math.sqrt(1 + eps * eps)
      : prodNormPoles;

  let actualPoles: Cplx[];
  let numerator: number[];
  let denominator: number[];
  let overallGain: number;

  if (spec.kind === 'lowpass') {
    actualPoles = normPoles.map((p) => c(p.re * wc, p.im * wc));
    denominator = polyFromRoots(actualPoles);
    overallGain = chebDcScale * Math.pow(wc, order);
    numerator = [overallGain];
  } else {
    // Lowpass -> Highpass transformation s -> wc / s maps pole p_norm to pole wc / p_norm
    actualPoles = normPoles.map((p) => cDiv(c(wc, 0), p));
    denominator = polyFromRoots(actualPoles);
    overallGain =
      spec.filterType === 'chebyshev1' && order % 2 === 0 ? 1 / Math.sqrt(1 + eps * eps) : 1;
    numerator = new Array<number>(order + 1).fill(0);
    numerator[0] = overallGain;
  }

  const sos = sosFromPoles(actualPoles, overallGain, spec.kind);

  const freqMin = Math.max(wc / 100, 1e-3);
  const freqMax = wc * 100;
  const freqs: number[] = [];
  const magDb: number[] = [];
  const rawPhase: number[] = [];
  const nPts = 320;
  const logMin = Math.log10(freqMin);
  const logMax = Math.log10(freqMax);

  for (let i = 0; i < nPts; i++) {
    const w = Math.pow(10, logMin + (i / (nPts - 1)) * (logMax - logMin));
    freqs.push(w);
    const s = c(0, w);
    const numVal = polyEvalComplex(numerator, s);
    const denVal = polyEvalComplex(denominator, s);
    const h = cAbs(denVal) < 1e-16 ? c(0, 0) : cDiv(numVal, denVal);
    magDb.push(Math.max(-160, 20 * Math.log10(Math.max(cAbs(h), 1e-16))));
    rawPhase.push(cArgDeg(h));
  }

  // Unwrap phase continuously
  const phaseDeg = [rawPhase[0]];
  for (let i = 1; i < rawPhase.length; i++) {
    let diff = rawPhase[i] - rawPhase[i - 1];
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;
    phaseDeg.push(phaseDeg[i - 1] + diff);
  }

  return {
    spec: { ...spec, order },
    numerator: polyTrim(numerator),
    denominator: polyTrim(denominator),
    poles: actualPoles.sort((a, b) => a.re - b.re || a.im - b.im),
    zeros: spec.kind === 'highpass' ? Array.from({ length: order }, () => c(0, 0)) : [],
    sos,
    frequenciesRadS: freqs,
    magnitudeDb: magDb,
    phaseDeg,
  };
}

// ============================================================================
// 2. SYSTEM IDENTIFICATION: SANATHANAN-KOERNER FREQUENCY-RESPONSE FIT
// ============================================================================

export interface FreqSamplePoint {
  omega: number;
  re: number;
  im: number;
}

export interface FitSpec {
  samples: FreqSamplePoint[];
  numeratorOrder: number;
  denominatorOrder: number;
  maxIterations?: number;
}

export interface FrequencyResponseFit {
  numerator: number[];
  denominator: number[];
  fitError: number;
  fittedResponse: Cplx[];
  residuals: Cplx[];
  poles: Cplx[];
  iterationsUsed: number;
}

export function fitFrequencyResponse(spec: FitSpec): FrequencyResponseFit {
  const m = Math.max(0, Math.min(6, Math.round(spec.numeratorOrder)));
  const n = Math.max(1, Math.min(6, Math.round(spec.denominatorOrder)));
  const maxIter = spec.maxIterations ?? 20;

  const sorted = [...spec.samples].sort((a, b) => a.omega - b.omega);
  if (sorted.length < m + n + 1) {
    throw new Error(
      `Need at least ${m + n + 1} frequency points to fit orders (${m}, ${n}); received ${sorted.length}.`
    );
  }
  if (sorted.some((p) => !Number.isFinite(p.omega) || p.omega <= 0)) {
    throw new Error('All frequencies ω must be finite and strictly positive.');
  }

  const N = sorted.length;
  const numUnknowns = m + 1 + n; // n_0..n_m (ascending s^0..s^m), d_1..d_n (ascending s^1..s^n with d_0=1)
  const sPts = sorted.map((p) => c(0, p.omega));
  const hPts = sorted.map((p) => c(p.re, p.im));

  // Initial denominator D(s) = 1 (monic constant term convention from SK / PyCircuits system_id.py)
  let d = new Array<Cplx>(n).fill(c(0, 0));
  let nCoeffs = new Array<Cplx>(m + 1).fill(c(0, 0));
  let iterUsed = 0;

  for (let iter = 0; iter < maxIter; iter++) {
    iterUsed = iter + 1;
    // Weights w_i = 1 / |D_prev(jw_i)|
    const weights = sPts.map((si) => {
      let dVal = c(1, 0);
      let sPow = si;
      for (let k = 0; k < n; k++) {
        dVal = cAdd(dVal, cMul(d[k], sPow));
        sPow = cMul(sPow, si);
      }
      return 1 / Math.max(1e-12, cAbs(dVal));
    });
    const maxW = Math.max(...weights, 1e-12);
    const normW = weights.map((w) => w / maxW);

    const A: Cplx[][] = Array.from({ length: N }, () => new Array<Cplx>(numUnknowns).fill(c(0, 0)));
    const b: Cplx[] = new Array<Cplx>(N);

    for (let i = 0; i < N; i++) {
      const w = normW[i];
      const si = sPts[i];
      const Hi = hPts[i];

      let sPow = c(1, 0);
      for (let k = 0; k <= m; k++) {
        A[i][k] = cMul(c(w, 0), sPow);
        sPow = cMul(sPow, si);
      }

      sPow = si;
      for (let k = 1; k <= n; k++) {
        const term = cMul(c(-w, 0), cMul(Hi, sPow));
        A[i][m + k] = term;
        sPow = cMul(sPow, si);
      }

      b[i] = cMul(c(w, 0), Hi);
    }

    // Solve real-part symmetry explicitly by enforcing conjugate rows [A; conj(A)] x = [b; conj(b)]
    // This guarantees real polynomial coefficients just like real frequency-response fitting.
    const ArealSym: Cplx[][] = [
      ...A,
      ...A.map((row) => row.map((v) => ({ re: v.re, im: -v.im }))),
    ];
    const brealSym: Cplx[] = [
      ...b,
      ...b.map((v) => ({ re: v.re, im: -v.im })),
    ];

    const x = lstsqComplex(ArealSym, brealSym);
    nCoeffs = x.slice(0, m + 1).map((v) => c(v.re, 0));
    const dNew = x.slice(m + 1).map((v) => c(v.re, 0));

    let maxDiff = 0;
    for (let k = 0; k < n; k++) {
      maxDiff = Math.max(maxDiff, Math.abs(dNew[k].re - d[k].re));
    }
    d = dNew;
    if (maxDiff < 1e-7) break;
  }

  // Convert ascending (1 + d1*s + ... + dn*s^n) -> descending monic denominator
  const denAsc = [1, ...d.map((v) => v.re)];
  const numAsc = nCoeffs.map((v) => v.re);
  const denDescRaw = [...denAsc].reverse();
  const numDescRaw = [...numAsc].reverse();

  const lead = denDescRaw[0];
  if (Math.abs(lead) <= 1e-13) {
    throw new Error('Fitted leading denominator coefficient is nearly zero; try lowering denominator order.');
  }

  const denominator = polyTrim(denDescRaw.map((v) => v / lead));
  const numerator = polyTrim(numDescRaw.map((v) => v / lead));

  const fittedResponse: Cplx[] = [];
  const residuals: Cplx[] = [];
  let sumErrSq = 0;
  let sumRefSq = 0;

  for (let i = 0; i < N; i++) {
    const s = sPts[i];
    const nVal = polyEvalComplex(numerator, s);
    const dVal = polyEvalComplex(denominator, s);
    const fitVal = cAbs(dVal) > 1e-14 ? cDiv(nVal, dVal) : c(0, 0);
    const res = cSub(fitVal, hPts[i]);
    fittedResponse.push(fitVal);
    residuals.push(res);
    const rAbs = cAbs(res);
    const hAbs = cAbs(hPts[i]);
    sumErrSq += rAbs * rAbs;
    sumRefSq += hAbs * hAbs;
  }

  const fitError = Math.sqrt(sumErrSq / Math.max(sumRefSq, 1e-18));
  const poles = polyRoots(denominator).sort((a, b) => a.re - b.re || a.im - b.im);

  return {
    numerator,
    denominator,
    fitError,
    fittedResponse,
    residuals,
    poles,
    iterationsUsed: iterUsed,
  };
}
