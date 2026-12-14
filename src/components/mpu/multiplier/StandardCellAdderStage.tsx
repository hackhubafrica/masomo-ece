import React, { useEffect, useMemo, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  StepForward,
  Zap,
} from 'lucide-react';
import {
  BinaryBit,
  solveFullAdder,
  solveHalfAdder,
  solveSixTransistorAndCell,
} from '../../../utils/multiplierTensorModel';

type CellMode = 'and_6t' | 'half_adder' | 'full_adder';

interface StandardCellAdderStageProps {
  gateDelayPs: number;
  onChangeGateDelayPs: (ps: number) => void;
}

export const StandardCellAdderStage: React.FC<StandardCellAdderStageProps> = ({
  gateDelayPs,
  onChangeGateDelayPs,
}) => {
  const [cellMode, setCellMode] = useState<CellMode>('and_6t');
  const [bitA, setBitA] = useState<BinaryBit>(1);
  const [bitB, setBitB] = useState<BinaryBit>(1);
  const [bitCin, setBitCin] = useState<BinaryBit>(1);
  const [waveStep, setWaveStep] = useState<number>(3);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const maxWaveStep = cellMode === 'full_adder' ? 3 : cellMode === 'and_6t' ? 2 : 1;
  const clampedStep = Math.min(waveStep, maxWaveStep);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setWaveStep((prev) => {
        if (prev >= maxWaveStep) {
          setIsPlaying(false);
          return maxWaveStep;
        }
        return prev + 1;
      });
    }, 680);
    return () => window.clearInterval(timer);
  }, [isPlaying, maxWaveStep]);

  const andResult = useMemo(
    () => solveSixTransistorAndCell(bitA, bitB, gateDelayPs),
    [bitA, bitB, gateDelayPs]
  );
  const haResult = useMemo(
    () => solveHalfAdder(bitA, bitB, gateDelayPs),
    [bitA, bitB, gateDelayPs]
  );
  const faResult = useMemo(
    () => solveFullAdder(bitA, bitB, bitCin, gateDelayPs),
    [bitA, bitB, bitCin, gateDelayPs]
  );

  const handleSelectCell = (mode: CellMode) => {
    setIsPlaying(false);
    setCellMode(mode);
    setWaveStep(mode === 'full_adder' ? 3 : mode === 'and_6t' ? 2 : 1);
  };

  const handleStep = () => {
    setIsPlaying(false);
    setWaveStep((prev) => (prev >= maxWaveStep ? 0 : prev + 1));
  };

  const handleResetWave = () => {
    setIsPlaying(false);
    setWaveStep(0);
  };

  const currentElapsedPs = clampedStep * gateDelayPs;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left Interactive Schematic Canvas (~65%) */}
      <div className="xl:col-span-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              {cellMode === 'and_6t'
                ? '6-Transistor FinFET AND Standard Cell'
                : cellMode === 'half_adder'
                ? 'Half Adder (XOR Sum + AND Carry)'
                : 'Full Adder Critical Path (2 Half Adders + OR)'}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 font-mono tabular-nums">
              {cellMode === 'and_6t'
                ? `6 FinFETs · NAND Stage + Inverter Stage · Wavefront: ${currentElapsedPs} ps`
                : cellMode === 'half_adder'
                ? `2 Standard Cells (16 FinFETs) · Propagation: ${currentElapsedPs} / ${gateDelayPs} ps`
                : `5 Standard Cells (38 FinFETs) · 3-Gate Critical Path: ${currentElapsedPs} / ${3 * gateDelayPs} ps`}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Standard cell & adder type"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1"
          >
            {(
              [
                { id: 'and_6t', label: '6-T AND Cell' },
                { id: 'half_adder', label: 'Half Adder' },
                { id: 'full_adder', label: 'Full Adder' },
              ] as const
            ).map((tab) => {
              const active = cellMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectCell(tab.id)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive SVG Canvas */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 overflow-x-auto">
          {cellMode === 'and_6t' && (
            <svg
              viewBox="0 0 700 320"
              className="w-full min-w-[540px] h-[290px]"
              aria-label="6-Transistor FinFET AND Standard Cell schematic"
            >
              {/* Top 1V VDD Power Rail */}
              <line x1="60" y1="36" x2="640" y2="36" stroke="#0284c7" strokeWidth="3.5" />
              <text
                x="70"
                y="24"
                className="fill-sky-700 dark:fill-sky-300 font-mono text-[11px] font-bold"
              >
                1V RAIL (VDD)
              </text>

              {/* Bottom 0V GND Power Rail */}
              <line x1="60" y1="284" x2="640" y2="284" stroke="#64748b" strokeWidth="3.5" />
              <text
                x="70"
                y="302"
                className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px] font-bold"
              >
                0V RAIL (GND)
              </text>

              {/* Stage 1 Label */}
              <text
                x="235"
                y="22"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px] font-semibold"
              >
                STAGE 1: 4-T CMOS NAND
              </text>
              <text
                x="515"
                y="22"
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px] font-semibold"
              >
                STAGE 2: 2-T INVERTER
              </text>

              {/* Pull-Up Parallel PMOS Network (A & B) */}
              <line
                x1="190"
                y1="36"
                x2="190"
                y2="68"
                stroke={andResult.pmosAConducting ? '#0284c7' : '#94a3b8'}
                strokeWidth="2.5"
              />
              <line
                x1="280"
                y1="36"
                x2="280"
                y2="68"
                stroke={andResult.pmosBConducting ? '#0284c7' : '#94a3b8'}
                strokeWidth="2.5"
              />

              {/* PMOS Q1 (Input A) */}
              <rect
                x="154"
                y="68"
                width="72"
                height="44"
                rx="6"
                className={
                  andResult.pmosAConducting
                    ? 'fill-sky-500/15 stroke-sky-600 dark:stroke-sky-400'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="2"
              />
              <text
                x="190"
                y="87"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-[10.5px] font-bold"
              >
                Q1 PMOS (A)
              </text>
              <text
                x="190"
                y="102"
                textAnchor="middle"
                className={`font-mono text-[9.5px] font-semibold ${
                  andResult.pmosAConducting
                    ? 'fill-sky-700 dark:fill-sky-300'
                    : 'fill-[var(--text-muted)]'
                }`}
              >
                {andResult.pmosAConducting ? 'ON (A=0)' : 'OFF (A=1)'}
              </text>

              {/* PMOS Q2 (Input B) */}
              <rect
                x="244"
                y="68"
                width="72"
                height="44"
                rx="6"
                className={
                  andResult.pmosBConducting
                    ? 'fill-sky-500/15 stroke-sky-600 dark:stroke-sky-400'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="2"
              />
              <text
                x="280"
                y="87"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-[10.5px] font-bold"
              >
                Q2 PMOS (B)
              </text>
              <text
                x="280"
                y="102"
                textAnchor="middle"
                className={`font-mono text-[9.5px] font-semibold ${
                  andResult.pmosBConducting
                    ? 'fill-sky-700 dark:fill-sky-300'
                    : 'fill-[var(--text-muted)]'
                }`}
              >
                {andResult.pmosBConducting ? 'ON (B=0)' : 'OFF (B=1)'}
              </text>

              {/* Intermediate NAND node wire */}
              <line
                x1="190"
                y1="112"
                x2="190"
                y2="144"
                stroke={andResult.pmosAConducting ? '#0284c7' : '#94a3b8'}
                strokeWidth="2.5"
              />
              <line
                x1="280"
                y1="112"
                x2="280"
                y2="144"
                stroke={andResult.pmosBConducting ? '#0284c7' : '#94a3b8'}
                strokeWidth="2.5"
              />
              <line
                x1="190"
                y1="144"
                x2="420"
                y2="144"
                stroke={
                  clampedStep >= 1 && andResult.nandOut === 1
                    ? '#0284c7'
                    : clampedStep >= 1
                    ? '#f59e0b'
                    : '#94a3b8'
                }
                strokeWidth="3"
              />
              <circle
                cx="235"
                cy="144"
                r="5"
                fill={andResult.nandOut === 1 ? '#0284c7' : '#64748b'}
              />
              <text
                x="352"
                y="135"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-[10px] font-bold"
              >
                NAND = {andResult.nandOut} ({andResult.nandOut === 1 ? '1V' : '0V'})
              </text>

              {/* Pull-Down Series NMOS Network */}
              <line
                x1="235"
                y1="144"
                x2="235"
                y2="164"
                stroke={
                  andResult.nmosAConducting && andResult.nmosBConducting
                    ? '#f59e0b'
                    : '#94a3b8'
                }
                strokeWidth="2.5"
              />
              <rect
                x="196"
                y="164"
                width="78"
                height="42"
                rx="6"
                className={
                  andResult.nmosAConducting
                    ? 'fill-emerald-500/15 stroke-emerald-600 dark:stroke-emerald-400'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="2"
              />
              <text
                x="235"
                y="182"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-[10.5px] font-bold"
              >
                Q3 NMOS (A)
              </text>
              <text
                x="235"
                y="197"
                textAnchor="middle"
                className="fill-[var(--text-muted)] font-mono text-[9.5px]"
              >
                {andResult.nmosAConducting ? 'ON (A=1)' : 'OFF (A=0)'}
              </text>

              <line
                x1="235"
                y1="206"
                x2="235"
                y2="222"
                stroke={
                  andResult.nmosAConducting && andResult.nmosBConducting
                    ? '#f59e0b'
                    : '#94a3b8'
                }
                strokeWidth="2.5"
              />

              <rect
                x="196"
                y="222"
                width="78"
                height="42"
                rx="6"
                className={
                  andResult.nmosBConducting
                    ? 'fill-emerald-500/15 stroke-emerald-600 dark:stroke-emerald-400'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="2"
              />
              <text
                x="235"
                y="240"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-[10.5px] font-bold"
              >
                Q4 NMOS (B)
              </text>
              <text
                x="235"
                y="255"
                textAnchor="middle"
                className="fill-[var(--text-muted)] font-mono text-[9.5px]"
              >
                {andResult.nmosBConducting ? 'ON (B=1)' : 'OFF (B=0)'}
              </text>

              <line
                x1="235"
                y1="264"
                x2="235"
                y2="284"
                stroke={
                  andResult.nmosAConducting && andResult.nmosBConducting
                    ? '#f59e0b'
                    : '#94a3b8'
                }
                strokeWidth="2.5"
              />

              {/* Input Wires A & B */}
              <rect
                x="56"
                y="84"
                width="54"
                height="26"
                rx="5"
                className={
                  bitA === 1
                    ? 'fill-sky-600 stroke-sky-700'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="1.5"
              />
              <text
                x="83"
                y="101"
                textAnchor="middle"
                className={`font-mono text-[11px] font-bold ${
                  bitA === 1 ? 'fill-white' : 'fill-[var(--text-primary)]'
                }`}
              >
                A = {bitA}
              </text>
              <path
                d="M110,97 L154,90 M128,97 L128,185 L196,185"
                fill="none"
                stroke={bitA === 1 ? '#0284c7' : '#94a3b8'}
                strokeWidth="1.8"
                strokeDasharray="4,2"
              />

              <rect
                x="56"
                y="214"
                width="54"
                height="26"
                rx="5"
                className={
                  bitB === 1
                    ? 'fill-sky-600 stroke-sky-700'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="1.5"
              />
              <text
                x="83"
                y="231"
                textAnchor="middle"
                className={`font-mono text-[11px] font-bold ${
                  bitB === 1 ? 'fill-white' : 'fill-[var(--text-primary)]'
                }`}
              >
                B = {bitB}
              </text>
              <path
                d="M110,227 L140,227 L140,243 L196,243 M140,227 L140,124 L280,124 L280,112"
                fill="none"
                stroke={bitB === 1 ? '#0284c7' : '#94a3b8'}
                strokeWidth="1.8"
                strokeDasharray="4,2"
              />

              {/* Stage 2: Inverter PMOS Q5 + NMOS Q6 */}
              <line
                x1="515"
                y1="36"
                x2="515"
                y2="78"
                stroke={
                  clampedStep >= 2 && andResult.invPmosConducting ? '#059669' : '#94a3b8'
                }
                strokeWidth="2.5"
              />
              <rect
                x="472"
                y="78"
                width="86"
                height="46"
                rx="6"
                className={
                  clampedStep >= 2 && andResult.invPmosConducting
                    ? 'fill-emerald-500/15 stroke-emerald-600 dark:stroke-emerald-400'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="2"
              />
              <text
                x="515"
                y="98"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-[10.5px] font-bold"
              >
                Q5 PMOS
              </text>
              <text
                x="515"
                y="113"
                textAnchor="middle"
                className="fill-[var(--text-muted)] font-mono text-[9.5px]"
              >
                {andResult.invPmosConducting ? 'ON -> 1V Rail' : 'OFF'}
              </text>

              <line
                x1="515"
                y1="124"
                x2="515"
                y2="196"
                stroke={
                  clampedStep >= 2 && andResult.output === 1 ? '#059669' : '#64748b'
                }
                strokeWidth="2.5"
              />

              <rect
                x="472"
                y="196"
                width="86"
                height="46"
                rx="6"
                className={
                  clampedStep >= 2 && andResult.invNmosConducting
                    ? 'fill-amber-500/15 stroke-amber-600 dark:stroke-amber-400'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="2"
              />
              <text
                x="515"
                y="216"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-[10.5px] font-bold"
              >
                Q6 NMOS
              </text>
              <text
                x="515"
                y="231"
                textAnchor="middle"
                className="fill-[var(--text-muted)] font-mono text-[9.5px]"
              >
                {andResult.invNmosConducting ? 'ON -> 0V Rail' : 'OFF'}
              </text>

              <line
                x1="515"
                y1="242"
                x2="515"
                y2="284"
                stroke={
                  clampedStep >= 2 && andResult.invNmosConducting ? '#f59e0b' : '#94a3b8'
                }
                strokeWidth="2.5"
              />

              {/* Gates from NAND node to Q5 and Q6 */}
              <path
                d="M420,144 L444,144 L444,101 L472,101 M444,144 L444,219 L472,219"
                fill="none"
                stroke={andResult.nandOut === 1 ? '#0284c7' : '#f59e0b'}
                strokeWidth="2"
              />

              {/* Output wire */}
              <line
                x1="515"
                y1="160"
                x2="594"
                y2="160"
                stroke={
                  clampedStep >= 2 && andResult.output === 1 ? '#059669' : '#64748b'
                }
                strokeWidth="3.5"
              />
              <rect
                x="594"
                y="141"
                width="84"
                height="38"
                rx="6"
                className={
                  clampedStep >= 2 && andResult.output === 1
                    ? 'fill-emerald-600 stroke-emerald-700'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="2"
              />
              <text
                x="636"
                y="158"
                textAnchor="middle"
                className={`font-mono text-[11px] font-bold ${
                  clampedStep >= 2 && andResult.output === 1
                    ? 'fill-white'
                    : 'fill-[var(--text-primary)]'
                }`}
              >
                OUT = {clampedStep >= 2 ? andResult.output : '?'}
              </text>
              <text
                x="636"
                y="172"
                textAnchor="middle"
                className={`font-mono text-[9px] ${
                  clampedStep >= 2 && andResult.output === 1
                    ? 'fill-emerald-100'
                    : 'fill-[var(--text-muted)]'
                }`}
              >
                {clampedStep >= 2 ? (andResult.output === 1 ? '1V HIGH' : '0V LOW') : 'WAIT'}
              </text>
            </svg>
          )}

          {cellMode === 'half_adder' && (
            <svg
              viewBox="0 0 680 250"
              className="w-full min-w-[500px] h-[250px]"
              aria-label="Half Adder circuit schematic"
            >
              {/* Input A & B badges */}
              <rect
                x="36"
                y="54"
                width="68"
                height="32"
                rx="6"
                className={
                  bitA === 1
                    ? 'fill-sky-600 stroke-sky-700'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="1.5"
              />
              <text
                x="70"
                y="75"
                textAnchor="middle"
                className={`font-mono text-xs font-bold ${
                  bitA === 1 ? 'fill-white' : 'fill-[var(--text-primary)]'
                }`}
              >
                A = {bitA}
              </text>

              <rect
                x="36"
                y="162"
                width="68"
                height="32"
                rx="6"
                className={
                  bitB === 1
                    ? 'fill-sky-600 stroke-sky-700'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="1.5"
              />
              <text
                x="70"
                y="183"
                textAnchor="middle"
                className={`font-mono text-xs font-bold ${
                  bitB === 1 ? 'fill-white' : 'fill-[var(--text-primary)]'
                }`}
              >
                B = {bitB}
              </text>

              {/* Routing wires */}
              <path
                d="M104,70 L260,70 M155,70 L155,168 L260,168"
                fill="none"
                stroke={bitA === 1 ? '#0284c7' : '#94a3b8'}
                strokeWidth="2.2"
              />
              <path
                d="M104,178 L185,178 L185,92 L260,92 M185,178 L185,190 L260,190"
                fill="none"
                stroke={bitB === 1 ? '#0284c7' : '#94a3b8'}
                strokeWidth="2.2"
              />

              {/* XOR Gate Box */}
              <rect
                x="260"
                y="46"
                width="148"
                height="68"
                rx="10"
                className={
                  clampedStep >= 1
                    ? 'fill-sky-500/12 stroke-sky-600 dark:stroke-sky-400'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="2.2"
              />
              <text
                x="334"
                y="74"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-xs font-bold"
              >
                XOR GATE (10T)
              </text>
              <text
                x="334"
                y="94"
                textAnchor="middle"
                className="fill-[var(--text-muted)] font-mono text-[10.5px]"
              >
                A ⊕ B · {gateDelayPs} ps
              </text>

              {/* AND Gate Box */}
              <rect
                x="260"
                y="144"
                width="148"
                height="68"
                rx="10"
                className={
                  clampedStep >= 1
                    ? 'fill-amber-500/12 stroke-amber-600 dark:stroke-amber-400'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="2.2"
              />
              <text
                x="334"
                y="172"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-xs font-bold"
              >
                AND GATE (6T)
              </text>
              <text
                x="334"
                y="192"
                textAnchor="middle"
                className="fill-[var(--text-muted)] font-mono text-[10.5px]"
              >
                A · B · {gateDelayPs} ps
              </text>

              {/* Outputs */}
              <line
                x1="408"
                y1="80"
                x2="518"
                y2="80"
                stroke={clampedStep >= 1 && haResult.sum === 1 ? '#059669' : '#94a3b8'}
                strokeWidth="2.8"
              />
              <rect
                x="518"
                y="60"
                width="124"
                height="40"
                rx="7"
                className={
                  clampedStep >= 1 && haResult.sum === 1
                    ? 'fill-emerald-600 stroke-emerald-700'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="1.8"
              />
              <text
                x="580"
                y="85"
                textAnchor="middle"
                className={`font-mono text-xs font-bold ${
                  clampedStep >= 1 && haResult.sum === 1
                    ? 'fill-white'
                    : 'fill-[var(--text-primary)]'
                }`}
              >
                SUM = {clampedStep >= 1 ? haResult.sum : '?'}
              </text>

              <line
                x1="408"
                y1="178"
                x2="518"
                y2="178"
                stroke={clampedStep >= 1 && haResult.carry === 1 ? '#d97706' : '#94a3b8'}
                strokeWidth="2.8"
              />
              <rect
                x="518"
                y="158"
                width="124"
                height="40"
                rx="7"
                className={
                  clampedStep >= 1 && haResult.carry === 1
                    ? 'fill-amber-600 stroke-amber-700'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="1.8"
              />
              <text
                x="580"
                y="183"
                textAnchor="middle"
                className={`font-mono text-xs font-bold ${
                  clampedStep >= 1 && haResult.carry === 1
                    ? 'fill-white'
                    : 'fill-[var(--text-primary)]'
                }`}
              >
                CARRY = {clampedStep >= 1 ? haResult.carry : '?'}
              </text>
            </svg>
          )}

          {cellMode === 'full_adder' && (
            <svg
              viewBox="0 0 720 270"
              className="w-full min-w-[560px] h-[270px]"
              aria-label="Full Adder critical path schematic"
            >
              {/* Inputs A, B, Cin */}
              {[
                { label: `A=${bitA}`, y: 52, val: bitA },
                { label: `B=${bitB}`, y: 112, val: bitB },
                { label: `Cin=${bitCin}`, y: 204, val: bitCin },
              ].map((inp) => (
                <g key={inp.label}>
                  <rect
                    x="18"
                    y={inp.y - 14}
                    width="64"
                    height="28"
                    rx="5"
                    className={
                      inp.val === 1
                        ? 'fill-sky-600 stroke-sky-700'
                        : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                    }
                    strokeWidth="1.5"
                  />
                  <text
                    x="50"
                    y={inp.y + 4}
                    textAnchor="middle"
                    className={`font-mono text-[11px] font-bold ${
                      inp.val === 1 ? 'fill-white' : 'fill-[var(--text-primary)]'
                    }`}
                  >
                    {inp.label}
                  </text>
                </g>
              ))}

              {/* Wires to Stage 1 (HA1: XOR1 + AND1) */}
              <path
                d="M82,52 L145,52 M112,52 L112,162 L145,162"
                fill="none"
                stroke={bitA === 1 ? '#0284c7' : '#94a3b8'}
                strokeWidth="2"
              />
              <path
                d="M82,112 L126,112 L126,74 L145,74 M126,112 L126,184 L145,184"
                fill="none"
                stroke={bitB === 1 ? '#0284c7' : '#94a3b8'}
                strokeWidth="2"
              />

              {/* Stage 1 Gate 1: HA1 XOR (ON CRITICAL PATH) */}
              <rect
                x="145"
                y="34"
                width="112"
                height="56"
                rx="8"
                className={
                  clampedStep >= 1
                    ? 'fill-amber-500/15 stroke-amber-500'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth={clampedStep >= 1 ? '2.6' : '1.6'}
              />
              <text
                x="201"
                y="56"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-[10.5px] font-bold"
              >
                1. HA1 XOR
              </text>
              <text
                x="201"
                y="72"
                textAnchor="middle"
                className="fill-amber-700 dark:fill-amber-300 font-mono text-[9.5px] font-semibold"
              >
                Sum1={faResult.ha1Sum} · {gateDelayPs}ps
              </text>

              {/* Stage 1 Gate 2: HA1 AND */}
              <rect
                x="145"
                y="146"
                width="112"
                height="52"
                rx="8"
                className={
                  clampedStep >= 1
                    ? 'fill-sky-500/10 stroke-sky-500'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="1.8"
              />
              <text
                x="201"
                y="168"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-[10.5px] font-bold"
              >
                HA1 AND
              </text>
              <text
                x="201"
                y="184"
                textAnchor="middle"
                className="fill-[var(--text-muted)] font-mono text-[9.5px]"
              >
                C1={faResult.ha1Carry} · {gateDelayPs}ps
              </text>

              {/* Critical path wire: HA1 XOR -> HA2 XOR & HA2 AND */}
              <path
                d="M257,62 L322,62 M288,62 L288,128 L322,128"
                fill="none"
                stroke={clampedStep >= 1 ? '#f59e0b' : '#94a3b8'}
                strokeWidth={clampedStep >= 1 ? '2.8' : '1.8'}
              />

              {/* Cin routing to HA2 XOR & HA2 AND */}
              <path
                d="M82,204 L298,204 L298,148 L322,148 M298,148 L298,84 L322,84"
                fill="none"
                stroke={bitCin === 1 ? '#0284c7' : '#94a3b8'}
                strokeWidth="2"
              />

              {/* Stage 2 Gate: HA2 XOR -> Final SUM */}
              <rect
                x="322"
                y="34"
                width="114"
                height="56"
                rx="8"
                className={
                  clampedStep >= 2
                    ? 'fill-emerald-500/12 stroke-emerald-600 dark:stroke-emerald-400'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="2"
              />
              <text
                x="379"
                y="56"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-[10.5px] font-bold"
              >
                2. HA2 XOR
              </text>
              <text
                x="379"
                y="72"
                textAnchor="middle"
                className="fill-emerald-700 dark:fill-emerald-300 font-mono text-[9.5px]"
              >
                Sum={faResult.sum} · {2 * gateDelayPs}ps
              </text>

              {/* Stage 2 Gate: HA2 AND (ON CRITICAL PATH) */}
              <rect
                x="322"
                y="112"
                width="114"
                height="54"
                rx="8"
                className={
                  clampedStep >= 2
                    ? 'fill-amber-500/15 stroke-amber-500'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth={clampedStep >= 2 ? '2.6' : '1.6'}
              />
              <text
                x="379"
                y="135"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-[10.5px] font-bold"
              >
                2. HA2 AND
              </text>
              <text
                x="379"
                y="151"
                textAnchor="middle"
                className="fill-amber-700 dark:fill-amber-300 font-mono text-[9.5px] font-semibold"
              >
                C2={faResult.ha2Carry} · {2 * gateDelayPs}ps
              </text>

              {/* Wires into Stage 3 OR Gate */}
              <path
                d="M436,139 L472,139 L472,164 L496,164"
                fill="none"
                stroke={clampedStep >= 2 ? '#f59e0b' : '#94a3b8'}
                strokeWidth={clampedStep >= 2 ? '2.8' : '1.8'}
              />
              <path
                d="M257,172 L276,172 L276,226 L472,226 L472,184 L496,184"
                fill="none"
                stroke={faResult.ha1Carry === 1 ? '#0284c7' : '#94a3b8'}
                strokeWidth="2"
              />

              {/* Stage 3 Gate: OR Gate (ON CRITICAL PATH) */}
              <rect
                x="496"
                y="146"
                width="104"
                height="54"
                rx="8"
                className={
                  clampedStep >= 3
                    ? 'fill-amber-500/15 stroke-amber-500'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth={clampedStep >= 3 ? '2.6' : '1.6'}
              />
              <text
                x="548"
                y="169"
                textAnchor="middle"
                className="fill-[var(--text-primary)] font-mono text-[10.5px] font-bold"
              >
                3. OR GATE
              </text>
              <text
                x="548"
                y="185"
                textAnchor="middle"
                className="fill-amber-700 dark:fill-amber-300 font-mono text-[9.5px] font-semibold"
              >
                Cout={faResult.cOut} · {3 * gateDelayPs}ps
              </text>

              {/* Final SUM and Cout output boxes */}
              <line
                x1="436"
                y1="62"
                x2="618"
                y2="62"
                stroke={clampedStep >= 2 && faResult.sum === 1 ? '#059669' : '#94a3b8'}
                strokeWidth="2.5"
              />
              <rect
                x="618"
                y="43"
                width="86"
                height="38"
                rx="6"
                className={
                  clampedStep >= 2 && faResult.sum === 1
                    ? 'fill-emerald-600 stroke-emerald-700'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="1.8"
              />
              <text
                x="661"
                y="67"
                textAnchor="middle"
                className={`font-mono text-xs font-bold ${
                  clampedStep >= 2 && faResult.sum === 1
                    ? 'fill-white'
                    : 'fill-[var(--text-primary)]'
                }`}
              >
                SUM = {clampedStep >= 2 ? faResult.sum : '?'}
              </text>

              <line
                x1="600"
                y1="173"
                x2="618"
                y2="173"
                stroke={clampedStep >= 3 && faResult.cOut === 1 ? '#d97706' : '#94a3b8'}
                strokeWidth="2.5"
              />
              <rect
                x="618"
                y="154"
                width="86"
                height="38"
                rx="6"
                className={
                  clampedStep >= 3 && faResult.cOut === 1
                    ? 'fill-amber-600 stroke-amber-700'
                    : 'fill-[var(--bg-surface)] stroke-[var(--border-strong)]'
                }
                strokeWidth="1.8"
              />
              <text
                x="661"
                y="178"
                textAnchor="middle"
                className={`font-mono text-xs font-bold ${
                  clampedStep >= 3 && faResult.cOut === 1
                    ? 'fill-white'
                    : 'fill-[var(--text-primary)]'
                }`}
              >
                Cout = {clampedStep >= 3 ? faResult.cOut : '?'}
              </text>

              {/* Critical path legend annotation */}
              <text
                x="24"
                y="252"
                className="fill-amber-700 dark:fill-amber-300 font-mono text-[10px] font-semibold"
              >
                CRITICAL PATH: HA1 XOR ({gateDelayPs}ps) -&gt; HA2 AND ({2 * gateDelayPs}ps) -&gt; OR ({3 * gateDelayPs}ps)
              </text>
            </svg>
          )}
        </div>

        {/* Truth Table Verification Strip */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[var(--text-primary)]">
            Live Truth Table Verification
          </div>
          <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
            {cellMode === 'and_6t' && (
              <table className="w-full text-left font-mono text-xs tabular-nums">
                <thead className="bg-[var(--bg-surface-muted)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-1.5">A</th>
                    <th className="px-3 py-1.5">B</th>
                    <th className="px-3 py-1.5">NAND</th>
                    <th className="px-3 py-1.5">AND Out</th>
                    <th className="px-3 py-1.5">Rail Connection</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {(
                    [
                      [0, 0],
                      [0, 1],
                      [1, 0],
                      [1, 1],
                    ] as [BinaryBit, BinaryBit][]
                  ).map(([ra, rb]) => {
                    const active = ra === bitA && rb === bitB;
                    const res = solveSixTransistorAndCell(ra, rb, gateDelayPs);
                    return (
                      <tr
                        key={`${ra}${rb}`}
                        onClick={() => {
                          setBitA(ra);
                          setBitB(rb);
                        }}
                        className={`cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-500/12 font-bold text-[var(--text-primary)]'
                            : 'hover:bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <td className="px-3 py-1.5">{ra}</td>
                        <td className="px-3 py-1.5">{rb}</td>
                        <td className="px-3 py-1.5">{res.nandOut}</td>
                        <td className="px-3 py-1.5">{res.output}</td>
                        <td className="px-3 py-1.5">{res.outputRail}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {cellMode === 'half_adder' && (
              <table className="w-full text-left font-mono text-xs tabular-nums">
                <thead className="bg-[var(--bg-surface-muted)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-1.5">A</th>
                    <th className="px-3 py-1.5">B</th>
                    <th className="px-3 py-1.5">Sum (A⊕B)</th>
                    <th className="px-3 py-1.5">Carry (A·B)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {(
                    [
                      [0, 0],
                      [0, 1],
                      [1, 0],
                      [1, 1],
                    ] as [BinaryBit, BinaryBit][]
                  ).map(([ra, rb]) => {
                    const active = ra === bitA && rb === bitB;
                    const res = solveHalfAdder(ra, rb, gateDelayPs);
                    return (
                      <tr
                        key={`${ra}${rb}`}
                        onClick={() => {
                          setBitA(ra);
                          setBitB(rb);
                        }}
                        className={`cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-500/12 font-bold text-[var(--text-primary)]'
                            : 'hover:bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <td className="px-3 py-1.5">{ra}</td>
                        <td className="px-3 py-1.5">{rb}</td>
                        <td className="px-3 py-1.5">{res.sum}</td>
                        <td className="px-3 py-1.5">{res.carry}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {cellMode === 'full_adder' && (
              <table className="w-full text-left font-mono text-xs tabular-nums">
                <thead className="bg-[var(--bg-surface-muted)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-1.5">A</th>
                    <th className="px-3 py-1.5">B</th>
                    <th className="px-3 py-1.5">Cin</th>
                    <th className="px-3 py-1.5">Sum</th>
                    <th className="px-3 py-1.5">Cout</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {(
                    [
                      [0, 0, 0],
                      [0, 0, 1],
                      [0, 1, 0],
                      [0, 1, 1],
                      [1, 0, 0],
                      [1, 0, 1],
                      [1, 1, 0],
                      [1, 1, 1],
                    ] as [BinaryBit, BinaryBit, BinaryBit][]
                  ).map(([ra, rb, rc]) => {
                    const active = ra === bitA && rb === bitB && rc === bitCin;
                    const res = solveFullAdder(ra, rb, rc, gateDelayPs);
                    return (
                      <tr
                        key={`${ra}${rb}${rc}`}
                        onClick={() => {
                          setBitA(ra);
                          setBitB(rb);
                          setBitCin(rc);
                        }}
                        className={`cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-500/12 font-bold text-[var(--text-primary)]'
                            : 'hover:bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <td className="px-3 py-1.5">{ra}</td>
                        <td className="px-3 py-1.5">{rb}</td>
                        <td className="px-3 py-1.5">{rc}</td>
                        <td className="px-3 py-1.5">{res.sum}</td>
                        <td className="px-3 py-1.5">{res.cOut}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Right Control & Concept Deck (~35%) */}
      <aside className="xl:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
        <div className="space-y-3 border-b border-[var(--border-subtle)] pb-4">
          <h4 className="text-xs font-bold text-[var(--text-primary)]">
            Live Binary Inputs
          </h4>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setBitA((v) => (v === 1 ? 0 : 1))}
              className={`cursor-pointer rounded-lg border px-3 py-2 font-mono text-xs font-bold transition-colors tabular-nums ${
                bitA === 1
                  ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              A = {bitA}
            </button>
            <button
              type="button"
              onClick={() => setBitB((v) => (v === 1 ? 0 : 1))}
              className={`cursor-pointer rounded-lg border px-3 py-2 font-mono text-xs font-bold transition-colors tabular-nums ${
                bitB === 1
                  ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              B = {bitB}
            </button>
            {cellMode === 'full_adder' && (
              <button
                type="button"
                onClick={() => setBitCin((v) => (v === 1 ? 0 : 1))}
                className={`cursor-pointer rounded-lg border px-3 py-2 font-mono text-xs font-bold transition-colors tabular-nums ${
                  bitCin === 1
                    ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                Cin = {bitCin}
              </button>
            )}
          </div>
        </div>

        {/* Signal Propagation Transport */}
        <div className="space-y-2.5 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--text-primary)]">
              Propagation Wavefront
            </span>
            <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300 tabular-nums">
              Stage {clampedStep} / {maxWaveStep} ({currentElapsedPs} ps)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleStep}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
            >
              <StepForward className="h-3.5 w-3.5" />
              <span>Step Gate</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isPlaying && clampedStep >= maxWaveStep) setWaveStep(0);
                setIsPlaying((p) => !p);
              }}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-sky-500 whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Animate'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetWave}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>0 ps</span>
            </button>
          </div>

          <label className="block space-y-1 pt-1">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
              <span>Standard Cell Gate Delay</span>
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                {gateDelayPs} ps / gate
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={40}
              step={2}
              value={gateDelayPs}
              onChange={(e) => onChangeGateDelayPs(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </label>
        </div>

        {/* Contextual Engineering Callout */}
        <div className="space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
          <div className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
            <Zap className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <span>Physical Silicon Mechanics</span>
          </div>
          {cellMode === 'and_6t' && (
            <p>
              Each AND standard cell packs <strong>6 FinFET transistors</strong>: two parallel PMOS and two series NMOS transistors form an inverting NAND, followed by a 2-transistor inverter. Only when both inputs sit at 1V do Q3 and Q4 pull the internal node to 0V, flipping Q5 ON to connect the output to the 1V rail.
            </p>
          )}
          {cellMode === 'half_adder' && (
            <p>
              A Half Adder pairs an <strong>XOR gate</strong> (Sum = 1 when inputs differ) with an <strong>AND gate</strong> (Carry = 1 when 1 + 1 rolls over to 0, mirroring 5 + 5 in decimal). Total delay is 1 gate ({gateDelayPs} ps).
            </p>
          )}
          {cellMode === 'full_adder' && (
            <p>
              A Full Adder chains two Half Adders plus an OR gate for <span className="font-mono">Cout</span>. Notice why ripple-carry slows large multipliers: each carry-out traverses <strong>3 gate delays ({3 * gateDelayPs} ps)</strong> along the longest path from <span className="font-mono">A/B</span> through <span className="font-mono">HA1 XOR → HA2 AND → OR</span>.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
};
