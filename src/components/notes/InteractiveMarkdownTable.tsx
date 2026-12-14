import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Copy,
  Download,
  Search,
  X,
} from 'lucide-react';

export type TableColumnAlign = 'left' | 'center' | 'right';

interface InteractiveMarkdownTableProps {
  headers: string[];
  alignments: TableColumnAlign[];
  rows: string[][];
  renderCell: (cellText: string) => React.ReactNode;
}

function stripCellForSort(raw: string): string {
  return raw
    .replace(/==/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

function parseLeadingNumber(text: string): number | null {
  const cleaned = text.replace(/,/g, '').trim();
  const match = cleaned.match(/^([+-]?\d+(?:\.\d+)?)\b/);
  if (!match) return null;
  const val = Number(match[1]);
  return Number.isFinite(val) ? val : null;
}

function escapeCsvCell(value: string): string {
  const clean = stripCellForSort(value);
  if (/[",\n]/.test(clean)) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

export const InteractiveMarkdownTable: React.FC<InteractiveMarkdownTableProps> = ({
  headers,
  alignments,
  rows,
  renderCell,
}) => {
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [rowQuery, setRowQuery] = useState('');
  const [showFilter, setShowFilter] = useState(false);
  const [copiedCsv, setCopiedCsv] = useState(false);

  const toggleSort = (colIdx: number) => {
    if (sortCol !== colIdx) {
      setSortCol(colIdx);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortCol(null);
    }
  };

  const processedRows = useMemo(() => {
    const q = rowQuery.trim().toLowerCase();
    const filtered = q
      ? rows.filter((row) =>
          row.some((cell) => stripCellForSort(cell).toLowerCase().includes(q))
        )
      : rows;

    if (sortCol === null) return filtered;

    return [...filtered].sort((a, b) => {
      const valA = stripCellForSort(a[sortCol] ?? '');
      const valB = stripCellForSort(b[sortCol] ?? '');
      const numA = parseLeadingNumber(valA);
      const numB = parseLeadingNumber(valB);

      let cmp = 0;
      if (numA !== null && numB !== null && valA.length < 18 && valB.length < 18) {
        cmp = numA - numB;
      } else {
        cmp = valA.localeCompare(valB, undefined, { numeric: true, sensitivity: 'base' });
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, rowQuery, sortCol, sortDir]);

  const buildCsvText = () => {
    const headerLine = headers.map(escapeCsvCell).join(',');
    const bodyLines = processedRows.map((row) =>
      headers.map((_, ci) => escapeCsvCell(row[ci] ?? '')).join(',')
    );
    return [headerLine, ...bodyLines].join('\n');
  };

  const handleCopyCsv = async () => {
    try {
      await navigator.clipboard.writeText(buildCsvText());
      setCopiedCsv(true);
      window.setTimeout(() => setCopiedCsv(false), 1600);
    } catch {
      // Clipboard fallback ignored quietly
    }
  };

  const handleDownloadCsv = () => {
    const blob = new Blob([buildCsvText()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'study_notes_table.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const alignClass = (align: TableColumnAlign | undefined) => {
    if (align === 'center') return 'text-center';
    if (align === 'right') return 'text-right tabular-nums';
    return 'text-left';
  };

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      {/* Compact Interactive Table Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/65 px-3 py-1.5 text-[11px] text-[var(--text-muted)]">
        <div className="flex items-center gap-2 tabular-nums">
          <span>
            {processedRows.length} of {rows.length} row{rows.length === 1 ? '' : 's'}
          </span>
          {sortCol !== null && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setSortCol(null)}
                className="cursor-pointer font-medium text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
              >
                Reset sort
              </button>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {showFilter ? (
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2 h-3 w-3 text-[var(--text-muted)]" />
              <input
                type="text"
                value={rowQuery}
                onChange={(e) => setRowQuery(e.target.value)}
                placeholder="Filter rows..."
                aria-label="Filter table rows"
                className="w-36 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-6 pr-6 py-0.5 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-sky-500/40"
              />
              <button
                type="button"
                onClick={() => {
                  setRowQuery('');
                  setShowFilter(false);
                }}
                aria-label="Close row filter"
                className="cursor-pointer absolute right-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowFilter(true)}
              className="cursor-pointer inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] whitespace-nowrap"
            >
              <Search className="h-3 w-3" />
              <span>Filter</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyCsv}
            className="cursor-pointer inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] whitespace-nowrap"
          >
            {copiedCsv ? (
              <>
                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-300">Copied CSV</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy CSV</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="cursor-pointer inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] whitespace-nowrap"
          >
            <Download className="h-3 w-3" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]">
              {headers.map((cell, ci) => {
                const isSorted = sortCol === ci;
                return (
                  <th
                    key={ci}
                    className={`px-3 py-2 font-semibold text-[var(--text-primary)] ${alignClass(
                      alignments[ci]
                    )}`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(ci)}
                      title={`Sort by ${stripCellForSort(cell) || `column ${ci + 1}`}`}
                      className="cursor-pointer inline-flex items-center gap-1.5 hover:text-sky-700 dark:hover:text-sky-400 transition-colors"
                    >
                      <span>{renderCell(cell)}</span>
                      {isSorted ? (
                        sortDir === 'asc' ? (
                          <ArrowUp className="h-3 w-3 text-sky-600 dark:text-sky-400 shrink-0" />
                        ) : (
                          <ArrowDown className="h-3 w-3 text-sky-600 dark:text-sky-400 shrink-0" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-35 shrink-0" />
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {processedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={headers.length}
                  className="px-3 py-4 text-center text-xs text-[var(--text-muted)]"
                >
                  No rows match "{rowQuery}".
                </td>
              </tr>
            ) : (
              processedRows.map((row, ri) => (
                <tr
                  key={ri}
                  className="hover:bg-[var(--bg-surface-muted)]/45 transition-colors"
                >
                  {headers.map((_, ci) => (
                    <td
                      key={ci}
                      className={`px-3 py-2 text-[var(--text-secondary)] ${alignClass(
                        alignments[ci]
                      )}`}
                    >
                      {renderCell(row[ci] ?? '')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
