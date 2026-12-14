import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Sliders,
  Waves,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCplx } from '../utils/pycircuits/linalg';
import {
  designAnalogFilter,
  FilterBandType,
  FilterPrototype,
  fitFrequencyResponse,
  FreqSamplePoint,
} from '../utils/pycircuits/signalEngine';

type SignalStudioMode = 'filter' | 'sysid';

function formatPoly(coeffs: number[]): string {
  const n = coeffs.length - 1;
  const terms: string[] = [];
  coeffs.forEach((v, idx) => {
    if (Math.abs(v) < 1e-8 && coeffs.length > 1) return;
    const pwr = n - idx;
    const absV = Number(Math.abs(v).toPrecision(4));
    const sign = terms.length === 0 ? (v < 0 ? '−' : '') : v < 0 ? ' − ' : ' + ';
    const magStr = pwr > 0 && Math.abs(absV - 1) < 1e-6 ? '' : String(absV);
    const sStr = pwr === 0 ? '' : pwr === 1 ? 's' : `s^${pwr}`;
    terms.push(`${sign}${magStr || '1'}${sStr}`);
  });
  return terms.join('') || '0';
}

interface SynthSysIdPreset {
  id: string;
  label: string;
  subtitle: string;
  numOrder: number;
  denOrder: number;
  trueNum: number[];
  trueDen: number[];
}

const SYSID_PRESETS: SynthSysIdPreset[] = [
  {
    id: 'resonant_2nd',
    label: '2nd-Order Resonant Channel',
    subtitle: 'True G(s) = (2s + 5) / (s² + 1.2s + 9)',
    numOrder: 1,
    denOrder: 2,
    trueNum: [2, 5],
    trueDen: [1, 1.2, 9],
  },
  {
    id: 'antialias_3rd',
    label: '3rd-Order Anti-Aliasing Filter',
    subtitle: 'True G(s) = 27 / (s³ + 6s² + 18s + 27)',
    numOrder: 0,
    denOrder: 3,
    trueNum: [27],
    trueDen: [1, 6, 18, 27],
  },
  {
    id: 'lead_lag_channel',
    label: 'Lead–Lag Wireline Channel',
    subtitle: 'True G(s) = (0.5s + 4) / (s² + 5s + 4)',
    numOrder: 1,
    denOrder: 2,
    trueNum: [0.5, 4],
    trueDen: [1, 5, 4],
  },
];

function buildSyntheticSamplesText(preset: SynthSysIdPreset, noisePct: number): string {
  const omegas = [0.2, 0.4, 0.7, 1.0, 1.5, 2.2, 3.0, 4.2, 6.0, 9.0, 14.0, 22.0];
  const lines: string[] = [];
  omegas.forEach((w, idx) => {
    // Evaluate N(jw)/D(jw)
    let nRe = 0;
    let nIm = 0;
    const m = preset.trueNum.length - 1;
    preset.trueNum.forEach((cVal, k) => {
      const p = m - k;
      const wPow = Math.pow(w, p);
      if (p % 4 === 0) nRe += cVal * wPow;
      else if (p % 4 === 1) nIm += cVal * wPow;
      else if (p % 4 === 2) nRe -= cVal * wPow;
      else nIm -= cVal * wPow;
    });
    let dRe = 0;
    let dIm = 0;
    const n = preset.trueDen.length - 1;
    preset.trueDen.forEach((cVal, k) => {
      const p = n - k;
      const wPow = Math.pow(w, p);
      if (p % 4 === 0) dRe += cVal * wPow;
      else if (p % 4 === 1) dIm += cVal * wPow;
      else if (p % 4 === 2) dRe -= cVal * wPow;
      else dIm -= cVal * wPow;
    });
    const denom = dRe * dRe + dIm * dIm;
    let hRe = (nRe * dRe + nIm * dIm) / denom;
    let hIm = (nIm * dRe - nRe * dIm) / denom;
    // Deterministic pseudo-random perturbation scaled by noisePct
    const jitterRe = Math.sin(idx * 12.9898 + 1.23) * (noisePct / 100);
    const jitterIm = Math.cos(idx * 78.233 + 0.77) * (noisePct / 100);
    hRe *= 1 + jitterRe;
    hIm *= 1 + jitterIm;
    lines.push(`${w}, ${hRe.toFixed(5)}, ${hIm.toFixed(5)}`);
  });
  return lines.join('\n');
}

export const PyCircuitsSignalLab: React.FC = () => {
  const [mode, setMode] = useState<SignalStudioMode>('filter');

  // =========================================================================
  // 1. ANALOG FILTER DESIGN STATE
  // =========================================================================
  const [filterType, setFilterType] = useState<FilterPrototype>('butterworth');
  const [bandKind, setBandKind] = useState<FilterBandType>('lowpass');
  const [order, setOrder] = useState<number>(4);
  const [cutoffRadS, setCutoffRadS] = useState<number>(10);
  const [rippleDb, setRippleDb] = useState<number>(1.0);

  const filterResult = useMemo(() => {
    try {
      const res = designAnalogFilter({
        filterType,
        kind: bandKind,
        order,
        cutoffRadS,
        rippleDb,
      });
      const bodeRows = res.frequenciesRadS.map((w, i) => ({
        logW: Number(Math.log10(w).toFixed(3)),
        magDb: Number(res.magnitudeDb[i].toFixed(2)),
        phaseDeg: Number(res.phaseDeg[i].toFixed(2)),
      }));
      return { res, bodeRows, error: null };
    } catch (err) {
      return {
        res: null,
        bodeRows: [],
        error: err instanceof Error ? err.message : 'Filter design failed.',
      };
    }
  }, [filterType, bandKind, order, cutoffRadS, rippleDb]);

  // =========================================================================
  // 2. SYSTEM IDENTIFICATION (SANATHANAN-KOERNER) STATE
  // =========================================================================
  const [sysPresetId, setSysPresetId] = useState<string>(SYSID_PRESETS[0].id);
  const [noisePct, setNoisePct] = useState<number>(2.0);
  const [numOrder, setNumOrder] = useState<number>(SYSID_PRESETS[0].numOrder);
  const [denOrder, setDenOrder] = useState<number>(SYSID_PRESETS[0].denOrder);
  const [samplesText, setSamplesText] = useState<string>(() =>
    buildSyntheticSamplesText(SYSID_PRESETS[0], 2.0)
  );

  const applySysIdPreset = (id: string, nextNoise = noisePct) => {
    const p = SYSID_PRESETS.find((item) => item.id === id);
    if (!p) return;
    setSysPresetId(p.id);
    setNumOrder(p.numOrder);
    setDenOrder(p.denOrder);
    setSamplesText(buildSyntheticSamplesText(p, nextNoise));
  };

  const sysIdResult = useMemo(() => {
    try {
      const samples: FreqSamplePoint[] = samplesText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const parts = line.split(/[,\s]+/).map(Number);
          if (parts.length < 3 || parts.some((v) => !Number.isFinite(v))) {
            throw new Error(`Invalid row '${line}'. Use format: omega, real, imag`);
          }
          return { omega: parts[0], re: parts[1], im: parts[2] };
        });

      const fit = fitFrequencyResponse({
        samples,
        numeratorOrder: numOrder,
        denominatorOrder: denOrder,
      });

      const sorted = [...samples].sort((a, b) => a.omega - b.omega);
      const chartRows = sorted.map((s, i) => {
        const measMagDb = 20 * Math.log10(Math.max(1e-12, Math.hypot(s.re, s.im)));
        const fitC = fit.fittedResponse[i];
        const fitMagDb = 20 * Math.log10(Math.max(1e-12, Math.hypot(fitC.re, fitC.im)));
        return {
          logW: Number(Math.log10(s.omega).toFixed(3)),
          measuredDb: Number(measMagDb.toFixed(2)),
          fittedDb: Number(fitMagDb.toFixed(2)),
        };
      });

      return { fit, chartRows, sampleCount: samples.length, error: null };
    } catch (err) {
      return {
        fit: null,
        chartRows: [],
        sampleCount: 0,
        error: err instanceof Error ? err.message : 'System identification failed.',
      };
    }
  }, [samplesText, numOrder, denOrder]);

  return (
    <div className="space-y-6">
      {/* Studio Sub-Mode Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div>
          <h2 className="text-sm font-bold text-slate-950 dark:text-slate-50">
            PyCircuits Analog Filters &amp; Frequency-Domain System Identification
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Butterworth &amp; Chebyshev Type I SOS synthesis · Iterative Sanathanan–Koerner rational transfer-function identification
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 p-1">
          <button
            type="button"
            onClick={() => setMode('filter')}
            className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              mode === 'filter'
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Waves className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <span>Butterworth &amp; Chebyshev</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('sysid')}
            className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              mode === 'sysid'
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Activity className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>System ID (SK Fit)</span>
          </button>
        </div>
      </div>

      {/* ================================================================== */}
      {/* TAB 1: BUTTERWORTH & CHEBYSHEV TYPE I FILTER STUDIO                */}
      {/* ================================================================== */}
      {mode === 'filter' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Sliders className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">Filter Specification</h3>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setFilterType('butterworth')}
                  className={`cursor-pointer rounded-md py-1.5 font-semibold whitespace-nowrap shrink-0 ${
                    filterType === 'butterworth'
                      ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Butterworth
                </button>
                <button
                  type="button"
                  onClick={() => setFilterType('chebyshev1')}
                  className={`cursor-pointer rounded-md py-1.5 font-semibold whitespace-nowrap shrink-0 ${
                    filterType === 'chebyshev1'
                      ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Chebyshev Type I
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setBandKind('lowpass')}
                  className={`cursor-pointer rounded-md py-1.5 font-semibold whitespace-nowrap shrink-0 ${
                    bandKind === 'lowpass'
                      ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Low-Pass
                </button>
                <button
                  type="button"
                  onClick={() => setBandKind('highpass')}
                  className={`cursor-pointer rounded-md py-1.5 font-semibold whitespace-nowrap shrink-0 ${
                    bandKind === 'highpass'
                      ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  High-Pass
                </button>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                  <span>Filter Order n</span>
                  <span className="font-mono tabular-nums">{order}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={order}
                  onChange={(e) => setOrder(Number(e.target.value))}
                  className="w-full accent-sky-600"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                  <span>Cutoff ω_c</span>
                  <span className="font-mono tabular-nums">{cutoffRadS} rad/s</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  step={1}
                  value={cutoffRadS}
                  onChange={(e) => setCutoffRadS(Number(e.target.value))}
                  className="w-full accent-sky-600"
                />
              </label>

              {filterType === 'chebyshev1' && (
                <label className="block space-y-1">
                  <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                    <span>Passband Ripple R_p</span>
                    <span className="font-mono tabular-nums">{rippleDb.toFixed(1)} dB</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={6.0}
                    step={0.2}
                    value={rippleDb}
                    onChange={(e) => setRippleDb(Number(e.target.value))}
                    className="w-full accent-sky-600"
                  />
                </label>
              )}

              {filterResult.res && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Second-Order Sections ({filterResult.res.sos.length})
                  </div>
                  <div className="space-y-1 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                    {filterResult.res.sos.map((sec, idx) => (
                      <div key={idx} className="truncate">
                        H{idx + 1}(s) = ({formatPoly(sec.num)}) / ({formatPoly(sec.den)})
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-4">
            {filterResult.error || !filterResult.res ? (
              <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-4 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{filterResult.error}</span>
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                      Bode Frequency Response ({filterType === 'butterworth' ? 'Maximally Flat' : `${rippleDb.toFixed(1)} dB Equiripple`})
                    </h3>
                    <span className="font-mono text-xs text-sky-700 dark:text-sky-300">
                      Rolloff: {(20 * order).toFixed(0)} dB/decade
                    </span>
                  </div>
                  <div className="h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={filterResult.bodeRows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                        <XAxis
                          dataKey="logW"
                          tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }}
                          label={{ value: 'log₁₀(ω rad/s)', position: 'insideBottom', offset: -4, fontSize: 11 }}
                        />
                        <YAxis yAxisId="mag" domain={[-100, 10]} tick={{ fontSize: 11, fill: '#0284c7' }} unit=" dB" />
                        <YAxis yAxisId="ph" orientation="right" tick={{ fontSize: 11, fill: '#059669' }} unit="°" />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'var(--theme-chart-tooltip-bg)',
                            borderColor: 'var(--theme-chart-tooltip-border)',
                            color: 'var(--theme-text)',
                            fontSize: 12,
                            borderRadius: 8,
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <ReferenceLine
                          yAxisId="mag"
                          x={Number(Math.log10(cutoffRadS).toFixed(3))}
                          stroke="#d97706"
                          strokeDasharray="4 4"
                        />
                        <ReferenceLine yAxisId="mag" y={-3} stroke="#94a3b8" strokeDasharray="3 3" />
                        <Line yAxisId="mag" type="monotone" dataKey="magDb" name="Magnitude (dB)" stroke="#0284c7" strokeWidth={2.2} dot={false} />
                        <Line yAxisId="ph" type="monotone" dataKey="phaseDeg" name="Phase (°)" stroke="#059669" strokeWidth={1.8} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* s-Plane Pole Map & Overall TF */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                    <div className="text-xs font-bold text-slate-950 dark:text-slate-50">
                      s-Plane Pole–Zero Constellation
                    </div>
                    {(() => {
                      const span = Math.max(cutoffRadS * 1.4, ...filterResult.res.poles.map((p) => Math.max(Math.abs(p.re), Math.abs(p.im))));
                      const toX = (re: number) => 200 + (re / span) * 140;
                      const toY = (im: number) => 110 - (im / span) * 90;
                      const rCirc = (cutoffRadS / span) * 140;
                      return (
                        <svg viewBox="0 0 320 220" className="w-full h-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                          <line x1={20} y1={110} x2={300} y2={110} stroke="var(--theme-chart-grid)" strokeWidth="1.2" />
                          <line x1={200} y1={15} x2={200} y2={205} stroke="#dc2626" strokeDasharray="4 4" strokeWidth="1.2" />
                          <circle cx={200} cy={110} r={rCirc} fill="none" stroke="#94a3b8" strokeDasharray="3 3" strokeWidth="1" />
                          {filterResult.res.poles.map((p, i) => {
                            const x = toX(p.re);
                            const y = toY(p.im);
                            return (
                              <g key={i}>
                                <line x1={x - 5} y1={y - 5} x2={x + 5} y2={y + 5} stroke="#0284c7" strokeWidth="2.2" />
                                <line x1={x - 5} y1={y + 5} x2={x + 5} y2={y - 5} stroke="#0284c7" strokeWidth="2.2" />
                              </g>
                            );
                          })}
                          {filterResult.res.zeros.length > 0 && (
                            <circle cx={200} cy={110} r={5.5} fill="none" stroke="#059669" strokeWidth="2" />
                          )}
                        </svg>
                      );
                    })()}
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5 text-xs">
                    <div className="font-bold text-slate-950 dark:text-slate-50">Expanded Transfer Function H(s)</div>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3 font-mono text-[11px] text-slate-900 dark:text-slate-100 break-all">
                      H(s) = ({formatPoly(filterResult.res.numerator)}) / ({formatPoly(filterResult.res.denominator)})
                    </div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300">Filter Poles:</div>
                    <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 space-y-0.5 max-h-[110px] overflow-y-auto">
                      {filterResult.res.poles.map((p, i) => (
                        <div key={i}>p_{i + 1} = {formatCplx(p, 3)} rad/s</div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 2: SANATHANAN-KOERNER SYSTEM IDENTIFICATION                    */}
      {/* ================================================================== */}
      {mode === 'sysid' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                Measured Frequency-Response G(jω) Samples
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Pick a synthetic noisy plant or paste CSV rows: <span className="font-mono">omega, real, imag</span>
              </p>
            </div>

            <div className="space-y-1.5">
              {SYSID_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applySysIdPreset(p.id)}
                  className={`cursor-pointer w-full rounded-lg border p-2.5 text-left transition-colors ${
                    sysPresetId === p.id
                      ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/35'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{p.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{p.subtitle}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="block">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Num Order m</span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={numOrder}
                  onChange={(e) => setNumOrder(Math.max(0, Math.min(5, Number(e.target.value))))}
                  className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Den Order n</span>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={denOrder}
                  onChange={(e) => setDenOrder(Math.max(1, Math.min(6, Number(e.target.value))))}
                  className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Synth Noise %</span>
                <input
                  type="number"
                  min={0}
                  max={25}
                  step={0.5}
                  value={noisePct}
                  onChange={(e) => {
                    const nextN = Math.max(0, Math.min(25, Number(e.target.value)));
                    setNoisePct(nextN);
                    applySysIdPreset(sysPresetId, nextN);
                  }}
                  className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono"
                />
              </label>
            </div>

            <textarea
              value={samplesText}
              onChange={(e) => setSamplesText(e.target.value)}
              rows={9}
              spellCheck={false}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3 font-mono text-[11px] leading-relaxed text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-7 space-y-4">
            {sysIdResult.error || !sysIdResult.fit ? (
              <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-4 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{sysIdResult.error}</span>
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-semibold">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        Converged in {sysIdResult.fit.iterationsUsed} SK iterations ({sysIdResult.sampleCount} pts)
                      </span>
                    </div>
                    <span className="font-mono font-bold text-slate-950 dark:text-slate-50 tabular-nums">
                      RMS Rel. Error: {(sysIdResult.fit.fitError * 100).toFixed(3)}%
                    </span>
                  </div>

                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3 font-mono text-xs text-slate-900 dark:text-slate-100 break-all">
                    Ĝ(s) = ({formatPoly(sysIdResult.fit.numerator)}) / ({formatPoly(sysIdResult.fit.denominator)})
                  </div>

                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                    Identified Poles: {sysIdResult.fit.poles.map((p) => formatCplx(p, 3)).join(' · ')}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <div className="text-xs font-bold text-slate-950 dark:text-slate-50">
                    Measured vs Fitted Bode Magnitude Overlay
                  </div>
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={sysIdResult.chartRows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                        <XAxis
                          dataKey="logW"
                          tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }}
                          label={{ value: 'log₁₀(ω rad/s)', position: 'insideBottom', offset: -4, fontSize: 11 }}
                        />
                        <YAxis tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }} unit=" dB" />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'var(--theme-chart-tooltip-bg)',
                            borderColor: 'var(--theme-chart-tooltip-border)',
                            color: 'var(--theme-text)',
                            fontSize: 12,
                            borderRadius: 8,
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Line type="monotone" dataKey="measuredDb" name="Measured |G(jω)| (dB)" stroke="#d97706" strokeWidth={1.6} dot={{ r: 3.5 }} />
                        <Line type="monotone" dataKey="fittedDb" name="SK Fitted |Ĝ(jω)| (dB)" stroke="#059669" strokeWidth={2.4} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
