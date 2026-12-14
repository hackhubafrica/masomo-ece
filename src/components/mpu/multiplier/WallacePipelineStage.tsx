import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
  StepForward,
} from 'lucide-react';
import {
  MultiplierArchMode,
  PipelineQueueEntry,
  solveWallaceAndPipeline,
} from '../../../utils/multiplierTensorModel';
import { WallaceTournamentBracket } from './WallaceTournamentBracket';

interface WallacePipelineStageProps {
  bitWidth: 4 | 8;
  onChangeBitWidth: (w: 4 | 8) => void;
  aVal: number;
  bVal: number;
  onChangeA: (v: number) => void;
  onChangeB: (v: number) => void;
  gateDelayPs: number;
  clockGhz: number;
}

const ARCH_MODES: { id: MultiplierArchMode; label: string; shortNote: string }[] = [
  { id: 'array', label: 'Array Baseline', shortNote: 'Ripple carries inside every row' },
  { id: 'carry_save', label: 'Carry-Save', shortNote: 'Defer carries diagonally down' },
  { id: 'wallace_tree', label: 'Wallace Tree', shortNote: '3:2 parallel full-adder tree' },
  {
    id: 'pipelined_wallace',
    label: '5-Stage Pipelined',
    shortNote: 'Clock latches yield 1 mul/cycle',
  },
];

const PIPELINE_STAGE_NAMES = [
  'S1 · Partial Prod',
  'S2 · Wallace R1',
  'S3 · Wallace R2',
  'S4 · CSA Merge',
  'S5 · Final CPA/CLA',
];

export const WallacePipelineStage: React.FC<WallacePipelineStageProps> = ({
  bitWidth,
  onChangeBitWidth,
  aVal,
  bVal,
  onChangeA,
  onChangeB,
  gateDelayPs,
  clockGhz,
}) => {
  const [archMode, setArchMode] = useState<MultiplierArchMode>('pipelined_wallace');
  const [boothEnabled, setBoothEnabled] = useState<boolean>(false);
  const [claEnabled, setClaEnabled] = useState<boolean>(true);
  const [activeCycle, setActiveCycle] = useState<number>(5);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const queue: PipelineQueueEntry[] = useMemo(() => {
    const mask = (1 << bitWidth) - 1;
    const basePairs: [number, number][] = [
      [aVal & mask, bVal & mask],
      [bitWidth === 4 ? 11 : 185, bitWidth === 4 ? 7 : 42],
      [bitWidth === 4 ? 14 : 210, bitWidth === 4 ? 9 : 77],
      [bitWidth === 4 ? 6 : 99, bitWidth === 4 ? 13 : 123],
      [bitWidth === 4 ? 15 : 240, bitWidth === 4 ? 5 : 64],
    ];
    return basePairs.map(([pa, pb], i) => ({
      id: `M${i + 1}`,
      label: `M${i + 1}: ${pa}×${pb}`,
      a: pa,
      b: pb,
      product: pa * pb,
    }));
  }, [aVal, bVal, bitWidth]);

  const sim = useMemo(
    () =>
      solveWallaceAndPipeline(
        aVal,
        bVal,
        bitWidth,
        archMode,
        gateDelayPs,
        clockGhz,
        boothEnabled,
        claEnabled,
        queue
      ),
    [aVal, bVal, bitWidth, archMode, gateDelayPs, clockGhz, boothEnabled, claEnabled, queue]
  );

  const maxCycle = sim.pipelineTimeline.length;
  const clampedCycle = Math.max(1, Math.min(activeCycle, maxCycle));
  const currentSnapshot = sim.pipelineTimeline[clampedCycle - 1] ?? sim.pipelineTimeline[0];

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setActiveCycle((prev) => {
        if (prev >= maxCycle) {
          setIsPlaying(false);
          return maxCycle;
        }
        return prev + 1;
      });
    }, 700);
    return () => window.clearInterval(timer);
  }, [isPlaying, maxCycle]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left Interactive Wallace Compression + Pipeline Canvas (~65%) */}
      <div className="xl:col-span-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              Carry-Save, Wallace Tree (3:2 Compression) & 5-Stage Pipelining
            </h3>
            <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums mt-0.5">
              Critical Path: {sim.criticalPathGates} gates ({Math.round(sim.totalLatencyPs)} ps) ·{' '}
              Latency: {sim.latencyCycles} cycle{sim.latencyCycles > 1 ? 's' : ''} ·{' '}
              Throughput: {(sim.multipliesPerSecond / 1e9).toFixed(2)}B muls/s
            </p>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1">
            {([4, 8] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => onChangeBitWidth(w)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  bitWidth === w
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {w}-Bit Tree
              </button>
            ))}
          </div>
        </div>

        {/* Optimization Architecture Switcher */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {ARCH_MODES.map((m) => {
            const active = archMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setArchMode(m.id);
                  setActiveCycle(m.id === 'pipelined_wallace' ? 5 : 1);
                }}
                className={`cursor-pointer rounded-lg border p-2.5 text-left transition-colors ${
                  active
                    ? 'border-sky-500 bg-sky-500/10 text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="text-xs font-bold">{m.label}</div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{m.shortNote}</div>
              </button>
            );
          })}
        </div>

        {/* Section A: Interactive Wallace Tree 3:2 Compressor Tournament Brackets */}
        <WallaceTournamentBracket
          bitWidth={bitWidth}
          aVal={aVal}
          bVal={bVal}
          onChangeA={onChangeA}
          onChangeB={onChangeB}
          rounds={sim.wallaceRounds}
          finalSumBits={sim.finalCsaSumBits}
          finalCarryBits={sim.finalCsaCarryBits}
          finalSumValue={sim.finalSumValue}
          finalCarryValue={sim.finalCarryValue}
          finalProduct={sim.finalProduct}
          claEnabled={claEnabled}
        />

        {/* Section B: 5-Stage Pipeline Latch Queue & Clock Timeline */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5 space-y-3 overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-[var(--text-primary)]">
              {archMode === 'pipelined_wallace'
                ? '5-Stage Pipelined Datapath (5 Multiplications In-Flight Simultaneously)'
                : 'Non-Pipelined Datapath (One Multiplication Occupies Hardware Until Completion)'}
            </h4>
            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold tabular-nums">
              Cycle T{clampedCycle} · Completed: {currentSnapshot?.totalCompleted ?? 0} / {queue.length}
            </span>
          </div>

          {/* Live Stage Latch Boxes for Current Cycle */}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            {PIPELINE_STAGE_NAMES.map((stageLabel, sIdx) => {
              const slot = currentSnapshot?.stageSlots[sIdx] ?? null;
              const inactiveInSingleCycleMode =
                archMode !== 'pipelined_wallace' && sIdx > 0;
              return (
                <div
                  key={stageLabel}
                  className={`rounded-lg border p-2.5 text-xs transition-colors ${
                    inactiveInSingleCycleMode
                      ? 'border-dashed border-[var(--border-subtle)] opacity-45 bg-[var(--bg-surface)]'
                      : slot
                      ? 'border-sky-500 bg-sky-500/12'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold text-[var(--text-muted)]">
                    <span>{stageLabel}</span>
                    {sIdx < 4 && <ArrowRight className="h-3 w-3 hidden sm:inline" />}
                  </div>
                  <div className="mt-1.5 font-mono font-bold text-[var(--text-primary)] truncate tabular-nums">
                    {inactiveInSingleCycleMode
                      ? 'Comb. Chain'
                      : slot
                      ? slot.label
                      : 'Idle'}
                  </div>
                  <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    {slot ? `= ${slot.product}` : '—'}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Clock-by-Clock Execution Grid */}
          <table className="w-full text-left font-mono text-[11px] tabular-nums min-w-[520px]">
            <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
              <tr>
                <th className="py-1.5 pr-2">Cycle</th>
                {PIPELINE_STAGE_NAMES.map((name) => (
                  <th key={name} className="py-1.5 px-1.5">
                    {name.split(' · ')[0]}
                  </th>
                ))}
                <th className="py-1.5 pl-2">Retired Out</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {sim.pipelineTimeline.map((row) => {
                const active = row.cycle === clampedCycle;
                return (
                  <tr
                    key={row.cycle}
                    onClick={() => {
                      setIsPlaying(false);
                      setActiveCycle(row.cycle);
                    }}
                    className={`cursor-pointer transition-colors ${
                      active
                        ? 'bg-sky-500/14 font-bold text-[var(--text-primary)]'
                        : 'hover:bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <td className="py-1.5 pr-2">T{row.cycle}</td>
                    {row.stageSlots.map((slot, sIdx) => (
                      <td key={sIdx} className="py-1.5 px-1.5">
                        {slot ? slot.id : '·'}
                      </td>
                    ))}
                    <td className="py-1.5 pl-2 text-emerald-700 dark:text-emerald-300">
                      {row.completedThisCycle
                        ? `${row.completedThisCycle.label} (${row.completedThisCycle.product})`
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right Control & Throughput Comparison Deck (~35%) */}
      <aside className="xl:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
        {/* Pipeline Clock Stepper */}
        <div className="space-y-2.5 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--text-primary)]">
              Clock-Cycle Stepper
            </span>
            <span className="font-mono text-[11px] text-sky-700 dark:text-sky-300 tabular-nums">
              Cycle T{clampedCycle} / T{maxCycle}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveCycle((prev) => (prev >= maxCycle ? 1 : prev + 1));
              }}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
            >
              <StepForward className="h-3.5 w-3.5" />
              <span>Step Cycle</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isPlaying && clampedCycle >= maxCycle) setActiveCycle(1);
                setIsPlaying((p) => !p);
              }}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-sky-500 whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveCycle(1);
              }}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>T1</span>
            </button>
          </div>
        </div>

        {/* Extra Hardware Speedups: Booth Encoding + CLA */}
        <div className="space-y-2.5 border-b border-[var(--border-subtle)] pb-4">
          <div className="text-xs font-bold text-[var(--text-primary)]">
            Additional Hardware Tricks
          </div>

          <button
            type="button"
            onClick={() => setBoothEnabled((v) => !v)}
            className={`w-full cursor-pointer rounded-lg border p-2.5 text-left transition-colors ${
              boothEnabled
                ? 'border-emerald-500 bg-emerald-500/12'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)]'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
              <span>Booth Radix-4 Encoding</span>
              <span className="font-mono text-[11px]">
                {boothEnabled ? 'ON' : 'OFF'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Groups multiplier bit pairs to cut partial product rows from {bitWidth} to{' '}
              {Math.ceil(bitWidth / 2)}.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setClaEnabled((v) => !v)}
            className={`w-full cursor-pointer rounded-lg border p-2.5 text-left transition-colors ${
              claEnabled
                ? 'border-sky-500 bg-sky-500/12'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)]'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
              <span>Carry-Lookahead Final Adder (CLA)</span>
              <span className="font-mono text-[11px]">
                {claEnabled ? 'ON' : 'OFF'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Computes carry-generate &amp; propagate signals in O(log N) instead of rippling through the final sum.
            </p>
          </button>
        </div>

        {/* Live Telemetry Summary */}
        <div className="space-y-2 text-xs">
          <div className="font-bold text-[var(--text-primary)]">
            Latency vs. Throughput Readout
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2.5">
              <div className="text-[10px] text-[var(--text-muted)]">TOTAL LATENCY</div>
              <div className="text-sm font-bold text-[var(--text-primary)]">
                {sim.latencyCycles} cycles
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                {Math.round(sim.totalLatencyPs)} ps
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2.5">
              <div className="text-[10px] text-[var(--text-muted)]">THROUGHPUT</div>
              <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                {sim.throughputOpsPerCycle} mul/clk
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                {(sim.multipliesPerSecond / 1e9).toFixed(2)} G mul/s
              </div>
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
            Clock latches split the Wallace tree into 5 balanced stages (~{Math.round(sim.stageDelayPs)} ps/stage), keeping 5 multiplications in flight at once so a fresh result retires every single clock cycle.
          </p>
        </div>
      </aside>
    </div>
  );
};
