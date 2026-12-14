import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitFork,
  Grid3X3,
  Power,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
  AC_GRID_PRESETS,
  AcBranchInput,
  AcBusInput,
  PowerBusType,
  solveNewtonRaphsonAcPowerFlow,
} from '../../utils/powerFlowNr';

type DetailTab = 'bus_edit' | 'branch_flows' | 'matrices';

function clonePreset(presetId: string): {
  sBaseMva: number;
  vBaseKv: number;
  buses: AcBusInput[];
  branches: AcBranchInput[];
} {
  const p = AC_GRID_PRESETS.find((g) => g.id === presetId) ?? AC_GRID_PRESETS[0];
  return {
    sBaseMva: p.sBaseMva,
    vBaseKv: p.vBaseKv,
    buses: p.buses.map((b) => ({ ...b })),
    branches: p.branches.map((br) => ({ ...br })),
  };
}

export const PowerNewtonFlowPanel: React.FC = () => {
  const [presetId, setPresetId] = useState<string>(AC_GRID_PRESETS[0].id);
  const [buses, setBuses] = useState<AcBusInput[]>(() => clonePreset(AC_GRID_PRESETS[0].id).buses);
  const [branches, setBranches] = useState<AcBranchInput[]>(() => clonePreset(AC_GRID_PRESETS[0].id).branches);
  const [sBaseMva, setSBaseMva] = useState<number>(AC_GRID_PRESETS[0].sBaseMva);
  const [vBaseKv, setVBaseKv] = useState<number>(AC_GRID_PRESETS[0].vBaseKv);
  const [loadScale, setLoadScale] = useState<number>(1.0);
  const [enforceQLimits, setEnforceQLimits] = useState<boolean>(true);
  const [tolerance, setTolerance] = useState<number>(1e-6);
  const [detailTab, setDetailTab] = useState<DetailTab>('bus_edit');

  const applyPreset = (id: string) => {
    const next = clonePreset(id);
    setPresetId(id);
    setBuses(next.buses);
    setBranches(next.branches);
    setSBaseMva(next.sBaseMva);
    setVBaseKv(next.vBaseKv);
    setLoadScale(1.0);
  };

  const updateBus = (busId: number, patch: Partial<AcBusInput>) => {
    setBuses((prev) => prev.map((b) => (b.id === busId ? { ...b, ...patch } : b)));
  };

  const updateBranch = (branchId: string, patch: Partial<AcBranchInput>) => {
    setBranches((prev) => prev.map((br) => (br.id === branchId ? { ...br, ...patch } : br)));
  };

  const pf = useMemo(
    () =>
      solveNewtonRaphsonAcPowerFlow({
        buses,
        branches,
        sBaseMva,
        vBaseKv,
        loadScale,
        enforceQLimits,
        tolerance,
        maxIterations: 25,
      }),
    [buses, branches, sBaseMva, vBaseKv, loadScale, enforceQLimits, tolerance]
  );

  const busVoltageAngleRows = useMemo(
    () =>
      pf.buses.map((b) => ({
        bus: `B${b.id}`,
        name: b.name,
        vMagPu: Number(b.vMagPu.toFixed(4)),
        angleDeg: Number(b.angleDeg.toFixed(2)),
        status: b.status,
      })),
    [pf.buses]
  );

  const busMap = useMemo(() => new Map(buses.map((b) => [b.id, b])), [buses]);
  const solvedBusMap = useMemo(() => new Map(pf.buses.map((b) => [b.id, b])), [pf.buses]);

  return (
    <div className="space-y-6">
      {/* Top Grid Selection & Solver Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <GitFork className="h-3.5 w-3.5" />
              <span>Polar Newton–Raphson AC Power Flow Engine · S_base = {sBaseMva} MVA · V_base = {vBaseKv} kV</span>
            </div>
            <h2 className="text-base font-bold text-slate-950 dark:text-slate-50 mt-0.5">
              Multi-Node Transmission Grid Bus Voltages (|V|, δ°) &amp; Jacobian Convergence
            </h2>
          </div>

          <button
            type="button"
            onClick={() => applyPreset(presetId)}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Preset</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {AC_GRID_PRESETS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => applyPreset(g.id)}
              className={`cursor-pointer rounded-lg border p-3 text-left transition-colors ${
                presetId === g.id
                  ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/35'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{g.label}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{g.subtitle}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs items-center">
          <label className="block space-y-1">
            <div className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
              <span>Global Load Scaling</span>
              <span className="font-mono tabular-nums font-bold">{loadScale.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.2}
              step={0.05}
              value={loadScale}
              onChange={(e) => setLoadScale(Number(e.target.value))}
              className="w-full accent-emerald-700"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300">Mismatch Tolerance ε</span>
            <select
              value={tolerance}
              onChange={(e) => setTolerance(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 font-mono text-xs"
            >
              <option value={1e-4}>1e-4 pu (Coarse)</option>
              <option value={1e-6}>1e-6 pu (Standard IEEE)</option>
              <option value={1e-9}>1e-9 pu (High Precision)</option>
            </select>
          </label>

          <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={enforceQLimits}
              onChange={(e) => setEnforceQLimits(e.target.checked)}
              className="accent-emerald-700 h-4 w-4"
            />
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Enforce PV Q_min / Q_max Limits
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Switches generator PV → PQ when reactive ceiling hits
              </div>
            </div>
          </label>
        </div>
      </div>

      {/* Convergence Banner & System Totals */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1 text-xs font-semibold ${
              pf.converged
                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
            }`}
          >
            {pf.converged ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>
              {pf.converged
                ? `CONVERGED in ${pf.iterations} Newton–Raphson iterations · Final Mismatch = ${
                    pf.iterationTrace[pf.iterationTrace.length - 1]?.maxMismatchPu.toExponential(2) ?? '0'
                  } pu`
                : pf.errorMessage ?? 'Power Flow Did Not Converge'}
            </span>
          </div>

          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Jacobian Dim: {pf.jacobianLabels.length}×{pf.jacobianLabels.length} · Click lines below to trip (N−1)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Gen (P / Q)</div>
            <div className="font-mono font-bold tabular-nums text-slate-950 dark:text-slate-50 mt-0.5">
              {pf.totalGenMw.toFixed(1)} MW
            </div>
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {pf.totalGenMvar >= 0 ? '+' : '−'}
              {Math.abs(pf.totalGenMvar).toFixed(1)} Mvar
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Load (P / Q)</div>
            <div className="font-mono font-bold tabular-nums text-sky-700 dark:text-sky-300 mt-0.5">
              {pf.totalLoadMw.toFixed(1)} MW
            </div>
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {pf.totalLoadMvar.toFixed(1)} Mvar
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Grid Losses (I²R)</div>
            <div className="font-mono font-bold tabular-nums text-amber-700 dark:text-amber-300 mt-0.5">
              {pf.totalLossMw.toFixed(2)} MW
            </div>
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {pf.totalGenMw > 0.1 ? `${((pf.totalLossMw / pf.totalGenMw) * 100).toFixed(2)}% of gen` : '—'}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Lowest Bus |V|</div>
            <div
              className={`font-mono font-bold tabular-nums mt-0.5 ${
                pf.minVoltagePu < 0.95 ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {pf.minVoltagePu.toFixed(4)} pu
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {pf.minVoltageBusName || '—'}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Highest Bus |V|</div>
            <div className="font-mono font-bold tabular-nums text-slate-950 dark:text-slate-50 mt-0.5">
              {pf.maxVoltagePu.toFixed(4)} pu
            </div>
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {(pf.maxVoltagePu * vBaseKv).toFixed(1)} kV
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Max Angle Spread</div>
            <div className="font-mono font-bold tabular-nums text-slate-950 dark:text-slate-50 mt-0.5">
              {pf.maxAngleSpreadDeg.toFixed(2)}°
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Δδ_max across grid</div>
          </div>
        </div>

        {/* Interactive Transmission Grid SVG Schematic */}
        <svg
          viewBox="0 0 820 310"
          className="w-full h-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
          role="img"
          aria-label="Interactive multi-node transmission grid schematic with Newton-Raphson bus voltage magnitudes, phase angles, and branch power flows"
        >
          {/* Branches (Click to Toggle N-1 Contingency) */}
          {pf.branches.map((br) => {
            const b1 = busMap.get(br.fromBusId);
            const b2 = busMap.get(br.toBusId);
            if (!b1 || !b2) return null;
            const x1 = (b1.xPos / 100) * 760 + 30;
            const y1 = (b1.yPos / 100) * 250 + 25;
            const x2 = (b2.xPos / 100) * 760 + 30;
            const y2 = (b2.yPos / 100) * 250 + 25;
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2;
            const overloaded = br.loadingPct > 95;
            const strokeColor = !br.inService
              ? '#94a3b8'
              : overloaded
              ? '#dc2626'
              : br.loadingPct > 75
              ? '#d97706'
              : 'var(--theme-wire)';
            const forwardFlow = br.pFromToMw >= 0;
            const labelMw = br.inService
              ? `${Math.abs(br.pFromToMw).toFixed(1)} MW ${forwardFlow ? '→' : '←'}`
              : `${br.id} TRIPPED`;

            return (
              <g
                key={br.id}
                onClick={() => updateBranch(br.id, { inService: !br.inService })}
                className="cursor-pointer"
              >
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={strokeColor}
                  strokeWidth={br.inService ? 2.6 : 1.6}
                  strokeDasharray={br.inService ? undefined : '6 5'}
                  opacity={br.inService ? 0.92 : 0.45}
                />
                <rect
                  x={mx - 42}
                  y={my - 10}
                  width={84}
                  height={20}
                  rx={4}
                  fill="var(--bg-surface)"
                  stroke={overloaded ? '#dc2626' : 'var(--border-subtle)'}
                />
                <text
                  x={mx}
                  y={my + 3.5}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontFamily="monospace"
                  fontWeight="700"
                  fill={!br.inService ? '#94a3b8' : overloaded ? '#dc2626' : 'var(--text-primary)'}
                >
                  {labelMw}
                </text>
              </g>
            );
          })}

          {/* Bus Nodes */}
          {buses.map((b) => {
            const sb = solvedBusMap.get(b.id);
            const cx = (b.xPos / 100) * 760 + 30;
            const cy = (b.yPos / 100) * 250 + 25;
            const vMag = sb?.vMagPu ?? b.vSetPu;
            const ang = sb?.angleDeg ?? 0;
            const statusColor =
              !sb || !pf.converged
                ? '#64748b'
                : sb.status === 'nominal'
                ? '#059669'
                : sb.status === 'low'
                ? '#dc2626'
                : '#d97706';

            return (
              <g key={b.id}>
                <rect
                  x={cx - 56}
                  y={cy - 26}
                  width={112}
                  height={52}
                  rx={8}
                  fill="var(--bg-surface)"
                  stroke={statusColor}
                  strokeWidth="2.4"
                />
                <text
                  x={cx}
                  y={cy - 9}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="var(--text-primary)"
                >
                  {b.name} ({sb?.effectiveType ?? b.type})
                </text>
                <text
                  x={cx}
                  y={cy + 6}
                  textAnchor="middle"
                  fontSize="11"
                  fontFamily="monospace"
                  fontWeight="700"
                  fill={statusColor}
                >
                  {vMag.toFixed(4)} pu ∠ {ang.toFixed(2)}°
                </text>
                <text
                  x={cx}
                  y={cy + 20}
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="monospace"
                  fill="var(--text-secondary)"
                >
                  P:{((sb?.pGenMw ?? 0) - (sb?.pLoadMw ?? 0)).toFixed(0)} MW · Q:{((sb?.qGenMvar ?? 0) - (sb?.qLoadMvar ?? 0)).toFixed(0)} Mvar
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Voltage Magnitude, Phase Angle & Quadratic Convergence Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
            <h3 className="text-xs font-bold text-slate-950 dark:text-slate-50">
              Bus Voltage Magnitudes |V_i| (pu)
            </h3>
            <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">0.95–1.05 pu</span>
          </div>
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={busVoltageAngleRows} margin={{ top: 6, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                <XAxis dataKey="bus" tick={{ fontSize: 10.5, fill: 'var(--theme-chart-axis)' }} />
                <YAxis domain={[0.8, 1.12]} tick={{ fontSize: 10.5, fill: 'var(--theme-chart-axis)' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--theme-chart-tooltip-bg)',
                    borderColor: 'var(--theme-chart-tooltip-border)',
                    color: 'var(--theme-text)',
                    fontSize: 12,
                    borderRadius: 8,
                  }}
                />
                <ReferenceLine y={0.95} stroke="#d97706" strokeDasharray="4 4" />
                <ReferenceLine y={1.05} stroke="#d97706" strokeDasharray="4 4" />
                <Bar dataKey="vMagPu" name="|V| (pu)" radius={[4, 4, 0, 0]}>
                  {busVoltageAngleRows.map((row) => (
                    <Cell
                      key={row.bus}
                      fill={
                        row.status === 'nominal'
                          ? '#059669'
                          : row.status === 'low'
                          ? '#dc2626'
                          : '#d97706'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
            <h3 className="text-xs font-bold text-slate-950 dark:text-slate-50">
              Bus Phase Angles δ_i (°)
            </h3>
            <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">Slack = 0° ref</span>
          </div>
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={busVoltageAngleRows} margin={{ top: 6, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                <XAxis dataKey="bus" tick={{ fontSize: 10.5, fill: 'var(--theme-chart-axis)' }} />
                <YAxis tick={{ fontSize: 10.5, fill: 'var(--theme-chart-axis)' }} unit="°" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--theme-chart-tooltip-bg)',
                    borderColor: 'var(--theme-chart-tooltip-border)',
                    color: 'var(--theme-text)',
                    fontSize: 12,
                    borderRadius: 8,
                  }}
                />
                <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="3 3" />
                <Bar dataKey="angleDeg" name="Angle δ (°)" fill="#0284c7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
            <h3 className="text-xs font-bold text-slate-950 dark:text-slate-50">
              Quadratic Convergence log₁₀|ΔP, ΔQ|
            </h3>
            <span className="font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
              ε = {tolerance.toExponential(0)}
            </span>
          </div>
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={pf.iterationTrace} margin={{ top: 6, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--theme-chart-grid)" />
                <XAxis dataKey="iter" tick={{ fontSize: 10.5, fill: 'var(--theme-chart-axis)' }} />
                <YAxis domain={[-12, 1]} tick={{ fontSize: 10.5, fill: 'var(--theme-chart-axis)' }} />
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
                <ReferenceLine y={Math.log10(tolerance)} stroke="#059669" strokeDasharray="4 4" />
                <Line
                  type="monotone"
                  dataKey="log10Mismatch"
                  name="log₁₀(Max Mismatch)"
                  stroke="#7c3aed"
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Detailed Tabbed Inspector: Editable Bus Table, Branch Flows & Matrices */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 p-1">
            {[
              { id: 'bus_edit', label: 'Bus Voltages & Editable Grid', icon: Sliders },
              { id: 'branch_flows', label: 'Branch Flows, Losses & Iterations', icon: Power },
              { id: 'matrices', label: 'Y_bus & Final Jacobian Matrix', icon: Grid3X3 },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDetailTab(t.id as DetailTab)}
                  className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                    detailTab === t.id
                      ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {detailTab === 'bus_edit' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Bus</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">|V| Solved (pu)</th>
                  <th className="py-2 pr-3">Angle δ (°)</th>
                  <th className="py-2 pr-3">V_set (pu)</th>
                  <th className="py-2 pr-3">P_gen (MW)</th>
                  <th className="py-2 pr-3">P_load (MW)</th>
                  <th className="py-2 pr-3">Q_load (Mvar)</th>
                  <th className="py-2 pr-3">Q_shunt (Mvar)</th>
                  <th className="py-2">Solved Q_gen &amp; Status</th>
                </tr>
              </thead>
              <tbody>
                {buses.map((b) => {
                  const sb = solvedBusMap.get(b.id);
                  const isLow = sb?.status === 'low';
                  const isHigh = sb?.status === 'high';
                  return (
                    <tr key={b.id} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="py-2 pr-3 font-semibold text-slate-950 dark:text-slate-50 whitespace-nowrap">
                        {b.name}
                      </td>
                      <td className="py-2 pr-3">
                        <select
                          value={b.type}
                          onChange={(e) => updateBus(b.id, { type: e.target.value as PowerBusType })}
                          className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-1 font-mono text-xs"
                        >
                          <option value="Slack">Slack</option>
                          <option value="PV">PV</option>
                          <option value="PQ">PQ</option>
                        </select>
                      </td>
                      <td className="py-2 pr-3 font-mono font-bold text-slate-950 dark:text-slate-50">
                        {sb ? `${sb.vMagPu.toFixed(4)} (${sb.vKv.toFixed(1)} kV)` : '—'}
                      </td>
                      <td className="py-2 pr-3 font-mono font-bold text-sky-700 dark:text-sky-300">
                        {sb ? `${sb.angleDeg.toFixed(2)}°` : '—'}
                      </td>
                      <td className="py-2 pr-3">
                        <input
                          type="number"
                          step={0.01}
                          min={0.85}
                          max={1.15}
                          disabled={b.type === 'PQ'}
                          value={b.vSetPu}
                          onChange={(e) => updateBus(b.id, { vSetPu: Number(e.target.value) })}
                          className="w-16 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 font-mono text-xs disabled:opacity-40"
                        />
                      </td>
                      <td className="py-2 pr-3">
                        {b.type === 'Slack' ? (
                          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                            {sb ? sb.pGenMw.toFixed(1) : '—'} (auto)
                          </span>
                        ) : (
                          <input
                            type="number"
                            step={5}
                            value={b.pGenMw}
                            onChange={(e) => updateBus(b.id, { pGenMw: Number(e.target.value) })}
                            className="w-16 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 font-mono text-xs"
                          />
                        )}
                      </td>
                      <td className="py-2 pr-3">
                        <input
                          type="number"
                          step={5}
                          min={0}
                          value={b.pLoadMw}
                          onChange={(e) => updateBus(b.id, { pLoadMw: Math.max(0, Number(e.target.value)) })}
                          className="w-16 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 font-mono text-xs"
                        />
                      </td>
                      <td className="py-2 pr-3">
                        <input
                          type="number"
                          step={5}
                          value={b.qLoadMvar}
                          onChange={(e) => updateBus(b.id, { qLoadMvar: Number(e.target.value) })}
                          className="w-16 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 font-mono text-xs"
                        />
                      </td>
                      <td className="py-2 pr-3">
                        <input
                          type="number"
                          step={5}
                          value={b.shuntMvar}
                          onChange={(e) => updateBus(b.id, { shuntMvar: Number(e.target.value) })}
                          className="w-16 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 font-mono text-xs"
                        />
                      </td>
                      <td className="py-2 whitespace-nowrap">
                        <div className="flex items-center gap-2 font-mono">
                          <span>{sb ? `${sb.qGenMvar.toFixed(1)} Mvar` : '—'}</span>
                          {sb?.qClamped && (
                            <span className="rounded border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                              PV→PQ
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                              isLow
                                ? 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                                : isHigh
                                ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                                : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {isLow || isHigh ? <AlertTriangle className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                            <span>{isLow ? 'LOW' : isHigh ? 'HIGH' : 'OK'}</span>
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {detailTab === 'branch_flows' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7 overflow-x-auto">
              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 mb-2">
                Transmission Branch Power Flows, Transformer Taps &amp; N−1 Status
              </h4>
              <table className="w-full text-left font-mono text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <th className="py-1.5 pr-2">Line</th>
                    <th className="py-1.5 pr-2">Status</th>
                    <th className="py-1.5 pr-2">Tap a</th>
                    <th className="py-1.5 pr-2">P_ij (MW)</th>
                    <th className="py-1.5 pr-2">Q_ij (Mvar)</th>
                    <th className="py-1.5 pr-2">Loss (MW)</th>
                    <th className="py-1.5">Load %</th>
                  </tr>
                </thead>
                <tbody>
                  {pf.branches.map((br, idx) => {
                    const orig = branches[idx];
                    return (
                      <tr key={br.id} className="border-b border-slate-100 dark:border-slate-800/60">
                        <td className="py-1.5 pr-2 font-bold text-slate-900 dark:text-slate-100">{br.id}</td>
                        <td className="py-1.5 pr-2">
                          <button
                            type="button"
                            onClick={() => updateBranch(br.id, { inService: !br.inService })}
                            className={`cursor-pointer rounded border px-2 py-0.5 text-[10px] font-bold ${
                              br.inService
                                ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                : 'border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                            }`}
                          >
                            {br.inService ? 'IN' : 'TRIP'}
                          </button>
                        </td>
                        <td className="py-1.5 pr-2">
                          <input
                            type="number"
                            step={0.01}
                            min={0.85}
                            max={1.15}
                            value={orig?.tapRatio ?? 1}
                            onChange={(e) => updateBranch(br.id, { tapRatio: Number(e.target.value) })}
                            className="w-14 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 py-0.5 text-[11px]"
                          />
                        </td>
                        <td className="py-1.5 pr-2 text-sky-700 dark:text-sky-300">
                          {br.inService ? br.pFromToMw.toFixed(2) : '0.00'}
                        </td>
                        <td className="py-1.5 pr-2">{br.inService ? br.qFromToMvar.toFixed(2) : '0.00'}</td>
                        <td className="py-1.5 pr-2 text-amber-700 dark:text-amber-300">
                          {br.inService ? br.pLossMw.toFixed(3) : '0.000'}
                        </td>
                        <td
                          className={`py-1.5 font-bold ${
                            br.loadingPct > 95
                              ? 'text-red-700 dark:text-red-300'
                              : br.loadingPct > 75
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {br.inService ? `${br.loadingPct.toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="xl:col-span-5 overflow-x-auto">
              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 mb-2">
                Newton–Raphson Iteration Log
              </h4>
              <table className="w-full text-left font-mono text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <th className="py-1.5 pr-2">Iter</th>
                    <th className="py-1.5 pr-2">max|ΔP|</th>
                    <th className="py-1.5 pr-2">max|ΔQ|</th>
                    <th className="py-1.5">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {pf.iterationTrace.map((rec) => (
                    <tr key={rec.iter} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="py-1.5 pr-2 font-bold">{rec.iter}</td>
                      <td className="py-1.5 pr-2">{rec.maxDeltaPPu.toExponential(2)}</td>
                      <td className="py-1.5 pr-2">{rec.maxDeltaQPu.toExponential(2)}</td>
                      <td className="py-1.5 text-[11px] font-sans text-slate-600 dark:text-slate-400">{rec.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {detailTab === 'matrices' && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 text-xs">
            <div className="space-y-2 overflow-x-auto">
              <h4 className="font-bold text-slate-900 dark:text-slate-100">
                Nodal Admittance Matrix Y_bus = G + jB (pu)
              </h4>
              <table className="w-full text-left font-mono text-[11px] tabular-nums border border-slate-200 dark:border-slate-800 rounded-lg">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
                    <th className="p-2">Bus</th>
                    {buses.map((b) => (
                      <th key={b.id} className="p-2">B{b.id}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pf.yBusReal.map((row, i) => (
                    <tr key={buses[i]?.id ?? i} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="p-2 font-bold bg-slate-50/70 dark:bg-slate-800/40">B{buses[i]?.id}</td>
                      {row.map((gVal, j) => {
                        const bVal = pf.yBusImag[i][j];
                        const sign = bVal >= 0 ? '+' : '−';
                        return (
                          <td key={j} className="p-2 whitespace-nowrap">
                            {gVal.toFixed(2)}{sign}j{Math.abs(bVal).toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-2 overflow-x-auto">
              <h4 className="font-bold text-slate-900 dark:text-slate-100">
                Final Polar Jacobian J = [∂P/∂δ ∂P/∂|V| ; ∂Q/∂δ ∂Q/∂|V|]
              </h4>
              {pf.finalJacobian.length === 0 ? (
                <p className="text-slate-500 dark:text-slate-400">No unknown state variables (all Slack).</p>
              ) : (
                <table className="w-full text-left font-mono text-[11px] tabular-nums border border-slate-200 dark:border-slate-800 rounded-lg">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
                      <th className="p-2">Eq \ Var</th>
                      {pf.jacobianLabels.map((lbl) => (
                        <th key={lbl} className="p-2">{lbl}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pf.finalJacobian.map((row, r) => (
                      <tr key={r} className="border-b border-slate-100 dark:border-slate-800/60">
                        <td className="p-2 font-bold bg-slate-50/70 dark:bg-slate-800/40">
                          {pf.jacobianLabels[r]?.startsWith('δ')
                            ? `P${pf.jacobianLabels[r].slice(1)}`
                            : `Q${pf.jacobianLabels[r]?.replace(/\|V|\|/g, '')}`}
                        </td>
                        {row.map((val, c) => (
                          <td key={c} className="p-2">
                            {val.toFixed(2)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
