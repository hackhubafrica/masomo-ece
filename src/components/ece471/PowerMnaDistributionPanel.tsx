import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Code2,
  Cpu,
  RotateCcw,
} from 'lucide-react';
import {
  Bar,
  BarChart,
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
  MnaComponentSpec,
  MnaNetlistConfig,
  simulateMna,
} from '../../utils/pycircuits/powerAndMna';

type DistPresetId = 'radial_4bus' | 'ring_3bus' | 'dc_microgrid' | 'custom_json';

interface BusDescriptor {
  node: string;
  label: string;
  role: string;
}

interface BuiltDistributionCase {
  title: string;
  subtitle: string;
  mode: 'ac' | 'dc';
  nominalV: number;
  unitLabel: 'V' | 'kV';
  unitDivisor: number;
  buses: BusDescriptor[];
  branchCurrentKeys: { key: string; label: string }[];
  eventMarkersMs: { tMs: number; label: string }[];
  config: MnaNetlistConfig;
}

const CUSTOM_NETLIST_STORAGE_KEY = 'masomo_ece471_power_mna_netlist_v1';
const BUS_COLORS = ['#0284c7', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0d9488'];

function buildDistributionCase(
  presetId: Exclude<DistPresetId, 'custom_json'>,
  lineScale: number,
  loadScale: number,
  capScale: number
): BuiltDistributionCase {
  if (presetId === 'radial_4bus') {
    const vRms = 230;
    const vPeak = vRms * Math.SQRT2;
    const rLine = (base: number) => Number((base * lineScale).toFixed(4));
    const lLine = (base: number) => Number((base * lineScale).toFixed(6));
    const rLoad = (base: number) => Number((base / Math.max(0.25, loadScale)).toFixed(3));
    const cBank = Number((Math.max(1e-6, 240e-6 * capScale)).toFixed(7));

    const components: MnaComponentSpec[] = [
      {
        name: 'V_sub',
        type: 'voltage_source',
        p: 'Bus_1',
        n: '0',
        waveform: { type: 'sine', offset: 0, amplitude: vPeak, frequency: 50, phase: 0 },
      },
      // Feeder 1 -> 2
      { name: 'R_12', type: 'resistor', p: 'Bus_1', n: 'mid_12', value: rLine(0.32) },
      { name: 'L_12', type: 'inductor', p: 'mid_12', n: 'Bus_2', value: lLine(0.0014) },
      { name: 'R_load2', type: 'resistor', p: 'Bus_2', n: '0', value: rLoad(32) },
      // Feeder 2 -> 3
      { name: 'R_23', type: 'resistor', p: 'Bus_2', n: 'mid_23', value: rLine(0.45) },
      { name: 'L_23', type: 'inductor', p: 'mid_23', n: 'Bus_3', value: lLine(0.0018) },
      { name: 'R_load3', type: 'resistor', p: 'Bus_3', n: '0', value: rLoad(26) },
      // Feeder 3 -> 4
      { name: 'R_34', type: 'resistor', p: 'Bus_3', n: 'mid_34', value: rLine(0.55) },
      { name: 'L_34', type: 'inductor', p: 'mid_34', n: 'Bus_4', value: lLine(0.0022) },
      { name: 'R_load4', type: 'resistor', p: 'Bus_4', n: '0', value: rLoad(22) },
      // Switched heavy inductive load on Bus_4 at t = 25 ms
      {
        name: 'SW_motor4',
        type: 'switch',
        p: 'Bus_4',
        n: 'sw_m4',
        ron: 0.02,
        roff: 1e6,
        threshold: 0.5,
        control_points: [
          [0, 0],
          [0.0249, 0],
          [0.025, 1],
          [0.08, 1],
        ],
      },
      { name: 'R_motor4', type: 'resistor', p: 'sw_m4', n: 'mid_m4', value: rLoad(9.5) },
      { name: 'L_motor4', type: 'inductor', p: 'mid_m4', n: '0', value: 0.016 },
    ];

    if (capScale > 0.02) {
      components.push(
        {
          name: 'SW_cap4',
          type: 'switch',
          p: 'Bus_4',
          n: 'sw_c4',
          ron: 0.05,
          roff: 1e6,
          threshold: 0.5,
          control_points: [
            [0, 0],
            [0.0499, 0],
            [0.05, 1],
            [0.08, 1],
          ],
        },
        { name: 'R_damp4', type: 'resistor', p: 'sw_c4', n: 'cap_4_b', value: 0.4 },
        { name: 'C_pfc4', type: 'capacitor', p: 'cap_4_b', n: '0', value: cBank, initial: 0 }
      );
    }

    return {
      title: '4-Bus Radial LV Feeder + Switched Motor & PFC Cap Bank',
      subtitle: '50 Hz, 230 Vrms L-N slack · Heavy motor connects at 25 ms · PFC bank closes at 50 ms',
      mode: 'ac',
      nominalV: vRms,
      unitLabel: 'V',
      unitDivisor: 1,
      buses: [
        { node: 'Bus_1', label: 'Bus 1 (Slack)', role: 'Substation 230 Vrms' },
        { node: 'Bus_2', label: 'Bus 2 (Lateral)', role: 'Commercial Load' },
        { node: 'Bus_3', label: 'Bus 3 (Mid)', role: 'Residential Sector' },
        { node: 'Bus_4', label: 'Bus 4 (End)', role: 'Motor + PFC Bank' },
      ],
      branchCurrentKeys: [
        { key: 'L_12', label: 'I(Bus 1→2)' },
        { key: 'L_23', label: 'I(Bus 2→3)' },
        { key: 'L_34', label: 'I(Bus 3→4)' },
      ],
      eventMarkersMs: [
        { tMs: 25, label: 'Motor Load ON' },
        ...(capScale > 0.02 ? [{ tMs: 50, label: 'Cap Bank ON' }] : []),
      ],
      config: {
        time_step: 0.0002,
        stop_time: 0.08,
        components,
      },
    };
  }

  if (presetId === 'ring_3bus') {
    const vLnRms = 11000 / Math.sqrt(3);
    const vPeak = vLnRms * Math.SQRT2;
    const rLine = (base: number) => Number((base * lineScale).toFixed(4));
    const lLine = (base: number) => Number((base * lineScale).toFixed(6));
    const rLoad = (base: number) => Number((base / Math.max(0.25, loadScale)).toFixed(3));
    const cComp = Number((Math.max(0.5e-6, 12e-6 * capScale)).toFixed(7));

    const components: MnaComponentSpec[] = [
      {
        name: 'V_11kV',
        type: 'voltage_source',
        p: 'Bus_1',
        n: '0',
        waveform: { type: 'sine', offset: 0, amplitude: vPeak, frequency: 50, phase: 0 },
      },
      // Feeder 1 -> 2 (stiff trunk)
      { name: 'R_12', type: 'resistor', p: 'Bus_1', n: 'mid_12', value: rLine(0.75) },
      { name: 'L_12', type: 'inductor', p: 'mid_12', n: 'Bus_2', value: lLine(0.0038) },
      { name: 'R_load2', type: 'resistor', p: 'Bus_2', n: '0', value: rLoad(220) },
      // Feeder 1 -> 3 (long weaker trunk)
      { name: 'R_13', type: 'resistor', p: 'Bus_1', n: 'mid_13', value: rLine(2.1) },
      { name: 'L_13', type: 'inductor', p: 'mid_13', n: 'Bus_3', value: lLine(0.0115) },
      { name: 'R_load3', type: 'resistor', p: 'Bus_3', n: 'mid_l3', value: rLoad(85) },
      { name: 'L_load3', type: 'inductor', p: 'mid_l3', n: '0', value: 0.14 },
      // Tie switch closes at t = 35 ms to form closed 3-bus ring
      {
        name: 'SW_tie',
        type: 'switch',
        p: 'Bus_2',
        n: 'mid_tie_sw',
        ron: 0.05,
        roff: 1e7,
        threshold: 0.5,
        control_points: [
          [0, 0],
          [0.0349, 0],
          [0.035, 1],
          [0.08, 1],
        ],
      },
      { name: 'R_23', type: 'resistor', p: 'mid_tie_sw', n: 'mid_23', value: rLine(0.6) },
      { name: 'L_23', type: 'inductor', p: 'mid_23', n: 'Bus_3', value: lLine(0.0032) },
    ];

    if (capScale > 0.02) {
      components.push(
        { name: 'R_c3', type: 'resistor', p: 'Bus_3', n: 'c3_n', value: 1.0 },
        { name: 'C_shunt3', type: 'capacitor', p: 'c3_n', n: '0', value: cComp, initial: 0 }
      );
    }

    return {
      title: '3-Bus 11 kV Distribution Ring (Tie-Breaker Closure)',
      subtitle: '50 Hz, 6.35 kV L-N (11 kV L-L) · Open radial split until Tie Breaker closes at 35 ms',
      mode: 'ac',
      nominalV: vLnRms,
      unitLabel: 'kV',
      unitDivisor: 1000,
      buses: [
        { node: 'Bus_1', label: 'Bus 1 (11 kV Sub)', role: 'Primary Substation' },
        { node: 'Bus_2', label: 'Bus 2 (Trunk)', role: 'Stiff Feeder Bus' },
        { node: 'Bus_3', label: 'Bus 3 (Remote)', role: 'Heavy Industrial Load' },
      ],
      branchCurrentKeys: [
        { key: 'L_12', label: 'I(Bus 1→2)' },
        { key: 'L_13', label: 'I(Bus 1→3)' },
        { key: 'L_23', label: 'I(Tie 2→3)' },
      ],
      eventMarkersMs: [{ tMs: 35, label: 'Tie Breaker CLOSED' }],
      config: {
        time_step: 0.0002,
        stop_time: 0.08,
        components,
      },
    };
  }

  // DC Microgrid with Shockley diode isolation
  const rLine = (base: number) => Number((base * lineScale).toFixed(4));
  const lLine = (base: number) => Number((base * lineScale).toFixed(6));
  const rLoad = (base: number) => Number((base / Math.max(0.25, loadScale)).toFixed(3));
  const cBus = Number((Math.max(50e-6, 450e-6 * capScale)).toFixed(7));

  const components: MnaComponentSpec[] = [
    {
      name: 'V_dc_bus',
      type: 'voltage_source',
      p: 'Bus_1',
      n: '0',
      waveform: { type: 'dc', offset: 400 },
    },
    {
      name: 'D_iso12',
      type: 'diode',
      p: 'Bus_1',
      n: 'Bus_2',
      saturation_current: 1e-9,
      ideality_factor: 1.4,
      thermal_voltage: 0.02585,
    },
    { name: 'C_bus2', type: 'capacitor', p: 'Bus_2', n: '0', value: cBus, initial: 396 },
    { name: 'R_load2', type: 'resistor', p: 'Bus_2', n: '0', value: rLoad(40) },
    { name: 'R_23', type: 'resistor', p: 'Bus_2', n: 'mid_23', value: rLine(0.35) },
    { name: 'L_23', type: 'inductor', p: 'mid_23', n: 'Bus_3', value: lLine(0.0012) },
    { name: 'C_bus3', type: 'capacitor', p: 'Bus_3', n: '0', value: cBus, initial: 392 },
    { name: 'R_load3', type: 'resistor', p: 'Bus_3', n: '0', value: rLoad(32) },
    {
      name: 'SW_ev3',
      type: 'switch',
      p: 'Bus_3',
      n: 'sw_ev3',
      ron: 0.02,
      roff: 1e6,
      threshold: 0.5,
      control_points: [
        [0, 0],
        [0.0199, 0],
        [0.02, 1],
        [0.06, 1],
      ],
    },
    { name: 'R_ev3', type: 'resistor', p: 'sw_ev3', n: '0', value: rLoad(10) },
  ];

  return {
    title: '3-Bus 400 V DC Microgrid + Diode Isolation & EV Step Load',
    subtitle: 'Nonlinear Shockley diode Newton–Raphson feeder · EV fast-charger steps in at 20 ms',
    mode: 'dc',
    nominalV: 400,
    unitLabel: 'V',
    unitDivisor: 1,
    buses: [
      { node: 'Bus_1', label: 'Bus 1 (Rectifier)', role: '400 V DC Source' },
      { node: 'Bus_2', label: 'Bus 2 (Main DC)', role: 'Diode-Isolated Bus' },
      { node: 'Bus_3', label: 'Bus 3 (EV Bay)', role: 'Switched Charger Load' },
    ],
    branchCurrentKeys: [
      { key: 'D_iso12', label: 'I(Diode 1→2)' },
      { key: 'L_23', label: 'I(Line 2→3)' },
      { key: 'SW_ev3', label: 'I(EV Load)' },
    ],
    eventMarkersMs: [{ tMs: 20, label: 'EV Charger ON' }],
    config: {
      time_step: 0.00015,
      stop_time: 0.06,
      newton_tolerance: 1e-7,
      newton_max_iterations: 80,
      components,
    },
  };
}

interface BusMetrics {
  node: string;
  label: string;
  role: string;
  steadyV: number;
  preSwitchV: number;
  peakV: number;
  vPu: number;
  dropPct: number;
  status: 'nominal' | 'caution' | 'undervoltage' | 'overvoltage';
}

function getStatusMeta(status: BusMetrics['status']): {
  label: string;
  cls: string;
  isOk: boolean;
} {
  if (status === 'nominal') {
    return {
      label: 'NOMINAL',
      cls: 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300',
      isOk: true,
    };
  }
  if (status === 'caution') {
    return {
      label: 'SAG CAUTION',
      cls: 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300',
      isOk: false,
    };
  }
  if (status === 'overvoltage') {
    return {
      label: 'OVERVOLTAGE',
      cls: 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300',
      isOk: false,
    };
  }
  return {
    label: 'UNDERVOLTAGE',
    cls: 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300',
    isOk: false,
  };
}

function loadSavedNetlistJson(): string {
  try {
    const raw = localStorage.getItem(CUSTOM_NETLIST_STORAGE_KEY);
    if (raw) return raw;
  } catch {
    // ignore storage failures
  }
  return JSON.stringify(buildDistributionCase('radial_4bus', 1, 1, 1).config, null, 2);
}

export const PowerMnaDistributionPanel: React.FC = () => {
  const [presetId, setPresetId] = useState<DistPresetId>('radial_4bus');
  const [lineScale, setLineScale] = useState<number>(1.0);
  const [loadScale, setLoadScale] = useState<number>(1.0);
  const [capScale, setCapScale] = useState<number>(1.0);
  const [customJson, setCustomJson] = useState<string>(loadSavedNetlistJson);
  const [showNetlistDrawer, setShowNetlistDrawer] = useState<boolean>(false);

  const handleSelectPreset = (id: DistPresetId) => {
    setPresetId(id);
    if (id !== 'custom_json') {
      setLineScale(1.0);
      setLoadScale(1.0);
      setCapScale(1.0);
    }
  };

  const handleClonePresetToCustom = (sourceId: Exclude<DistPresetId, 'custom_json'>) => {
    const built = buildDistributionCase(sourceId, lineScale, loadScale, capScale);
    const json = JSON.stringify(built.config, null, 2);
    setCustomJson(json);
    try {
      localStorage.setItem(CUSTOM_NETLIST_STORAGE_KEY, json);
    } catch {
      // ignore storage errors
    }
    setPresetId('custom_json');
  };

  const handleCustomJsonChange = (next: string) => {
    setCustomJson(next);
    try {
      localStorage.setItem(CUSTOM_NETLIST_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const evalState = useMemo(() => {
    try {
      let distCase: BuiltDistributionCase;
      if (presetId === 'custom_json') {
        const parsed = JSON.parse(customJson) as MnaNetlistConfig;
        const sim = simulateMna(parsed);
        const visibleNodes = sim.nodes.filter(
          (n) => !n.startsWith('mid_') && !n.startsWith('sw_') && !n.startsWith('cap_') && !n.startsWith('c3_')
        );
        const targetNodes = visibleNodes.length > 0 ? visibleNodes : sim.nodes.slice(0, 6);
        const firstTrace = sim.nodeTraces[targetNodes[0]] ?? [1];
        const peakGuess = Math.max(1, ...firstTrace.map((v) => Math.abs(v)));
        const rmsGuess = Math.sqrt(
          firstTrace.reduce((acc, v) => acc + v * v, 0) / Math.max(1, firstTrace.length)
        );
        const isAc = Math.min(...firstTrace) < -0.25 * peakGuess;
        distCase = {
          title: 'Custom Multi-Bus MNA Netlist',
          subtitle: `${sim.nodes.length} electrical nodes · ${parsed.components.length} components`,
          mode: isAc ? 'ac' : 'dc',
          nominalV: isAc ? rmsGuess : Math.max(1, Math.abs(firstTrace[firstTrace.length - 1] ?? 1)),
          unitLabel: rmsGuess >= 1500 ? 'kV' : 'V',
          unitDivisor: rmsGuess >= 1500 ? 1000 : 1,
          buses: targetNodes.map((n, idx) => ({
            node: n,
            label: n,
            role: idx === 0 ? 'Slack / Reference' : `Node ${idx + 1}`,
          })),
          branchCurrentKeys: Object.keys(sim.currentTraces)
            .slice(0, 4)
            .map((k) => ({ key: k, label: `I(${k})` })),
          eventMarkersMs: [],
          config: parsed,
        };
      } else {
        distCase = buildDistributionCase(presetId, lineScale, loadScale, capScale);
      }

      const sim = simulateMna(distCase.config);
      const tEnd = sim.time[sim.time.length - 1] ?? 0.06;
      const steadyWindowStart = distCase.mode === 'ac' ? Math.max(0, tEnd - 0.02) : tEnd * 0.78;
      const preWindowStart = distCase.mode === 'ac' ? Math.min(0.02, tEnd * 0.25) : 0.005;
      const preWindowEnd = distCase.mode === 'ac' ? Math.min(0.04, tEnd * 0.55) : Math.min(0.018, tEnd * 0.35);

      const calcRmsOrMean = (trace: number[], startS: number, endS: number): number => {
        const vals: number[] = [];
        for (let i = 0; i < sim.time.length; i++) {
          if (sim.time[i] >= startS && sim.time[i] <= endS) {
            vals.push(trace[i]);
          }
        }
        if (vals.length === 0) return trace[trace.length - 1] ?? 0;
        if (distCase.mode === 'ac') {
          return Math.sqrt(vals.reduce((s, v) => s + v * v, 0) / vals.length);
        }
        return vals.reduce((s, v) => s + v, 0) / vals.length;
      };

      const slackTrace = sim.nodeTraces[distCase.buses[0]?.node ?? sim.nodes[0]] ?? [distCase.nominalV];
      const slackSteady = Math.max(1e-6, calcRmsOrMean(slackTrace, steadyWindowStart, tEnd));

      const busMetrics: BusMetrics[] = distCase.buses.map((b) => {
        const trace = sim.nodeTraces[b.node] ?? [0];
        const steadyV = calcRmsOrMean(trace, steadyWindowStart, tEnd);
        const preSwitchV = calcRmsOrMean(trace, preWindowStart, preWindowEnd);
        const peakV = Math.max(...trace.map((v) => Math.abs(v)));
        const vPu = steadyV / Math.max(1e-6, distCase.nominalV);
        const dropPct = ((slackSteady - steadyV) / slackSteady) * 100;
        const status: BusMetrics['status'] =
          vPu > 1.05
            ? 'overvoltage'
            : vPu >= 0.95
            ? 'nominal'
            : vPu >= 0.9
            ? 'caution'
            : 'undervoltage';
        return {
          node: b.node,
          label: b.label,
          role: b.role,
          steadyV,
          preSwitchV,
          peakV,
          vPu,
          dropPct,
          status,
        };
      });

      const waveformRows = sim.time.map((t, idx) => {
        const row: Record<string, number> = {
          tMs: Number((t * 1000).toFixed(2)),
        };
        for (const b of distCase.buses) {
          const vVal = (sim.nodeTraces[b.node]?.[idx] ?? 0) / distCase.unitDivisor;
          row[b.node] = Number(vVal.toFixed(3));
        }
        for (const br of distCase.branchCurrentKeys) {
          row[br.key] = Number((sim.currentTraces[br.key]?.[idx] ?? 0).toFixed(2));
        }
        return row;
      });

      const barRows = busMetrics.map((m) => ({
        bus: m.node,
        vPuSteady: Number(m.vPu.toFixed(4)),
        vPuPre: Number((m.preSwitchV / Math.max(1e-6, distCase.nominalV)).toFixed(4)),
      }));

      return { distCase, sim, busMetrics, waveformRows, barRows, error: null };
    } catch (err) {
      return {
        distCase: null,
        sim: null,
        busMetrics: [],
        waveformRows: [],
        barRows: [],
        error: err instanceof Error ? err.message : 'MNA distribution simulation failed.',
      };
    }
  }, [presetId, lineScale, loadScale, capScale, customJson]);

  const anyViolation = evalState.busMetrics.some((b) => b.status !== 'nominal');

  return (
    <div className="space-y-6">
      {/* Top Banner + Preset Picker */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
              <Cpu className="h-3.5 w-3.5" />
              <span>PyCircuits MNA Circuit Netlist Engine · Multi-Bus Distribution Solver</span>
            </div>
            <h2 className="text-base font-bold text-slate-950 dark:text-slate-50 mt-0.5">
              {evalState.distCase?.title ?? 'Multi-Bus MNA Power Distribution Simulator'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {evalState.distCase?.subtitle ?? 'Backward-Euler companion stamps & damped Newton–Raphson nodal solver'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {presetId !== 'custom_json' && (
              <button
                type="button"
                onClick={() => handleClonePresetToCustom(presetId)}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Code2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                <span>Edit in Netlist JSON</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowNetlistDrawer((v) => !v)}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0"
            >
              <Activity className="h-3.5 w-3.5" />
              <span>{showNetlistDrawer ? 'Hide Netlist Stamps' : 'Inspect Netlist Stamps'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
          {[
            {
              id: 'radial_4bus' as const,
              title: '4-Bus 230 V Radial Feeder',
              sub: 'Switched motor load + PFC bank',
            },
            {
              id: 'ring_3bus' as const,
              title: '3-Bus 11 kV Ring Feeder',
              sub: 'Open split → Tie breaker closure',
            },
            {
              id: 'dc_microgrid' as const,
              title: '3-Bus 400 V DC Microgrid',
              sub: 'Shockley diode + EV step load',
            },
            {
              id: 'custom_json' as const,
              title: 'Custom MNA Netlist JSON',
              sub: 'Editable nodes, lines & switches',
            },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => handleSelectPreset(p.id)}
              className={`cursor-pointer rounded-lg border p-3 text-left transition-colors ${
                presetId === p.id
                  ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/35'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{p.title}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{p.sub}</div>
            </button>
          ))}
        </div>

        {/* Parametric Sliders or Raw Netlist Editor */}
        {presetId !== 'custom_json' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <label className="block space-y-1">
              <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                <span>Feeder Impedance (R + jX)</span>
                <span className="font-mono tabular-nums font-bold">{lineScale.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.4}
                step={0.1}
                value={lineScale}
                onChange={(e) => setLineScale(Number(e.target.value))}
                className="w-full accent-emerald-700"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                <span>Network Load Demand</span>
                <span className="font-mono tabular-nums font-bold">{loadScale.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.4}
                step={0.1}
                value={loadScale}
                onChange={(e) => setLoadScale(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                <span>Shunt Cap / Bus Capacitance</span>
                <span className="font-mono tabular-nums font-bold">
                  {capScale <= 0.02 ? 'OFF (0×)' : `${capScale.toFixed(2)}×`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2.2}
                step={0.1}
                value={capScale}
                onChange={(e) => setCapScale(Number(e.target.value))}
                className="w-full accent-amber-600"
              />
            </label>
          </div>
        ) : (
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                MNA Netlist JSON (saved locally in browser)
              </span>
              <button
                type="button"
                onClick={() => handleClonePresetToCustom('radial_4bus')}
                className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:text-emerald-700"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Load 4-Bus Default</span>
              </button>
            </div>
            <textarea
              value={customJson}
              onChange={(e) => handleCustomJsonChange(e.target.value)}
              rows={9}
              spellCheck={false}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300"
            />
          </div>
        )}
      </div>

      {/* Error State or Results */}
      {evalState.error || !evalState.distCase || !evalState.sim ? (
        <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-4 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{evalState.error}</span>
        </div>
      ) : (
        <>
          {/* Single-Line Bus Diagram + Compliance Banner */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${
                  anyViolation
                    ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                    : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {anyViolation ? (
                  <AlertTriangle className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                <span>
                  {anyViolation
                    ? 'Voltage Tolerance Excursion Detected (<0.95 pu or >1.05 pu)'
                    : 'All Distribution Buses Within ±5% Steady-State Tolerance'}
                </span>
              </div>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Nodes: {evalState.sim.nodes.length} · Samples: {evalState.sim.time.length} · Max NR Iters:{' '}
                {evalState.sim.maxNewtonIters}
              </span>
            </div>

            {/* Interactive SVG Multi-Bus Feeder Schematic */}
            <svg
              viewBox="0 0 780 148"
              className="w-full h-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50"
              role="img"
              aria-label="Multi-bus power distribution single-line node voltage diagram"
            >
              {/* Feeder Trunk Lines */}
              {evalState.busMetrics.map((bus, idx) => {
                const count = evalState.busMetrics.length;
                const x = count === 1 ? 390 : 85 + (idx / (count - 1)) * 610;
                const nextX = count === 1 ? 390 : 85 + ((idx + 1) / (count - 1)) * 610;
                const color =
                  bus.status === 'nominal'
                    ? '#059669'
                    : bus.status === 'caution' || bus.status === 'overvoltage'
                    ? '#d97706'
                    : '#dc2626';
                return (
                  <g key={bus.node}>
                    {idx < count - 1 && (
                      <>
                        <line
                          x1={x}
                          y1={64}
                          x2={nextX}
                          y2={64}
                          stroke="var(--theme-wire)"
                          strokeWidth="2.4"
                        />
                        <rect
                          x={(x + nextX) / 2 - 22}
                          y={55}
                          width={44}
                          height={18}
                          rx={4}
                          fill="var(--bg-surface)"
                          stroke="var(--border-subtle)"
                        />
                        <text
                          x={(x + nextX) / 2}
                          y={67}
                          textAnchor="middle"
                          fontSize="9.5"
                          fontFamily="monospace"
                          fill="var(--text-secondary)"
                        >
                          R + jX
                        </text>
                      </>
                    )}
                    {/* Bus Bar */}
                    <line x1={x} y1={34} x2={x} y2={94} stroke={color} strokeWidth="5" strokeLinecap="round" />
                    {/* Downward Load Tap */}
                    <line x1={x} y1={94} x2={x} y2={114} stroke="var(--theme-wire-muted)" strokeWidth="1.6" />
                    <polygon points={`${x - 4},114 ${x + 4},114 ${x},122`} fill={color} />
                    {/* Labels */}
                    <text
                      x={x}
                      y={22}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill="var(--text-primary)"
                    >
                      {bus.node}
                    </text>
                    <text
                      x={x}
                      y={137}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontFamily="monospace"
                      fontWeight="700"
                      fill={color}
                    >
                      {(bus.steadyV / evalState.distCase!.unitDivisor).toFixed(
                        evalState.distCase!.unitLabel === 'kV' ? 2 : 1
                      )}{' '}
                      {evalState.distCase!.unitLabel} ({bus.vPu.toFixed(3)} pu)
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Per-Bus Node Voltage Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {evalState.busMetrics.map((bus, idx) => {
                const badge = getStatusMeta(bus.status);
                const div = evalState.distCase!.unitDivisor;
                const unit = evalState.distCase!.unitLabel;
                const decimals = unit === 'kV' ? 3 : 1;
                return (
                  <div
                    key={bus.node}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-950 dark:text-slate-50 flex items-center gap-1.5">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: BUS_COLORS[idx % BUS_COLORS.length] }}
                          />
                          <span>{bus.label}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{bus.role}</div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap shrink-0 ${badge.cls}`}
                      >
                        {badge.isOk ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <AlertTriangle className="h-3 w-3" />
                        )}
                        <span>{badge.label}</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200 dark:border-slate-700 font-mono tabular-nums">
                      <div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {evalState.distCase!.mode === 'ac' ? 'V_rms (Steady)' : 'V_dc (Steady)'}
                        </div>
                        <div className="text-sm font-bold text-slate-950 dark:text-slate-50">
                          {(bus.steadyV / div).toFixed(decimals)} {unit}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">Per-Unit / ΔV</div>
                        <div className="text-sm font-bold text-sky-700 dark:text-sky-300">
                          {bus.vPu.toFixed(3)} pu · {bus.dropPct >= 0 ? '−' : '+'}
                          {Math.abs(bus.dropPct).toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Waveforms & Bus Profile Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Multi-Bus Node Voltage Waveforms */}
            <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                  MNA Multi-Bus Node Voltage Waveforms v_k(t)
                </h3>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  Unit: {evalState.distCase.unitLabel} · dt = {(evalState.distCase.config.time_step * 1e6).toFixed(0)} μs
                </span>
              </div>
              <div className="h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={evalState.waveformRows} margin={{ top: 8, right: 14, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                    <XAxis
                      dataKey="tMs"
                      tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }}
                      unit=" ms"
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }}
                      unit={` ${evalState.distCase.unitLabel}`}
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
                    {evalState.distCase.eventMarkersMs.map((ev) => (
                      <ReferenceLine
                        key={ev.label}
                        x={ev.tMs}
                        stroke="#dc2626"
                        strokeDasharray="4 4"
                        label={{ value: ev.label, position: 'insideTopRight', fontSize: 10, fill: '#dc2626' }}
                      />
                    ))}
                    {evalState.distCase.buses.map((b, idx) => (
                      <Line
                        key={b.node}
                        type="monotone"
                        dataKey={b.node}
                        name={`V(${b.node})`}
                        stroke={BUS_COLORS[idx % BUS_COLORS.length]}
                        strokeWidth={idx === 0 ? 1.6 : 2.1}
                        dot={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Per-Unit Bus Voltage Profile + Branch Currents */}
            <div className="xl:col-span-5 space-y-6">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                    Node Voltage Profile (pu)
                  </h3>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    ANSI 0.95–1.05 pu band
                  </span>
                </div>
                <div className="h-[190px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={evalState.barRows} margin={{ top: 6, right: 10, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                      <XAxis dataKey="bus" tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }} />
                      <YAxis domain={[0.75, 1.1]} tick={{ fontSize: 11, fill: 'var(--theme-chart-axis)' }} unit=" pu" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--theme-chart-tooltip-bg)',
                          borderColor: 'var(--theme-chart-tooltip-border)',
                          color: 'var(--theme-text)',
                          fontSize: 12,
                          borderRadius: 8,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 10 }} />
                      <ReferenceLine y={0.95} stroke="#d97706" strokeDasharray="4 4" />
                      <ReferenceLine y={1.05} stroke="#d97706" strokeDasharray="4 4" />
                      <Bar dataKey="vPuPre" name="Pre-Event (pu)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="vPuSteady" name="Steady-State (pu)" fill="#059669" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {evalState.distCase.branchCurrentKeys.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50 border-b border-slate-100 dark:border-slate-800 pb-2">
                    Feeder Branch Currents (A)
                  </h3>
                  <div className="h-[170px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={evalState.waveformRows} margin={{ top: 6, right: 10, left: 0, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                        <XAxis dataKey="tMs" tick={{ fontSize: 10, fill: 'var(--theme-chart-axis)' }} unit=" ms" />
                        <YAxis tick={{ fontSize: 10, fill: 'var(--theme-chart-axis)' }} unit=" A" />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'var(--theme-chart-tooltip-bg)',
                            borderColor: 'var(--theme-chart-tooltip-border)',
                            color: 'var(--theme-text)',
                            fontSize: 12,
                            borderRadius: 8,
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 10 }} />
                        {evalState.distCase.branchCurrentKeys.map((br, idx) => (
                          <Line
                            key={br.key}
                            type="monotone"
                            dataKey={br.key}
                            name={br.label}
                            stroke={BUS_COLORS[(idx + 1) % BUS_COLORS.length]}
                            strokeWidth={1.8}
                            dot={false}
                          />
                        ))}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Optional MNA Netlist Stamps Inspector */}
          {showNetlistDrawer && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                Active MNA Netlist Component Stamps ({evalState.distCase.config.components.length} Elements)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                      <th className="py-1.5 pr-3">Name</th>
                      <th className="py-1.5 pr-3">Type</th>
                      <th className="py-1.5 pr-3">Nodes (p → n)</th>
                      <th className="py-1.5">Value / Rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {evalState.distCase.config.components.map((c) => (
                      <tr key={c.name} className="border-b border-slate-100 dark:border-slate-800/60">
                        <td className="py-1.5 pr-3 font-semibold text-slate-900 dark:text-slate-100">{c.name}</td>
                        <td className="py-1.5 pr-3 text-sky-700 dark:text-sky-300">{c.type}</td>
                        <td className="py-1.5 pr-3 text-slate-600 dark:text-slate-300">
                          {c.p} → {c.n}
                        </td>
                        <td className="py-1.5 text-slate-700 dark:text-slate-300">
                          {c.waveform
                            ? `${c.waveform.type.toUpperCase()} (${c.waveform.amplitude ?? c.waveform.offset ?? 0} V @ ${c.waveform.frequency ?? 0} Hz)`
                            : c.type === 'switch'
                            ? `R_on=${c.ron ?? 0.001} Ω, R_off=${c.roff ?? 1e6} Ω`
                            : c.type === 'diode'
                            ? `Is=${c.saturation_current ?? 1e-12} A, n=${c.ideality_factor ?? 1}`
                            : `${c.value}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
