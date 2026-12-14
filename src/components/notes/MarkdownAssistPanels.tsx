import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Columns,
  Plus,
  RotateCcw,
  Rows,
  Sigma,
  Table,
  Trash2,
  X,
} from 'lucide-react';
import { FormulaBlock } from './FormulaRenderer';
import { TableColumnAlign } from './InteractiveMarkdownTable';
import {
  isMarkdownTableSeparator,
  parseMarkdownTableAlignments,
  splitMarkdownTableRow,
} from './MarkdownRenderer';

export interface ExtractedMarkdownTable {
  startOffset: number;
  endOffset: number;
  headers: string[];
  alignments: TableColumnAlign[];
  rows: string[][];
}

function normalizeRowCount(cells: string[], colCount: number): string[] {
  const next = cells.slice(0, colCount);
  while (next.length < colCount) next.push('');
  return next;
}

export function extractTableRangeAtCursor(
  markdown: string,
  cursorPos: number
): ExtractedMarkdownTable | null {
  if (!markdown.trim()) return null;

  const lines = markdown.split('\n');
  const lineStarts: number[] = [];
  let offset = 0;
  for (let idx = 0; idx < lines.length; idx += 1) {
    lineStarts.push(offset);
    offset += lines[idx].length + 1;
  }

  let cursorLine = 0;
  for (let idx = 0; idx < lines.length; idx += 1) {
    const start = lineStarts[idx];
    const end = start + lines[idx].length;
    if (cursorPos >= start && cursorPos <= end + 1) {
      cursorLine = idx;
      break;
    }
    if (cursorPos > end) {
      cursorLine = idx;
    }
  }

  const looksLikeTableLine = (lineIdx: number): boolean => {
    if (lineIdx < 0 || lineIdx >= lines.length) return false;
    const t = lines[lineIdx].trim();
    if (!t || t.startsWith('```') || t.startsWith('$$')) return false;
    return t.includes('|');
  };

  if (!looksLikeTableLine(cursorLine)) return null;

  let blockStart = cursorLine;
  while (blockStart > 0 && looksLikeTableLine(blockStart - 1)) {
    blockStart -= 1;
  }

  let blockEnd = cursorLine;
  while (blockEnd + 1 < lines.length && looksLikeTableLine(blockEnd + 1)) {
    blockEnd += 1;
  }

  // Locate header + separator line inside this contiguous pipe block
  for (let hIdx = blockStart; hIdx < blockEnd; hIdx += 1) {
    if (!isMarkdownTableSeparator(lines[hIdx + 1])) continue;
    const headers = splitMarkdownTableRow(lines[hIdx]);
    if (headers.length < 2) continue;

    const alignments = parseMarkdownTableAlignments(lines[hIdx + 1]);
    while (alignments.length < headers.length) alignments.push('left');

    const rows: string[][] = [];
    for (let rIdx = hIdx + 2; rIdx <= blockEnd; rIdx += 1) {
      if (isMarkdownTableSeparator(lines[rIdx])) break;
      rows.push(normalizeRowCount(splitMarkdownTableRow(lines[rIdx]), headers.length));
    }

    if (rows.length === 0) {
      rows.push(Array.from({ length: headers.length }, () => ''));
    }

    const startOffset = lineStarts[hIdx];
    const endOffset = lineStarts[blockEnd] + lines[blockEnd].length;
    return {
      startOffset,
      endOffset,
      headers,
      alignments: alignments.slice(0, headers.length),
      rows,
    };
  }

  return null;
}

function escapeCellForMarkdown(cell: string): string {
  const cleaned = cell.replace(/\r?\n/g, ' ').trim();
  if (!cleaned) return ' ';
  let out = '';
  let inMath = false;
  let inCode = false;
  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (ch === '`') {
      inCode = !inCode;
      out += ch;
      continue;
    }
    if (ch === '$' && !inCode) {
      inMath = !inMath;
      out += ch;
      continue;
    }
    if (ch === '|' && !inMath && !inCode && (i === 0 || cleaned[i - 1] !== '\\')) {
      out += '\\|';
      continue;
    }
    out += ch;
  }
  return out;
}

export function serializeTableToMarkdown(
  headers: string[],
  alignments: TableColumnAlign[],
  rows: string[][]
): string {
  const colCount = Math.max(1, headers.length);
  const normalizedHeaders = normalizeRowCount(headers, colCount).map(
    (h, i) => escapeCellForMarkdown(h) || `Col ${i + 1}`
  );
  const sepRow = Array.from({ length: colCount }, (_, i) => {
    const align = alignments[i] ?? 'left';
    if (align === 'center') return ':---:';
    if (align === 'right') return '---:';
    return '---';
  });

  const bodyLines = rows.map((row) => {
    const cells = normalizeRowCount(row, colCount).map((c) => escapeCellForMarkdown(c));
    return `| ${cells.join(' | ')} |`;
  });

  return [
    `| ${normalizedHeaders.join(' | ')} |`,
    `| ${sepRow.join(' | ')} |`,
    ...bodyLines,
  ].join('\n');
}

interface FormulaPreset {
  label: string;
  tex: string;
}

const EE_FORMULA_PRESETS: FormulaPreset[] = [
  {
    label: 'AC Impedance',
    tex: 'Z(\\omega) = R + j\\left(\\omega L - \\frac{1}{\\omega C}\\right)',
  },
  {
    label: 'Fourier Transform',
    tex: 'X(j\\omega) = \\int_{-\\infty}^{\\infty} x(t) e^{-j\\omega t} \\, dt',
  },
  {
    label: 'Discrete H(z)',
    tex: 'H(z) = \\frac{\\sum_{k=0}^{M} b_k z^{-k}}{1 + \\sum_{k=1}^{N} a_k z^{-k}}',
  },
  {
    label: 'AC Power Flow',
    tex: 'P_i = \\sum_{j=1}^{N} |V_i||V_j|\\left(G_{ij}\\cos\\delta_{ij} + B_{ij}\\sin\\delta_{ij}\\right)',
  },
  {
    label: 'State-Space',
    tex: '\\begin{bmatrix} \\dot{x}_1 \\\\ \\dot{x}_2 \\end{bmatrix} = \\begin{bmatrix} 0 & 1 \\\\ -\\frac{1}{LC} & -\\frac{R}{L} \\end{bmatrix} \\begin{bmatrix} x_1 \\\\ x_2 \\end{bmatrix} + \\begin{bmatrix} 0 \\\\ \\frac{1}{L} \\end{bmatrix} u',
  },
  {
    label: 'Faraday Law',
    tex: '\\nabla \\times \\mathbf{E} = -\\frac{\\partial \\mathbf{B}}{\\partial t}',
  },
];

const FORMULA_SYMBOLS: Array<{ label: string; snippet: string; title: string }> = [
  { label: 'a/b', snippet: '\\frac{a}{b}', title: 'Fraction' },
  { label: '√x', snippet: '\\sqrt{x}', title: 'Square root' },
  { label: '∑', snippet: '\\sum_{k=0}^{N-1} ', title: 'Summation' },
  { label: '∫', snippet: '\\int_{a}^{b} ', title: 'Integral' },
  { label: 'lim', snippet: '\\lim_{s \\to 0} ', title: 'Limit' },
  { label: 'e^{jωt}', snippet: 'e^{j\\omega t}', title: 'Complex exponential' },
  { label: '[Matrix]', snippet: '\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}', title: '2x2 Matrix' },
  { label: 'Cases', snippet: '\\begin{cases} a & x \\ge 0 \\\\ b & x < 0 \\end{cases}', title: 'Piecewise cases' },
  { label: 'Ω', snippet: '\\Omega', title: 'Ohm / Omega' },
  { label: 'ω', snippet: '\\omega', title: 'Angular frequency omega' },
  { label: 'θ', snippet: '\\theta', title: 'Theta' },
  { label: 'φ', snippet: '\\phi', title: 'Phi' },
  { label: 'Δ', snippet: '\\Delta', title: 'Delta' },
  { label: '∇', snippet: '\\nabla', title: 'Nabla / gradient' },
  { label: '∂', snippet: '\\partial', title: 'Partial derivative' },
  { label: '∠', snippet: '\\angle', title: 'Phasor angle' },
  { label: '∞', snippet: '\\infty', title: 'Infinity' },
  { label: '≈', snippet: '\\approx', title: 'Approximately equal' },
  { label: '≤', snippet: '\\le', title: 'Less than or equal' },
  { label: '≥', snippet: '\\ge', title: 'Greater than or equal' },
];

interface FormulaStudioPanelProps {
  initialTex?: string;
  onInsertBlock: (tex: string) => void;
  onInsertInline: (tex: string) => void;
  onClose: () => void;
}

export const FormulaStudioPanel: React.FC<FormulaStudioPanelProps> = ({
  initialTex,
  onInsertBlock,
  onInsertInline,
  onClose,
}) => {
  const [tex, setTex] = useState<string>(
    initialTex?.trim() || 'Z(\\omega) = R + j\\left(\\omega L - \\frac{1}{\\omega C}\\right)'
  );
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (initialTex && initialTex.trim()) {
      setTex(initialTex.trim());
    }
  }, [initialTex]);

  const insertSymbol = (snippet: string) => {
    const el = inputRef.current;
    if (!el) {
      setTex((prev) => `${prev}${snippet}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = tex.slice(0, start) + snippet + tex.slice(end);
    setTex(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sigma className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          <h4 className="text-xs font-bold text-[var(--text-primary)]">
            Engineering Formula Studio
          </h4>
          <span className="text-[11px] text-[var(--text-muted)]">
            Supports fractions, matrices, limits, and EE phasor symbols
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
          title="Close Formula Studio"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-[var(--text-muted)] mr-1">
          EE Presets:
        </span>
        {EE_FORMULA_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => setTex(preset.tex)}
            className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Symbol Palette */}
      <div className="flex flex-wrap items-center gap-1">
        {FORMULA_SYMBOLS.map((sym) => (
          <button
            key={sym.label}
            type="button"
            onClick={() => insertSymbol(sym.snippet)}
            title={`${sym.title} (${sym.snippet})`}
            className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            {sym.label}
          </button>
        ))}
      </div>

      {/* Input + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
        <div className="space-y-1">
          <label
            htmlFor="formula-studio-tex-input"
            className="block text-[11px] font-semibold text-[var(--text-muted)]"
          >
            TeX / Equation Expression
          </label>
          <textarea
            id="formula-studio-tex-input"
            ref={inputRef}
            rows={4}
            value={tex}
            onChange={(e) => setTex(e.target.value)}
            placeholder="e.g. \frac{V_{out}}{V_{in}} = \frac{1}{1 + j\omega RC}"
            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-sky-500/40 resize-y"
          />
        </div>

        <div className="space-y-1">
          <div className="text-[11px] font-semibold text-[var(--text-muted)]">
            Live Rendered Output
          </div>
          {tex.trim() ? (
            <FormulaBlock tex={tex} label="Equation Preview" />
          ) : (
            <div className="rounded-lg border border-dashed border-[var(--border-strong)] p-4 text-center text-xs text-[var(--text-muted)]">
              Enter an equation or pick a preset to preview it here.
            </div>
          )}
        </div>
      </div>

      {/* Insert Controls */}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!tex.trim()}
          onClick={() => onInsertInline(tex)}
          className="cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 whitespace-nowrap shrink-0"
        >
          Insert Inline ($...$)
        </button>
        <button
          type="button"
          disabled={!tex.trim()}
          onClick={() => onInsertBlock(tex)}
          className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-45 whitespace-nowrap shrink-0"
        >
          <Check className="h-3.5 w-3.5" />
          <span>Insert Block ($$...$$)</span>
        </button>
      </div>
    </div>
  );
};

interface TableTemplate {
  label: string;
  headers: string[];
  alignments: TableColumnAlign[];
  rows: string[][];
}

const EE_TABLE_TEMPLATES: TableTemplate[] = [
  {
    label: 'Circuit Params',
    headers: ['Quantity', 'Symbol', 'Equation', 'Units'],
    alignments: ['left', 'center', 'left', 'right'],
    rows: [
      ['Impedance', '$Z$', '$R + j\\omega L$', '$\\Omega$'],
      ['Admittance', '$Y$', '$G + jB$', '$\\text{S}$'],
      ['Resonant Freq', '$f_0$', '$\\frac{1}{2\\pi\\sqrt{LC}}$', '$\\text{Hz}$'],
    ],
  },
  {
    label: 'Algorithm Complexity',
    headers: ['Algorithm', 'Time Complexity', 'Space', 'EE Application'],
    alignments: ['left', 'center', 'center', 'left'],
    rows: [
      ['Dijkstra (Binary Heap)', '$O((V+E)\\log V)$', '$O(V+E)$', 'Shortest feeder / PCB routing'],
      ['Radix-2 FFT', '$O(N \\log N)$', '$O(N)$', 'Spectrum & harmonic analysis'],
      ['Sparse LU ($Y_{bus}$)', '$O(N^{1.2}\\text{--}N^{1.5})$', '$O(\\text{nnz})$', 'AC Newton-Raphson power flow'],
    ],
  },
  {
    label: 'Truth Table',
    headers: ['A', 'B', 'Carry $C_{out}$', 'Sum $S$'],
    alignments: ['center', 'center', 'center', 'center'],
    rows: [
      ['0', '0', '0', '0'],
      ['0', '1', '0', '1'],
      ['1', '0', '0', '1'],
      ['1', '1', '1', '0'],
    ],
  },
  {
    label: 'Bode Summary',
    headers: ['Term', 'Corner $\\omega_c$', 'Magnitude Slope', 'Phase Shift'],
    alignments: ['left', 'center', 'right', 'right'],
    rows: [
      ['Simple Pole', '$1 / RC$', '$-20\\text{ dB/dec}$', '$-90^{\\circ}$'],
      ['Simple Zero', '$1 / RC$', '$+20\\text{ dB/dec}$', '$+90^{\\circ}$'],
    ],
  },
];

interface TableBuilderPanelProps {
  initialTable?: ExtractedMarkdownTable | null;
  onLoadTableAtCursor: () => boolean;
  onApplyTable: (markdownTable: string, replaceRange: { start: number; end: number } | null) => void;
  onClose: () => void;
}

export const TableBuilderPanel: React.FC<TableBuilderPanelProps> = ({
  initialTable,
  onLoadTableAtCursor,
  onApplyTable,
  onClose,
}) => {
  const [headers, setHeaders] = useState<string[]>(
    initialTable?.headers ?? ['Symbol', 'Meaning', 'Equation', 'Units']
  );
  const [alignments, setAlignments] = useState<TableColumnAlign[]>(
    initialTable?.alignments ?? ['left', 'left', 'left', 'right']
  );
  const [rows, setRows] = useState<string[][]>(
    initialTable?.rows ?? [
      ['$Z(\\omega)$', 'Impedance', '$R + j\\omega L$', '$\\Omega$'],
      ['$f_0$', 'Resonant Frequency', '$\\frac{1}{2\\pi\\sqrt{LC}}$', '$\\text{Hz}$'],
    ]
  );
  const [replaceRange, setReplaceRange] = useState<{ start: number; end: number } | null>(
    initialTable ? { start: initialTable.startOffset, end: initialTable.endOffset } : null
  );
  const [cursorHint, setCursorHint] = useState<string | null>(null);

  useEffect(() => {
    if (initialTable) {
      setHeaders(initialTable.headers);
      setAlignments(initialTable.alignments);
      setRows(initialTable.rows);
      setReplaceRange({ start: initialTable.startOffset, end: initialTable.endOffset });
      setCursorHint(null);
    }
  }, [initialTable]);

  const applyTemplate = (tpl: TableTemplate) => {
    setHeaders([...tpl.headers]);
    setAlignments([...tpl.alignments]);
    setRows(tpl.rows.map((r) => [...r]));
    setReplaceRange(null);
    setCursorHint(null);
  };

  const addColumn = () => {
    const nextIdx = headers.length + 1;
    setHeaders((prev) => [...prev, `Col ${nextIdx}`]);
    setAlignments((prev) => [...prev, 'left']);
    setRows((prev) => prev.map((r) => [...r, '']));
  };

  const removeColumn = (colIdx: number) => {
    if (headers.length <= 1) return;
    setHeaders((prev) => prev.filter((_, idx) => idx !== colIdx));
    setAlignments((prev) => prev.filter((_, idx) => idx !== colIdx));
    setRows((prev) => prev.map((r) => r.filter((_, idx) => idx !== colIdx)));
  };

  const addRow = () => {
    setRows((prev) => [...prev, Array.from({ length: headers.length }, () => '')]);
  };

  const removeRow = (rowIdx: number) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((_, idx) => idx !== rowIdx));
  };

  const cycleAlignment = (colIdx: number) => {
    const order: TableColumnAlign[] = ['left', 'center', 'right'];
    setAlignments((prev) =>
      prev.map((a, idx) => {
        if (idx !== colIdx) return a;
        return order[(order.indexOf(a) + 1) % order.length];
      })
    );
  };

  const handleLoadFromCursor = () => {
    const found = onLoadTableAtCursor();
    if (!found) {
      setCursorHint('Place the text cursor inside an existing Markdown table in your note first.');
    } else {
      setCursorHint(null);
    }
  };

  const markdownTable = serializeTableToMarkdown(headers, alignments, rows);

  return (
    <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Table className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          <h4 className="text-xs font-bold text-[var(--text-primary)]">
            Interactive Table Builder
          </h4>
          {replaceRange && (
            <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
              · Editing table from note
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleLoadFromCursor}
            className="cursor-pointer rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            Load Table at Cursor
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
            title="Close Table Builder"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {cursorHint && (
        <div className="text-[11px] text-amber-700 dark:text-amber-300">{cursorHint}</div>
      )}

      {/* Templates & Grid Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[var(--text-muted)] mr-1">
            Templates:
          </span>
          {EE_TABLE_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => applyTemplate(tpl)}
              className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              {tpl.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={addColumn}
            className="cursor-pointer inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            <Columns className="h-3 w-3" />
            <span>+ Column</span>
          </button>
          <button
            type="button"
            onClick={addRow}
            className="cursor-pointer inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            <Rows className="h-3 w-3" />
            <span>+ Row</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRows((prev) => prev.map((r) => r.map(() => '')));
            }}
            className="cursor-pointer inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Clear Cells</span>
          </button>
        </div>
      </div>

      {/* Editable Grid */}
      <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/70">
              {headers.map((header, colIdx) => {
                const align = alignments[colIdx] ?? 'left';
                return (
                  <th key={colIdx} className="p-1.5 min-w-[130px] align-top">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={header}
                        onChange={(e) => {
                          const val = e.target.value;
                          setHeaders((prev) => prev.map((h, i) => (i === colIdx ? val : h)));
                        }}
                        aria-label={`Column ${colIdx + 1} header`}
                        placeholder={`Header ${colIdx + 1}`}
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-sky-500/50"
                      />
                      <button
                        type="button"
                        onClick={() => cycleAlignment(colIdx)}
                        title={`Alignment: ${align} (click to cycle)`}
                        className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                      >
                        {align === 'left' && <AlignLeft className="h-3 w-3" />}
                        {align === 'center' && <AlignCenter className="h-3 w-3" />}
                        {align === 'right' && <AlignRight className="h-3 w-3" />}
                      </button>
                      {headers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeColumn(colIdx)}
                          title="Remove column"
                          className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </th>
                );
              })}
              <th className="w-8 p-1.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {rows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                {headers.map((_, colIdx) => (
                  <td key={colIdx} className="p-1.5">
                    <input
                      type="text"
                      value={row[colIdx] ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setRows((prev) =>
                          prev.map((r, rI) =>
                            rI === rowIdx
                              ? normalizeRowCount(r, headers.length).map((c, cI) =>
                                  cI === colIdx ? val : c
                                )
                              : r
                          )
                        );
                      }}
                      aria-label={`Row ${rowIdx + 1} column ${colIdx + 1}`}
                      placeholder="Value or $TeX$"
                      className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-sky-500/50"
                    />
                  </td>
                ))}
                <td className="p-1.5 text-center">
                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRow(rowIdx)}
                      title="Remove row"
                      className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-[11px] text-[var(--text-muted)]">
          Tip: You can put inline equations like <code className="font-mono">$R + j\omega L$</code> inside any cell.
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            Cancel
          </button>

          {replaceRange ? (
            <>
              <button
                type="button"
                onClick={() => onApplyTable(markdownTable, null)}
                className="cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] whitespace-nowrap shrink-0"
              >
                Insert as New Table
              </button>
              <button
                type="button"
                onClick={() => onApplyTable(markdownTable, replaceRange)}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Update Table in Note</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onApplyTable(markdownTable, null)}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Insert Table</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
