import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Network,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  KernelIndex,
  KernelSourceConfig,
  KernelUnitTestCase,
  KernelUnitTestResult,
} from '../../types/kernelTracer';
import {
  DEFAULT_KERNEL_UNIT_TESTS,
  MOCK_KERNEL_CONFIG_PROFILES,
  runKernelUnitTestCase,
} from '../../utils/kernelTestRunner';
import { KernelCodeViewer } from './KernelCodeViewer';

interface KernelTestRunnerSubViewProps {
  index: KernelIndex;
  sourceConfig: KernelSourceConfig;
  activeDotConfigText: string;
  onInspectFile: (filePath: string, lineStart?: number, lineEnd?: number, hint?: string) => void;
  onOpenInCallGraph: (opts: { subsystem?: string; symbol?: string }) => void;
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

type TestStatusFilter = 'all' | 'pass' | 'fail';

export const KernelTestRunnerSubView: React.FC<KernelTestRunnerSubViewProps> = ({
  index,
  sourceConfig,
  activeDotConfigText,
  onInspectFile,
  onOpenInCallGraph,
  viewerState,
}) => {
  const [selectedProfileId, setSelectedProfileId] = useState<string>('smp_server');
  const [customMockConfigs, setCustomMockConfigs] = useState<Record<string, string>>({});
  const [showMockEditor, setShowMockEditor] = useState(false);

  const [tests, setTests] = useState<KernelUnitTestCase[]>(DEFAULT_KERNEL_UNIT_TESTS);
  const [selectedTestId, setSelectedTestId] = useState<string>(
    DEFAULT_KERNEL_UNIT_TESTS[0].id
  );
  const [statusFilter, setStatusFilter] = useState<TestStatusFilter>('all');
  const [runSeq, setRunSeq] = useState(1);

  // Custom test builder state
  const [showBuilder, setShowBuilder] = useState(false);
  const [newName, setNewName] = useState('test_custom_syscall_trace');
  const [newKind, setNewKind] = useState<'syscall' | 'export' | 'kconfig'>('syscall');
  const [newTarget, setNewTarget] = useState('sys_read');
  const [newCallees, setNewCallees] = useState('ksys_read');
  const [newConfigs, setNewConfigs] = useState('PROC_FS');

  const activeProfile = useMemo(
    () =>
      MOCK_KERNEL_CONFIG_PROFILES.find((p) => p.id === selectedProfileId) ??
      MOCK_KERNEL_CONFIG_PROFILES[0],
    [selectedProfileId]
  );

  const effectiveDotConfigText = useMemo(() => {
    if (customMockConfigs[selectedProfileId] !== undefined) {
      return customMockConfigs[selectedProfileId];
    }
    if (selectedProfileId === 'active_workspace') {
      return activeDotConfigText;
    }
    return activeProfile.dotConfigText;
  }, [selectedProfileId, customMockConfigs, activeDotConfigText, activeProfile]);

  // Execute unit test suite against parsed KernelIndex + active mock .config
  const resultsById = useMemo(() => {
    const map: Record<string, KernelUnitTestResult> = {};
    void runSeq;
    for (const tc of tests) {
      map[tc.id] = runKernelUnitTestCase(tc, index, effectiveDotConfigText);
    }
    return map;
  }, [tests, index, effectiveDotConfigText, runSeq]);

  const summary = useMemo(() => {
    let pass = 0;
    let fail = 0;
    for (const tc of tests) {
      if (resultsById[tc.id]?.status === 'pass') pass += 1;
      else fail += 1;
    }
    return { total: tests.length, pass, fail };
  }, [tests, resultsById]);

  const filteredTests = useMemo(() => {
    return tests.filter((tc) => {
      if (statusFilter === 'all') return true;
      return resultsById[tc.id]?.status === statusFilter;
    });
  }, [tests, statusFilter, resultsById]);

  const activeTest = useMemo(
    () => tests.find((t) => t.id === selectedTestId) ?? tests[0] ?? null,
    [tests, selectedTestId]
  );
  const activeResult = activeTest ? resultsById[activeTest.id] : undefined;

  useEffect(() => {
    if (activeResult?.matchedFilePath) {
      onInspectFile(
        activeResult.matchedFilePath,
        activeResult.matchedLineStart,
        activeResult.matchedLineEnd,
        activeTest?.targetSymbol
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTest?.id, activeResult?.matchedFilePath]);

  const parsedTargetSuggestions = useMemo(() => {
    if (newKind === 'kconfig') {
      return index.kconfigs.slice(0, 24).map((k) => k.symbol);
    }
    return index.cSymbols
      .filter((s) => (newKind === 'syscall' ? s.kind === 'syscall' : s.kind === 'export'))
      .slice(0, 24)
      .map((s) => s.name);
  }, [index, newKind]);

  const handleAddCustomTest = (e: React.FormEvent) => {
    e.preventDefault();
    const targetClean = newTarget.trim();
    if (!targetClean) return;

    const id = `custom-${Date.now()}`;
    const customCase: KernelUnitTestCase = {
      id,
      name: newName.trim() || `test_${targetClean.toLowerCase()}`,
      subsystem: 'custom',
      targetSymbol: targetClean,
      symbolKind: newKind,
      expectedCallees: newCallees
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean),
      requiredConfigs: newConfigs
        .split(',')
        .map((c) => c.trim().replace(/^CONFIG_/, ''))
        .filter(Boolean),
      description: `Custom trace verifier asserting ${newKind} "${targetClean}" against mock .config.`,
      isCustom: true,
    };

    setTests((prev) => [customCase, ...prev]);
    setSelectedTestId(id);
    setShowBuilder(false);
    setRunSeq((n) => n + 1);
  };

  return (
    <div className="space-y-4">
      {/* Runner Controls & Mock Profile Bar */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Kernel Module Unit Test Runner & Syscall Trace Verifier
            </h3>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {summary.pass} passed · {summary.fail} failed · {summary.total} test cases · Mock
              profile: <span className="font-semibold text-[var(--text-secondary)]">{activeProfile.name}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRunSeq((n) => n + 1)}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Run All Tests</span>
            </button>

            <button
              type="button"
              onClick={() => setShowBuilder((v) => !v)}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showBuilder ? 'Close Test Builder' : 'New Trace Test'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowMockEditor((v) => !v)}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{showMockEditor ? 'Hide Mock .config' : 'Edit Mock .config'}</span>
            </button>
          </div>
        </div>

        {/* Mock Profile Selector + Pass/Fail Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
            <label
              htmlFor="mock-kernel-profile-select"
              className="text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap"
            >
              Mock Kernel Config:
            </label>
            <select
              id="mock-kernel-profile-select"
              value={selectedProfileId}
              onChange={(e) => setSelectedProfileId(e.target.value)}
              className="flex-1 min-w-[220px] max-w-[420px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            >
              {MOCK_KERNEL_CONFIG_PROFILES.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.name}
                </option>
              ))}
            </select>
            {customMockConfigs[selectedProfileId] !== undefined && (
              <button
                type="button"
                onClick={() =>
                  setCustomMockConfigs((prev) => {
                    const next = { ...prev };
                    delete next[selectedProfileId];
                    return next;
                  })
                }
                className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Mock</span>
              </button>
            )}
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1">
            {(
              [
                { id: 'all', label: `All (${summary.total})` },
                { id: 'pass', label: `Passed (${summary.pass})` },
                { id: 'fail', label: `Failed (${summary.fail})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  statusFilter === opt.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : opt.id === 'fail' && summary.fail > 0
                    ? 'text-rose-700 dark:text-rose-300 hover:text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[11px] text-[var(--text-muted)]">{activeProfile.description}</p>

        {/* Optional Mock .config Inline Editor */}
        {showMockEditor && (
          <div className="space-y-1.5 pt-1">
            <label
              htmlFor="mock-dotconfig-editor"
              className="block text-[11px] font-semibold text-[var(--text-muted)]"
            >
              Mock .config Under Test (live assertions re-evaluate as you toggle CONFIG_* lines)
            </label>
            <textarea
              id="mock-dotconfig-editor"
              rows={7}
              value={effectiveDotConfigText}
              onChange={(e) =>
                setCustomMockConfigs((prev) => ({
                  ...prev,
                  [selectedProfileId]: e.target.value,
                }))
              }
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] p-3 font-mono text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40 resize-y"
            />
          </div>
        )}

        {/* Optional Custom Syscall / Module Trace Test Builder */}
        {showBuilder && (
          <form
            onSubmit={handleAddCustomTest}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5 space-y-3"
          >
            <div className="text-xs font-bold text-[var(--text-primary)]">
              Create Syscall / Export Trace Verification Test
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Test Name
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                  placeholder="test_my_syscall"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Target Kind
                </label>
                <select
                  value={newKind}
                  onChange={(e) =>
                    setNewKind(e.target.value as 'syscall' | 'export' | 'kconfig')
                  }
                  className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="syscall">Syscall (SYSCALL_DEFINE*)</option>
                  <option value="export">Exported Symbol (EXPORT_SYMBOL)</option>
                  <option value="kconfig">Kconfig Feature</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Target Symbol
                </label>
                <input
                  type="text"
                  list="kernel-test-target-suggestions"
                  value={newTarget}
                  onChange={(e) => setNewTarget(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                  placeholder="e.g. sys_read, kmalloc"
                />
                <datalist id="kernel-test-target-suggestions">
                  {parsedTargetSuggestions.map((sym) => (
                    <option key={sym} value={sym} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Expected Callees (comma-sep)
                </label>
                <input
                  type="text"
                  value={newCallees}
                  onChange={(e) => setNewCallees(e.target.value)}
                  disabled={newKind === 'kconfig'}
                  className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] disabled:opacity-50"
                  placeholder="ksys_read, vfs_read"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-2.5">
              <div className="flex-1 min-w-[220px]">
                <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
                  Required Mock CONFIG_* Flags (comma-sep)
                </label>
                <input
                  type="text"
                  value={newConfigs}
                  onChange={(e) => setNewConfigs(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                  placeholder="e.g. SYSVIPC, NET, MMU"
                />
              </div>

              <button
                type="submit"
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
              >
                <FlaskConical className="h-3.5 w-3.5" />
                <span>Add & Run Test</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Main Split: Test Cases List + Assertion Trace & Source Viewer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Test Suite List */}
        <div className="xl:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          {filteredTests.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--text-muted)]">
              No unit tests match the active status filter.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] max-h-[600px] overflow-y-auto">
              {filteredTests.map((tc) => {
                const res = resultsById[tc.id];
                const isSelected = activeTest?.id === tc.id;
                const passed = res?.status === 'pass';

                return (
                  <div
                    key={tc.id}
                    className={`p-3.5 transition-colors ${
                      isSelected
                        ? 'bg-sky-500/10 dark:bg-sky-500/15'
                        : 'hover:bg-[var(--bg-surface-subtle)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTestId(tc.id)}
                        className="cursor-pointer text-left min-w-0 flex-1 space-y-1"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-bold ${
                              passed
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {passed ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span>{passed ? 'PASS' : 'FAIL'}</span>
                          </span>
                          <span className="font-mono text-xs font-bold text-[var(--text-primary)] truncate">
                            {tc.name}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {res?.summary}
                        </p>
                        <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                          {tc.subsystem} · target {tc.targetSymbol} · {res?.durationMs ?? 0} ms
                        </div>
                      </button>

                      {tc.isCustom && (
                        <button
                          type="button"
                          title="Delete custom test"
                          onClick={() => {
                            setTests((prev) => prev.filter((item) => item.id !== tc.id));
                          }}
                          className="cursor-pointer p-1 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Assertion Verifier Trace + Source Viewer */}
        <div className="xl:col-span-7 space-y-4">
          {activeTest && activeResult && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold ${
                        activeResult.status === 'pass'
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {activeResult.status === 'pass' ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0" />
                      )}
                      <span>{activeResult.status === 'pass' ? 'VERIFIED' : 'FAILED'}</span>
                    </span>
                    <h4 className="font-mono text-sm font-bold text-[var(--text-primary)]">
                      {activeTest.name}
                    </h4>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {activeTest.description}
                  </p>
                </div>

                {(activeTest.symbolKind === 'syscall' ||
                  activeTest.symbolKind === 'export') && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenInCallGraph({
                        symbol: activeTest.targetSymbol,
                        subsystem:
                          activeTest.subsystem !== 'custom'
                            ? activeTest.subsystem
                            : undefined,
                      })
                    }
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-sky-500 whitespace-nowrap shrink-0"
                  >
                    <Network className="h-3.5 w-3.5" />
                    <span>View Call Graph</span>
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {activeResult.steps.map((step, idx) => (
                  <div
                    key={`${step.label}-${idx}`}
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      step.passed
                        ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-500/[0.04]'
                        : 'border-rose-200 dark:border-rose-900/60 bg-rose-500/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      {step.passed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                      )}
                      <span className="text-[var(--text-primary)]">{step.label}</span>
                    </div>
                    <p className="mt-0.5 pl-5 text-[11px] text-[var(--text-secondary)] leading-relaxed">
                      {step.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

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
      </div>
    </div>
  );
};
