import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileCode2,
  FolderTree,
  GitFork,
  Network,
  PackageCheck,
  Search,
  Terminal,
  X,
} from 'lucide-react';
import { KernelIndex, KernelSourceConfig } from '../../types/kernelTracer';
import { buildGitHubBlobUrl } from '../../utils/kernelParsers';
import {
  KernelSearchHit,
  KernelSearchScope,
  searchKernelFullText,
} from '../../utils/kernelSearch';

interface KernelGlobalSearchBarProps {
  index: KernelIndex;
  sourceConfig: KernelSourceConfig;
  onOpenInCallGraph: (opts: { subsystem?: string; symbol?: string }) => void;
  onOpenInFeatureTracer: (opts: { subsystem?: string; symbol?: string }) => void;
  onInspectInSymbolExplorer: (hit: KernelSearchHit) => void;
}

function renderHighlightedText(text: string, rawQuery: string): React.ReactNode {
  const tokens = rawQuery
    .trim()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return text;

  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);

  return parts.map((part, idx) => {
    const isMatch = tokens.some((tok) => part.toLowerCase() === tok.toLowerCase());
    if (!isMatch) return <React.Fragment key={idx}>{part}</React.Fragment>;
    return (
      <mark
        key={idx}
        className="rounded bg-amber-300/45 dark:bg-amber-500/30 px-0.5 text-inherit font-semibold"
      >
        {part}
      </mark>
    );
  });
}

export const KernelGlobalSearchBar: React.FC<KernelGlobalSearchBarProps> = ({
  index,
  sourceConfig,
  onOpenInCallGraph,
  onOpenInFeatureTracer,
  onInspectInSymbolExplorer,
}) => {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<KernelSearchScope>('all');
  const [subsystemFilter, setSubsystemFilter] = useState('all');
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  const response = useMemo(
    () =>
      searchKernelFullText(index, query, {
        scope,
        subsystemFilter,
        limit: 80,
      }),
    [index, query, scope, subsystemFilter]
  );

  const hasActiveFilter =
    query.trim().length > 0 || scope !== 'all' || subsystemFilter !== 'all';

  const handleClear = () => {
    setQuery('');
    setScope('all');
    setSubsystemFilter('all');
    setPanelCollapsed(false);
  };

  return (
    <section
      aria-label="Full-text kernel search filter"
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPanelCollapsed(false);
            }}
            placeholder="Full-text search subsystems, EXPORT_SYMBOLs, SYSCALL_DEFINE* entry points, or C source..."
            aria-label="Full-text search Linux kernel subsystems, exported symbols, and syscalls"
            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] pl-8 pr-8 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Subsystem Filter */}
        <select
          value={subsystemFilter}
          onChange={(e) => {
            setSubsystemFilter(e.target.value);
            setPanelCollapsed(false);
          }}
          aria-label="Filter full-text results by subsystem"
          className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
        >
          <option value="all">All Subsystems ({response.subsystems.length})</option>
          {response.subsystems.map((sub) => (
            <option key={sub} value={sub}>
              {sub}
            </option>
          ))}
        </select>

        {/* Category Filter Tabs */}
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1">
          {(
            [
              { id: 'all', label: `All (${response.counts.all})` },
              { id: 'subsystem', label: `Subsystems (${response.counts.subsystem})` },
              { id: 'export', label: `Exported (${response.counts.export})` },
              { id: 'syscall', label: `Syscalls (${response.counts.syscall})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setScope(item.id);
                setPanelCollapsed(false);
              }}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                scope === item.id
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {hasActiveFilter && (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPanelCollapsed((v) => !v)}
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              {panelCollapsed ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Show Results ({response.hits.length})</span>
                </>
              ) : (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Hide Results</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              Reset
            </button>
          </div>
        )}
      </div>

      {/* Live Full-Text Search Results */}
      {hasActiveFilter && !panelCollapsed && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3 py-2 text-[11px] text-[var(--text-muted)] tabular-nums">
            <span>
              Showing {response.hits.length} matching{' '}
              {scope === 'all'
                ? 'subsystems, exported symbols & syscalls'
                : scope === 'subsystem'
                ? 'subsystems'
                : scope === 'export'
                ? 'exported symbols'
                : 'syscall entry points'}
            </span>
            <span>
              {response.counts.subsystem} subsystems · {response.counts.export} exports ·{' '}
              {response.counts.syscall} syscalls
            </span>
          </div>

          {response.hits.length === 0 ? (
            <div className="p-5 text-center text-xs text-[var(--text-muted)]">
              No subsystems, exported symbols, or syscall entry points matched{' '}
              <span className="font-mono text-[var(--text-primary)]">"{query}"</span>.
              Scan additional GitHub subsystems or clear filters above.
            </div>
          ) : (
            <div className="max-h-[300px] overflow-y-auto divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {response.hits.map((hit) => (
                <div
                  key={hit.id}
                  className="flex flex-wrap items-start justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-[var(--bg-surface-subtle)] transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {hit.category === 'subsystem' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-300">
                          <FolderTree className="h-3.5 w-3.5 shrink-0" />
                          <span>Subsystem</span>
                        </span>
                      )}
                      {hit.category === 'export' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                          <PackageCheck className="h-3.5 w-3.5 shrink-0" />
                          <span>EXPORT_SYMBOL</span>
                        </span>
                      )}
                      {hit.category === 'syscall' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                          <Terminal className="h-3.5 w-3.5 shrink-0" />
                          <span>Syscall Entry</span>
                        </span>
                      )}

                      <span className="font-mono font-bold text-[var(--text-primary)]">
                        {renderHighlightedText(hit.title, query)}
                      </span>

                      {hit.category !== 'subsystem' && (
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {hit.subsystem}
                        </span>
                      )}
                    </div>

                    <div className="font-mono text-[11px] text-[var(--text-secondary)] truncate">
                      {renderHighlightedText(hit.subtitle, query)}
                    </div>

                    {hit.matchedLine && (
                      <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1 font-mono text-[11px] text-[var(--text-secondary)] truncate tabular-nums">
                        <span className="text-[var(--text-muted)] mr-1.5">
                          L{hit.matchedLine.line}:
                        </span>
                        {renderHighlightedText(hit.matchedLine.text, query)}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {hit.category === 'subsystem' ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenInFeatureTracer({
                              subsystem: hit.subsystem,
                              symbol: hit.relatedKconfig,
                            })
                          }
                          className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-sky-500 whitespace-nowrap shrink-0"
                        >
                          <GitFork className="h-3 w-3" />
                          <span>Trace Kconfig</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenInCallGraph({ subsystem: hit.subsystem })}
                          className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-emerald-500 whitespace-nowrap shrink-0"
                        >
                          <Network className="h-3 w-3" />
                          <span>Call Graph</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onInspectInSymbolExplorer(hit)}
                          className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-sky-500 whitespace-nowrap shrink-0"
                        >
                          <FileCode2 className="h-3 w-3" />
                          <span>Inspect Source</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenInCallGraph({
                              symbol: hit.title,
                              subsystem: hit.subsystem,
                            })
                          }
                          className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-emerald-500 whitespace-nowrap shrink-0"
                        >
                          <Network className="h-3 w-3" />
                          <span>Call Graph</span>
                        </button>
                        {hit.filePath && (
                          <a
                            href={buildGitHubBlobUrl(
                              sourceConfig.owner,
                              sourceConfig.repo,
                              sourceConfig.ref,
                              hit.filePath,
                              hit.lineStart,
                              hit.lineEnd
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open exact lines on GitHub"
                            className="inline-flex items-center p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
