import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, FileCode2, Loader2, AlertTriangle } from 'lucide-react';
import { KernelSourceConfig } from '../../types/kernelTracer';
import { buildGitHubBlobUrl } from '../../utils/kernelParsers';

interface KernelCodeViewerProps {
  filePath: string | null;
  content: string | null;
  loading: boolean;
  error: string | null;
  highlightStart?: number;
  highlightEnd?: number;
  sourceConfig: KernelSourceConfig;
  titleHint?: string;
}

export const KernelCodeViewer: React.FC<KernelCodeViewerProps> = ({
  filePath,
  content,
  loading,
  error,
  highlightStart,
  highlightEnd,
  sourceConfig,
  titleHint,
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const firstHighlightedLineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!highlightStart || !scrollContainerRef.current || !firstHighlightedLineRef.current) return;
    const container = scrollContainerRef.current;
    const target = firstHighlightedLineRef.current;
    const topOffset = Math.max(0, target.offsetTop - container.clientHeight / 3);
    container.scrollTo({ top: topOffset, behavior: 'smooth' });
  }, [filePath, highlightStart, content]);

  if (!filePath) {
    return (
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
        Select a <span className="font-mono text-[var(--text-primary)]">Kconfig</span>,{' '}
        <span className="font-mono text-[var(--text-primary)]">Makefile</span>, or C source symbol above to inspect its exact lines and GitHub trace link.
      </div>
    );
  }

  const githubUrl = buildGitHubBlobUrl(
    sourceConfig.owner,
    sourceConfig.repo,
    sourceConfig.ref,
    filePath,
    highlightStart,
    highlightEnd
  );

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(githubUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1600);
    } catch {
      // Ignore clipboard failure silently
    }
  };

  const lines = content !== null ? content.replace(/\r\n/g, '\n').split('\n') : [];
  const rangeStart = highlightStart ?? 0;
  const rangeEnd = highlightEnd ?? rangeStart;

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/70 px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <span className="font-mono text-xs font-semibold text-[var(--text-primary)] truncate">
            {filePath}
          </span>
          {highlightStart && (
            <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums whitespace-nowrap shrink-0">
              · L{highlightStart}
              {highlightEnd && highlightEnd > highlightStart ? `–L${highlightEnd}` : ''}
            </span>
          )}
          {titleHint && (
            <span className="hidden md:inline text-[11px] text-[var(--text-muted)] truncate">
              · {titleHint}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            {copiedUrl ? (
              <>
                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                <span>Copied Link</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy GitHub URL</span>
              </>
            )}
          </button>

          <a
            href={githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
          >
            <ExternalLink className="h-3 w-3" />
            <span>Open on GitHub</span>
          </a>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-sky-600 dark:text-sky-400" />
          <span>Loading {filePath} from {sourceConfig.mode === 'local' ? 'local folder' : 'GitHub'}...</span>
        </div>
      ) : error ? (
        <div className="p-4 space-y-2 text-xs">
          <div className="flex items-start gap-2 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Unable to preview source inline</p>
              <p className="text-[var(--text-secondary)] mt-0.5">{error}</p>
            </div>
          </div>
          <div>
            <a
              href={githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-400 hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>View {filePath} directly on GitHub</span>
            </a>
          </div>
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          className="max-h-[380px] overflow-auto bg-[var(--bg-surface-subtle)] font-mono text-[12px] leading-relaxed"
        >
          <div className="min-w-max py-2">
            {lines.map((lineText, idx) => {
              const lineNum = idx + 1;
              const isHighlighted =
                rangeStart > 0 && lineNum >= rangeStart && lineNum <= rangeEnd;
              const isFirstHighlighted = rangeStart > 0 && lineNum === rangeStart;
              const lineUrl = buildGitHubBlobUrl(
                sourceConfig.owner,
                sourceConfig.repo,
                sourceConfig.ref,
                filePath,
                lineNum
              );

              return (
                <div
                  key={lineNum}
                  ref={isFirstHighlighted ? firstHighlightedLineRef : undefined}
                  className={`group flex items-start px-3 ${
                    isHighlighted
                      ? 'bg-sky-500/12 dark:bg-sky-400/15'
                      : 'hover:bg-[var(--bg-surface-muted)]/60'
                  }`}
                >
                  <a
                    href={lineUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Open line ${lineNum} on GitHub`}
                    className={`w-12 pr-3 text-right select-none tabular-nums shrink-0 ${
                      isHighlighted
                        ? 'font-bold text-sky-700 dark:text-sky-300'
                        : 'text-[var(--text-muted)] hover:text-sky-600 dark:hover:text-sky-400'
                    }`}
                  >
                    {lineNum}
                  </a>
                  <pre className="whitespace-pre text-[var(--text-primary)]">{lineText || ' '}</pre>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
