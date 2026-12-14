import React from 'react';
import { FormulaBlock, InlineFormula } from './FormulaRenderer';
import { highlightCodeTokens } from './FormulaSyntaxHighlighter';
import { InteractiveMarkdownTable, TableColumnAlign } from './InteractiveMarkdownTable';

interface MarkdownRendererProps {
  markdown: string;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern =
    /(==[^=]+==|\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|`[^`]+`|\$[^\s$][^$\n]*?[^\s$]\$|\$[^\s$]\$|\[[^\]]+\]\([^)]+\))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    const key = `md-in-${keyCounter++}`;

    if (token.startsWith('==') && token.endsWith('==')) {
      nodes.push(
        <mark
          key={key}
          className="rounded-xs bg-amber-200/85 dark:bg-amber-500/30 px-1 py-0.5 text-[var(--text-primary)] font-medium"
        >
          {renderInlineMarkdown(token.slice(2, -2))}
        </mark>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-[var(--text-primary)]">
          {renderInlineMarkdown(token.slice(2, -2))}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic">
          {renderInlineMarkdown(token.slice(1, -1))}
        </em>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={key} className="line-through text-[var(--text-muted)]">
          {renderInlineMarkdown(token.slice(2, -2))}
        </del>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-primary)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      nodes.push(<InlineFormula key={key} tex={token.slice(1, -1)} />);
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch && isSafeHttpUrl(linkMatch[2].trim())) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2].trim()}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-sky-700 dark:text-sky-400 underline underline-offset-2 hover:text-sky-800 dark:hover:text-sky-300"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }
  return nodes;
}

export function isMarkdownTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(trimmed);
}

export function splitMarkdownTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let current = '';
  let inBackticks = false;
  let inMath = false;

  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === '\\' && i + 1 < trimmed.length && trimmed[i + 1] === '|') {
      current += '|';
      i += 1;
      continue;
    }
    if (ch === '`') {
      inBackticks = !inBackticks;
      current += ch;
      continue;
    }
    if (ch === '$' && !inBackticks) {
      inMath = !inMath;
      current += ch;
      continue;
    }
    if (ch === '|' && !inBackticks && !inMath) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

export function parseMarkdownTableAlignments(separatorLine: string): TableColumnAlign[] {
  return splitMarkdownTableRow(separatorLine).map((cell) => {
    const c = cell.trim();
    if (c.startsWith(':') && c.endsWith(':')) return 'center';
    if (c.endsWith(':')) return 'right';
    return 'left';
  });
}

const MATH_FENCE_LANGS = new Set(['math', 'latex', 'tex', 'equation', 'eq']);

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ markdown }) => {
  if (!markdown.trim()) {
    return (
      <p className="text-sm italic text-[var(--text-muted)]">
        Nothing written yet. Switch to Write or Split view to start adding formulas, tables, or revision summaries.
      </p>
    );
  }

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Display formula block: $$ ... $$ (single-line or multi-line)
    if (trimmed.startsWith('$$')) {
      const restOfOpening = trimmed.slice(2);
      if (restOfOpening.trim().endsWith('$$') && restOfOpening.trim().length > 2) {
        const inlineBlockTex = restOfOpening.trim().slice(0, -2).trim();
        blocks.push(<FormulaBlock key={`b-${blockKey++}`} tex={inlineBlockTex} />);
        i += 1;
        continue;
      }

      const eqLines: string[] = [];
      if (restOfOpening.trim()) eqLines.push(restOfOpening.trim());
      i += 1;
      while (i < lines.length && !lines[i].trim().endsWith('$$')) {
        eqLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().endsWith('$$')) {
        const beforeClose = lines[i].trim().slice(0, -2).trim();
        if (beforeClose) eqLines.push(beforeClose);
        i += 1;
      }
      blocks.push(<FormulaBlock key={`b-${blockKey++}`} tex={eqLines.join('\n')} />);
      continue;
    }

    // Fenced code block or math/equation fence
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i += 1;
      }

      if (MATH_FENCE_LANGS.has(lang.toLowerCase())) {
        blocks.push(
          <FormulaBlock
            key={`b-${blockKey++}`}
            tex={codeLines.join('\n')}
            label={lang.toLowerCase() === 'equation' ? 'Engineering Equation' : `Formula (${lang})`}
          />
        );
      } else {
        blocks.push(
          <div
            key={`b-${blockKey++}`}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] overflow-x-auto"
          >
            {lang && (
              <div className="border-b border-[var(--border-subtle)] px-3 py-1 font-mono text-[11px] text-[var(--text-muted)]">
                {lang}
              </div>
            )}
            <pre className="p-3.5 font-mono text-xs leading-relaxed text-[var(--text-primary)] whitespace-pre overflow-x-auto">
              <code>{highlightCodeTokens(codeLines.join('\n'), lang)}</code>
            </pre>
          </div>
        );
      }
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`b-${blockKey++}`} className="border-t border-[var(--border-subtle)] my-4" />);
      i += 1;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = renderInlineMarkdown(headingMatch[2]);
      if (level === 1) {
        blocks.push(
          <h1 key={`b-${blockKey++}`} className="text-xl font-bold text-[var(--text-primary)] pt-2">
            {content}
          </h1>
        );
      } else if (level === 2) {
        blocks.push(
          <h2 key={`b-${blockKey++}`} className="text-lg font-bold text-[var(--text-primary)] pt-2 border-b border-[var(--border-subtle)] pb-1">
            {content}
          </h2>
        );
      } else if (level === 3) {
        blocks.push(
          <h3 key={`b-${blockKey++}`} className="text-base font-semibold text-[var(--text-primary)] pt-1.5">
            {content}
          </h3>
        );
      } else {
        blocks.push(
          <h4 key={`b-${blockKey++}`} className="text-sm font-semibold text-[var(--text-primary)] pt-1">
            {content}
          </h4>
        );
      }
      i += 1;
      continue;
    }

    // Interactive Markdown Table
    if (trimmed.includes('|') && i + 1 < lines.length && isMarkdownTableSeparator(lines[i + 1])) {
      const headerCells = splitMarkdownTableRow(trimmed);
      const alignments = parseMarkdownTableAlignments(lines[i + 1]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitMarkdownTableRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <InteractiveMarkdownTable
          key={`b-${blockKey++}`}
          headers={headerCells}
          alignments={alignments}
          rows={rows}
          renderCell={renderInlineMarkdown}
        />
      );
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`b-${blockKey++}`}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-4 py-3 text-sm text-[var(--text-secondary)] space-y-1"
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi}>{renderInlineMarkdown(ql)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const items: { text: string; checked: boolean | null }[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const rawItem = lines[i].replace(/^\s*[-*+]\s+/, '');
        const taskMatch = rawItem.match(/^\[( |x|X)\]\s+(.*)$/);
        if (taskMatch) {
          items.push({
            checked: taskMatch[1].toLowerCase() === 'x',
            text: taskMatch[2],
          });
        } else {
          items.push({ checked: null, text: rawItem });
        }
        i += 1;
      }
      blocks.push(
        <ul key={`b-${blockKey++}`} className="space-y-1.5 text-sm text-[var(--text-secondary)] pl-5 list-disc">
          {items.map((it, idx) => (
            <li key={idx} className={it.checked !== null ? 'list-none -ml-5 flex items-start gap-2' : ''}>
              {it.checked !== null && (
                <input
                  type="checkbox"
                  readOnly
                  checked={it.checked}
                  aria-label="Task item status"
                  className="mt-1 h-3.5 w-3.5 rounded accent-sky-600"
                />
              )}
              <span className={it.checked ? 'line-through text-[var(--text-muted)]' : ''}>
                {renderInlineMarkdown(it.text)}
              </span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`b-${blockKey++}`} className="space-y-1.5 text-sm text-[var(--text-secondary)] pl-5 list-decimal">
          {items.map((it, idx) => (
            <li key={idx}>{renderInlineMarkdown(it)}</li>
          ))}
        </ol>
      );
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('$$') &&
      !lines[i].trim().startsWith('>') &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isMarkdownTableSeparator(lines[i + 1])) &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <p key={`b-${blockKey++}`} className="text-sm leading-relaxed text-[var(--text-secondary)]">
        {renderInlineMarkdown(paraLines.join(' '))}
      </p>
    );
  }

  return <div className="space-y-3.5">{blocks}</div>;
};
