import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  FileCode2,
  FolderGit2,
  NotebookPen,
  Search,
  Settings2,
} from 'lucide-react';
import {
  FeatureTraceResult,
  KernelIndex,
  KernelSourceConfig,
} from '../../types/kernelTracer';
import {
  buildGitHubBlobUrl,
  traceFeatureChain,
} from '../../utils/kernelParsers';
import { KernelCodeViewer } from './KernelCodeViewer';

interface KernelFeatureTracerSubViewProps {
  index: KernelIndex;
  sourceConfig: KernelSourceConfig;
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  bookmarkedSymbols: Set<string>;
  onToggleBookmark: (trace: FeatureTraceResult) => void;
  onSendTraceToNotes: (trace: FeatureTraceResult) => void;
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
  externalSubsystemRequest?: { subsystem: string; seq: number } | null;
}

export const KernelFeatureTracerSubView: React.FC<KernelFeatureTracerSubViewProps> = ({
  index,
  sourceConfig,
  selectedSymbol,
  onSelectSymbol,
  bookmarkedSymbols,
  onToggleBookmark,
  onSendTraceToNotes,
  onInspectFile,
  viewerState,
  externalSubsystemRequest,
}) => {
  const [query, setQuery] = useState('');
  const [subsystemFilter, setSubsystemFilter] = useState('all');

  useEffect(() => {
    if (!externalSubsystemRequest) return;
    setSubsystemFilter(externalSubsystemRequest.subsystem || 'all');
  }, [externalSubsystemRequest]);

  const availableSubsystems = useMemo(() => {
    const set = new Set<string>();
    for (const k of index.kconfigs) set.add(k.subsystem);
    return Array.from(set).sort();
  }, [index.kconfigs]);

  const filteredKconfigs = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^config_/, '');
    return index.kconfigs.filter((k) => {
      if (subsystemFilter !== 'all' && k.subsystem !== subsystemFilter) return false;
      if (!q) return true;
      return (
        k.symbol.toLowerCase().includes(q) ||
        k.prompt.toLowerCase().includes(q) ||
        k.help.toLowerCase().includes(q) ||
        k.filePath.toLowerCase().includes(q)
      );
    });
  }, [index.kconfigs, query, subsystemFilter]);

  const activeSymbol = useMemo(() => {
    if (selectedSymbol) return selectedSymbol;
    return index.kconfigs[0]?.symbol ?? 'PREEMPT';
  }, [selectedSymbol, index.kconfigs]);

  const trace = useMemo(
    () => traceFeatureChain(activeSymbol, index),
    [activeSymbol, index]
  );

  const primaryKconfig = trace.kconfigEntries[0];

  // Auto-load the first C implementation file or Kconfig when switching traced feature
  useEffect(() => {
    if (trace.relatedSymbols.length > 0) {
      const sym = trace.relatedSymbols[0];
      onInspectFile(sym.filePath, sym.lineStart, sym.lineEnd, sym.name);
    } else if (trace.makefileRules.length > 0) {
      const rule = trace.makefileRules[0];
      onInspectFile(rule.filePath, rule.line, rule.line, rule.configSymbol);
    } else if (primaryKconfig) {
      onInspectFile(
        primaryKconfig.filePath,
        primaryKconfig.lineStart,
        primaryKconfig.lineEnd,
        `CONFIG_${primaryKconfig.symbol}`
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trace.symbol, index]);

  const isBookmarked = bookmarkedSymbols.has(trace.symbol);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Sidebar: Config Feature Navigator */}
      <aside className="lg:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-[var(--text-primary)]">
            Kconfig Feature Catalog
          </h3>
          <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
            {filteredKconfigs.length} / {index.kconfigs.length}
          </span>
        </div>

        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search CONFIG_*, prompt, help..."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] pl-8 pr-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
          </div>

          <select
            value={subsystemFilter}
            onChange={(e) => setSubsystemFilter(e.target.value)}
            aria-label="Filter by kernel subsystem"
            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          >
            <option value="all">All Subsystems ({availableSubsystems.length})</option>
            {availableSubsystems.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>

        {filteredKconfigs.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border-strong)] p-4 text-center text-xs text-[var(--text-muted)]">
            No matching <span className="font-mono">Kconfig</span> options in loaded scope. Try clearing filters or scanning additional subsystems.
          </div>
        ) : (
          <div className="max-h-[540px] overflow-y-auto divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            {filteredKconfigs.slice(0, 200).map((entry) => {
              const active = entry.symbol === trace.symbol;
              return (
                <button
                  key={`${entry.filePath}:${entry.lineStart}:${entry.symbol}`}
                  type="button"
                  onClick={() => onSelectSymbol(entry.symbol)}
                  className={`cursor-pointer w-full text-left px-2.5 py-2.5 transition-colors ${
                    active
                      ? 'bg-sky-500/10 dark:bg-sky-500/15'
                      : 'hover:bg-[var(--bg-surface-subtle)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-xs font-semibold truncate ${
                        active
                          ? 'text-sky-700 dark:text-sky-300'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      CONFIG_{entry.symbol}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                      {entry.type}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--text-secondary)] truncate">
                    {entry.prompt || entry.help.slice(0, 65) || 'Internal config symbol'}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)] truncate">
                    {entry.subsystem} · {entry.filePath}:{entry.lineStart}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* Main Column: 4-Stage Feature Trace + Live Code Viewer */}
      <div className="lg:col-span-8 space-y-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          {/* Trace Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                <span>{primaryKconfig?.subsystem ?? 'kernel'}</span>
                <span aria-hidden="true">·</span>
                <span>{primaryKconfig?.type ?? 'config'}</span>
                {primaryKconfig?.defaultVal && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">default {primaryKconfig.defaultVal}</span>
                  </>
                )}
              </div>
              <h3 className="font-mono text-lg font-bold text-[var(--text-primary)] break-all">
                {trace.configKey}
              </h3>
              {primaryKconfig?.prompt && (
                <p className="text-sm text-[var(--text-secondary)]">
                  {primaryKconfig.prompt}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onToggleBookmark(trace)}
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  isBookmarked
                    ? 'border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isBookmarked ? (
                  <BookmarkCheck className="h-3.5 w-3.5" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" />
                )}
                <span>{isBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSendTraceToNotes(trace)}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] whitespace-nowrap shrink-0"
              >
                <NotebookPen className="h-3.5 w-3.5" />
                <span>Save Trace to Notes</span>
              </button>
            </div>
          </div>

          {/* Stage 1: Kconfig & Dependency Chain */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                <Settings2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                <span>1. Kconfig Definition & Dependency Graph</span>
              </div>
              {primaryKconfig && (
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      onInspectFile(
                        primaryKconfig.filePath,
                        primaryKconfig.lineStart,
                        primaryKconfig.lineEnd,
                        trace.configKey
                      )
                    }
                    className="cursor-pointer font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:underline"
                  >
                    Inspect {primaryKconfig.filePath}:{primaryKconfig.lineStart}
                  </button>
                  <a
                    href={buildGitHubBlobUrl(
                      sourceConfig.owner,
                      sourceConfig.repo,
                      sourceConfig.ref,
                      primaryKconfig.filePath,
                      primaryKconfig.lineStart,
                      primaryKconfig.lineEnd
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>GitHub</span>
                  </a>
                </div>
              )}
            </div>

            {primaryKconfig?.help && (
              <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                {primaryKconfig.help}
              </p>
            )}

            {(trace.upstreamDeps.length > 0 || trace.downstreamDependents.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                    Depends on / Selects ({trace.upstreamDeps.length})
                  </div>
                  {trace.upstreamDeps.length === 0 ? (
                    <div className="text-[11px] text-[var(--text-muted)]">No upstream constraints</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {trace.upstreamDeps.map((dep) => (
                        <button
                          key={dep}
                          type="button"
                          onClick={() => onSelectSymbol(dep)}
                          className="cursor-pointer rounded border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-primary)] hover:border-sky-500 hover:text-sky-700 dark:hover:text-sky-300"
                        >
                          {dep}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                    Required / Selected by ({trace.downstreamDependents.length})
                  </div>
                  {trace.downstreamDependents.length === 0 ? (
                    <div className="text-[11px] text-[var(--text-muted)]">No downstream dependents in scope</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {trace.downstreamDependents.map((dep) => (
                        <button
                          key={dep}
                          type="button"
                          onClick={() => onSelectSymbol(dep)}
                          className="cursor-pointer rounded border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-primary)] hover:border-sky-500 hover:text-sky-700 dark:hover:text-sky-300"
                        >
                          {dep}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Stage 2: Makefile Linkage */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
              <FolderGit2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>2. Kbuild Makefile Linkage ({trace.makefileRules.length})</span>
            </div>

            {trace.makefileRules.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No direct <span className="font-mono">obj-$({trace.configKey})</span> rule in the scanned Makefiles (many architecture/header flags compile conditionally via <span className="font-mono">#ifdef {trace.configKey}</span> inside always-built <span className="font-mono">obj-y</span> units).
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
                {trace.makefileRules.map((rule, idx) => (
                  <div
                    key={`${rule.filePath}:${rule.line}:${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          onInspectFile(rule.filePath, rule.line, rule.line, rule.configSymbol)
                        }
                        className="cursor-pointer font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:underline"
                      >
                        {rule.filePath}:{rule.line}
                      </button>
                      <ArrowRight className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
                      <div className="flex flex-wrap items-center gap-1.5">
                        {rule.targets.map((target) => (
                          <button
                            key={target}
                            type="button"
                            onClick={() => {
                              if (!target.endsWith('/')) {
                                onInspectFile(target, 1, 1, trace.configKey);
                              }
                            }}
                            className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)] hover:border-sky-500"
                          >
                            {target}
                          </button>
                        ))}
                      </div>
                    </div>

                    <a
                      href={buildGitHubBlobUrl(
                        sourceConfig.owner,
                        sourceConfig.repo,
                        sourceConfig.ref,
                        rule.filePath,
                        rule.line
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>GitHub</span>
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Stage 3: Traced C Implementation Files & Symbols */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
              <FileCode2 className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>
                3. C Translation Units & Symbols ({trace.sourceFiles.length} files ·{' '}
                {trace.relatedSymbols.length} symbols)
              </span>
            </div>

            {trace.sourceFiles.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {trace.sourceFiles.map((filePath) => (
                  <button
                    key={filePath}
                    type="button"
                    onClick={() => onInspectFile(filePath, 1, 1, trace.configKey)}
                    className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                      viewerState.filePath === filePath
                        ? 'border-sky-500 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                        : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] hover:border-sky-500'
                    }`}
                  >
                    {filePath}
                  </button>
                ))}
              </div>
            )}

            {trace.relatedSymbols.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/70 text-[11px] text-[var(--text-muted)]">
                      <th className="px-3 py-2 text-left font-semibold">Symbol</th>
                      <th className="px-3 py-2 text-left font-semibold">Kind</th>
                      <th className="px-3 py-2 text-left font-semibold">Location</th>
                      <th className="px-3 py-2 text-right font-semibold">GitHub</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {trace.relatedSymbols.slice(0, 12).map((sym) => (
                      <tr
                        key={sym.id}
                        className="hover:bg-[var(--bg-surface-subtle)] transition-colors"
                      >
                        <td className="px-3 py-2 font-mono font-semibold text-[var(--text-primary)]">
                          <button
                            type="button"
                            onClick={() =>
                              onInspectFile(sym.filePath, sym.lineStart, sym.lineEnd, sym.name)
                            }
                            className="cursor-pointer hover:text-sky-700 dark:hover:text-sky-300 hover:underline text-left"
                          >
                            {sym.name}
                          </button>
                        </td>
                        <td className="px-3 py-2 text-[var(--text-secondary)]">{sym.kind}</td>
                        <td className="px-3 py-2 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                          {sym.filePath}:{sym.lineStart}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <a
                            href={buildGitHubBlobUrl(
                              sourceConfig.owner,
                              sourceConfig.repo,
                              sourceConfig.ref,
                              sym.filePath,
                              sym.lineStart,
                              sym.lineEnd
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 dark:text-sky-400 hover:underline"
                          >
                            <span>#L{sym.lineStart}</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Stage 4: Inline Source Code Viewer */}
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
  );
};
