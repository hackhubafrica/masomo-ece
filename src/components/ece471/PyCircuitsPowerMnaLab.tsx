import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  RotateCcw,
  Sliders,
  Zap,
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
import {
  MnaNetlistConfig,
  runBuckParameterSweep,
  simulateBuck,
  simulateClosedLoopBuck,
  simulateMna,
  SweepParamName,
} from '../../utils/pycircuits/powerAndMna';
import {
  DEFAULT_BUCK_PLANT,
  DEFAULT_CLOSED_LOOP_BUCK,
  MNA_PRESETS,
} from '../../utils/pycircuits/presets';

type WorkbenchTab = 'buck' | 'mna';
type BuckMode = 'open_loop' | 'closed_loop' | 'sweep';

const STORAGE_KEY = 'masomo_pycircuits_mna_netlist_v1';
const TRACE_COLORS = ['#047857', '#0284c7', '#d97706', '#dc2626', '#7c3aed', '#0d9488'];

export const PyCircuitsPowerMnaLab: React.FC = () => {
  const [tab, setTab] = useState<WorkbenchTab>('buck');

  // =========================================================================
  // 1. BUCK CONVERTER / CLOSED-LOOP PID / SWEEP STATE
  // =========================================================================
  const [buckMode, setBuckMode] = useState<BuckMode>('closed_loop');
  const [vin, setVin] = useState(DEFAULT_BUCK_PLANT.inputVoltage);
  const [duty, setDuty] = useState(DEFAULT_BUCK_PLANT.dutyCycle);
  const [fswKhz, setFswKhz] = useState(DEFAULT_BUCK_PLANT.switchingFrequency / 1000);
  const [indMh, setIndMh] = useState(DEFAULT_BUCK_PLANT.inductance * 1000);
  const [capUf, setCapUf] = useState(DEFAULT_BUCK_PLANT.capacitance * 1e6);
  const [rLoad, setRLoad] = useState(DEFAULT_BUCK_PLANT.loadResistance);

  // Closed-loop PID params
  const [vRefTarget, setVRefTarget] = useState(DEFAULT_CLOSED_LOOP_BUCK.reference.finalVoltage);
  const [pidKp, setPidKp] = useState(DEFAULT_CLOSED_LOOP_BUCK.controller.kp);
  const [pidKi, setPidKi] = useState(DEFAULT_CLOSED_LOOP_BUCK.controller.ki);
  const [pidKd, setPidKd] = useState(DEFAULT_CLOSED_LOOP_BUCK.controller.kd);

  // Sweep params
  const [sweepParam, setSweepParam] = useState<SweepParamName>('inductance');
  const [sweepValuesText, setSweepValuesText] = useState('0.0004, 0.001, 0.0025');

  const buckSim = useMemo(() => {
    try {
      const plantBase = {
        inputVoltage: vin,
        dutyCycle: duty,
        switchingFrequency: fswKhz * 1000,
        inductance: indMh / 1000,
        capacitance: capUf * 1e-6,
        loadResistance: rLoad,
        timeStep: 2e-6,
        stopTime: buckMode === 'closed_loop' ? 0.02 : 0.005,
      };

      if (buckMode === 'open_loop') {
        const res = simulateBuck(plantBase);
        const rows = res.time.map((t, i) => ({
          tMs: Number((t * 1000).toFixed(3)),
          vOut: Number(res.outputVoltage[i].toFixed(4)),
          iL: Number(res.inductorCurrent[i].toFixed(4)),
        }));
        return { mode: 'open_loop' as const, res, rows, error: null };
      }

      if (buckMode === 'closed_loop') {
        const res = simulateClosedLoopBuck(
          plantBase,
          {
            kp: pidKp,
            ki: pidKi,
            kd: pidKd,
            sampleTime: 1e-4,
            dutyMin: 0,
            dutyMax: 0.95,
          },
          {
            initialVoltage: 0,
            finalVoltage: vRefTarget,
            stepTime: 0.002,
          }
        );
        const rows = res.time.map((t, i) => ({
          tMs: Number((t * 1000).toFixed(3)),
          vOut: Number(res.outputVoltage[i].toFixed(4)),
          vRef: Number(res.referenceVoltage[i].toFixed(4)),
          iL: Number(res.inductorCurrent[i].toFixed(4)),
          dutyPct: Number((res.dutyCycle[i] * 100).toFixed(2)),
        }));
        return { mode: 'closed_loop' as const, res, rows, error: null };
      }

      const parsedVals = sweepValuesText
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((v) => Number.isFinite(v) && v > 0);
      const sw = runBuckParameterSweep(plantBase, sweepParam, parsedVals.slice(0, 5));
      const baseTime = sw.cases[0]?.time ?? [];
      const rows = baseTime.map((t, idx) => {
        const row: Record<string, number> = { tMs: Number((t * 1000).toFixed(3)) };
        sw.cases.forEach((cItem, ci) => {
          row[`v_${ci}`] = Number((cItem.outputVoltage[idx] ?? 0).toFixed(4));
        });
        return row;
      });
      return { mode: 'sweep' as const, sw, rows, error: null };
    } catch (err) {
      return {
        mode: buckMode,
        error: err instanceof Error ? err.message : 'Buck simulation failed.',
        rows: [],
      };
    }
  }, [
    buckMode,
    vin,
    duty,
    fswKhz,
    indMh,
    capUf,
    rLoad,
    vRefTarget,
    pidKp,
    pidKi,
    pidKd,
    sweepParam,
    sweepValuesText,
  ]);

  // =========================================================================
  // 2. MNA CIRCUIT NETLIST WORKBENCH STATE
  // =========================================================================
  const [selectedPresetId, setSelectedPresetId] = useState<string>(MNA_PRESETS[0].id);
  const [netlistJson, setNetlistJson] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) return saved;
    } catch {
      // ignore storage errors
    }
    return JSON.stringify(MNA_PRESETS[0].config, null, 2);
  });
  const [traceViewMode, setTraceViewMode] = useState<'nodes' | 'currents'>('nodes');

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, netlistJson);
    } catch {
      // ignore
    }
  }, [netlistJson]);

  const handleLoadMnaPreset = (presetId: string) => {
    const found = MNA_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setSelectedPresetId(found.id);
    setNetlistJson(JSON.stringify(found.config, null, 2));
  };

  const mnaEval = useMemo(() => {
    try {
      const parsed = JSON.parse(netlistJson) as MnaNetlistConfig;
      const result = simulateMna(parsed);
      const rows = result.time.map((t, i) => {
        const entry: Record<string, number> = {
          tMs: Number((t * 1000).toFixed(4)),
        };
        for (const node of result.nodes) {
          entry[`V(${node})`] = Number(result.nodeTraces[node][i].toFixed(5));
        }
        for (const comp of parsed.components) {
          entry[`I(${comp.name})`] = Number(result.currentTraces[comp.name][i].toFixed(5));
        }
        return entry;
      });
      return { config: parsed, result, rows, error: null };
    } catch (err) {
      return {
        config: null,
        result: null,
        rows: [],
        error: err instanceof Error ? err.message : 'Invalid netlist configuration.',
      };
    }
  }, [netlistJson]);

  return (
    <div className="space-y-6">
      {/* Sub-mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div>
          <h2 className="text-sm font-bold text-slate-950 dark:text-slate-50">
            PyCircuits Power Electronics &amp; MNA Transient Workbench
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            DCM-aware synchronous Buck converter + sampled PID loop · Modified Nodal Analysis with damped Newton–Raphson diodes
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 p-1">
          <button
            type="button"
            onClick={() => setTab('buck')}
            className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              tab === 'buck'
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Zap className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Buck Converter &amp; Sweeps</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('mna')}
            className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              tab === 'mna'
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Cpu className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <span>MNA Circuit Netlist</span>
          </button>
        </div>
      </div>

      {/* ================================================================== */}
      {/* TAB 1: BUCK CONVERTER + SAMPLED PID + SWEEP                         */}
      {/* ================================================================== */}
      {tab === 'buck' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls */}
          <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-1.5">
                <Sliders className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                  Buck Plant &amp; Controller
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setVin(DEFAULT_BUCK_PLANT.inputVoltage);
                  setDuty(DEFAULT_BUCK_PLANT.dutyCycle);
                  setFswKhz(10);
                  setIndMh(1.0);
                  setCapUf(100);
                  setRLoad(10);
                  setVRefTarget(5.0);
                  setPidKp(0.12);
                  setPidKi(50.0);
                  setPidKd(0.00005);
                }}
                className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 p-1">
              {[
                { id: 'open_loop', label: 'Open-Loop' },
                { id: 'closed_loop', label: 'Sampled PID' },
                { id: 'sweep', label: 'Param Sweep' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setBuckMode(m.id as BuckMode)}
                  className={`cursor-pointer rounded-md py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                    buckMode === m.id
                      ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="block space-y-1">
                <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                  <span>Input Voltage V_in</span>
                  <span className="font-mono tabular-nums">{vin.toFixed(1)} V</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={48}
                  step={0.5}
                  value={vin}
                  onChange={(e) => setVin(Number(e.target.value))}
                  className="w-full accent-emerald-700"
                />
              </label>

              {buckMode !== 'closed_loop' && (
                <label className="block space-y-1">
                  <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                    <span>Duty Cycle D</span>
                    <span className="font-mono tabular-nums">{(duty * 100).toFixed(0)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.95}
                    step={0.05}
                    value={duty}
                    onChange={(e) => setDuty(Number(e.target.value))}
                    className="w-full accent-emerald-700"
                  />
                </label>
              )}

              <label className="block space-y-1">
                <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                  <span>Inductance L</span>
                  <span className="font-mono tabular-nums">{indMh.toFixed(2)} mH</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={5.0}
                  step={0.1}
                  value={indMh}
                  onChange={(e) => setIndMh(Number(e.target.value))}
                  className="w-full accent-emerald-700"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                  <span>Output Capacitor C</span>
                  <span className="font-mono tabular-nums">{capUf.toFixed(0)} μF</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={470}
                  step={10}
                  value={capUf}
                  onChange={(e) => setCapUf(Number(e.target.value))}
                  className="w-full accent-emerald-700"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">Load R (Ω)</span>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    step={1}
                    value={rLoad}
                    onChange={(e) => setRLoad(Math.max(1, Number(e.target.value)))}
                    className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">f_sw (kHz)</span>
                  <input
                    type="number"
                    min={2}
                    max={50}
                    step={1}
                    value={fswKhz}
                    onChange={(e) => setFswKhz(Math.max(2, Number(e.target.value)))}
                    className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono text-xs"
                  />
                </label>
              </div>

              {buckMode === 'closed_loop' && (
                <div className="space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Sampled Digital PID (T_s = 100 μs)
                  </div>
                  <label className="block space-y-1">
                    <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                      <span>Target Voltage V_ref (step @ 2 ms)</span>
                      <span className="font-mono tabular-nums">{vRefTarget.toFixed(1)} V</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={Math.max(2, vin * 0.9)}
                      step={0.5}
                      value={vRefTarget}
                      onChange={(e) => setVRefTarget(Number(e.target.value))}
                      className="w-full accent-sky-600"
                    />
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Kp</span>
                      <input
                        type="number"
                        step={0.02}
                        min={0}
                        value={pidKp}
                        onChange={(e) => setPidKp(Math.max(0, Number(e.target.value)))}
                        className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-1.5 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Ki</span>
                      <input
                        type="number"
                        step={5}
                        min={0}
                        value={pidKi}
                        onChange={(e) => setPidKi(Math.max(0, Number(e.target.value)))}
                        className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-1.5 py-1 font-mono text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Kd</span>
                      <input
                        type="number"
                        step={0.00001}
                        min={0}
                        value={pidKd}
                        onChange={(e) => setPidKd(Math.max(0, Number(e.target.value)))}
                        className="mt-0.5 w-full rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-1.5 py-1 font-mono text-xs"
                      />
                    </label>
                  </div>
                </div>
              )}

              {buckMode === 'sweep' && (
                <div className="space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <label className="block">
                    <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Swept Parameter
                    </span>
                    <select
                      value={sweepParam}
                      onChange={(e) => {
                        const p = e.target.value as SweepParamName;
                        setSweepParam(p);
                        if (p === 'inductance') setSweepValuesText('0.0004, 0.001, 0.0025');
                        else if (p === 'capacitance') setSweepValuesText('0.000033, 0.0001, 0.00033');
                        else if (p === 'load_resistance') setSweepValuesText('5, 10, 25');
                        else setSweepValuesText('0.25, 0.5, 0.75');
                      }}
                      className="w-full rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-2 py-1.5 text-xs"
                    >
                      <option value="inductance">Inductance (H)</option>
                      <option value="capacitance">Capacitance (F)</option>
                      <option value="load_resistance">Load Resistance (Ω)</option>
                      <option value="duty_cycle">Duty Cycle (0..1)</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Comma-separated values (2–5 cases)
                    </span>
                    <input
                      type="text"
                      value={sweepValuesText}
                      onChange={(e) => setSweepValuesText(e.target.value)}
                      className="w-full rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-2 py-1 font-mono text-xs"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Waveforms & Telemetry */}
          <div className="lg:col-span-8 space-y-4">
            {buckSim.error ? (
              <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-4 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{buckSim.error}</span>
              </div>
            ) : (
              <>
                {buckSim.mode === 'open_loop' && buckSim.res && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'Final V_out', val: `${buckSim.res.finalVoltage.toFixed(3)} V` },
                      { label: 'Ideal D·V_in', val: `${(duty * vin).toFixed(3)} V` },
                      { label: 'Steady ΔV_pp', val: `${(buckSim.res.steadyRippleV * 1000).toFixed(1)} mV` },
                      {
                        label: 'Conduction Mode',
                        val:
                          buckSim.res.dcmFraction > 0.02
                            ? `DCM (${(buckSim.res.dcmFraction * 100).toFixed(0)}%)`
                            : `CCM · I_pk ${buckSim.res.peakCurrentA.toFixed(2)}A`,
                      },
                    ].map((m) => (
                      <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{m.label}</div>
                        <div className="font-mono text-sm font-bold text-slate-950 dark:text-slate-50 mt-0.5 tabular-nums">
                          {m.val}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {buckSim.mode === 'closed_loop' && buckSim.res && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      {
                        label: 'Final Output V_out',
                        val: `${buckSim.res.outputVoltage[buckSim.res.outputVoltage.length - 1].toFixed(3)} V`,
                      },
                      { label: 'Steady Error', val: `${(buckSim.res.finalErrorV * 1000).toFixed(1)} mV` },
                      { label: 'Step Overshoot', val: `${buckSim.res.overshootPct.toFixed(2)}%` },
                      { label: 'Peak Inductor I_L', val: `${buckSim.res.peakCurrentA.toFixed(2)} A` },
                    ].map((m) => (
                      <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{m.label}</div>
                        <div className="font-mono text-sm font-bold text-slate-950 dark:text-slate-50 mt-0.5 tabular-nums">
                          {m.val}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {buckSim.mode === 'sweep' && buckSim.sw && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {buckSim.sw.cases.map((cItem, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                        <div className="text-[11px] font-semibold" style={{ color: TRACE_COLORS[idx % TRACE_COLORS.length] }}>
                          {sweepParam} = {cItem.parameterValue}
                        </div>
                        <div className="font-mono text-xs text-slate-800 dark:text-slate-200 mt-1 tabular-nums">
                          Mean {cItem.steadyMeanVoltage.toFixed(2)}V · Ripple {(cItem.steadyRippleV * 1000).toFixed(1)}mV · I_pk {cItem.peakInductorCurrent.toFixed(2)}A
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <div className="text-xs font-bold text-slate-950 dark:text-slate-50">
                    {buckSim.mode === 'sweep'
                      ? `Output Voltage Transient Comparison across ${sweepParam}`
                      : 'Output Voltage V_out(t) & Inductor Current i_L(t)'}
                  </div>
                  <div className="h-[310px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={buckSim.rows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                        <XAxis dataKey="tMs" tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }} unit=" ms" />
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
                        {buckSim.mode === 'sweep' && buckSim.sw ? (
                          buckSim.sw.cases.map((cItem, idx) => (
                            <Line
                              key={idx}
                              type="monotone"
                              dataKey={`v_${idx}`}
                              name={`${sweepParam}=${cItem.parameterValue}`}
                              stroke={TRACE_COLORS[idx % TRACE_COLORS.length]}
                              strokeWidth={2}
                              dot={false}
                            />
                          ))
                        ) : (
                          <>
                            <Line type="monotone" dataKey="vOut" name="Output V_out (V)" stroke="#047857" strokeWidth={2.2} dot={false} />
                            {buckSim.mode === 'closed_loop' && (
                              <Line
                                type="stepAfter"
                                dataKey="vRef"
                                name="Reference V_ref (V)"
                                stroke="#0284c7"
                                strokeWidth={1.8}
                                strokeDasharray="5 4"
                                dot={false}
                              />
                            )}
                            <Line type="monotone" dataKey="iL" name="Inductor i_L (A)" stroke="#d97706" strokeWidth={1.6} dot={false} />
                          </>
                        )}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 2: MNA CIRCUIT NETLIST WORKBENCH                              */}
      {/* ================================================================== */}
      {tab === 'mna' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                Circuit Netlist Presets &amp; JSON Editor
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Supports resistor, capacitor, inductor, Shockley diode, PWL switch &amp; DC/sine sources. Edits save locally.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {MNA_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleLoadMnaPreset(preset.id)}
                  className={`cursor-pointer rounded-lg border p-2.5 text-left transition-colors ${
                    selectedPresetId === preset.id
                      ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/35'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{preset.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{preset.subtitle}</div>
                </button>
              ))}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  MNA Netlist JSON
                </label>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  auto-evaluated
                </span>
              </div>
              <textarea
                value={netlistJson}
                onChange={(e) => setNetlistJson(e.target.value)}
                spellCheck={false}
                rows={15}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3 font-mono text-[11px] leading-relaxed text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {mnaEval.error || !mnaEval.result || !mnaEval.config ? (
              <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-4 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Netlist / Convergence Error</div>
                  <div className="mt-1">{mnaEval.error}</div>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Solver Status</div>
                    <div className="inline-flex items-center gap-1 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 mt-1">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Converged</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Non-GND Nodes</div>
                    <div className="font-mono text-sm font-bold text-slate-950 dark:text-slate-50 mt-0.5 tabular-nums">
                      {mnaEval.result.nodes.length} ({mnaEval.result.nodes.join(', ')})
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Components</div>
                    <div className="font-mono text-sm font-bold text-slate-950 dark:text-slate-50 mt-0.5 tabular-nums">
                      {mnaEval.config.components.length}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Max Newton Iters</div>
                    <div className="font-mono text-sm font-bold text-slate-950 dark:text-slate-50 mt-0.5 tabular-nums">
                      {mnaEval.result.maxNewtonIters}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                        Transient Waveforms ({traceViewMode === 'nodes' ? 'Node Voltages' : 'Branch Currents'})
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Backward-Euler companion stamps with gmin={mnaEval.config.gmin ?? 1e-12} S
                      </p>
                    </div>
                    <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 p-1">
                      <button
                        type="button"
                        onClick={() => setTraceViewMode('nodes')}
                        className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          traceViewMode === 'nodes'
                            ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Voltages V(n)
                      </button>
                      <button
                        type="button"
                        onClick={() => setTraceViewMode('currents')}
                        className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          traceViewMode === 'currents'
                            ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Currents I(c)
                      </button>
                    </div>
                  </div>

                  <div className="h-[320px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={mnaEval.rows} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                        <XAxis dataKey="tMs" tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }} unit=" ms" />
                        <YAxis
                          tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }}
                          unit={traceViewMode === 'nodes' ? ' V' : ' A'}
                        />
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
                        <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="3 3" />
                        {traceViewMode === 'nodes'
                          ? mnaEval.result.nodes.map((n, idx) => (
                              <Line
                                key={n}
                                type="monotone"
                                dataKey={`V(${n})`}
                                name={`V(${n})`}
                                stroke={TRACE_COLORS[idx % TRACE_COLORS.length]}
                                strokeWidth={2}
                                dot={false}
                              />
                            ))
                          : mnaEval.config.components.map((comp, idx) => (
                              <Line
                                key={comp.name}
                                type="monotone"
                                dataKey={`I(${comp.name})`}
                                name={`I(${comp.name})`}
                                stroke={TRACE_COLORS[idx % TRACE_COLORS.length]}
                                strokeWidth={1.8}
                                dot={false}
                              />
                            ))}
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
