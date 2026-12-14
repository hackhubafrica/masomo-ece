import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Globe,
  Loader2,
  Search,
} from 'lucide-react';
import {
  CSymbolHit,
  CSymbolKind,
  KernelIndex,
  KernelSourceConfig,
} from '../../types/kernelTracer';
import {
  GitHubCodeSearchResult,
  searchGitHubCodeApi,
} from '../../utils/kernelIngestion';
import {
  buildGitHubBlobUrl,
  buildGitHubSearchUrl,
} from '../../utils/kernelParsers';
import { KernelCodeViewer } from './KernelCodeViewer';

interface KernelSymbolExplorerSubViewProps {
  index: KernelIndex;
  sourceConfig: KernelSourceConfig;
  patToken: string;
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
  externalSymbolFilter?: { query: string; kind: 'all' | CSymbolKind; seq: number } | null;
}

type KindFilter = 'all' | CSymbolKind;

export const KernelSymbolExplorerSubView: React.FC<KernelSymbolExplorerSubViewProps> = ({
  index,
  sourceConfig,
  patToken,
  onInspectFile,
  viewerState,
  externalSymbolFilter,
}) => {
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [ghBusy, setGhBusy] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);
  const [ghResults, setGhResults] = useState<GitHubCodeSearchResult[] | null>(null);

  useEffect(() => {
    if (!externalSymbolFilter) return;
    setQuery(externalSymbolFilter.query);
    setKindFilter(externalSymbolFilter.kind);
  }, [externalSymbolFilter]);

  const filteredSymbols = useMemo<CSymbolHit[]>(() => {
    const q = query.trim().toLowerCase();
    return index.cSymbols.filter((sym) => {
      if (kindFilter !== 'all' && sym.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        sym.name.toLowerCase().includes(q) ||
        sym.signature.toLowerCase().includes(q) ||
        sym.filePath.toLowerCase().includes(q) ||
        sym.subsystem.toLowerCase().includes(q) ||
        sym.snippet.toLowerCase().includes(q)
      );
    });
  }, [index.cSymbols, query, kindFilter]);

  const kindCounts = useMemo(() => {
    const counts: Record<KindFilter, number> = {
      all: index.cSymbols.length,
      syscall: 0,
      struct: 0,
      ops: 0,
      export: 0,
      init: 0,
      function: 0,
    };
    for (const sym of index.cSymbols) {
      counts[sym.kind] += 1;
    }
    return counts;
  }, [index.cSymbols]);

  const handleSearchGitHubRepo = async () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setGhBusy(true);
    setGhError(null);
    try {
      const results = await searchGitHubCodeApi(
        sourceConfig.owner,
        sourceConfig.repo,
        trimmed,
        patToken
      );
      setGhResults(results);
    } catch (err) {
      setGhError(err instanceof Error ? err.message : 'GitHub Code Search failed.');
    } finally {
      setGhBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Filter Bar */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              C Struct, Syscall & Entry-Point Tracer
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Search indexed <span className="font-mono">SYSCALL_DEFINE*</span>,{' '}
              <span className="font-mono">struct</span>, ops vtables, and{' '}
              <span className="font-mono">EXPORT_SYMBOL</span> definitions or query the entire GitHub repo.
            </p>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
            {filteredSymbols.length} matches
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && patToken.trim() && query.trim()) {
                  handleSearchGitHubRepo();
                }
              }}
              placeholder="e.g. sys_read, task_struct, fair_sched_class, handle_mm_fault..."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] pl-8 pr-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
          </div>

          <button
            type="button"
            disabled={!query.trim() || ghBusy}
            onClick={handleSearchGitHubRepo}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            {ghBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Globe className="h-3.5 w-3.5" />
            )}
            <span>Query Full GitHub Repo</span>
          </button>

          {query.trim() && (
            <a
              href={buildGitHubSearchUrl(sourceConfig.owner, sourceConfig.repo, query)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>GitHub Search</span>
            </a>
          )}
        </div>

        {/* Kind Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1 w-fit">
          {(
            [
              { id: 'all', label: `All (${kindCounts.all})` },
              { id: 'syscall', label: `Syscalls (${kindCounts.syscall})` },
              { id: 'struct', label: `Structs (${kindCounts.struct})` },
              { id: 'ops', label: `Ops Tables (${kindCounts.ops})` },
              { id: 'export', label: `Exports (${kindCounts.export})` },
              { id: 'function', label: `Functions (${kindCounts.function})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setKindFilter(item.id)}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                kindFilter === item.id
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {ghError && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-300 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{ghError}</span>
          </div>
        )}
      </div>

      {/* Optional Full-Repo GitHub Search Hits */}
      {ghResults && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-[var(--text-primary)]">
              GitHub Code Search Results ({ghResults.length})
            </h4>
            <button
              type="button"
              onClick={() => setGhResults(null)}
              className="cursor-pointer text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Dismiss
            </button>
          </div>
          {ghResults.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No GitHub Code Search hits found for "{query}".
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)]">
              {ghResults.map((hit) => (
                <div
                  key={hit.filePath}
                  className="p-3 space-y-1.5 hover:bg-[var(--bg-surface-subtle)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectFile(hit.filePath, 1, 1, query)}
                      className="cursor-pointer font-mono text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline text-left"
                    >
                      {hit.filePath}
                    </button>
                    <a
                      href={hit.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>Open on GitHub</span>
                    </a>
                  </div>
                  {hit.fragments[0] && (
                    <pre className="overflow-x-auto rounded bg-[var(--bg-surface-subtle)] p-2 font-mono text-[11px] text-[var(--text-secondary)]">
                      {hit.fragments[0]}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Split: Indexed Symbol Table + Source Code Viewer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          {filteredSymbols.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--text-muted)]">
              No indexed symbols match "{query}". Scan more subsystems or click Query Full GitHub Repo above.
            </div>
          ) : (
            <div className="max-h-[480px] overflow-y-auto divide-y divide-[var(--border-subtle)]">
              {filteredSymbols.slice(0, 180).map((sym) => {
                const active =
                  viewerState.filePath === sym.filePath &&
                  viewerState.highlightStart === sym.lineStart;
                return (
                  <div
                    key={sym.id}
                    className={`p-3 transition-colors ${
                      active
                        ? 'bg-sky-500/10 dark:bg-sky-500/15'
                        : 'hover:bg-[var(--bg-surface-subtle)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onInspectFile(sym.filePath, sym.lineStart, sym.lineEnd, sym.name)
                        }
                        className="cursor-pointer text-left min-w-0 flex-1"
                      >
                        <div className="font-mono text-xs font-bold text-[var(--text-primary)] truncate">
                          {sym.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {sym.kind} · {sym.subsystem}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-sky-700 dark:text-sky-300 truncate tabular-nums">
                          {sym.filePath}:{sym.lineStart}
                        </div>
                      </button>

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
                        title="Open symbol on GitHub"
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1 shrink-0"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="xl:col-span-7">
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
