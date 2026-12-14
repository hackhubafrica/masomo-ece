import React, { useMemo, useState } from 'react';
import { Building2, Server } from 'lucide-react';
import {
  computeClusterScaling,
  TensorPrecisionMode,
} from '../../../utils/multiplierTensorModel';

const PRECISION_OPTIONS: {
  id: TensorPrecisionMode;
  label: string;
  opsLabel: string;
}[] = [
  { id: 'fp8_sparse', label: 'FP8 + Sparsity', opsLabel: '4,096 ops/clk' },
  { id: 'fp16', label: 'FP16 Dense', opsLabel: '2,048 ops/clk' },
  { id: 'bf16', label: 'BF16 Dense', opsLabel: '2,048 ops/clk' },
  { id: 'fp32', label: 'FP32 / TF32', opsLabel: '1,024 ops/clk' },
];

export const ExaflopClusterStage: React.FC = () => {
  const [precision, setPrecision] = useState<TensorPrecisionMode>('fp8_sparse');
  const [chipsInCluster, setChipsInCluster] = useState<number>(256);
  const [tensorCoresPerChip, setTensorCoresPerChip] = useState<number>(528);
  const [cudaCoresPerChip, setCudaCoresPerChip] = useState<number>(16896);
  const [clockGhz, setClockGhz] = useState<number>(1.82);

  const metrics = useMemo(
    () =>
      computeClusterScaling({
        precision,
        tensorCoresPerChip,
        cudaCoresPerChip,
        clockGhz,
        chipsInCluster,
        transistorsPerChipB: 80,
        chipCostUsd: 35000,
      }),
    [precision, tensorCoresPerChip, cudaCoresPerChip, clockGhz, chipsInCluster]
  );

  const cudaBarWidthPct = Math.max(1.5, Math.min(25, metrics.cudaSharePercent));
  const tensorBarWidthPct = 100 - cudaBarWidthPct;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left Cluster Architecture & Manhattan Paper Scale Canvas (~65%) */}
      <div className="xl:col-span-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              ExaFLOP AI Data-Center Cluster & Silicon Compute Budget
            </h3>
            <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums mt-0.5">
              {chipsInCluster} Chips × {metrics.totalChipPflops.toFixed(2)} PFLOPS ={' '}
              {metrics.clusterExaflops.toFixed(2)} ExaFLOPS ({Math.round(metrics.clusterPflops).toLocaleString()} PFLOPS)
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setPrecision('fp8_sparse');
              setChipsInCluster(256);
              setTensorCoresPerChip(528);
              setCudaCoresPerChip(16896);
              setClockGhz(1.82);
            }}
            className="cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            1 ExaFLOP Baseline (256 Chips)
          </button>
        </div>

        {/* 4 Primary Cluster KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">CLUSTER COMPUTE</div>
            <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
              {metrics.clusterExaflops.toFixed(2)} EF/s
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">
              {Math.round(metrics.clusterPflops).toLocaleString()} PFLOPS
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">PER-CHIP PEAK</div>
            <div className="text-lg font-bold text-sky-700 dark:text-sky-300 mt-0.5">
              {metrics.totalChipPflops.toFixed(2)} PF/s
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">
              Tensor + CUDA
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">TOTAL TRANSISTORS</div>
            <div className="text-lg font-bold text-[var(--text-primary)] mt-0.5">
              {(metrics.totalClusterTransistorsB / 1000).toFixed(2)} T
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">
              {chipsInCluster} × 80B FinFETs
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3">
            <div className="text-[10px] text-[var(--text-muted)]">SILICON CLUSTER COST</div>
            <div className="text-lg font-bold text-[var(--text-primary)] mt-0.5">
              ${(metrics.totalClusterCostUsd / 1e6).toFixed(2)}M
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">
              ~$35,000 / chip
            </div>
          </div>
        </div>

        {/* CUDA vs Tensor Core Compute Breakdown Bar */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[var(--text-primary)]">
              Single-Chip Compute Share: CUDA Cores vs. Tensor Cores
            </span>
            <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              CUDA: {metrics.cudaCoreTflopsPerChip.toFixed(1)} TFLOPS ({metrics.cudaSharePercent.toFixed(2)}%) · Tensor: {metrics.tensorCorePflopsPerChip.toFixed(2)} PFLOPS
            </span>
          </div>

          <div className="h-6 w-full rounded-lg overflow-hidden border border-[var(--border-strong)] flex font-mono text-[10px] font-bold">
            <div
              style={{ width: `${cudaBarWidthPct}%` }}
              className="bg-sky-600 text-white flex items-center justify-center px-1 truncate"
              title={`CUDA Cores: ${metrics.cudaSharePercent.toFixed(2)}%`}
            >
              CUDA
            </div>
            <div
              style={{ width: `${tensorBarWidthPct}%` }}
              className="bg-emerald-600 text-white flex items-center justify-center px-2 truncate"
            >
              Tensor Cores ({(100 - metrics.cudaSharePercent).toFixed(2)}%)
            </div>
          </div>
        </div>

        {/* Paper-Stack Analogy Visualizer (Living Room -> Skyscraper -> Manhattan) */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
              <Building2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>100 Problems / Sheet Paper-Volume Equivalence (1 Second of Compute)</span>
            </div>
            <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300 font-bold tabular-nums">
              {metrics.manhattanBlanketMultiple.toFixed(2)}× Manhattan Skyscraper Height
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-1">
              <div className="font-bold text-[var(--text-primary)]">32-Bit Array Multiplier</div>
              <div className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                250 Million ops/s
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Fills roughly a <strong>living room</strong> with stacked math sheets every second.
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-1">
              <div className="font-bold text-sky-700 dark:text-sky-300">
                17k CUDA Cores (FP32)
              </div>
              <div className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                {metrics.cudaCoreTflopsPerChip.toFixed(1)} TFLOPS
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Enough math pages every second to fill a <strong>few large skyscrapers</strong>.
              </div>
            </div>

            <div className="rounded-lg border border-emerald-500/70 bg-emerald-500/8 p-3 space-y-1">
              <div className="font-bold text-emerald-700 dark:text-emerald-300">
                Active {chipsInCluster}-Chip AI Cluster
              </div>
              <div className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                {metrics.clusterExaflops.toFixed(2)} ExaFLOPS
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Blankets <strong>all of Manhattan</strong> at{' '}
                <strong>{Math.round(metrics.towerHeightMeters).toLocaleString()} m</strong> (~
                {metrics.manhattanBlanketMultiple.toFixed(1)}× tallest skyscraper).
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Precision & Cluster Parameter Sliders (~35%) */}
      <aside className="xl:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
        <div className="space-y-2 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
            <Server className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <span>Numeric Precision &amp; Sparsity</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {PRECISION_OPTIONS.map((opt) => {
              const active = precision === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPrecision(opt.id)}
                  className={`cursor-pointer rounded-lg border p-2 text-left transition-colors ${
                    active
                      ? 'border-sky-500 bg-sky-500/12 text-[var(--text-primary)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  <div className="text-[11px] font-bold">{opt.label}</div>
                  <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    {opt.opsLabel}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 text-[11px]">
          <label className="block space-y-1">
            <div className="flex items-center justify-between text-[var(--text-secondary)] tabular-nums">
              <span>AI Chips in Cluster</span>
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                {chipsInCluster} chips
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={512}
              step={1}
              value={chipsInCluster}
              onChange={(e) => setChipsInCluster(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex items-center justify-between text-[var(--text-secondary)] tabular-nums">
              <span>Tensor Cores per Chip</span>
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                {tensorCoresPerChip} cores
              </span>
            </div>
            <input
              type="range"
              min={64}
              max={1024}
              step={16}
              value={tensorCoresPerChip}
              onChange={(e) => setTensorCoresPerChip(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex items-center justify-between text-[var(--text-secondary)] tabular-nums">
              <span>CUDA Cores per Chip</span>
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                {cudaCoresPerChip.toLocaleString()} cores
              </span>
            </div>
            <input
              type="range"
              min={2048}
              max={24576}
              step={512}
              value={cudaCoresPerChip}
              onChange={(e) => setCudaCoresPerChip(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex items-center justify-between text-[var(--text-secondary)] tabular-nums">
              <span>GPU Boost Clock</span>
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                {clockGhz.toFixed(2)} GHz
              </span>
            </div>
            <input
              type="range"
              min={1.0}
              max={2.6}
              step={0.02}
              value={clockGhz}
              onChange={(e) => setClockGhz(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </label>
        </div>
      </aside>
    </div>
  );
};
