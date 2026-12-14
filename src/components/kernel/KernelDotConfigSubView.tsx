import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileUp,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  PROBLEMATIC_SAMPLE_DOT_CONFIG,
  SAMPLE_DOT_CONFIG,
} from '../../data/kernelTracerSeed';
import {
  DotConfigEntry,
  DotConfigIssueKind,
  DotConfigValidationIssue,
  KernelIndex,
  KernelSourceConfig,
} from '../../types/kernelTracer';
import {
  fetchGitHubRawOrApiFile,
  UPSTREAM_DEFCONFIG_PRESETS,
} from '../../utils/kernelIngestion';
import {
  applyDotConfigAutoFix,
  parseDotConfig,
  validateDotConfig,
} from '../../utils/kernelParsers';

interface KernelDotConfigSubViewProps {
  dotConfigText: string;
  onChangeDotConfigText: (nextText: string) => void;
  index: KernelIndex;
  sourceConfig: KernelSourceConfig;
  patToken: string;
  onTraceSymbol: (shortSymbol: string) => void;
}

type DotConfigStateFilter = 'all' | 'y' | 'm' | 'n' | 'value' | 'issues';
type IssuePanelFilter = 'all' | 'error' | 'warning';

function formatIssueKindLabel(kind: DotConfigIssueKind): string {
  switch (kind) {
    case 'deprecated':
      return 'Deprecated';
    case 'missing_dependency':
      return 'Missing Dep';
    case 'unsatisfied_select':
      return 'Select Conflict';
    case 'choice_conflict':
      return 'Choice Conflict';
    case 'duplicate_entry':
      return 'Duplicate';
  }
}

export const KernelDotConfigSubView: React.FC<KernelDotConfigSubViewProps> = ({
  dotConfigText,
  onChangeDotConfigText,
  index,
  sourceConfig,
  patToken,
  onTraceSymbol,
}) => {
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState<DotConfigStateFilter>('all');
  const [issuePanelFilter, setIssuePanelFilter] = useState<IssuePanelFilter>('all');
  const [validatorExpanded, setValidatorExpanded] = useState(true);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [loadingPreset, setLoadingPreset] = useState<string | null>(null);
  const [presetError, setPresetError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const entries = useMemo<DotConfigEntry[]>(
    () => parseDotConfig(dotConfigText),
    [dotConfigText]
  );

  const validation = useMemo(
    () => validateDotConfig(entries, index.kconfigs),
    [entries, index.kconfigs]
  );

  const kconfigSet = useMemo(
    () => new Set(index.kconfigs.map((k) => k.symbol)),
    [index.kconfigs]
  );

  const counts = useMemo(() => {
    let y = 0;
    let m = 0;
    let n = 0;
    let val = 0;
    for (const e of entries) {
      if (e.state === 'y') y += 1;
      else if (e.state === 'm') m += 1;
      else if (e.state === 'n') n += 1;
      else val += 1;
    }
    return { total: entries.length, y, m, n, val };
  }, [entries]);

  const filteredIssues = useMemo(() => {
    if (issuePanelFilter === 'all') return validation.issues;
    return validation.issues.filter((iss) => iss.severity === issuePanelFilter);
  }, [validation.issues, issuePanelFilter]);

  const fixableIssuesCount = useMemo(
    () => validation.issues.filter((iss) => Boolean(iss.fix)).length,
    [validation.issues]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (stateFilter === 'issues') {
        const hasLineIssue = (validation.issueByLine[e.line]?.length ?? 0) > 0;
        const hasSymIssue = (validation.issueBySymbol[e.shortName]?.length ?? 0) > 0;
        if (!hasLineIssue && !hasSymIssue) return false;
      } else if (stateFilter !== 'all' && e.state !== stateFilter) {
        return false;
      }

      if (!q) return true;
      const symIssues = validation.issueBySymbol[e.shortName] ?? [];
      return (
        e.symbol.toLowerCase().includes(q) ||
        e.subsystemGuess.toLowerCase().includes(q) ||
        e.rawValue.toLowerCase().includes(q) ||
        symIssues.some(
          (iss) =>
            iss.title.toLowerCase().includes(q) ||
            iss.detail.toLowerCase().includes(q)
        )
      );
    });
  }, [entries, search, stateFilter, validation]);

  const handleLoadUpstreamDefconfig = async (path: string, label: string) => {
    setLoadingPreset(label);
    setPresetError(null);
    try {
      const content = await fetchGitHubRawOrApiFile(
        sourceConfig.owner,
        sourceConfig.repo,
        sourceConfig.ref,
        path,
        patToken
      );
      onChangeDotConfigText(content);
    } catch (err) {
      setPresetError(err instanceof Error ? err.message : 'Unable to fetch upstream defconfig.');
    } finally {
      setLoadingPreset(null);
    }
  };

  const handleFixIssue = (issue: DotConfigValidationIssue) => {
    const nextText = applyDotConfigAutoFix(dotConfigText, issue);
    if (nextText !== dotConfigText) {
      onChangeDotConfigText(nextText);
    }
  };

  const handleFixAll = () => {
    let working = dotConfigText;
    for (let pass = 0; pass < 30; pass += 1) {
      const report = validateDotConfig(parseDotConfig(working), index.kconfigs);
      const nextFixable = report.issues.find((iss) => Boolean(iss.fix));
      if (!nextFixable) break;
      const updated = applyDotConfigAutoFix(working, nextFixable);
      if (updated === working) break;
      working = updated;
    }
    if (working !== dotConfigText) {
      onChangeDotConfigText(working);
    }
  };

  const isProblemDemoLoaded = dotConfigText.trim() === PROBLEMATIC_SAMPLE_DOT_CONFIG.trim();

  return (
    <div className="space-y-4">
      {/* Top Controls */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Linux Kernel .config Build Inspector & Validator
            </h3>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {counts.total} symbols · {counts.y} built-in (=y) · {counts.m} modules (=m) ·{' '}
              {counts.n} disabled · {validation.issues.length} validation{' '}
              {validation.issues.length === 1 ? 'issue' : 'issues'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] whitespace-nowrap shrink-0"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>Upload .config</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".config,.conf,.txt,*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                file.text().then((txt) => {
                  onChangeDotConfigText(txt);
                });
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{showPasteBox ? 'Hide Raw .config' : 'Edit / Paste .config'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPresetError(null);
                if (isProblemDemoLoaded) {
                  onChangeDotConfigText(SAMPLE_DOT_CONFIG);
                  setStateFilter('all');
                } else {
                  onChangeDotConfigText(PROBLEMATIC_SAMPLE_DOT_CONFIG);
                  setValidatorExpanded(true);
                }
              }}
              className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isProblemDemoLoaded
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  : 'border-amber-400/70 dark:border-amber-700/70 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15'
              }`}
            >
              {isProblemDemoLoaded ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Clean Sample</span>
                </>
              ) : (
                <>
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Load Conflict Demo</span>
                </>
              )}
            </button>

            {UPSTREAM_DEFCONFIG_PRESETS.map((preset) => (
              <button
                key={preset.path}
                type="button"
                disabled={loadingPreset !== null}
                onClick={() => handleLoadUpstreamDefconfig(preset.path, preset.label)}
                className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 font-mono text-[11px] font-medium text-[var(--text-secondary)] hover:border-sky-500 hover:text-[var(--text-primary)] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {loadingPreset === preset.label ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Download className="h-3 w-3" />
                )}
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>

        {presetError && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{presetError}</span>
          </div>
        )}

        {showPasteBox && (
          <div className="space-y-1.5">
            <label
              htmlFor="dotconfig-raw-textarea"
              className="block text-[11px] font-semibold text-[var(--text-muted)]"
            >
              Raw .config Content (parsed and validated live as you edit)
            </label>
            <textarea
              id="dotconfig-raw-textarea"
              rows={8}
              value={dotConfigText}
              onChange={(e) => onChangeDotConfigText(e.target.value)}
              placeholder="Paste CONFIG_SMP=y, # CONFIG_ZSWAP is not set, etc."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] p-3 font-mono text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40 resize-y"
            />
          </div>
        )}

        {/* Search & Segmented State Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter CONFIG_ options, subsystem, or validation reason..."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1">
            {(
              [
                { id: 'all', label: `All (${counts.total})` },
                { id: 'y', label: `Built-in =y (${counts.y})` },
                { id: 'm', label: `Module =m (${counts.m})` },
                { id: 'n', label: `Disabled (${counts.n})` },
                { id: 'issues', label: `Issues (${validation.affectedSymbolCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStateFilter(opt.id)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  stateFilter === opt.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : opt.id === 'issues' && validation.issues.length > 0
                    ? 'text-rose-700 dark:text-rose-300 hover:text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive .config Validator Report */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        {validation.issues.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Kconfig Validation Passed</span>
            </div>
            <p className="text-[var(--text-muted)] tabular-nums">
              0 dependency conflicts · 0 deprecated symbols across {counts.total} entries
            </p>
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                  <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Validation Diagnostics</span>
                </span>
                {validation.errorCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300 tabular-nums">
                    <XCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {validation.errorCount} conflict
                      {validation.errorCount === 1 ? '' : 's'} / missing dep
                    </span>
                  </span>
                )}
                {validation.warningCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {validation.warningCount} deprecated / warning
                      {validation.warningCount === 1 ? '' : 's'}
                    </span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-0.5 text-[11px]">
                  {(
                    [
                      { id: 'all', label: `All (${validation.issues.length})` },
                      { id: 'error', label: `Conflicts (${validation.errorCount})` },
                      { id: 'warning', label: `Deprecated (${validation.warningCount})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setIssuePanelFilter(tab.id)}
                      className={`cursor-pointer rounded-md px-2 py-0.5 font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                        issuePanelFilter === tab.id
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {fixableIssuesCount > 0 && (
                  <button
                    type="button"
                    onClick={handleFixAll}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
                  >
                    <Wrench className="h-3 w-3" />
                    <span>Fix All ({fixableIssuesCount})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setValidatorExpanded((v) => !v)}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
                >
                  {validatorExpanded ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      <span>Hide</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      <span>Inspect</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {validatorExpanded && (
              <div className="max-h-[250px] overflow-y-auto divide-y divide-[var(--border-subtle)]">
                {filteredIssues.length === 0 ? (
                  <div className="px-4 py-4 text-xs text-[var(--text-muted)]">
                    No issues in this category.
                  </div>
                ) : (
                  filteredIssues.map((issue) => (
                    <div
                      key={issue.id}
                      className="flex flex-wrap items-start justify-between gap-3 px-4 py-2.5 text-xs hover:bg-[var(--bg-surface-subtle)] transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              issue.severity === 'error'
                                ? 'text-rose-700 dark:text-rose-300'
                                : 'text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {issue.severity === 'error' ? (
                              <XCircle className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span>{formatIssueKindLabel(issue.kind)}</span>
                          </span>
                          <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                            L{issue.line}
                          </span>
                          <span className="font-mono font-bold text-[var(--text-primary)]">
                            {issue.symbol}
                          </span>
                          <span className="font-medium text-[var(--text-secondary)]">
                            — {issue.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                          {issue.detail}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {issue.fix && (
                          <button
                            type="button"
                            onClick={() => handleFixIssue(issue)}
                            className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-sky-500 hover:text-sky-700 dark:hover:text-sky-300 whitespace-nowrap shrink-0"
                          >
                            <Wrench className="h-3 w-3" />
                            <span>{issue.fix.label}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onTraceSymbol(issue.shortName)}
                          className="cursor-pointer text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
                        >
                          Trace to C
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Results Table */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            No <span className="font-mono">.config</span> entries match your current filter.
          </div>
        ) : (
          <div className="max-h-[540px] overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[11px] text-[var(--text-muted)]">
                <tr>
                  <th className="px-3.5 py-2.5 text-right font-semibold w-14">Line</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold">Config Symbol</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold">Build Mode</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold">Validation</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold">Subsystem</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold">Tree Match</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.slice(0, 350).map((entry) => {
                  const inTree = kconfigSet.has(entry.shortName);
                  const lineIssues = validation.issueByLine[entry.line] ?? [];
                  const rowIssues =
                    lineIssues.length > 0
                      ? lineIssues
                      : validation.issueBySymbol[entry.shortName] ?? [];
                  const hasError = rowIssues.some((iss) => iss.severity === 'error');
                  const hasWarning = !hasError && rowIssues.length > 0;
                  const primaryIssue = rowIssues[0];

                  return (
                    <tr
                      key={`${entry.line}:${entry.symbol}`}
                      className={`transition-colors ${
                        hasError
                          ? 'bg-rose-500/[0.05] hover:bg-rose-500/[0.09]'
                          : hasWarning
                          ? 'bg-amber-500/[0.05] hover:bg-amber-500/[0.09]'
                          : 'hover:bg-[var(--bg-surface-subtle)]'
                      }`}
                    >
                      <td className="px-3.5 py-2.5 text-right font-mono text-[11px] text-[var(--text-muted)] tabular-nums align-top">
                        {entry.line}
                      </td>
                      <td className="px-3.5 py-2.5 align-top">
                        <div className="font-mono font-semibold text-[var(--text-primary)]">
                          {entry.symbol}
                        </div>
                        {primaryIssue && (
                          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                            {primaryIssue.title}
                            {rowIssues.length > 1 ? ` (+${rowIssues.length - 1} more)` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 align-top">
                        {entry.state === 'y' && (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Built-in (=y)</span>
                          </span>
                        )}
                        {entry.state === 'm' && (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
                            <Layers className="h-3.5 w-3.5 shrink-0" />
                            <span>Module (=m)</span>
                          </span>
                        )}
                        {entry.state === 'n' && (
                          <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                            <XCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>Disabled</span>
                          </span>
                        )}
                        {entry.state === 'value' && (
                          <span className="font-mono text-sky-700 dark:text-sky-300">
                            ={entry.rawValue}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 align-top">
                        {hasError ? (
                          <span
                            title={primaryIssue?.detail}
                            className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-300 whitespace-nowrap"
                          >
                            <XCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>{formatIssueKindLabel(primaryIssue.kind)}</span>
                          </span>
                        ) : hasWarning ? (
                          <span
                            title={primaryIssue?.detail}
                            className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap"
                          >
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>{formatIssueKindLabel(primaryIssue.kind)}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[var(--text-muted)] whitespace-nowrap">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600/80 dark:text-emerald-400/80 shrink-0" />
                            <span>OK</span>
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px] text-[var(--text-secondary)] align-top">
                        {entry.subsystemGuess}
                      </td>
                      <td className="px-3.5 py-2.5 text-[11px] text-[var(--text-muted)] align-top">
                        {inTree ? 'Indexed Kconfig' : 'Trace by name'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right align-top">
                        <div className="inline-flex items-center justify-end gap-2">
                          {primaryIssue?.fix && (
                            <button
                              type="button"
                              onClick={() => handleFixIssue(primaryIssue)}
                              className="cursor-pointer inline-flex items-center gap-1 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-sky-500 hover:text-sky-700 dark:hover:text-sky-300 whitespace-nowrap shrink-0"
                            >
                              <Wrench className="h-3 w-3" />
                              <span>Fix</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onTraceSymbol(entry.shortName)}
                            className="cursor-pointer font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
                          >
                            Trace to C
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
