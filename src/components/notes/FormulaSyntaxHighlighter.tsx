import React from 'react';

export interface ExtractedFormulaItem {
  id: string;
  kind: 'block' | 'inline';
  line: number;
  tex: string;
}

/**
 * Tokenizes a LaTeX / engineering math string into color-coded spans.
 * Strictly avoids altering font-weight or horizontal spacing so it aligns
 * pixel-for-pixel inside transparent-textarea syntax overlays.
 */
export function highlightTexTokens(
  tex: string,
  keyPrefix = 'tex'
): React.ReactNode[] {
  if (!tex) return [];

  const nodes: React.ReactNode[] = [];
  const tokenPattern =
    /(%[^\n]*|\$\$|\$|\\[A-Za-z]+|\\[{}$%&_#\\]|[{}[\]()]|[_^&=+\-*/<>|!]|\d+(?:\.\d+)?)/g;

  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let counter = 0;

  while ((match = tokenPattern.exec(tex)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(tex.slice(lastIdx, match.index));
    }

    const tok = match[0];
    const key = `${keyPrefix}-${counter++}`;
    let cls = '';

    if (tok.startsWith('%')) {
      cls = 'text-[var(--text-muted)] italic';
    } else if (tok === '$' || tok === '$$') {
      cls = 'text-amber-600 dark:text-amber-400';
    } else if (tok.startsWith('\\')) {
      cls =
        tok === '\\\\'
          ? 'text-violet-600 dark:text-violet-400'
          : 'text-sky-700 dark:text-sky-300';
    } else if (
      tok === '{' ||
      tok === '}' ||
      tok === '[' ||
      tok === ']' ||
      tok === '(' ||
      tok === ')'
    ) {
      cls = 'text-amber-600 dark:text-amber-400';
    } else if (/^[_^&=+\-*/<>|!]$/.test(tok)) {
      cls = 'text-violet-700 dark:text-violet-300';
    } else if (/^\d/.test(tok)) {
      cls = 'text-emerald-700 dark:text-emerald-300';
    }

    nodes.push(
      cls ? (
        <span key={key} className={cls}>
          {tok}
        </span>
      ) : (
        tok
      )
    );
    lastIdx = match.index + tok.length;
  }

  if (lastIdx < tex.length) {
    nodes.push(tex.slice(lastIdx));
  }

  return nodes;
}

const MATH_FENCE_LANGS = new Set(['math', 'latex', 'tex', 'equation', 'eq']);

function highlightInlineMarkdownLine(
  line: string,
  lineIdx: number
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern =
    /(\$\$[^$\n]*\$\$|\$[^\s$][^$\n]*?[^\s$]\$|\$[^\s$]\$|`[^`]+`|==[^=]+==|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;

  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let counter = 0;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(line.slice(lastIdx, match.index));
    }

    const tok = match[0];
    const key = `ml-${lineIdx}-${counter++}`;

    if (tok.startsWith('$$') && tok.endsWith('$$')) {
      nodes.push(
        <span key={key} className="bg-sky-500/10 rounded-[2px]">
          <span className="text-amber-600 dark:text-amber-400">$$</span>
          {highlightTexTokens(tok.slice(2, -2), `${key}-b`)}
          <span className="text-amber-600 dark:text-amber-400">$$</span>
        </span>
      );
    } else if (tok.startsWith('$') && tok.endsWith('$')) {
      nodes.push(
        <span key={key} className="bg-sky-500/10 rounded-[2px]">
          <span className="text-amber-600 dark:text-amber-400">$</span>
          {highlightTexTokens(tok.slice(1, -1), `${key}-i`)}
          <span className="text-amber-600 dark:text-amber-400">$</span>
        </span>
      );
    } else if (tok.startsWith('`') && tok.endsWith('`')) {
      nodes.push(
        <span key={key} className="bg-[var(--bg-surface-muted)] text-emerald-700 dark:text-emerald-300 rounded-[2px]">
          {tok}
        </span>
      );
    } else if (tok.startsWith('==') && tok.endsWith('==')) {
      nodes.push(
        <span key={key} className="bg-amber-300/35 dark:bg-amber-500/25 text-[var(--text-primary)] rounded-[2px]">
          {tok}
        </span>
      );
    } else if (tok.startsWith('**') && tok.endsWith('**')) {
      nodes.push(
        <span key={key} className="text-[var(--text-primary)]">
          <span className="text-[var(--text-muted)]">**</span>
          <span>{tok.slice(2, -2)}</span>
          <span className="text-[var(--text-muted)]">**</span>
        </span>
      );
    } else if (tok.startsWith('[')) {
      nodes.push(
        <span key={key} className="text-sky-700 dark:text-sky-400">
          {tok}
        </span>
      );
    } else {
      nodes.push(tok);
    }

    lastIdx = match.index + tok.length;
  }

  if (lastIdx < line.length) {
    nodes.push(line.slice(lastIdx));
  }

  return nodes;
}

/**
 * Highlights raw Markdown with first-class LaTeX formula syntax coloring for
 * $$...$$ display blocks, ```math / ```latex fences, and $...$ inline math.
 * Keeps strictly uniform character metrics for textarea overlay synchronization.
 */
export function highlightMarkdownWithFormulas(
  markdown: string
): React.ReactNode[] {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const output: React.ReactNode[] = [];

  let inDollarBlock = false;
  let inFence = false;
  let inMathFence = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    const newlineSuffix = i < lines.length - 1 ? '\n' : '';

    // Handle multi-line $$...$$ blocks
    if (!inFence && trimmed.startsWith('$$')) {
      const rest = trimmed.slice(2);
      if (rest.trim().endsWith('$$') && rest.trim().length >= 2) {
        output.push(
          <span key={`ln-${i}`} className="bg-sky-500/8">
            {highlightInlineMarkdownLine(line, i)}
          </span>
        );
        if (newlineSuffix) output.push(newlineSuffix);
        continue;
      }

      inDollarBlock = !inDollarBlock;
      output.push(
        <span key={`ln-${i}`} className="bg-sky-500/8">
          {highlightTexTokens(line, `db-${i}`)}
        </span>
      );
      if (newlineSuffix) output.push(newlineSuffix);
      continue;
    }

    if (inDollarBlock) {
      output.push(
        <span key={`ln-${i}`} className="bg-sky-500/8">
          {highlightTexTokens(line, `db-${i}`)}
        </span>
      );
      if (newlineSuffix) output.push(newlineSuffix);
      continue;
    }

    // Handle ``` fences (math/latex/tex vs general code)
    if (trimmed.startsWith('```')) {
      if (!inFence) {
        const lang = trimmed.slice(3).trim().toLowerCase();
        inFence = true;
        inMathFence = MATH_FENCE_LANGS.has(lang);
      } else {
        inFence = false;
        inMathFence = false;
      }
      output.push(
        <span key={`ln-${i}`} className="text-amber-600 dark:text-amber-400">
          {line}
        </span>
      );
      if (newlineSuffix) output.push(newlineSuffix);
      continue;
    }

    if (inFence) {
      output.push(
        inMathFence ? (
          <span key={`ln-${i}`} className="bg-sky-500/8">
            {highlightTexTokens(line, `mf-${i}`)}
          </span>
        ) : (
          <span key={`ln-${i}`} className="text-emerald-700 dark:text-emerald-300">
            {line}
          </span>
        )
      );
      if (newlineSuffix) output.push(newlineSuffix);
      continue;
    }

    // Headings, blockquotes, lists, and table rows
    if (/^#{1,4}\s+/.test(trimmed)) {
      const m = line.match(/^(\s*#{1,4}\s+)(.*)$/);
      output.push(
        <span key={`ln-${i}`}>
          <span className="text-sky-600 dark:text-sky-400">{m?.[1]}</span>
          <span className="text-[var(--text-primary)]">
            {highlightInlineMarkdownLine(m?.[2] ?? '', i)}
          </span>
        </span>
      );
    } else if (trimmed.startsWith('>')) {
      output.push(
        <span key={`ln-${i}`} className="text-[var(--text-muted)]">
          {highlightInlineMarkdownLine(line, i)}
        </span>
      );
    } else if (/^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(trimmed)) {
      output.push(
        <span key={`ln-${i}`} className="text-amber-600 dark:text-amber-400">
          {line}
        </span>
      );
    } else {
      output.push(
        <React.Fragment key={`ln-${i}`}>
          {highlightInlineMarkdownLine(line, i)}
        </React.Fragment>
      );
    }

    if (newlineSuffix) output.push(newlineSuffix);
  }

  return output;
}

/**
 * Lightweight syntax highlighter for fenced code blocks inside MarkdownRenderer.
 */
export function highlightCodeTokens(
  code: string,
  lang?: string
): React.ReactNode[] {
  const cleanLang = (lang || '').toLowerCase();
  if (MATH_FENCE_LANGS.has(cleanLang)) {
    return highlightTexTokens(code, 'code-tex');
  }

  const nodes: React.ReactNode[] = [];
  const pattern =
    /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:const|let|var|function|return|if|else|for|while|import|from|export|def|class|struct|int|float|double|void|unsigned|uint8_t|uint16_t|uint32_t|true|false|null|None|end|disp|plot|figure|xlabel|ylabel|title)\b|\b\d+(?:\.\d+)?\b)/g;

  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let counter = 0;

  while ((match = pattern.exec(code)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(code.slice(lastIdx, match.index));
    }

    const tok = match[0];
    const key = `cd-${counter++}`;
    let cls = '';

    if (tok.startsWith('//') || tok.startsWith('#') || tok.startsWith('/*')) {
      cls = 'text-[var(--text-muted)] italic';
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      cls = 'text-emerald-700 dark:text-emerald-300';
    } else if (/^\d/.test(tok)) {
      cls = 'text-amber-700 dark:text-amber-300';
    } else {
      cls = 'text-sky-700 dark:text-sky-300 font-medium';
    }

    nodes.push(
      <span key={key} className={cls}>
        {tok}
      </span>
    );
    lastIdx = match.index + tok.length;
  }

  if (lastIdx < code.length) {
    nodes.push(code.slice(lastIdx));
  }

  return nodes;
}

/**
 * Extracts all block ($$...$$ / math fences) and inline ($...$) formulas
 * from a Markdown note for quick inspection & Formula Studio editing.
 */
export function extractFormulasFromMarkdown(
  markdown: string
): ExtractedFormulaItem[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const formulas: ExtractedFormulaItem[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();

    if (trimmed.startsWith('$$')) {
      const startLine = i + 1;
      const rest = trimmed.slice(2);
      if (rest.trim().endsWith('$$') && rest.trim().length > 2) {
        const tex = rest.trim().slice(0, -2).trim();
        if (tex) {
          formulas.push({
            id: `f-${startLine}-${formulas.length}`,
            kind: 'block',
            line: startLine,
            tex,
          });
        }
        i += 1;
        continue;
      }

      const eqLines: string[] = [];
      if (rest.trim()) eqLines.push(rest.trim());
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
      const tex = eqLines.join('\n').trim();
      if (tex) {
        formulas.push({
          id: `f-${startLine}-${formulas.length}`,
          kind: 'block',
          line: startLine,
          tex,
        });
      }
      continue;
    }

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim().toLowerCase();
      const startLine = i + 1;
      const bodyLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        bodyLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i += 1;
      }
      if (MATH_FENCE_LANGS.has(lang)) {
        const tex = bodyLines.join('\n').trim();
        if (tex) {
          formulas.push({
            id: `f-${startLine}-${formulas.length}`,
            kind: 'block',
            line: startLine,
            tex,
          });
        }
      }
      continue;
    }

    // Extract inline $...$ formulas from regular lines (ignoring backtick code)
    const withoutCode = lines[i].replace(/`[^`]+`/g, '');
    const inlinePattern = /\$[^\s$][^$\n]*?[^\s$]\$|\$[^\s$]\$/g;
    let m: RegExpExecArray | null;
    while ((m = inlinePattern.exec(withoutCode)) !== null) {
      const tex = m[0].slice(1, -1).trim();
      if (tex) {
        formulas.push({
          id: `f-${i + 1}-${formulas.length}`,
          kind: 'inline',
          line: i + 1,
          tex,
        });
      }
    }

    i += 1;
  }

  return formulas;
}
