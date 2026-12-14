import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Pause,
  Play,
  RotateCcw,
  StepForward,
} from 'lucide-react';
import {
  BinaryBit,
  formatBitsMSB,
  solveArrayMultiplier,
} from '../../../utils/multiplierTensorModel';

interface ArrayMultiplierStageProps {
  bitWidth: 4 | 8;
  onChangeBitWidth: (w: 4 | 8) => void;
  aVal: number;
  bVal: number;
  onChangeA: (v: number) => void;
  onChangeB: (v: number) => void;
  gateDelayPs: number;
  clockGhz: number;
  onChangeClockGhz: (ghz: number) => void;
}

export const ArrayMultiplierStage: React.FC<ArrayMultiplierStageProps> = ({
  bitWidth,
  onChangeBitWidth,
  aVal,
  bVal,
  onChangeA,
  onChangeB,
  gateDelayPs,
  clockGhz,
  onChangeClockGhz,
}) => {
  const result = useMemo(
    () => solveArrayMultiplier(aVal, bVal, bitWidth, gateDelayPs, clockGhz),
    [aVal, bVal, bitWidth, gateDelayPs, clockGhz]
  );

  // Critical path step spans 0 (inputs) .. bitWidth (partial gen + N-1 adder rows)
  const maxStep = bitWidth;
  const [cpStep, setCpStep] = useState<number>(bitWidth);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const clampedStep = Math.min(cpStep, maxStep);

  useEffect(() => {
    setCpStep(bitWidth);
    setIsPlaying(false);
  }, [bitWidth]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setCpStep((prev) => {
        if (prev >= maxStep) {
          setIsPlaying(false);
          return maxStep;
        }
        return prev + 1;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [isPlaying, maxStep]);

  const toggleBit = (current: number, bitIndex: number, setter: (n: number) => void) => {
    const mask = (1 << bitWidth) - 1;
    setter((current ^ (1 << bitIndex)) & mask);
  };

  const progressRatio = maxStep > 0 ? clampedStep / maxStep : 1;
  const activeCriticalPs = Math.round(result.metrics.criticalPathPs * progressRatio);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left Interactive Gate Array Canvas (~65%) */}
      <div className="xl:col-span-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              {bitWidth}-Bit Binary Array Multiplier & Zigzag Critical Path
            </h3>
            <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums mt-0.5">
              {result.metrics.partialBlocks} Partial AND Blocks + {result.metrics.additionBlocks} Addition Blocks ·{' '}
              {result.metrics.totalLogicGates.toLocaleString()} Gates ({result.metrics.transistorCount.toLocaleString()} FinFETs)
            </p>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1">
            {([4, 8] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => onChangeBitWidth(w)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  bitWidth === w
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {w}-Bit ({w === 4 ? '67 Gates' : '323 Gates'})
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Bitwise Partial Product & Ripple Addition Matrix */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5 space-y-3 overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
              {result.a} ({formatBitsMSB(result.aBits)}₂) × {result.b} ({formatBitsMSB(result.bBits)}₂) ={' '}
              <span className="text-emerald-700 dark:text-emerald-300 font-bold">
                {result.product} ({formatBitsMSB(result.productBits)}₂)
              </span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>
                CRITICAL PATH: {result.metrics.criticalPathGates} gates · {activeCriticalPs} / {result.metrics.criticalPathPs} ps
              </span>
            </span>
          </div>

          {/* Row-by-Row Gate Matrix */}
          <div className="space-y-2 min-w-[460px]">
            {result.rows.map((row) => {
              const rowActive = clampedStep >= row.rowIndex + 1;
              const isCriticalTopRow = row.rowIndex === 1;
              const isCriticalBottomRow = row.rowIndex === bitWidth - 1;
              const isOnCriticalCascade = row.rowIndex >= 1;

              return (
                <div
                  key={row.rowIndex}
                  className={`rounded-lg border p-2.5 transition-colors ${
                    rowActive && isOnCriticalCascade
                      ? 'border-amber-400/80 dark:border-amber-600/70 bg-amber-500/6'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="font-bold text-[var(--text-primary)]">
                        {row.rowIndex === 0
                          ? `PP0 (b₀=${row.multiplierBit})`
                          : `Block ${row.rowIndex}: PP${row.rowIndex} (b${row.rowIndex}=${row.multiplierBit}) + Sum${row.rowIndex - 1}`}
                      </span>
                      {row.multiplierBit === 0 && (
                        <span className="text-[10px] text-[var(--text-muted)]">
                          · Masked to 0 by AND gates
                        </span>
                      )}
                      {rowActive && (isCriticalTopRow || isCriticalBottomRow) && (
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          · {isCriticalTopRow ? 'ZIGZAG RIPPLE ENTRY' : 'FINAL CARRY RIPPLE'}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                      Shifted PP = {row.shiftedPartialValue}
                    </span>
                  </div>

                  {/* Partial Product Bits (LSB on right, MSB on left, shifted left by rowIndex) */}
                  <div className="flex items-center justify-end gap-1 font-mono text-xs tabular-nums">
                    <span className="mr-auto text-[10px] text-[var(--text-muted)]">
                      {row.rowIndex === 0 ? 'AND[N]:' : 'Adder[HA+FA]:'}
                    </span>

                    {Array.from({ length: bitWidth * 2 }).map((_, revIdx) => {
                      const colWeight = bitWidth * 2 - 1 - revIdx;
                      const localCol = colWeight - row.rowIndex;

                      if (localCol < 0 || localCol >= bitWidth) {
                        return (
                          <span
                            key={colWeight}
                            className="w-6 h-6 inline-flex items-center justify-center rounded border border-transparent text-[10px] text-[var(--text-muted)]/40"
                          >
                            ·
                          </span>
                        );
                      }

                      const bitVal: BinaryBit =
                        row.rowIndex === 0
                          ? row.partialProductBits[localCol]
                          : row.adderSums[localCol];
                      const carryOut: BinaryBit = row.adderCarries[localCol] ?? 0;

                      // Zigzag critical path highlights:
                      // Row 0 col 0 AND -> Row 1 ripples right-to-left -> cascades down MSB -> final row ripples left
                      const isCriticalCell =
                        rowActive &&
                        ((row.rowIndex === 0 && localCol === 0) ||
                          (row.rowIndex === 1 && localCol <= bitWidth - 1) ||
                          (row.rowIndex > 1 &&
                            row.rowIndex < bitWidth - 1 &&
                            localCol >= bitWidth - 2) ||
                          (row.rowIndex === bitWidth - 1));

                      return (
                        <div
                          key={colWeight}
                          title={`Weight 2^${colWeight}: ${
                            row.rowIndex === 0
                              ? `PP bit = ${bitVal}`
                              : `${localCol === 0 ? 'HA' : 'FA'} Sum=${bitVal}, CarryOut=${carryOut}`
                          }`}
                          className={`w-6 h-6 inline-flex flex-col items-center justify-center rounded border text-[11px] font-bold transition-colors ${
                            isCriticalCell
                              ? 'border-amber-500 bg-amber-500/18 text-amber-800 dark:text-amber-200'
                              : bitVal === 1
                              ? 'border-sky-500/60 bg-sky-500/12 text-sky-800 dark:text-sky-200'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          {rowActive ? bitVal : '·'}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* Final 2N-Bit Product Banner */}
            <div className="flex items-center justify-end gap-1 rounded-lg border border-emerald-400/70 dark:border-emerald-700 bg-emerald-500/10 px-2.5 py-2 font-mono text-xs tabular-nums">
              <span className="mr-auto font-bold text-emerald-800 dark:text-emerald-200">
                {bitWidth * 2}-Bit Product Out ({result.product}):
              </span>
              {[...result.productBits].reverse().map((bit, revIdx) => {
                const weight = bitWidth * 2 - 1 - revIdx;
                return (
                  <span
                    key={weight}
                    className={`w-6 h-6 inline-flex items-center justify-center rounded border font-bold ${
                      clampedStep >= maxStep
                        ? bit === 1
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-emerald-400/50 bg-[var(--bg-surface)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    {clampedStep >= maxStep ? bit : '?'}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* 4 / 8 / 16 / 32-Bit Scaling Comparison Table */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[var(--text-primary)]">
            Architectural Scaling Across Bit Widths ({gateDelayPs} ps/gate @ {clockGhz.toFixed(2)} GHz)
          </div>
          <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
            <table className="w-full text-left font-mono text-xs tabular-nums">
              <thead className="bg-[var(--bg-surface-muted)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-3 py-1.5">Width</th>
                  <th className="px-3 py-1.5">Logic Gates</th>
                  <th className="px-3 py-1.5">FinFETs</th>
                  <th className="px-3 py-1.5">Critical Path</th>
                  <th className="px-3 py-1.5">Cycles/Mul</th>
                  <th className="px-3 py-1.5">Throughput</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {result.scalingComparison.map((row) => {
                  const active = row.bitWidth === bitWidth;
                  return (
                    <tr
                      key={row.bitWidth}
                      className={
                        active
                          ? 'bg-sky-500/10 font-bold text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)]'
                      }
                    >
                      <td className="px-3 py-1.5">{row.bitWidth}-bit</td>
                      <td className="px-3 py-1.5">{row.totalLogicGates.toLocaleString()}</td>
                      <td className="px-3 py-1.5">{row.transistorCount.toLocaleString()}</td>
                      <td className="px-3 py-1.5">
                        {row.criticalPathGates}g · {row.criticalPathPs.toLocaleString()} ps
                      </td>
                      <td className="px-3 py-1.5">{row.cyclesPerMultiply}</td>
                      <td className="px-3 py-1.5">
                        {Math.round(row.multipliesPerSecond / 1e6).toLocaleString()} M/s
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right Interactive Operand & Timing Deck (~35%) */}
      <aside className="xl:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
        {/* Live Multiplicand A Bit Toggles */}
        <div className="space-y-2 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--text-primary)]">
              Multiplicand A
            </span>
            <span className="font-mono text-[var(--text-secondary)] tabular-nums">
              {result.a} (0x{result.a.toString(16).toUpperCase().padStart(bitWidth / 4, '0')})
            </span>
          </div>
          <div className="flex flex-wrap gap-1 justify-end">
            {[...result.aBits].reverse().map((bit, revIdx) => {
              const bitPos = bitWidth - 1 - revIdx;
              return (
                <button
                  key={`a-${bitPos}`}
                  type="button"
                  onClick={() => toggleBit(aVal, bitPos, onChangeA)}
                  className={`cursor-pointer w-8 h-9 rounded-md border flex flex-col items-center justify-center font-mono text-xs font-bold transition-colors tabular-nums ${
                    bit === 1
                      ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  <span>{bit}</span>
                  <span className="text-[9px] font-normal">a{bitPos}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Multiplier B Bit Toggles */}
        <div className="space-y-2 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--text-primary)]">
              Multiplier B
            </span>
            <span className="font-mono text-[var(--text-secondary)] tabular-nums">
              {result.b} (0x{result.b.toString(16).toUpperCase().padStart(bitWidth / 4, '0')})
            </span>
          </div>
          <div className="flex flex-wrap gap-1 justify-end">
            {[...result.bBits].reverse().map((bit, revIdx) => {
              const bitPos = bitWidth - 1 - revIdx;
              return (
                <button
                  key={`b-${bitPos}`}
                  type="button"
                  onClick={() => toggleBit(bVal, bitPos, onChangeB)}
                  className={`cursor-pointer w-8 h-9 rounded-md border flex flex-col items-center justify-center font-mono text-xs font-bold transition-colors tabular-nums ${
                    bit === 1
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  <span>{bit}</span>
                  <span className="text-[9px] font-normal">b{bitPos}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => {
                onChangeA(bitWidth === 4 ? 15 : 255);
                onChangeB(bitWidth === 4 ? 15 : 255);
              }}
              className="cursor-pointer rounded border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-amber-500 hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              Worst-Case Ripple (All 1s)
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeA(bitWidth === 4 ? 13 : 173);
                onChangeB(bitWidth === 4 ? 10 : 90);
              }}
              className="cursor-pointer rounded border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-sky-500 hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              Mixed Bits
            </button>
          </div>
        </div>

        {/* Critical Path Stepper & Clock Controls */}
        <div className="space-y-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--text-primary)]">
              Zigzag Critical-Path Stepper
            </span>
            <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300 tabular-nums">
              Row {clampedStep} / {maxStep}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCpStep((prev) => (prev >= maxStep ? 0 : prev + 1));
              }}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
            >
              <StepForward className="h-3.5 w-3.5" />
              <span>Step Row</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isPlaying && clampedStep >= maxStep) setCpStep(0);
                setIsPlaying((p) => !p);
              }}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-sky-500 whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Animate'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setCpStep(0);
              }}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <label className="block space-y-1">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
              <span>Clock Frequency</span>
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                {clockGhz.toFixed(2)} GHz ({Math.round(1000 / clockGhz)} ps/cycle)
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={4.0}
              step={0.1}
              value={clockGhz}
              onChange={(e) => onChangeClockGhz(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </label>
        </div>

        <div className="text-xs leading-relaxed text-[var(--text-secondary)] space-y-1.5">
          <div className="font-bold text-[var(--text-primary)]">
            Why Array Multipliers Bottleneck at 2 GHz
          </div>
          <p>
            At 32 bits, a naive array multiplier drags carries through <strong>31 ripple-addition blocks (~185–200 gates, 3,700 ps)</strong>. With a 500 ps clock cycle (2 GHz), a single multiply stalls for <strong>8 clock cycles</strong> (~250M ops/s)—barely a living room of paper vs. the Manhattan skyscraper target.
          </p>
        </div>
      </aside>
    </div>
  );
};
