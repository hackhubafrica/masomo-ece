import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Cpu,
  ExternalLink,
  FileCode2,
  Layers,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { ARCHITECTURE_SCENARIOS } from '../../data/kernelTracerSeed';
import { ArchitectureFlowId, KernelSourceConfig } from '../../types/kernelTracer';
import { buildGitHubBlobUrl } from '../../utils/kernelParsers';
import { KernelCodeViewer } from './KernelCodeViewer';

interface KernelArchitectureLabSubViewProps {
  sourceConfig: KernelSourceConfig;
  onInspectFile: (filePath: string, lineStart?: number, lineEnd?: number, hint?: string) => void;
  viewerState: {
    filePath: string | null;
    content: string | null;
    loading: boolean;
    error: string | null;
    highlightStart?: number;
    highlightEnd?: number;
    titleHint?: string;
  };
}

export const KernelArchitectureLabSubView: React.FC<KernelArchitectureLabSubViewProps> = ({
  sourceConfig,
  onInspectFile,
  viewerState,
}) => {
  const [scenarioId, setScenarioId] = useState<ArchitectureFlowId>('syscall_read');
  const [activeStepIdx, setActiveStepIdx] = useState(0);

  const scenario =
    ARCHITECTURE_SCENARIOS.find((s) => s.id === scenarioId) ?? ARCHITECTURE_SCENARIOS[0];
  const currentStep = scenario.steps[activeStepIdx] ?? scenario.steps[0];

  const handleSelectScenario = (id: ArchitectureFlowId) => {
    setScenarioId(id);
    setActiveStepIdx(0);
    const nextScenario = ARCHITECTURE_SCENARIOS.find((s) => s.id === id);
    const firstStep = nextScenario?.steps[0];
    if (firstStep) {
      onInspectFile(
        firstStep.linuxFilePath,
        firstStep.linuxLine,
        firstStep.linuxLine + 6,
        firstStep.linuxSymbol
      );
    }
  };

  const handleSelectStep = (idx: number) => {
    const clamped = Math.max(0, Math.min(scenario.steps.length - 1, idx));
    setActiveStepIdx(clamped);
    const step = scenario.steps[clamped];
    if (step) {
      onInspectFile(
        step.linuxFilePath,
        step.linuxLine,
        step.linuxLine + 6,
        step.linuxSymbol
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Scenario Selector */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Monolithic Linux vs. Microkernel Execution Comparison
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Step through an OS operation to compare Linux Ring 0 / EL1 direct calls (linked to real kernel lines) against isolated user-space microkernel servers.
            </p>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
            Step {activeStepIdx + 1} / {scenario.steps.length}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ARCHITECTURE_SCENARIOS.map((item) => {
            const active = item.id === scenario.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectScenario(item.id)}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-sky-500 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.title}
              </button>
            );
          })}
        </div>

        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          {scenario.summary}
        </p>

        {/* Quantitative & Fault Isolation Strip */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                <Cpu className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                <span>Monolithic Kernel (Linux)</span>
              </span>
              <span className="font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
                {scenario.linuxPrivilegeCrossings} privilege crossings
              </span>
            </div>
            <div className="flex items-start gap-1.5 text-xs text-[var(--text-secondary)]">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{scenario.linuxFaultImpact}</span>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                <Layers className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Microkernel (seL4 / QNX / Minix 3)</span>
              </span>
              <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {scenario.microkernelIpcHops} IPC / capability hops
              </span>
            </div>
            <div className="flex items-start gap-1.5 text-xs text-[var(--text-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>{scenario.microkernelFaultImpact}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Stepper Controls & Side-by-Side Execution Timeline */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-[var(--text-primary)]">
            Execution Trace Steps — Click any step to inspect its Linux source file
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={activeStepIdx === 0}
              onClick={() => handleSelectStep(activeStepIdx - 1)}
              className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={activeStepIdx >= scenario.steps.length - 1}
              onClick={() => handleSelectStep(activeStepIdx + 1)}
              className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {scenario.steps.map((step, idx) => {
            const isActive = idx === activeStepIdx;
            const ghUrl = buildGitHubBlobUrl(
              sourceConfig.owner,
              sourceConfig.repo,
              sourceConfig.ref,
              step.linuxFilePath,
              step.linuxLine
            );

            return (
              <div
                key={step.stepNumber}
                onClick={() => handleSelectStep(idx)}
                className={`cursor-pointer rounded-lg border p-3.5 transition-colors ${
                  isActive
                    ? 'border-sky-500 bg-sky-500/8 dark:bg-sky-500/12'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="text-xs font-bold text-[var(--text-primary)] tabular-nums">
                    0{step.stepNumber}. {step.title}
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="font-mono text-sky-700 dark:text-sky-300">
                      {step.linuxFilePath}:{step.linuxLine} ({step.linuxSymbol})
                    </span>
                    <a
                      href={ghUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>GitHub</span>
                    </a>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-1">
                    <div className="font-semibold text-sky-700 dark:text-sky-300">
                      Linux: {step.linuxLayer}
                    </div>
                    <p className="text-[var(--text-secondary)] leading-relaxed">
                      {step.linuxMechanism}
                    </p>
                  </div>

                  <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-1">
                    <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                      Microkernel: {step.microkernelLayer}
                    </div>
                    <p className="text-[var(--text-secondary)] leading-relaxed">
                      {step.microkernelMechanism}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {currentStep && (
          <div className="flex items-center justify-between gap-2 pt-1 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <FileCode2 className="h-3.5 w-3.5" />
              <span>
                Active step source: <strong className="font-mono text-[var(--text-primary)]">{currentStep.linuxFilePath}</strong>
              </span>
            </span>
            <button
              type="button"
              onClick={() =>
                onInspectFile(
                  currentStep.linuxFilePath,
                  currentStep.linuxLine,
                  currentStep.linuxLine + 6,
                  currentStep.linuxSymbol
                )
              }
              className="cursor-pointer font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
            >
              Load Step Source Below
            </button>
          </div>
        )}
      </div>

      {/* Inline Code Viewer for the Active Step */}
      <KernelCodeViewer
        filePath={viewerState.filePath}
        content={viewerState.content}
        loading={viewerState.loading}
        error={viewerState.error}
        highlightStart={viewerState.highlightStart}
        highlightEnd={viewerState.highlightEnd}
        sourceConfig={sourceConfig}
        titleHint={viewerState.titleHint}
      />
    </div>
  );
};
