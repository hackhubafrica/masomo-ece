import React, { useEffect, useMemo, useState } from 'react';
import {
  Cpu,
  Grid3x3,
  Pause,
  Play,
  RotateCcw,
  StepForward,
} from 'lucide-react';
import { solveTensorCore4x4 } from '../../../utils/multiplierTensorModel';

const DEFAULT_MAT_A = [
  [2, 1, 3, 1],
  [0, 4, 1, 2],
  [1, 2, 2, 0],
  [3, 1, 0, 2],
];

const DEFAULT_MAT_B = [
  [1, 2, 0, 1],
  [3, 1, 2, 0],
  [2, 0, 1, 3],
  [1, 4, 2, 1],
];

const DEFAULT_MAT_C = [
  [1, 0, 2, 1],
  [0, 1, 0, 2],
  [2, 1, 1, 0],
  [0, 2, 1, 1],
];

export const TensorCoreStage: React.FC = () => {
  const [matA, setMatA] = useState<number[][]>(() => DEFAULT_MAT_A.map((r) => [...r]));
  const [matB, setMatB] = useState<number[][]>(() => DEFAULT_MAT_B.map((r) => [...r]));
  const [matC, setMatC] = useState<number[][]>(() => DEFAULT_MAT_C.map((r) => [...r]));

  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number }>({
    row: 0,
    col: 0,
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [scaleView, setScaleView] = useState<'slice_4x4' | 'tensor_16x16x8'>('slice_4x4');

  const mac = useMemo(
    () => solveTensorCore4x4(matA, matB, matC),
    [matA, matB, matC]
  );

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setSelectedCell((prev) => {
        const flat = prev.row * 4 + prev.col;
        const nextFlat = (flat + 1) % 16;
        return { row: Math.floor(nextFlat / 4), col: nextFlat % 4 };
      });
    }, 700);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const updateMatrixCell = (
    setter: React.Dispatch<React.SetStateAction<number[][]>>,
    r: number,
    c: number,
    val: string
  ) => {
    const parsed = Number(val);
    const safe = Number.isFinite(parsed) ? Math.max(-9, Math.min(9, Math.trunc(parsed))) : 0;
    setter((prev) => prev.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? safe : v)) : row)));
  };

  const activeProducts = mac.cubes[selectedCell.row]?.[selectedCell.col] ?? [0, 0, 0, 0];
  const activeC = mac.c[selectedCell.row]?.[selectedCell.col] ?? 0;
  const activeD = mac.d[selectedCell.row]?.[selectedCell.col] ?? 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left Matrix MAC Visualizer (~65%) */}
      <div className="xl:col-span-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              CUDA Core (Scalar FMA) vs. Tensor Core Matrix MAC (D = A × B + C)
            </h3>
            <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums mt-0.5">
              {scaleView === 'slice_4x4'
                ? 'Teaching Slice: 4×4 × 4×4 + 4×4 = 64 Multiplies + 64 Adds = 128 Ops/Cycle'
                : 'Hardware Tensor Core: 16×16 × 16×8 + 16×8 = 2,048 Multiplies + 2,048 Adds = 4,096 Ops/Cycle'}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1">
            <button
              type="button"
              onClick={() => setScaleView('slice_4x4')}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                scaleView === 'slice_4x4'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              4×4×4 Slice (128 Ops)
            </button>
            <button
              type="button"
              onClick={() => setScaleView('tensor_16x16x8')}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                scaleView === 'tensor_16x16x8'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              16×16×8 Core (4,096 Ops)
            </button>
          </div>
        </div>

        {/* Interactive Editable 4x4 Matrices: A, B, C -> D */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Matrix A */}
          <div className="rounded-xl border border-violet-300/70 dark:border-violet-800 bg-[var(--bg-surface-subtle)] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-violet-700 dark:text-violet-300">
                Matrix A (Row {selectedCell.row} Active)
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">4 × 4</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {matA.map((row, rIdx) =>
                row.map((val, cIdx) => {
                  const activeRow = rIdx === selectedCell.row;
                  return (
                    <input
                      key={`A-${rIdx}-${cIdx}`}
                      type="number"
                      min={-9}
                      max={9}
                      value={val}
                      onChange={(e) => updateMatrixCell(setMatA, rIdx, cIdx, e.target.value)}
                      aria-label={`Matrix A row ${rIdx} col ${cIdx}`}
                      className={`w-full rounded border px-1.5 py-1 text-center font-mono text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-violet-500/40 ${
                        activeRow
                          ? 'border-violet-500 bg-violet-500/15 text-violet-900 dark:text-violet-100'
                          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                      }`}
                    />
                  );
                })
              )}
            </div>
          </div>

          {/* Matrix B */}
          <div className="rounded-xl border border-sky-300/70 dark:border-sky-800 bg-[var(--bg-surface-subtle)] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-sky-700 dark:text-sky-300">
                Matrix B (Col {selectedCell.col} Active)
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">4 × 4</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {matB.map((row, rIdx) =>
                row.map((val, cIdx) => {
                  const activeCol = cIdx === selectedCell.col;
                  return (
                    <input
                      key={`B-${rIdx}-${cIdx}`}
                      type="number"
                      min={-9}
                      max={9}
                      value={val}
                      onChange={(e) => updateMatrixCell(setMatB, rIdx, cIdx, e.target.value)}
                      aria-label={`Matrix B row ${rIdx} col ${cIdx}`}
                      className={`w-full rounded border px-1.5 py-1 text-center font-mono text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500/40 ${
                        activeCol
                          ? 'border-sky-500 bg-sky-500/15 text-sky-900 dark:text-sky-100'
                          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                      }`}
                    />
                  );
                })
              )}
            </div>
          </div>

          {/* Matrix C (Accumulator Addend) */}
          <div className="rounded-xl border border-amber-300/70 dark:border-amber-800 bg-[var(--bg-surface-subtle)] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-amber-700 dark:text-amber-300">
                Matrix C (Bias / Addend)
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">4 × 4</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {matC.map((row, rIdx) =>
                row.map((val, cIdx) => {
                  const active = rIdx === selectedCell.row && cIdx === selectedCell.col;
                  return (
                    <input
                      key={`C-${rIdx}-${cIdx}`}
                      type="number"
                      min={-9}
                      max={9}
                      value={val}
                      onChange={(e) => updateMatrixCell(setMatC, rIdx, cIdx, e.target.value)}
                      aria-label={`Matrix C row ${rIdx} col ${cIdx}`}
                      className={`w-full rounded border px-1.5 py-1 text-center font-mono text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/40 ${
                        active
                          ? 'border-amber-500 bg-amber-500/20 text-amber-900 dark:text-amber-100'
                          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                      }`}
                    />
                  );
                })
              )}
            </div>
          </div>

          {/* Matrix D (Click any output element to trace its vertical 4-cube column) */}
          <div className="rounded-xl border border-emerald-400/70 dark:border-emerald-700 bg-emerald-500/6 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-emerald-700 dark:text-emerald-300">
                Output Matrix D (Click Cell to Trace)
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">D = A×B + C</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {mac.d.map((row, rIdx) =>
                row.map((val, cIdx) => {
                  const active = rIdx === selectedCell.row && cIdx === selectedCell.col;
                  return (
                    <button
                      key={`D-${rIdx}-${cIdx}`}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setSelectedCell({ row: rIdx, col: cIdx });
                      }}
                      className={`cursor-pointer rounded border px-1.5 py-1.5 text-center font-mono text-xs font-bold tabular-nums transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-emerald-300/70 dark:border-emerald-800 bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-emerald-500'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Active Vertical Cube Reduction Trace */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[var(--text-primary)]">
              Vertical Reduction Column for D[{selectedCell.row}][{selectedCell.col}]
            </span>
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              Sum = {activeD}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center font-mono text-xs tabular-nums">
            {activeProducts.map((prod, k) => (
              <div
                key={k}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2 text-center"
              >
                <div className="text-[10px] text-[var(--text-muted)]">Cube k={k}</div>
                <div className="font-semibold text-[var(--text-primary)]">
                  {matA[selectedCell.row][k]} × {matB[k][selectedCell.col]}
                </div>
                <div className="text-sky-700 dark:text-sky-300 font-bold">= {prod}</div>
              </div>
            ))}
            <div className="rounded-lg border border-amber-400/70 dark:border-amber-700 bg-amber-500/10 p-2 text-center">
              <div className="text-[10px] text-amber-700 dark:text-amber-300">Add C</div>
              <div className="font-bold text-[var(--text-primary)]">+{activeC}</div>
              <div className="text-[10px] text-[var(--text-muted)]">C[{selectedCell.row}][{selectedCell.col}]</div>
            </div>
            <div className="rounded-lg border border-emerald-500 bg-emerald-600 p-2 text-center text-white">
              <div className="text-[10px] text-emerald-100">Output D</div>
              <div className="text-sm font-bold">{activeD}</div>
              <div className="text-[10px] text-emerald-100">1 Cycle</div>
            </div>
          </div>
        </div>

        {/* 16x16x8 Scale Comparison Strip when selected */}
        {scaleView === 'tensor_16x16x8' && (
          <div className="rounded-xl border border-sky-400/60 dark:border-sky-800 bg-sky-500/8 p-3.5 space-y-2 text-xs">
            <div className="font-bold text-[var(--text-primary)]">
              Full Silicon Tensor Core Architecture (16×16 × 16×8)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)]">MULTIPLIERS</div>
                <div className="text-sm font-bold text-[var(--text-primary)]">2,048 / core</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)]">ADDER TREES</div>
                <div className="text-sm font-bold text-[var(--text-primary)]">2,048 adds/clk</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)]">TOTAL OPS/CYCLE</div>
                <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                  4,096 ops
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)]">SILICON BUDGET</div>
                <div className="text-sm font-bold text-[var(--text-primary)]">~140M FinFETs</div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right Control & CUDA vs Tensor Comparison Deck (~35%) */}
      <aside className="xl:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
        <div className="space-y-2.5 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--text-primary)]">
              Matrix Reduction Sweeper
            </span>
            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300 tabular-nums">
              D[{selectedCell.row}][{selectedCell.col}]
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                const flat = selectedCell.row * 4 + selectedCell.col;
                const next = (flat + 1) % 16;
                setSelectedCell({ row: Math.floor(next / 4), col: next % 4 });
              }}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
            >
              <StepForward className="h-3.5 w-3.5" />
              <span>Next Cell</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-sky-500 whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Sweep All'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setMatA(DEFAULT_MAT_A.map((r) => [...r]));
                setMatB(DEFAULT_MAT_B.map((r) => [...r]));
                setMatC(DEFAULT_MAT_C.map((r) => [...r]));
                setSelectedCell({ row: 0, col: 0 });
              }}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* CUDA Core vs Tensor Core Side-by-Side Breakdown */}
        <div className="space-y-3 text-xs">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
              <Cpu className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>Scalar CUDA Core (FP32 FMA)</span>
            </div>
            <p className="font-mono text-[11px] text-sky-700 dark:text-sky-300">
              d = a × b + c · 2 ops / clock cycle
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
              Ideal for graphics shaders and general scalar threads. ~17,000 CUDA cores at 1.82 GHz deliver ~62 TFLOPS—only ~1.6% of total AI chip compute.
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
              <Grid3x3 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Tensor Core (Matrix MAC)</span>
            </div>
            <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
              D = A × B + C · 4,096 ops / clock cycle
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
              Arrives all matrix elements simultaneously into pipelined Wallace-tree multipliers and reduction adders, completing an entire 16×16×8 matrix MAC every single clock cycle.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
};
