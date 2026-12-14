import React, { useState } from 'react';
import {
  BookmarkPlus,
  Cpu,
  Grid3x3,
  Layers,
  Server,
  Zap,
} from 'lucide-react';
import { MpuCourseCode } from '../../types/microprocessor';
import { StudyNote } from '../../types/notes';
import {
  computeArrayScalingMetrics,
  formatBitsMSB,
  MultiplierStageId,
  toBitsLSB,
} from '../../utils/multiplierTensorModel';
import { ArrayMultiplierStage } from './multiplier/ArrayMultiplierStage';
import { ExaflopClusterStage } from './multiplier/ExaflopClusterStage';
import { StandardCellAdderStage } from './multiplier/StandardCellAdderStage';
import { TensorCoreStage } from './multiplier/TensorCoreStage';
import { WallacePipelineStage } from './multiplier/WallacePipelineStage';

interface BinaryMultiplierTensorLabProps {
  activeCourse: MpuCourseCode;
  onSaveNote?: (note: StudyNote) => void;
  onOpenNotes?: () => void;
}

const STAGE_TABS: {
  id: MultiplierStageId;
  title: string;
  subtitle: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'cells_adders',
    title: '1. 6-T AND & Adders',
    subtitle: 'FinFET rails & 60 ps FA critical path',
    Icon: Zap,
  },
  {
    id: 'array_multiplier',
    title: '2. Array Multiplier',
    subtitle: '4/8-bit partial products & zigzag delay',
    Icon: Cpu,
  },
  {
    id: 'wallace_pipeline',
    title: '3. Wallace Tree & Pipeline',
    subtitle: 'Carry-save, 3:2 tree & 5-stage latches',
    Icon: Layers,
  },
  {
    id: 'tensor_core',
    title: '4. CUDA vs. Tensor Core',
    subtitle: '4×4 MAC slice & 16×16×8 hardware array',
    Icon: Grid3x3,
  },
  {
    id: 'exaflop_cluster',
    title: '5. ExaFLOP Cluster',
    subtitle: '528 Tensor Cores & 256-chip scaling',
    Icon: Server,
  },
];

export const BinaryMultiplierTensorLab: React.FC<BinaryMultiplierTensorLabProps> = ({
  activeCourse,
  onSaveNote,
  onOpenNotes,
}) => {
  const [stage, setStage] = useState<MultiplierStageId>('array_multiplier');
  const [bitWidth, setBitWidth] = useState<4 | 8>(4);
  const [aVal, setAVal] = useState<number>(13);
  const [bVal, setBVal] = useState<number>(11);
  const [gateDelayPs, setGateDelayPs] = useState<number>(20);
  const [clockGhz, setClockGhz] = useState<number>(2.0);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const handleChangeBitWidth = (nextWidth: 4 | 8) => {
    setBitWidth(nextWidth);
    const mask = (1 << nextWidth) - 1;
    setAVal((prev) => (prev === 0 ? (nextWidth === 4 ? 13 : 173) : prev & mask));
    setBVal((prev) => (prev === 0 ? (nextWidth === 4 ? 11 : 90) : prev & mask));
  };

  const handleSaveSnapshotToNotes = () => {
    if (!onSaveNote) return;
    const now = Date.now();
    const mask = (1 << bitWidth) - 1;
    const a = aVal & mask;
    const b = bVal & mask;
    const m4 = computeArrayScalingMetrics(4, gateDelayPs, clockGhz);
    const m8 = computeArrayScalingMetrics(8, gateDelayPs, clockGhz);
    const m32 = computeArrayScalingMetrics(32, gateDelayPs, clockGhz);

    const content = [
      `# Binary Multiplier, Wallace Tree & Tensor Core Lab Snapshot`,
      `Course: ${activeCourse.toUpperCase()} · Gate Delay: ${gateDelayPs} ps · Clock: ${clockGhz.toFixed(2)} GHz`,
      ``,
      `## Active Multiplier Trace (${bitWidth}-Bit)`,
      `- Multiplicand A = ${a} (${formatBitsMSB(toBitsLSB(a, bitWidth))}₂)`,
      `- Multiplier B = ${b} (${formatBitsMSB(toBitsLSB(b, bitWidth))}₂)`,
      `- Product A × B = ${a * b} (${formatBitsMSB(toBitsLSB(a * b, bitWidth * 2))}₂)`,
      ``,
      `## Array Multiplier Critical-Path Scaling`,
      `- 4-bit: ${m4.totalLogicGates} gates (${m4.transistorCount} FinFETs) · ${m4.criticalPathGates} critical gates (${m4.criticalPathPs} ps)`,
      `- 8-bit: ${m8.totalLogicGates} gates (${m8.transistorCount} FinFETs) · ${m8.criticalPathGates} critical gates (${m8.criticalPathPs} ps)`,
      `- 32-bit: ${m32.totalLogicGates} gates (${m32.transistorCount} FinFETs) · ${m32.criticalPathGates} critical gates (${m32.criticalPathPs} ps / ${m32.cyclesPerMultiply} cycles)`,
      ``,
      `## Optimizations & AI Tensor Hardware`,
      `- Carry-Save Adders pass carries diagonally down instead of horizontal ripples.`,
      `- Wallace Tree groups 3 equal-weight signals into Full Adders (~33% reduction per round).`,
      `- 5-Stage Pipelining restores 1 multiply/clock throughput (5-cycle latency).`,
      `- 16×16×8 Tensor Core executes 2,048 multiplies + 2,048 adds = 4,096 ops/cycle (~140M transistors; 528 cores/chip × 256 chips ≈ 1 ExaFLOP in FP8 sparse).`,
    ].join('\n');

    onSaveNote({
      id: `note-mult-tensor-${now}`,
      course: activeCourse,
      topicId: 'general',
      title: `Multiplier, Wallace & Tensor Core Trace (${bitWidth}-bit · ${a}×${b})`,
      content,
      tags: ['multiplier', 'wallace-tree', 'pipelining', 'tensor-core'],
      isHighlighted: true,
      createdAt: now,
      updatedAt: now,
    });
    setSavedToast('Saved lab snapshot to Notes');
    window.setTimeout(() => setSavedToast(null), 3200);
  };

  return (
    <div className="space-y-5">
      {/* Lab Title & Optional Notes Save */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            Binary Multiplier, Wallace Tree &amp; Tensor Core Lab
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Trace silicon arithmetic from 6-transistor FinFET standard cells and zigzag carry delays to 5-stage pipelined Wallace trees, 4,096-op Tensor Cores, and ExaFLOP AI clusters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {savedToast && (
            <button
              type="button"
              onClick={onOpenNotes}
              className="cursor-pointer rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:underline whitespace-nowrap shrink-0"
            >
              {savedToast} · Open Notes
            </button>
          )}
          {onSaveNote && (
            <button
              type="button"
              onClick={handleSaveSnapshotToNotes}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-sky-500 whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>Save Trace to Notes</span>
            </button>
          )}
        </div>
      </div>

      {/* 5-Stage Progressive Architecture Selector */}
      <div
        role="tablist"
        aria-label="Multiplier and Tensor Core lab stages"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2"
      >
        {STAGE_TABS.map(({ id, title, subtitle, Icon }) => {
          const active = stage === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStage(id)}
              className={`cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                active
                  ? 'border-sky-500 bg-sky-500/10 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Icon className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                <span className="truncate">{title}</span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                {subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Stage Workbench */}
      {stage === 'cells_adders' && (
        <StandardCellAdderStage
          gateDelayPs={gateDelayPs}
          onChangeGateDelayPs={setGateDelayPs}
        />
      )}

      {stage === 'array_multiplier' && (
        <ArrayMultiplierStage
          bitWidth={bitWidth}
          onChangeBitWidth={handleChangeBitWidth}
          aVal={aVal}
          bVal={bVal}
          onChangeA={setAVal}
          onChangeB={setBVal}
          gateDelayPs={gateDelayPs}
          clockGhz={clockGhz}
          onChangeClockGhz={setClockGhz}
        />
      )}

      {stage === 'wallace_pipeline' && (
        <WallacePipelineStage
          bitWidth={bitWidth}
          onChangeBitWidth={handleChangeBitWidth}
          aVal={aVal}
          bVal={bVal}
          onChangeA={setAVal}
          onChangeB={setBVal}
          gateDelayPs={gateDelayPs}
          clockGhz={clockGhz}
        />
      )}

      {stage === 'tensor_core' && <TensorCoreStage />}

      {stage === 'exaflop_cluster' && <ExaflopClusterStage />}
    </div>
  );
};
