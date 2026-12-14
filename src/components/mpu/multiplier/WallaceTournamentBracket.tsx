import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  ArrowRight,
  GitBranch,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  StepForward,
  X,
} from 'lucide-react';
import {
  BinaryBit,
  formatBitsMSB,
  toBitsLSB,
  WallaceCompressorNode,
  WallaceDotItem,
  WallaceRound,
} from '../../../utils/multiplierTensorModel';

interface WallaceTournamentBracketProps {
  bitWidth: 4 | 8;
  aVal: number;
  bVal: number;
  onChangeA: (v: number) => void;
  onChangeB: (v: number) => void;
  rounds: WallaceRound[];
  finalSumBits: BinaryBit[];
  finalCarryBits: BinaryBit[];
  finalSumValue: number;
  finalCarryValue: number;
  finalProduct: number;
  claEnabled: boolean;
}

interface DotCoord {
  x: number;
  y: number;
  dot: WallaceDotItem;
}

interface GateCoord {
  x: number;
  y: number;
  comp: WallaceCompressorNode;
  laneOffsetX: number;
}

interface RoundLayout {
  roundIndex: number;
  headerY: number;
  dotsTopY: number;
  dotsBottomY: number;
  connectorBottomY: number;
}

export const WallaceTournamentBracket: React.FC<WallaceTournamentBracketProps> = ({
  bitWidth,
  aVal,
  bVal,
  onChangeA,
  onChangeB,
  rounds,
  finalSumBits,
  finalCarryBits,
  finalSumValue,
  finalCarryValue,
  finalProduct,
  claEnabled,
}) => {
  const uid = useId().replace(/:/g, '');
  const totalCols = bitWidth * 2;
  const maxStage = rounds.length; // rounds.length = Final 2-Row Merge -> Product

  const [activeStage, setActiveStage] = useState<number>(maxStage);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [pinnedGateId, setPinnedGateId] = useState<string | null>(null);
  const [pinnedDotId, setPinnedDotId] = useState<string | null>(null);
  const [hoveredGateId, setHoveredGateId] = useState<string | null>(null);
  const [hoveredDotId, setHoveredDotId] = useState<string | null>(null);

  // Keep wavefront stage valid when bitWidth or operand round count changes
  useEffect(() => {
    setActiveStage(rounds.length);
    setIsPlaying(false);
    setPinnedGateId(null);
    setPinnedDotId(null);
  }, [bitWidth, rounds.length]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setActiveStage((prev) => {
        if (prev >= maxStage) {
          setIsPlaying(false);
          return maxStage;
        }
        return prev + 1;
      });
    }, 850);
    return () => window.clearInterval(timer);
  }, [isPlaying, maxStage]);

  const mask = (1 << bitWidth) - 1;
  const maskedA = aVal & mask;
  const maskedB = bVal & mask;
  const aBitsLSB = useMemo(() => toBitsLSB(maskedA, bitWidth), [maskedA, bitWidth]);
  const bBitsLSB = useMemo(() => toBitsLSB(maskedB, bitWidth), [maskedB, bitWidth]);
  const productBitsLSB = useMemo(
    () => toBitsLSB(finalProduct, totalCols),
    [finalProduct, totalCols]
  );

  const toggleOperandBit = (current: number, bitIdx: number, setter: (v: number) => void) => {
    setter((current ^ (1 << bitIdx)) & mask);
  };

  // Layout geometry calculation for SVG bracket
  const layout = useMemo(() => {
    const leftRailWidth = 148;
    const rightPad = 20;
    const colWidth = bitWidth === 4 ? 74 : 52;
    const svgWidth = leftRailWidth + totalCols * colWidth + rightPad;

    const dotRadius = bitWidth === 4 ? 8.5 : 7;
    const dotStepY = bitWidth === 4 ? 22 : 18;
    const headerPadTop = 26;
    const topAxisHeight = 36;
    const connectorHeight = bitWidth === 4 ? 76 : 84;

    const colCenterX = (w: number) =>
      leftRailWidth + (totalCols - 1 - w + 0.5) * colWidth;

    const dotCoords = new Map<string, DotCoord>();
    const dotById = new Map<string, WallaceDotItem>();
    const gateById = new Map<string, WallaceCompressorNode>();
    const gateCoords: GateCoord[] = [];
    const roundLayouts: RoundLayout[] = [];

    let cursorY = topAxisHeight;

    for (let r = 0; r < rounds.length; r += 1) {
      const round = rounds[r];
      const headerY = cursorY;
      const dotsTopY = headerY + headerPadTop;
      const maxH = Math.max(1, round.maxColumnHeight);
      const dotsHeight = (maxH - 1) * dotStepY + dotRadius * 2;
      const dotsBottomY = dotsTopY + dotsHeight;
      const hasNext = r < rounds.length - 1;
      const connectorBottomY = hasNext ? dotsBottomY + connectorHeight : dotsBottomY + 18;

      roundLayouts.push({
        roundIndex: r,
        headerY,
        dotsTopY,
        dotsBottomY,
        connectorBottomY,
      });

      for (let w = 0; w < totalCols; w += 1) {
        const cx = colCenterX(w);
        const col = round.columns[w];
        for (let s = 0; s < col.length; s += 1) {
          const dot = col[s];
          const cy = dotsTopY + dotRadius + s * dotStepY;
          dotCoords.set(dot.id, { x: cx, y: cy, dot });
          dotById.set(dot.id, dot);
        }
      }

      cursorY = connectorBottomY;
    }

    // Place compressor gate nodes between round r-1 and round r
    for (let r = 1; r < rounds.length; r += 1) {
      const round = rounds[r];
      const prevLayout = roundLayouts[r - 1];
      const zoneTop = prevLayout.dotsBottomY;
      const zoneHeight = prevLayout.connectorBottomY - zoneTop;

      // Group active FA/HA compressors by column weight to stagger when >= 2
      const activeByWeight = new Map<number, WallaceCompressorNode[]>();
      for (const comp of round.compressors) {
        gateById.set(comp.id, comp);
        if (comp.type !== 'pass') {
          const list = activeByWeight.get(comp.weight) ?? [];
          list.push(comp);
          activeByWeight.set(comp.weight, list);
        }
      }

      for (const comp of round.compressors) {
        if (comp.type === 'pass') continue;
        const colGates = activeByWeight.get(comp.weight) ?? [comp];
        const gateIdx = colGates.indexOf(comp);
        const count = colGates.length;
        const laneOffsetX =
          count === 1
            ? 0
            : (gateIdx - (count - 1) / 2) * (bitWidth === 4 ? 22 : 18);
        const staggerY =
          count === 1 ? zoneHeight * 0.48 : zoneHeight * (0.36 + gateIdx * 0.25);

        gateCoords.push({
          x: colCenterX(comp.weight) + laneOffsetX,
          y: zoneTop + staggerY,
          comp,
          laneOffsetX,
        });
      }
    }

    const finalMergeTopY = cursorY + 14;
    const finalMergeHeight = 96;
    const svgHeight = finalMergeTopY + finalMergeHeight + 14;

    return {
      leftRailWidth,
      colWidth,
      svgWidth,
      svgHeight,
      dotRadius,
      dotStepY,
      colCenterX,
      dotCoords,
      dotById,
      gateById,
      gateCoords,
      roundLayouts,
      finalMergeTopY,
    };
  }, [bitWidth, rounds, totalCols]);

  // Compute highlighted lineage for hovered/pinned compressor or dot
  const focusSelection = useMemo(() => {
    const activeGateId = hoveredGateId ?? pinnedGateId;
    const activeDotId = hoveredDotId ?? pinnedDotId;

    const highlightGates = new Set<string>();
    const highlightDots = new Set<string>();
    let inspectedGate: WallaceCompressorNode | null = null;
    let inspectedDot: WallaceDotItem | null = null;

    if (activeGateId) {
      const gate = layout.gateById.get(activeGateId);
      if (gate) {
        inspectedGate = gate;
        highlightGates.add(gate.id);
        gate.inputDotIds.forEach((id) => highlightDots.add(id));
        highlightDots.add(gate.sumTargetDotId);
        if (gate.carryTargetDotId) highlightDots.add(gate.carryTargetDotId);
      }
    } else if (activeDotId) {
      const dot = layout.dotById.get(activeDotId);
      if (dot) {
        inspectedDot = dot;
        highlightDots.add(dot.id);
        if (dot.producedByGateId) {
          const prod = layout.gateById.get(dot.producedByGateId);
          if (prod) {
            highlightGates.add(prod.id);
            prod.inputDotIds.forEach((id) => highlightDots.add(id));
            highlightDots.add(prod.sumTargetDotId);
            if (prod.carryTargetDotId) highlightDots.add(prod.carryTargetDotId);
            if (prod.type !== 'pass') inspectedGate = prod;
          }
        }
        if (dot.consumedByGateId) {
          const cons = layout.gateById.get(dot.consumedByGateId);
          if (cons) {
            highlightGates.add(cons.id);
            cons.inputDotIds.forEach((id) => highlightDots.add(id));
            highlightDots.add(cons.sumTargetDotId);
            if (cons.carryTargetDotId) highlightDots.add(cons.carryTargetDotId);
            if (!inspectedGate && cons.type !== 'pass') inspectedGate = cons;
          }
        }
      }
    }

    return {
      hasFocus: highlightGates.size > 0 || highlightDots.size > 0,
      highlightGates,
      highlightDots,
      inspectedGate,
      inspectedDot,
    };
  }, [hoveredGateId, pinnedGateId, hoveredDotId, pinnedDotId, layout]);

  const totalFaCount = useMemo(
    () => rounds.reduce((acc, r) => acc + r.fullAddersUsed, 0),
    [rounds]
  );
  const totalHaCount = useMemo(
    () => rounds.reduce((acc, r) => acc + r.halfAddersUsed, 0),
    [rounds]
  );
  const activeCarryCount = useMemo(
    () =>
      rounds.reduce(
        (acc, r) =>
          acc + r.compressors.filter((c) => c.type !== 'pass' && c.carryBit === 1).length,
        0
      ),
    [rounds]
  );

  const clampedStage = Math.max(0, Math.min(activeStage, maxStage));
  const stageStatusLabel =
    clampedStage === 0
      ? 'Stage 0 · Partial AND Matrix'
      : clampedStage < maxStage
      ? `Stage ${clampedStage} · 3:2 Compression Wavefront`
      : `Stage ${maxStage} · Final ${claEnabled ? 'CLA' : 'CPA'} Sum + Carry Merge`;

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5 sm:p-4 space-y-3.5">
      {/* Header & Wavefront Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[var(--text-primary)]">
            <GitBranch className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>Interactive Wallace Tree 3:2 Compressor Tournament Brackets</span>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
            {stageStatusLabel} · Max Height: {rounds[0]?.maxColumnHeight ?? bitWidth} →{' '}
            {rounds[rounds.length - 1]?.maxColumnHeight ?? 2} rows · {totalFaCount} FA,{' '}
            {totalHaCount} HA · {activeCarryCount} Active 1-Carries
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setActiveStage((prev) => (prev >= maxStage ? 0 : prev + 1));
            }}
            className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <StepForward className="h-3.5 w-3.5" />
            <span>Step Stage</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isPlaying && clampedStage >= maxStage) {
                setActiveStage(0);
              }
              setIsPlaying((p) => !p);
            }}
            className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-sky-500 whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play Wavefront'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setActiveStage(0);
            }}
            className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset S0</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setActiveStage(maxStage);
            }}
            className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              clampedStage === maxStage
                ? 'border-emerald-500/60 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Show All
          </button>
        </div>
      </div>

      {/* Live Binary Bit-Flip Operands & Stress Presets */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          {/* Multiplicand A bits */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)] font-mono tabular-nums whitespace-nowrap">
              A = {maskedA}
            </span>
            <div className="inline-flex items-center gap-1" role="group" aria-label="Multiplicand A bits">
              {Array.from({ length: bitWidth }, (_, rev) => bitWidth - 1 - rev).map((bitIdx) => {
                const bit = aBitsLSB[bitIdx];
                return (
                  <button
                    key={bitIdx}
                    type="button"
                    onClick={() => toggleOperandBit(maskedA, bitIdx, onChangeA)}
                    title={`Toggle a${bitIdx} (weight 2^${bitIdx})`}
                    className={`cursor-pointer w-6 h-6 rounded font-mono text-xs font-bold tabular-nums transition-colors ${
                      bit === 1
                        ? 'bg-sky-600 text-white hover:bg-sky-700'
                        : 'bg-[var(--bg-surface-muted)] text-[var(--text-muted)] border border-[var(--border-subtle)] hover:border-sky-500'
                    }`}
                  >
                    {bit}
                  </button>
                );
              })}
            </div>
          </div>

          <span className="text-xs font-mono font-bold text-[var(--text-muted)]">×</span>

          {/* Multiplier B bits */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--text-secondary)] font-mono tabular-nums whitespace-nowrap">
              B = {maskedB}
            </span>
            <div className="inline-flex items-center gap-1" role="group" aria-label="Multiplier B bits">
              {Array.from({ length: bitWidth }, (_, rev) => bitWidth - 1 - rev).map((bitIdx) => {
                const bit = bBitsLSB[bitIdx];
                return (
                  <button
                    key={bitIdx}
                    type="button"
                    onClick={() => toggleOperandBit(maskedB, bitIdx, onChangeB)}
                    title={`Toggle b${bitIdx} (weight 2^${bitIdx})`}
                    className={`cursor-pointer w-6 h-6 rounded font-mono text-xs font-bold tabular-nums transition-colors ${
                      bit === 1
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-[var(--bg-surface-muted)] text-[var(--text-muted)] border border-[var(--border-subtle)] hover:border-emerald-500'
                    }`}
                  >
                    {bit}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {bitWidth === 4 ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onChangeA(13);
                  onChangeB(11);
                }}
                className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1 text-[11px] font-mono text-[var(--text-secondary)] hover:border-sky-500 whitespace-nowrap shrink-0"
              >
                13×11
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeA(15);
                  onChangeB(15);
                }}
                className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1 text-[11px] font-mono text-[var(--text-secondary)] hover:border-amber-500 whitespace-nowrap shrink-0"
              >
                15×15 (All 1s)
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  onChangeA(173);
                  onChangeB(90);
                }}
                className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1 text-[11px] font-mono text-[var(--text-secondary)] hover:border-sky-500 whitespace-nowrap shrink-0"
              >
                173×90
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeA(255);
                  onChangeB(255);
                }}
                className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1 text-[11px] font-mono text-[var(--text-secondary)] hover:border-amber-500 whitespace-nowrap shrink-0"
              >
                255×255 (All 1s)
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              onChangeA(Math.max(1, Math.floor(Math.random() * mask)));
              onChangeB(Math.max(1, Math.floor(Math.random() * mask)));
            }}
            className="cursor-pointer inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-sky-500 whitespace-nowrap shrink-0"
          >
            <Shuffle className="h-3 w-3" />
            <span>Random</span>
          </button>
        </div>
      </div>

      {/* Signal Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-0.5 bg-emerald-500 rounded-full" />
            <span>Sum Wire (stays in 2^w)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-0.5 bg-amber-500 rounded-full" />
            <span>Carry Wire (shifts 2^w → 2^(w+1))</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-0.5 bg-slate-400 rounded-full" />
            <span>Pass-Through Wire</span>
          </span>
        </div>
        <span>Hover or click any 3:2 FA, 2:2 HA, or bit node to trace lineage</span>
      </div>

      {/* SVG Interactive Wallace Tree Tournament Bracket Canvas */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
        <svg
          width={layout.svgWidth}
          height={layout.svgHeight}
          viewBox={`0 0 ${layout.svgWidth} ${layout.svgHeight}`}
          className="block select-none"
          role="img"
          aria-label="Wallace Tree 3-to-2 compressor tournament bracket diagram"
        >
          <defs>
            {/* Arrowheads for Sum (Emerald), Carry (Amber), and Muted */}
            <marker
              id={`${uid}-arrow-sum-1`}
              viewBox="0 0 8 8"
              refX="6"
              refY="4"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="#10b981" />
            </marker>
            <marker
              id={`${uid}-arrow-sum-0`}
              viewBox="0 0 8 8"
              refX="6"
              refY="4"
              markerWidth="4.5"
              markerHeight="4.5"
              orient="auto"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="#64748b" />
            </marker>
            <marker
              id={`${uid}-arrow-carry-1`}
              viewBox="0 0 8 8"
              refX="6"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="#f59e0b" />
            </marker>
            <marker
              id={`${uid}-arrow-carry-0`}
              viewBox="0 0 8 8"
              refX="6"
              refY="4"
              markerWidth="4.5"
              markerHeight="4.5"
              orient="auto"
            >
              <path d="M 0 1 L 7 4 L 0 7 z" fill="#94a3b8" />
            </marker>
          </defs>

          {/* Column vertical guides + Bit Weight Headers (2^(2N-1) .. 2^0) */}
          {Array.from({ length: totalCols }, (_, rev) => totalCols - 1 - rev).map((w) => {
            const cx = layout.colCenterX(w);
            return (
              <g key={`col-hdr-${w}`}>
                <line
                  x1={cx}
                  y1={28}
                  x2={cx}
                  y2={layout.svgHeight - 12}
                  stroke="var(--theme-chart-grid)"
                  strokeWidth={1}
                  strokeDasharray="3 4"
                />
                <text
                  x={cx}
                  y={20}
                  textAnchor="middle"
                  className="font-mono text-[10px] font-semibold tabular-nums"
                  fill="var(--theme-muted)"
                >
                  2^{w}
                </text>
              </g>
            );
          })}

          {/* Horizontal Round Stage Bands & Left Rail Interactive Selectors */}
          {rounds.map((round, r) => {
            const rl = layout.roundLayouts[r];
            const stageReached = r <= clampedStage;
            const isWavefront = r === clampedStage;

            return (
              <g
                key={`round-band-${r}`}
                style={{ opacity: stageReached ? 1 : 0.28, transition: 'opacity 180ms ease' }}
              >
                {/* Hairline band divider */}
                {r > 0 && (
                  <line
                    x1={10}
                    y1={rl.headerY - 4}
                    x2={layout.svgWidth - 10}
                    y2={rl.headerY - 4}
                    stroke="var(--theme-chart-grid)"
                    strokeWidth={1}
                  />
                )}

                {/* Clickable Left Rail Stage Label */}
                <g
                  className="cursor-pointer"
                  onClick={() => {
                    setIsPlaying(false);
                    setActiveStage(r);
                  }}
                >
                  <rect
                    x={10}
                    y={rl.headerY + 2}
                    width={layout.leftRailWidth - 22}
                    height={38}
                    rx={6}
                    fill={isWavefront ? 'var(--theme-sky-bg)' : 'var(--theme-surface-muted)'}
                    stroke={isWavefront ? '#0284c7' : 'var(--theme-border)'}
                    strokeWidth={isWavefront ? 1.5 : 1}
                  />
                  <text
                    x={18}
                    y={rl.headerY + 17}
                    className="font-sans text-[11px] font-bold"
                    fill="var(--theme-text)"
                  >
                    {r === 0 ? 'Stage 0 · Inputs' : `Stage ${r} · 3:2`}
                  </text>
                  <text
                    x={18}
                    y={rl.headerY + 32}
                    className="font-mono text-[9.5px] tabular-nums"
                    fill="var(--theme-muted)"
                  >
                    {r === 0
                      ? `${round.totalBits} bits · H=${round.maxColumnHeight}`
                      : `${round.fullAddersUsed}FA ${round.halfAddersUsed}HA · H=${round.maxColumnHeight}`}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Pass-Through Wires (rendered under active FA/HA wires) */}
          {rounds.slice(1).map((round) => {
            const transitionActive = round.roundIndex <= clampedStage;
            const isActiveFront = round.roundIndex === clampedStage;
            return round.compressors
              .filter((c) => c.type === 'pass')
              .map((comp) => {
                const inDot = layout.dotCoords.get(comp.inputDotIds[0]);
                const outDot = layout.dotCoords.get(comp.sumTargetDotId);
                if (!inDot || !outDot) return null;

                const isHighlighted =
                  focusSelection.highlightGates.has(comp.id) ||
                  focusSelection.highlightDots.has(comp.inputDotIds[0]) ||
                  focusSelection.highlightDots.has(comp.sumTargetDotId);

                const opacity = !transitionActive
                  ? 0.14
                  : focusSelection.hasFocus && !isHighlighted
                  ? 0.14
                  : comp.sumBit === 1
                  ? 0.55
                  : 0.3;

                return (
                  <line
                    key={comp.id}
                    x1={inDot.x}
                    y1={inDot.y + layout.dotRadius}
                    x2={outDot.x}
                    y2={outDot.y - layout.dotRadius - 1}
                    stroke={comp.sumBit === 1 ? '#0284c7' : 'var(--theme-wire-muted)'}
                    strokeWidth={isHighlighted ? 2.2 : isActiveFront && comp.sumBit === 1 ? 1.7 : 1.1}
                    strokeOpacity={opacity}
                    strokeDasharray={comp.sumBit === 1 ? undefined : '2 3'}
                  />
                );
              });
          })}

          {/* 3:2 FA & 2:2 HA Tournament Brackets + Sum & Carry Propagation Wires */}
          {layout.gateCoords.map(({ x: gateX, y: gateY, comp, laneOffsetX }) => {
            const transitionReached = comp.roundIndex <= clampedStage;
            const isWavefront = comp.roundIndex === clampedStage;
            const sumDot = layout.dotCoords.get(comp.sumTargetDotId);
            const carryDot = comp.carryTargetDotId
              ? layout.dotCoords.get(comp.carryTargetDotId)
              : null;
            const inputCoords = comp.inputDotIds
              .map((id) => layout.dotCoords.get(id))
              .filter((v): v is DotCoord => Boolean(v));

            const isFocused = focusSelection.highlightGates.has(comp.id);
            const dimmed =
              !transitionReached || (focusSelection.hasFocus && !isFocused);

            const gateW = bitWidth === 4 ? 34 : 26;
            const gateH = 18;
            const isFa = comp.type === 'fa';

            // Bracket geometry hugging the exact 3 (or 2) input dots in the previous stage
            const topInput = inputCoords[0];
            const bottomInput = inputCoords[inputCoords.length - 1];
            const bracketSideX =
              laneOffsetX >= 0
                ? (topInput?.x ?? gateX) + layout.dotRadius + 4 + (laneOffsetX > 0 ? 4 : 0)
                : (topInput?.x ?? gateX) - layout.dotRadius - 5;

            const sumWireEnergized = transitionReached && comp.sumBit === 1;
            const carryWireEnergized = transitionReached && comp.carryBit === 1;

            return (
              <g
                key={comp.id}
                style={{
                  opacity: dimmed ? (transitionReached ? 0.18 : 0.2) : 1,
                  transition: 'opacity 160ms ease',
                }}
              >
                {/* Tournament Input Bracket Lines from grouped dots -> Compressor Gate */}
                {topInput && bottomInput && (
                  <g>
                    {inputCoords.map((inDot) => (
                      <line
                        key={`${comp.id}-in-${inDot.dot.id}`}
                        x1={inDot.x + (bracketSideX > inDot.x ? layout.dotRadius : -layout.dotRadius)}
                        y1={inDot.y}
                        x2={bracketSideX}
                        y2={inDot.y}
                        stroke={
                          inDot.dot.bit === 1
                            ? isFa
                              ? '#0284c7'
                              : '#d97706'
                            : 'var(--theme-wire-muted)'
                        }
                        strokeWidth={isFocused ? 2 : 1.3}
                      />
                    ))}
                    {/* Vertical spine of the tournament bracket */}
                    <line
                      x1={bracketSideX}
                      y1={topInput.y}
                      x2={bracketSideX}
                      y2={bottomInput.y}
                      stroke={isFa ? '#0284c7' : '#d97706'}
                      strokeWidth={isFocused ? 2 : 1.4}
                    />
                    {/* Funnel line from bracket spine to top of Compressor Gate */}
                    <path
                      d={`M ${bracketSideX} ${(topInput.y + bottomInput.y) / 2} C ${bracketSideX} ${
                        gateY - 12
                      }, ${gateX} ${gateY - 14}, ${gateX} ${gateY - gateH / 2}`}
                      fill="none"
                      stroke={isFa ? '#0284c7' : '#d97706'}
                      strokeWidth={isFocused ? 2 : 1.35}
                    />
                  </g>
                )}

                {/* Vertical Sum Propagation Wire: Compressor -> Same Column 2^w */}
                {sumDot && (
                  <path
                    d={`M ${gateX} ${gateY + gateH / 2} C ${gateX} ${
                      (gateY + gateH / 2 + sumDot.y - layout.dotRadius) / 2
                    }, ${sumDot.x} ${
                      (gateY + gateH / 2 + sumDot.y - layout.dotRadius) / 2
                    }, ${sumDot.x} ${sumDot.y - layout.dotRadius - 2}`}
                    fill="none"
                    stroke={sumWireEnergized ? '#10b981' : '#64748b'}
                    strokeWidth={isFocused ? 2.6 : sumWireEnergized ? 2.1 : 1.15}
                    strokeOpacity={sumWireEnergized ? 0.95 : 0.45}
                    markerEnd={
                      sumWireEnergized
                        ? `url(#${uid}-arrow-sum-1)`
                        : `url(#${uid}-arrow-sum-0)`
                    }
                    className={
                      sumWireEnergized && (isWavefront || isFocused)
                        ? 'wallace-wire-flow'
                        : undefined
                    }
                  />
                )}

                {/* Diagonal Carry Propagation Wire (<< 1): Compressor -> Next Higher Column 2^(w+1) */}
                {carryDot && (
                  <path
                    d={`M ${gateX - gateW / 2} ${gateY + 2} C ${gateX - layout.colWidth * 0.55} ${
                      gateY + 6
                    }, ${carryDot.x + 12} ${carryDot.y - 24}, ${carryDot.x} ${
                      carryDot.y - layout.dotRadius - 2
                    }`}
                    fill="none"
                    stroke={carryWireEnergized ? '#f59e0b' : '#94a3b8'}
                    strokeWidth={isFocused ? 2.8 : carryWireEnergized ? 2.2 : 1.1}
                    strokeOpacity={carryWireEnergized ? 0.98 : 0.35}
                    strokeDasharray={!carryWireEnergized ? '3 3' : undefined}
                    markerEnd={
                      carryWireEnergized
                        ? `url(#${uid}-arrow-carry-1)`
                        : `url(#${uid}-arrow-carry-0)`
                    }
                    className={
                      carryWireEnergized && (isWavefront || isFocused)
                        ? 'wallace-wire-flow'
                        : undefined
                    }
                  />
                )}

                {/* Interactive Compressor Gate Node (3:2 FA or 2:2 HA) */}
                <g
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredGateId(comp.id)}
                  onMouseLeave={() => setHoveredGateId((prev) => (prev === comp.id ? null : prev))}
                  onClick={() => {
                    setPinnedDotId(null);
                    setPinnedGateId((prev) => (prev === comp.id ? null : comp.id));
                  }}
                >
                  <rect
                    x={gateX - gateW / 2}
                    y={gateY - gateH / 2}
                    width={gateW}
                    height={gateH}
                    rx={4}
                    fill={
                      isFocused
                        ? isFa
                          ? '#0284c7'
                          : '#d97706'
                        : isFa
                        ? 'var(--theme-emerald-bg)'
                        : 'var(--theme-amber-bg)'
                    }
                    stroke={
                      isFocused
                        ? '#ffffff'
                        : isFa
                        ? '#10b981'
                        : '#f59e0b'
                    }
                    strokeWidth={isFocused ? 2 : 1.25}
                  />
                  <text
                    x={gateX}
                    y={gateY + 3.5}
                    textAnchor="middle"
                    className="font-mono text-[9.5px] font-bold tabular-nums"
                    fill={
                      isFocused
                        ? '#ffffff'
                        : isFa
                        ? '#047857'
                        : '#b45309'
                    }
                  >
                    {bitWidth === 4
                      ? isFa
                        ? `3:2 FA`
                        : `2:2 HA`
                      : isFa
                      ? 'FA'
                      : 'HA'}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Bit Nodes (Dots) Across Every Round */}
          {Array.from(layout.dotCoords.values()).map(({ x, y, dot }) => {
            const stageReached = dot.roundIndex <= clampedStage;
            const isHighlighted = focusSelection.highlightDots.has(dot.id);
            const dimmed =
              !stageReached || (focusSelection.hasFocus && !isHighlighted);

            let fill = 'var(--theme-node-fill)';
            let stroke = 'var(--theme-node-stroke)';
            let textColor = 'var(--theme-text)';

            if (dot.bit === 1) {
              if (dot.reducedBy === 'fa') {
                fill = dot.source.includes('Carry') ? '#d97706' : '#059669';
                stroke = dot.source.includes('Carry') ? '#b45309' : '#047857';
                textColor = '#ffffff';
              } else if (dot.reducedBy === 'ha') {
                fill = '#d97706';
                stroke = '#b45309';
                textColor = '#ffffff';
              } else {
                fill = '#0284c7';
                stroke = '#0369a1';
                textColor = '#ffffff';
              }
            } else {
              fill = 'var(--theme-surface-muted)';
              stroke =
                dot.reducedBy === 'fa'
                  ? '#10b981'
                  : dot.reducedBy === 'ha'
                  ? '#f59e0b'
                  : 'var(--theme-border)';
              textColor = 'var(--theme-muted)';
            }

            return (
              <g
                key={dot.id}
                className="cursor-pointer"
                style={{
                  opacity: dimmed ? (stageReached ? 0.2 : 0.22) : 1,
                  transition: 'opacity 160ms ease',
                }}
                onMouseEnter={() => setHoveredDotId(dot.id)}
                onMouseLeave={() => setHoveredDotId((prev) => (prev === dot.id ? null : prev))}
                onClick={() => {
                  setPinnedGateId(null);
                  setPinnedDotId((prev) => (prev === dot.id ? null : dot.id));
                }}
              >
                {isHighlighted && (
                  <circle
                    cx={x}
                    cy={y}
                    r={layout.dotRadius + 3}
                    fill="none"
                    stroke="#0284c7"
                    strokeWidth={1.75}
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={layout.dotRadius}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={1.3}
                />
                <text
                  x={x}
                  y={y + 3.5}
                  textAnchor="middle"
                  className="font-mono text-[10px] font-bold tabular-nums"
                  fill={textColor}
                >
                  {dot.bit}
                </text>
              </g>
            );
          })}

          {/* Bottom Band: Final 2-Row CSA Vector (Sum + Carry) -> Final CPA/CLA Product */}
          <g
            style={{
              opacity: clampedStage >= maxStage ? 1 : 0.3,
              transition: 'opacity 180ms ease',
            }}
          >
            <line
              x1={10}
              y1={layout.finalMergeTopY - 8}
              x2={layout.svgWidth - 10}
              y2={layout.finalMergeTopY - 8}
              stroke="var(--theme-chart-grid)"
              strokeWidth={1.2}
            />

            <rect
              x={10}
              y={layout.finalMergeTopY}
              width={layout.leftRailWidth - 22}
              height={84}
              rx={6}
              fill={clampedStage >= maxStage ? 'var(--theme-emerald-bg)' : 'var(--theme-surface-muted)'}
              stroke={clampedStage >= maxStage ? '#10b981' : 'var(--theme-border)'}
              strokeWidth={clampedStage >= maxStage ? 1.5 : 1}
            />
            <text
              x={18}
              y={layout.finalMergeTopY + 18}
              className="font-sans text-[11px] font-bold"
              fill="var(--theme-text)"
            >
              {claEnabled ? 'Final CLA Merge' : 'Final CPA Merge'}
            </text>
            <text
              x={18}
              y={layout.finalMergeTopY + 35}
              className="font-mono text-[9.5px] tabular-nums"
              fill="var(--theme-muted)"
            >
              S = {finalSumValue}
            </text>
            <text
              x={18}
              y={layout.finalMergeTopY + 50}
              className="font-mono text-[9.5px] tabular-nums"
              fill="var(--theme-muted)"
            >
              C = {finalCarryValue}
            </text>
            <text
              x={18}
              y={layout.finalMergeTopY + 71}
              className="font-mono text-[10.5px] font-bold tabular-nums"
              fill="#059669"
            >
              P = {finalProduct}
            </text>

            {Array.from({ length: totalCols }, (_, rev) => totalCols - 1 - rev).map((w) => {
              const cx = layout.colCenterX(w);
              const sBit = finalSumBits[w] ?? 0;
              const cBit = finalCarryBits[w] ?? 0;
              const pBit = productBitsLSB[w] ?? 0;

              return (
                <g key={`final-merge-col-${w}`}>
                  {/* Sum row bit */}
                  <rect
                    x={cx - 8}
                    y={layout.finalMergeTopY + 4}
                    width={16}
                    height={16}
                    rx={3}
                    fill={sBit === 1 ? '#059669' : 'var(--theme-surface-muted)'}
                    stroke={sBit === 1 ? '#047857' : 'var(--theme-border)'}
                  />
                  <text
                    x={cx}
                    y={layout.finalMergeTopY + 15.5}
                    textAnchor="middle"
                    className="font-mono text-[10px] font-bold tabular-nums"
                    fill={sBit === 1 ? '#ffffff' : 'var(--theme-muted)'}
                  >
                    {sBit}
                  </text>

                  {/* Carry row bit */}
                  <rect
                    x={cx - 8}
                    y={layout.finalMergeTopY + 25}
                    width={16}
                    height={16}
                    rx={3}
                    fill={cBit === 1 ? '#d97706' : 'var(--theme-surface-muted)'}
                    stroke={cBit === 1 ? '#b45309' : 'var(--theme-border)'}
                  />
                  <text
                    x={cx}
                    y={layout.finalMergeTopY + 36.5}
                    textAnchor="middle"
                    className="font-mono text-[10px] font-bold tabular-nums"
                    fill={cBit === 1 ? '#ffffff' : 'var(--theme-muted)'}
                  >
                    {cBit}
                  </text>

                  {/* Final Adder Divider */}
                  <line
                    x1={cx - 11}
                    y1={layout.finalMergeTopY + 48}
                    x2={cx + 11}
                    y2={layout.finalMergeTopY + 48}
                    stroke="var(--theme-wire)"
                    strokeWidth={1.3}
                  />

                  {/* Final Product Bit */}
                  <rect
                    x={cx - 9}
                    y={layout.finalMergeTopY + 55}
                    width={18}
                    height={20}
                    rx={4}
                    fill={pBit === 1 ? '#0284c7' : 'var(--theme-surface)'}
                    stroke={pBit === 1 ? '#0369a1' : 'var(--theme-border)'}
                    strokeWidth={1.3}
                  />
                  <text
                    x={cx}
                    y={layout.finalMergeTopY + 68.5}
                    textAnchor="middle"
                    className="font-mono text-[10.5px] font-bold tabular-nums"
                    fill={pBit === 1 ? '#ffffff' : 'var(--theme-text)'}
                  >
                    {pBit}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Live Compressor & Bit Lineage Inspector Strip */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        {focusSelection.inspectedGate ? (
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
            <span className="font-sans font-bold text-[var(--text-primary)]">
              {focusSelection.inspectedGate.type === 'fa'
                ? '3:2 Full Adder'
                : '2:2 Half Adder'}{' '}
              @ Column 2^{focusSelection.inspectedGate.weight} (Stage{' '}
              {focusSelection.inspectedGate.roundIndex})
            </span>
            <span className="text-[var(--text-muted)]">·</span>
            <span className="text-[var(--text-secondary)]">
              Inputs:{' '}
              {focusSelection.inspectedGate.inputSources
                .map((src, i) => `${src}=${focusSelection.inspectedGate?.inputBits[i]}`)
                .join(' + ')}
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
            <span className="font-bold text-emerald-700 dark:text-emerald-300">
              Sum={focusSelection.inspectedGate.sumBit} (2^{focusSelection.inspectedGate.weight})
            </span>
            <span className="font-bold text-amber-700 dark:text-amber-300">
              Carry={focusSelection.inspectedGate.carryBit} (2^
              {focusSelection.inspectedGate.weight + 1})
            </span>
          </div>
        ) : focusSelection.inspectedDot ? (
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
            <span className="font-sans font-bold text-[var(--text-primary)]">
              Bit Node @ Stage {focusSelection.inspectedDot.roundIndex}, Column 2^
              {focusSelection.inspectedDot.weight}
            </span>
            <span className="text-[var(--text-muted)]">·</span>
            <span className="text-[var(--text-secondary)]">
              Source: {focusSelection.inspectedDot.source} = {focusSelection.inspectedDot.bit}
            </span>
            <span className="text-[var(--text-muted)]">·</span>
            <span className="text-sky-700 dark:text-sky-300">
              {focusSelection.inspectedDot.consumedByGateId
                ? 'Routed into next-stage compressor bracket'
                : 'Final 2-row CSA output vector'}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)] font-mono tabular-nums">
            <span>
              Final 2-Row Collapse: S ({formatBitsMSB(finalSumBits)}₂ = {finalSumValue}) + C (
              {formatBitsMSB(finalCarryBits)}₂ = {finalCarryValue}) ={' '}
              <strong className="text-emerald-700 dark:text-emerald-300">
                {finalProduct} ({formatBitsMSB(productBitsLSB)}₂)
              </strong>
            </span>
          </div>
        )}

        {(pinnedGateId || pinnedDotId) && (
          <button
            type="button"
            onClick={() => {
              setPinnedGateId(null);
              setPinnedDotId(null);
            }}
            className="cursor-pointer inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            <X className="h-3 w-3" />
            <span>Unpin Trace</span>
          </button>
        )}
      </div>
    </div>
  );
};
