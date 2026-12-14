import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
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
import { c, Cplx, formatCplx } from '../../utils/pycircuits/linalg';
import {
  ackermannDesign,
  createStateSpace,
  InterconnectBlockSpec,
  lqrDesign,
  runInterconnect,
  zieglerNicholsDesign,
} from '../../utils/pycircuits/controlEngine';
import {
  INTERCONNECT_PRESETS,
  STATE_FEEDBACK_PRESETS,
} from '../../utils/pycircuits/presets';

type ControlStudioMode = 'interconnect' | 'synthesis';
type AnalysisPlotMode = 'bode_nyquist' | 'root_locus' | 'step';
type SynthMethod = 'zn' | 'ackermann' | 'lqr';

const BRANCH_COLORS = ['#0284c7', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0d9488'];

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

function parseNumberList(text: string): number[] {
  const parts = text
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((v) => Number.isFinite(v));
  return parts.length > 0 ? parts : [1];
}

function parseComplexPoles(text: string): Cplx[] {
  return text
    .split(',')
    .map((raw) => raw.trim().toLowerCase().replace(/\s+/g, '').replace(/i/g, 'j'))
    .filter(Boolean)
    .map((tok) => {
      if (!tok.includes('j')) {
        const re = Number(tok);
        if (!Number.isFinite(re)) throw new Error(`Invalid pole '${tok}'.`);
        return c(re, 0);
      }
      const match = tok.match(/^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)?([+-]?\d*\.?\d*(?:e[+-]?\d+)?)j$/);
      if (!match) {
        const matchRev = tok.match(/^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)([+-])j(\d*\.?\d*(?:e[+-]?\d+)?)$/);
        if (matchRev) {
          const re = Number(matchRev[1]);
          const sign = matchRev[2] === '-' ? -1 : 1;
          const im = matchRev[3] === '' ? 1 : Number(matchRev[3]);
          return c(re, sign * im);
        }
        throw new Error(`Invalid complex pole '${tok}'. Use format like -3+2j or -4.`);
      }
      const re = match[1] ? Number(match[1]) : 0;
      const imRaw = match[2];
      const im = imRaw === '' || imRaw === '+' ? 1 : imRaw === '-' ? -1 : Number(imRaw);
      if (!Number.isFinite(re) || !Number.isFinite(im)) {
        throw new Error(`Invalid complex pole '${tok}'.`);
      }
      return c(re, im);
    });
}

export const PyCircuitsControlLab: React.FC = () => {
  const [studioMode, setStudioMode] = useState<ControlStudioMode>('interconnect');

  // =========================================================================
  // TAB 1: BLOCK DIAGRAM INTERCONNECT & CLASSIC ANALYSIS SUITE
  // =========================================================================
  const [icPresetId, setIcPresetId] = useState<string>(INTERCONNECT_PRESETS[0].id);
  const [blocks, setBlocks] = useState<InterconnectBlockSpec[]>(
    INTERCONNECT_PRESETS[0].spec.blocks
  );
  const [forwardText, setForwardText] = useState(INTERCONNECT_PRESETS[0].spec.forward.join(', '));
  const [parallelText, setParallelText] = useState(INTERCONNECT_PRESETS[0].spec.parallel.join(', '));
  const [feedbackMode, setFeedbackMode] = useState<'unity' | 'none' | 'custom'>('unity');
  const [feedbackBlocksText, setFeedbackBlocksText] = useState('h');
  const [stopTime, setStopTime] = useState<number>(INTERCONNECT_PRESETS[0].spec.stopTime);
  const [plotMode, setPlotMode] = useState<AnalysisPlotMode>('bode_nyquist');

  const applyInterconnectPreset = (presetId: string) => {
    const p = INTERCONNECT_PRESETS.find((item) => item.id === presetId);
    if (!p) return;
    setIcPresetId(p.id);
    setBlocks(p.spec.blocks.map((b) => ({ ...b })));
    setForwardText(p.spec.forward.join(', '));
    setParallelText(p.spec.parallel.join(', '));
    if (Array.isArray(p.spec.feedback)) {
      setFeedbackMode('custom');
      setFeedbackBlocksText(p.spec.feedback.join(', '));
    } else {
      setFeedbackMode(p.spec.feedback);
    }
    setStopTime(p.spec.stopTime);
  };

  const icResult = useMemo(() => {
    try {
      const forward = forwardText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const parallel = parallelText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const feedback =
        feedbackMode === 'custom'
          ? feedbackBlocksText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : feedbackMode;

      const res = runInterconnect({
        blocks,
        forward,
        parallel: parallel.length > 0 ? parallel : undefined,
        feedback,
        stopTime,
      });

      const bodeRows = res.margins.frequenciesRadS.map((w, i) => ({
        wLabel: w < 1 ? w.toFixed(2) : w.toFixed(1),
        logW: Number(Math.log10(w).toFixed(3)),
        magDb: Number(res.margins.magnitudeDb[i].toFixed(2)),
        phaseDeg: Number(res.margins.phaseDeg[i].toFixed(2)),
      }));

      const stepRows = res.step.time.map((t, i) => ({
        t: Number(t.toFixed(3)),
        y: Number(res.step.output[i].toFixed(4)),
      }));

      return { res, bodeRows, stepRows, error: null };
    } catch (err) {
      return {
        res: null,
        bodeRows: [],
        stepRows: [],
        error: err instanceof Error ? err.message : 'Interconnection failed.',
      };
    }
  }, [blocks, forwardText, parallelText, feedbackMode, feedbackBlocksText, stopTime]);

  const updateBlock = (idx: number, updated: InterconnectBlockSpec) => {
    setBlocks((prev) => prev.map((b, i) => (i === idx ? updated : b)));
  };

  const addBlock = () => {
    if (blocks.length >= 6) return;
    const nextIdx = blocks.length + 1;
    setBlocks((prev) => [...prev, { id: `b${nextIdx}`, kind: 'gain', k: 1.0 }]);
  };

  const removeBlock = (idx: number) => {
    if (blocks.length <= 1) return;
    setBlocks((prev) => prev.filter((_, i) => i !== idx));
  };

  // =========================================================================
  // TAB 2: CONTROLLER DESIGN (ZIEGLER-NICHOLS, ACKERMANN, HAMILTONIAN LQR)
  // =========================================================================
  const [ssPresetId, setSsPresetId] = useState<string>(STATE_FEEDBACK_PRESETS[0].id);
  const [synthMethod, setSynthMethod] = useState<SynthMethod>('lqr');
  const [matrixAText, setMatrixAText] = useState(
    JSON.stringify(STATE_FEEDBACK_PRESETS[0].A)
  );
  const [matrixBText, setMatrixBText] = useState(
    JSON.stringify(STATE_FEEDBACK_PRESETS[0].B)
  );
  const [matrixCText, setMatrixCText] = useState(
    JSON.stringify(STATE_FEEDBACK_PRESETS[0].C)
  );
  const [desiredPolesText, setDesiredPolesText] = useState(
    STATE_FEEDBACK_PRESETS[0].desiredPoles
  );
  const [qDiagText, setQDiagText] = useState(
    STATE_FEEDBACK_PRESETS[0].qDiag.join(', ')
  );
  const [rWeight, setRWeight] = useState<number>(STATE_FEEDBACK_PRESETS[0].rWeight);

  const loadSsPreset = (id: string) => {
    const p = STATE_FEEDBACK_PRESETS.find((item) => item.id === id);
    if (!p) return;
    setSsPresetId(p.id);
    setMatrixAText(JSON.stringify(p.A));
    setMatrixBText(JSON.stringify(p.B));
    setMatrixCText(JSON.stringify(p.C));
    setDesiredPolesText(p.desiredPoles);
    setQDiagText(p.qDiag.join(', '));
    setRWeight(p.rWeight);
  };

  const synthEval = useMemo(() => {
    try {
      const A = JSON.parse(matrixAText) as number[][];
      const B = JSON.parse(matrixBText) as number[][];
      const C = JSON.parse(matrixCText) as number[][];
      const D = [[0]];
      const model = createStateSpace(A, B, C, D);

      if (synthMethod === 'zn') {
        const zn = zieglerNicholsDesign(model);
        return { method: 'zn' as const, zn, sf: null, stepRows: [], error: null };
      }

      const sf =
        synthMethod === 'ackermann'
          ? ackermannDesign(model, parseComplexPoles(desiredPolesText))
          : lqrDesign(model, parseNumberList(qDiagText), rWeight);

      const stepRows = sf.closedStep.time.map((t, i) => ({
        t: Number(t.toFixed(3)),
        closed: Number((sf.closedStep.output[i] ?? 0).toFixed(4)),
        open: Number(
          Math.max(-20, Math.min(20, sf.openStep.output[i] ?? 0)).toFixed(4)
        ),
      }));

      return { method: synthMethod, zn: null, sf, stepRows, error: null };
    } catch (err) {
      return {
        method: synthMethod,
        zn: null,
        sf: null,
        stepRows: [],
        error: err instanceof Error ? err.message : 'Controller synthesis failed.',
      };
    }
  }, [synthMethod, matrixAText, matrixBText, matrixCText, desiredPolesText, qDiagText, rWeight]);

  return (
    <div className="space-y-6">
      {/* Studio Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div>
          <h2 className="text-sm font-bold text-slate-950 dark:text-slate-50">
            PyCircuits Control Analysis &amp; Synthesis Workbench
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Arbitrary-order SISO block diagram reduction, Nyquist &amp; Root Locus · Ziegler–Nichols, Ackermann &amp; Hamiltonian LQR
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 p-1">
          <button
            type="button"
            onClick={() => setStudioMode('interconnect')}
            className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              studioMode === 'interconnect'
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <span>Block Diagram &amp; Analysis</span>
          </button>
          <button
            type="button"
            onClick={() => setStudioMode('synthesis')}
            className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              studioMode === 'synthesis'
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Sliders className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>ZN, Ackermann &amp; LQR</span>
          </button>
        </div>
      </div>

      {/* ================================================================== */}
      {/* TAB 1: BLOCK DIAGRAM INTERCONNECT & CLASSIC ANALYSIS               */}
      {/* ================================================================== */}
      {studioMode === 'interconnect' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Builder */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                Block Library (max 6) &amp; Topology
              </h3>
              <button
                type="button"
                onClick={addBlock}
                disabled={blocks.length >= 6}
                className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-sky-700 dark:text-sky-300 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3 w-3" />
                <span>Add Block</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {INTERCONNECT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyInterconnectPreset(p.id)}
                  className={`cursor-pointer rounded-lg border p-2 text-left transition-colors ${
                    icPresetId === p.id
                      ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/35'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="text-[11px] font-bold text-slate-900 dark:text-slate-100">{p.label}</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{p.subtitle}</div>
                </button>
              ))}
            </div>

            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {blocks.map((blk, idx) => (
                <div
                  key={`${blk.id}-${idx}`}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3 space-y-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={blk.id}
                      onChange={(e) => updateBlock(idx, { ...blk, id: e.target.value })}
                      className="w-20 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono text-xs font-bold"
                      aria-label="Block ID"
                    />
                    <select
                      value={blk.kind}
                      onChange={(e) => {
                        const kind = e.target.value as InterconnectBlockSpec['kind'];
                        if (kind === 'gain') updateBlock(idx, { id: blk.id, kind: 'gain', k: 1 });
                        else if (kind === 'pid')
                          updateBlock(idx, { id: blk.id, kind: 'pid', kp: 1, ki: 0.5, kd: 0.1, derivativeFilter: 20 });
                        else
                          updateBlock(idx, { id: blk.id, kind: 'tf', num: [1], den: [1, 1] });
                      }}
                      className="flex-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                    >
                      <option value="tf">Transfer Function N(s)/D(s)</option>
                      <option value="pid">Filtered PID Controller</option>
                      <option value="gain">Static Gain K</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeBlock(idx)}
                      disabled={blocks.length <= 1}
                      className="cursor-pointer p-1 text-slate-400 hover:text-red-600 disabled:opacity-30"
                      aria-label="Remove block"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {blk.kind === 'tf' && (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">Numerator (desc s)</span>
                        <input
                          type="text"
                          value={blk.num.join(', ')}
                          onChange={(e) =>
                            updateBlock(idx, { ...blk, num: parseNumberList(e.target.value) })
                          }
                          className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono text-[11px]"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">Denominator (desc s)</span>
                        <input
                          type="text"
                          value={blk.den.join(', ')}
                          onChange={(e) =>
                            updateBlock(idx, { ...blk, den: parseNumberList(e.target.value) })
                          }
                          className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono text-[11px]"
                        />
                      </label>
                    </div>
                  )}

                  {blk.kind === 'gain' && (
                    <label className="block">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">Gain K</span>
                      <input
                        type="number"
                        step={0.25}
                        value={blk.k}
                        onChange={(e) => updateBlock(idx, { ...blk, k: Number(e.target.value) })}
                        className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono text-[11px]"
                      />
                    </label>
                  )}

                  {blk.kind === 'pid' && (
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        { label: 'Kp', val: blk.kp, key: 'kp' as const },
                        { label: 'Ki', val: blk.ki, key: 'ki' as const },
                        { label: 'Kd', val: blk.kd, key: 'kd' as const },
                        { label: 'N_filt', val: blk.derivativeFilter ?? 20, key: 'derivativeFilter' as const },
                      ].map((f) => (
                        <label key={f.key} className="block">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">{f.label}</span>
                          <input
                            type="number"
                            step={0.1}
                            value={f.val}
                            onChange={(e) =>
                              updateBlock(idx, { ...blk, [f.key]: Number(e.target.value) })
                            }
                            className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 font-mono text-[11px]"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Forward Series IDs</span>
                  <input
                    type="text"
                    value={forwardText}
                    onChange={(e) => setForwardText(e.target.value)}
                    placeholder="c, g"
                    className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Parallel Sum IDs</span>
                  <input
                    type="text"
                    value={parallelText}
                    onChange={(e) => setParallelText(e.target.value)}
                    placeholder="optional"
                    className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono text-xs"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Negative Feedback</span>
                  <select
                    value={feedbackMode}
                    onChange={(e) => setFeedbackMode(e.target.value as typeof feedbackMode)}
                    className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 text-xs"
                  >
                    <option value="unity">Unity (H = 1)</option>
                    <option value="none">Open-Loop (None)</option>
                    <option value="custom">Custom Feedback Chain</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Step Horizon (s)</span>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    step={1}
                    value={stopTime}
                    onChange={(e) => setStopTime(Math.max(1, Number(e.target.value)))}
                    className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono text-xs"
                  />
                </label>
              </div>

              {feedbackMode === 'custom' && (
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Feedback Chain Block IDs</span>
                  <input
                    type="text"
                    value={feedbackBlocksText}
                    onChange={(e) => setFeedbackBlocksText(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono text-xs"
                  />
                </label>
              )}
            </div>
          </div>

          {/* Right Analysis Stage */}
          <div className="lg:col-span-7 space-y-4">
            {icResult.error || !icResult.res ? (
              <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-4 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{icResult.error}</span>
              </div>
            ) : (
              <>
                {/* Stability + Composite TF Summary */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${
                        icResult.res.stability.classification === 'asymptotically_stable'
                          ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : icResult.res.stability.classification === 'marginally_stable'
                          ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                          : 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {icResult.res.stability.classification === 'asymptotically_stable' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      <span>{icResult.res.stability.summary}</span>
                    </div>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      Order {icResult.res.plant.order} · DC Gain{' '}
                      {icResult.res.plant.dcGain !== null
                        ? icResult.res.plant.dcGain.toFixed(3)
                        : '∞ (integrator)'}
                    </span>
                  </div>

                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3 font-mono text-xs text-slate-900 dark:text-slate-100 overflow-x-auto">
                    T(s) = ({formatPoly(icResult.res.compositeNum)}) / ({formatPoly(icResult.res.compositeDen)})
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Gain Margin</div>
                      <div className="font-mono font-bold tabular-nums text-slate-950 dark:text-slate-50">
                        {icResult.res.margins.gainMarginDb !== null
                          ? `${icResult.res.margins.gainMarginDb.toFixed(1)} dB`
                          : '∞ dB'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Phase Margin</div>
                      <div className="font-mono font-bold tabular-nums text-sky-700 dark:text-sky-300">
                        {icResult.res.margins.phaseMarginDeg !== null
                          ? `${icResult.res.margins.phaseMarginDeg.toFixed(1)}°`
                          : '—'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">ω_gc / ω_pc</div>
                      <div className="font-mono font-bold tabular-nums text-slate-950 dark:text-slate-50">
                        {icResult.res.margins.gainCrossoverRadS?.toFixed(2) ?? '—'} /{' '}
                        {icResult.res.margins.phaseCrossoverRadS?.toFixed(2) ?? '—'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">Nyquist (−1,0)</div>
                      <div className="font-mono font-bold tabular-nums text-slate-950 dark:text-slate-50">
                        N = {icResult.res.nyquist.encirclementsCw} CW
                      </div>
                    </div>
                  </div>
                </div>

                {/* Plot Switcher & View */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 p-1">
                      {[
                        { id: 'bode_nyquist', label: 'Bode Mag/Phase & Nyquist' },
                        { id: 'root_locus', label: 'Root Locus' },
                        { id: 'step', label: 'Unit Step' },
                      ].map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPlotMode(p.id as AnalysisPlotMode)}
                          className={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                            plotMode === p.id
                              ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      Poles: {icResult.res.plant.poles.slice(0, 4).map((p) => formatCplx(p, 2)).join(' · ')}
                    </span>
                  </div>

                  {plotMode === 'bode_nyquist' && (() => {
                    const pos = icResult.res.nyquist.positiveBranch;
                    const neg = icResult.res.nyquist.negativeBranch;
                    const allPts = [...pos, ...neg];
                    const maxAbs = Math.max(
                      1.5,
                      Math.min(10, ...allPts.map((p) => Math.max(Math.abs(p.re), Math.abs(p.im))))
                    );
                    const cx = 220;
                    const cy = 175;
                    const rx = 165;
                    const ry = 140;
                    const toX = (re: number) => cx + (re / maxAbs) * rx;
                    const toY = (im: number) => cy - (im / maxAbs) * ry;
                    const critX = toX(-1);
                    const critY = toY(0);
                    const unitRx = (1 / maxAbs) * rx;
                    const unitRy = (1 / maxAbs) * ry;
                    const posPath = pos
                      .filter((p) => Math.abs(p.re) <= maxAbs * 1.35 && Math.abs(p.im) <= maxAbs * 1.35)
                      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.re).toFixed(1)} ${toY(p.im).toFixed(1)}`)
                      .join(' ');
                    const negPath = neg
                      .filter((p) => Math.abs(p.re) <= maxAbs * 1.35 && Math.abs(p.im) <= maxAbs * 1.35)
                      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.re).toFixed(1)} ${toY(p.im).toFixed(1)}`)
                      .join(' ');

                    return (
                      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
                        {/* Stacked Synchronized Bode Magnitude & Phase */}
                        <div className="xl:col-span-7 space-y-2.5">
                          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 p-3">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              <span>Bode Magnitude |T(jω)| (dB)</span>
                              <span className="font-mono tabular-nums text-sky-700 dark:text-sky-300">
                                ω_gc = {icResult.res.margins.gainCrossoverRadS?.toFixed(2) ?? '—'} rad/s
                              </span>
                            </div>
                            <div className="h-[155px] w-full">
                              <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={icResult.bodeRows} margin={{ top: 4, right: 12, left: 0, bottom: 2 }}>
                                  <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                                  <XAxis dataKey="logW" tick={{ fontSize: 10, fill: 'var(--theme-chart-axis)' }} />
                                  <YAxis tick={{ fontSize: 10, fill: '#0284c7' }} unit=" dB" width={54} />
                                  <Tooltip
                                    contentStyle={{
                                      backgroundColor: 'var(--theme-chart-tooltip-bg)',
                                      borderColor: 'var(--theme-chart-tooltip-border)',
                                      color: 'var(--theme-text)',
                                      fontSize: 12,
                                      borderRadius: 8,
                                    }}
                                  />
                                  <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="4 4" />
                                  <Line type="monotone" dataKey="magDb" name="Magnitude (dB)" stroke="#0284c7" strokeWidth={2.1} dot={false} />
                                </LineChart>
                              </ResponsiveContainer>
                            </div>
                          </div>

                          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 p-3">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              <span>Bode Phase ∠T(jω) (deg)</span>
                              <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                                PM = {icResult.res.margins.phaseMarginDeg !== null ? `${icResult.res.margins.phaseMarginDeg.toFixed(1)}°` : '—'} · ω_pc = {icResult.res.margins.phaseCrossoverRadS?.toFixed(2) ?? '—'} rad/s
                              </span>
                            </div>
                            <div className="h-[155px] w-full">
                              <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={icResult.bodeRows} margin={{ top: 4, right: 12, left: 0, bottom: 4 }}>
                                  <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                                  <XAxis
                                    dataKey="logW"
                                    tick={{ fontSize: 10, fill: 'var(--theme-chart-axis)' }}
                                    label={{ value: 'log₁₀(ω rad/s)', position: 'insideBottom', offset: -2, fontSize: 10 }}
                                  />
                                  <YAxis tick={{ fontSize: 10, fill: '#059669' }} unit="°" width={54} />
                                  <Tooltip
                                    contentStyle={{
                                      backgroundColor: 'var(--theme-chart-tooltip-bg)',
                                      borderColor: 'var(--theme-chart-tooltip-border)',
                                      color: 'var(--theme-text)',
                                      fontSize: 12,
                                      borderRadius: 8,
                                    }}
                                  />
                                  <ReferenceLine y={-180} stroke="#dc2626" strokeDasharray="4 4" />
                                  <Line type="monotone" dataKey="phaseDeg" name="Phase (°)" stroke="#059669" strokeWidth={2.1} dot={false} />
                                </LineChart>
                              </ResponsiveContainer>
                            </div>
                          </div>
                        </div>

                        {/* Live Nyquist Stability Curve */}
                        <div className="xl:col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 p-3 flex flex-col justify-between space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            <span>Nyquist Stability Contour</span>
                            <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                              N = {icResult.res.nyquist.encirclementsCw} CW
                            </span>
                          </div>

                          <svg
                            viewBox="0 0 440 350"
                            className="w-full h-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                            role="img"
                            aria-label="Live Nyquist stability curve in complex Re/Im plane"
                          >
                            <line x1={25} y1={cy} x2={415} y2={cy} stroke="var(--theme-chart-grid)" strokeWidth="1.2" />
                            <line x1={cx} y1={20} x2={cx} y2={330} stroke="var(--theme-chart-grid)" strokeWidth="1.2" />
                            {/* Unit circle |G| = 1 */}
                            <ellipse
                              cx={cx}
                              cy={cy}
                              rx={unitRx}
                              ry={unitRy}
                              fill="none"
                              stroke="#94a3b8"
                              strokeDasharray="3 3"
                              strokeWidth="1"
                            />
                            <path d={posPath} fill="none" stroke="#0284c7" strokeWidth="2.3" />
                            <path d={negPath} fill="none" stroke="#0284c7" strokeWidth="1.5" strokeDasharray="5 4" opacity="0.7" />
                            {/* Critical Point (-1, 0) */}
                            <line x1={critX - 6} y1={critY - 6} x2={critX + 6} y2={critY + 6} stroke="#dc2626" strokeWidth="2.3" />
                            <line x1={critX - 6} y1={critY + 6} x2={critX + 6} y2={critY - 6} stroke="#dc2626" strokeWidth="2.3" />
                            <text x={critX + 8} y={critY - 7} fontSize="10.5" fontWeight="700" fontFamily="monospace" fill="#dc2626">
                              (−1, j0)
                            </text>
                            <text x={408} y={cy - 6} textAnchor="end" fontSize="9.5" fontFamily="monospace" fill="var(--theme-chart-axis)">
                              Re
                            </text>
                            <text x={cx + 6} y={30} fontSize="9.5" fontFamily="monospace" fill="var(--theme-chart-axis)">
                              jIm
                            </text>
                          </svg>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600 dark:text-slate-400">
                            <span>Solid: ω &gt; 0 · Dashed: ω &lt; 0</span>
                            <span>Unit circle |G|=1 shown</span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {plotMode === 'step' && (
                    <div className="h-[340px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={icResult.stepRows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                          <XAxis dataKey="t" tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }} unit="s" />
                          <YAxis tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: 'var(--theme-chart-tooltip-bg)',
                              borderColor: 'var(--theme-chart-tooltip-border)',
                              color: 'var(--theme-text)',
                              fontSize: 12,
                              borderRadius: 8,
                            }}
                          />
                          <ReferenceLine y={1} stroke="#94a3b8" strokeDasharray="4 4" />
                          <Line type="monotone" dataKey="y" name="Step Output y(t)" stroke="#0284c7" strokeWidth={2.2} dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  {plotMode === 'root_locus' && (() => {
                    const rl = icResult.res.rootLocus;
                    const pts = rl.branches.flat();
                    const maxRe = Math.max(4, Math.min(20, ...pts.map((p) => Math.abs(p.re))));
                    const maxIm = Math.max(4, Math.min(20, ...pts.map((p) => Math.abs(p.im))));
                    const span = Math.max(maxRe, maxIm);
                    const toX = (re: number) => 280 + (re / span) * 210;
                    const toY = (im: number) => 155 - (im / span) * 125;
                    return (
                      <svg viewBox="0 0 520 310" className="w-full h-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50">
                        <line x1={30} y1={155} x2={490} y2={155} stroke="var(--theme-chart-grid)" strokeWidth="1.2" />
                        <line x1={280} y1={18} x2={280} y2={292} stroke="#dc2626" strokeDasharray="4 4" strokeWidth="1.2" />
                        {rl.branches.map((branch, bi) => {
                          const d = branch
                            .filter((p) => Math.abs(p.re) <= span * 1.4 && Math.abs(p.im) <= span * 1.4)
                            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.re).toFixed(1)} ${toY(p.im).toFixed(1)}`)
                            .join(' ');
                          return (
                            <path
                              key={bi}
                              d={d}
                              fill="none"
                              stroke={BRANCH_COLORS[bi % BRANCH_COLORS.length]}
                              strokeWidth="2"
                            />
                          );
                        })}
                        {rl.openLoopPoles.map((p, i) => {
                          const x = toX(p.re);
                          const y = toY(p.im);
                          return (
                            <g key={`p-${i}`}>
                              <line x1={x - 5} y1={y - 5} x2={x + 5} y2={y + 5} stroke="#0f172a" className="dark:stroke-slate-100" strokeWidth="2" />
                              <line x1={x - 5} y1={y + 5} x2={x + 5} y2={y - 5} stroke="#0f172a" className="dark:stroke-slate-100" strokeWidth="2" />
                            </g>
                          );
                        })}
                        {rl.openLoopZeros.map((z, i) => (
                          <circle
                            key={`z-${i}`}
                            cx={toX(z.re)}
                            cy={toY(z.im)}
                            r={5}
                            fill="none"
                            stroke="#059669"
                            strokeWidth="2"
                          />
                        ))}
                      </svg>
                    );
                  })()}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 2: ZIEGLER-NICHOLS, ACKERMANN POLE PLACEMENT & HAMILTONIAN LQR */}
      {/* ================================================================== */}
      {studioMode === 'synthesis' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                State-Space Plant &amp; Design Method
              </h3>
              <button
                type="button"
                onClick={() => loadSsPreset(ssPresetId)}
                className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-sky-600"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>

            <div className="space-y-1.5">
              {STATE_FEEDBACK_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => loadSsPreset(p.id)}
                  className={`cursor-pointer w-full rounded-lg border p-2.5 text-left transition-colors ${
                    ssPresetId === p.id
                      ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/35'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{p.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{p.subtitle}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 p-1">
              {[
                { id: 'lqr', label: 'LQR (CARE)' },
                { id: 'ackermann', label: 'Ackermann' },
                { id: 'zn', label: 'Ziegler–Nichols' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSynthMethod(m.id as SynthMethod)}
                  className={`cursor-pointer rounded-md py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                    synthMethod === m.id
                      ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Matrix A (JSON)</span>
                <input
                  type="text"
                  value={matrixAText}
                  onChange={(e) => setMatrixAText(e.target.value)}
                  className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono text-[11px]"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Matrix B (n×1)</span>
                  <input
                    type="text"
                    value={matrixBText}
                    onChange={(e) => setMatrixBText(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono text-[11px]"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Matrix C (1×n)</span>
                  <input
                    type="text"
                    value={matrixCText}
                    onChange={(e) => setMatrixCText(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono text-[11px]"
                  />
                </label>
              </div>

              {synthMethod === 'ackermann' && (
                <label className="block pt-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Desired Closed-Loop Poles (comma-separated, conjugate pairs)
                  </span>
                  <input
                    type="text"
                    value={desiredPolesText}
                    onChange={(e) => setDesiredPolesText(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono text-xs"
                  />
                </label>
              )}

              {synthMethod === 'lqr' && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <label className="col-span-2 block">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      State Weight diag(Q)
                    </span>
                    <input
                      type="text"
                      value={qDiagText}
                      onChange={(e) => setQDiagText(e.target.value)}
                      className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Input Weight R</span>
                    <input
                      type="number"
                      min={0.01}
                      step={0.1}
                      value={rWeight}
                      onChange={(e) => setRWeight(Math.max(0.01, Number(e.target.value)))}
                      className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono text-xs"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Right Synthesis Outputs */}
          <div className="lg:col-span-7 space-y-4">
            {synthEval.error ? (
              <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-4 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{synthEval.error}</span>
              </div>
            ) : synthEval.method === 'zn' && synthEval.zn ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex items-start gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{synthEval.zn.message}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { title: 'Proportional (P)', g: synthEval.zn.pGains },
                    { title: 'Proportional-Integral (PI)', g: synthEval.zn.piGains },
                    { title: 'Classic PID', g: synthEval.zn.gains },
                  ].map((row) => (
                    <div
                      key={row.title}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3.5 space-y-1.5"
                    >
                      <div className="text-xs font-bold text-slate-950 dark:text-slate-50">{row.title}</div>
                      <div className="font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums space-y-0.5">
                        <div>Kp = {row.g.kp.toFixed(4)}</div>
                        <div>Ki = {row.g.ki.toFixed(4)}</div>
                        <div>Kd = {row.g.kd.toFixed(4)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              synthEval.sf && (
                <>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                    <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{synthEval.sf.message}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Feedback Gain K</div>
                        <div className="font-mono font-bold text-slate-950 dark:text-slate-50 mt-0.5">
                          [{synthEval.sf.k.map((v) => v.toFixed(3)).join(', ')}]
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Reference Pre-Gain N̄</div>
                        <div className="font-mono font-bold text-sky-700 dark:text-sky-300 mt-0.5 tabular-nums">
                          {synthEval.sf.nbar !== null ? synthEval.sf.nbar.toFixed(4) : '—'}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Closed-Loop Poles</div>
                        <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {synthEval.sf.closedPoles.map((p) => formatCplx(p, 2)).join(', ')}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-950 dark:text-slate-50">
                        Open-Loop vs Closed-Loop State-Feedback Step Response (with N̄)
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Open: {synthEval.sf.openPoles.map((p) => formatCplx(p, 2)).join(', ')}
                      </span>
                    </div>
                    <div className="h-[290px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={synthEval.stepRows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                          <XAxis dataKey="t" tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }} unit="s" />
                          <YAxis tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }} />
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
                          <ReferenceLine y={1} stroke="#94a3b8" strokeDasharray="4 4" />
                          <Line type="monotone" dataKey="closed" name="Closed-Loop u = -Kx + N̄r" stroke="#059669" strokeWidth={2.4} dot={false} />
                          <Line type="monotone" dataKey="open" name="Open-Loop Uncontrolled" stroke="#94a3b8" strokeWidth={1.6} strokeDasharray="5 4" dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};
