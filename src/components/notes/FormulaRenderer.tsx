import React, { useState } from 'react';
import { Check, Code, Copy, Columns2, Eye } from 'lucide-react';
import { highlightTexTokens } from './FormulaSyntaxHighlighter';

interface FormulaRendererProps {
  tex: string;
  display?: boolean;
}

const GREEK_AND_SYMBOLS: Record<string, string> = {
  // Lowercase Greek
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ϵ',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  vartheta: 'ϑ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  varpi: 'ϖ',
  rho: 'ρ',
  varrho: 'ϱ',
  sigma: 'σ',
  varsigma: 'ς',
  tau: 'τ',
  upsilon: 'υ',
  phi: 'ϕ',
  varphi: 'φ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  // Uppercase Greek
  Gamma: 'Γ',
  Delta: 'Δ',
  Theta: 'Θ',
  Lambda: 'Λ',
  Xi: 'Ξ',
  Pi: 'Π',
  Sigma: 'Σ',
  Upsilon: 'Υ',
  Phi: 'Φ',
  Psi: 'Ψ',
  Omega: 'Ω',
  // Operators & Relations
  times: '×',
  cdot: '·',
  div: '÷',
  pm: '±',
  mp: '∓',
  ast: '∗',
  star: '⋆',
  circ: '∘',
  bullet: '•',
  oplus: '⊕',
  otimes: '⊗',
  odot: '⊙',
  approx: '≈',
  simeq: '≃',
  cong: '≅',
  equiv: '≡',
  neq: '≠',
  ne: '≠',
  le: '≤',
  leq: '≤',
  ge: '≥',
  geq: '≥',
  ll: '≪',
  gg: '≫',
  propto: '∝',
  sim: '∼',
  perp: '⊥',
  parallel: '∥',
  angle: '∠',
  measuredangle: '∡',
  degree: '°',
  // Calculus, Logic & Sets
  infty: '∞',
  partial: '∂',
  nabla: '∇',
  forall: '∀',
  exists: '∃',
  nexists: '∄',
  in: '∈',
  notin: '∉',
  ni: '∋',
  subset: '⊂',
  subseteq: '⊆',
  supset: '⊃',
  supseteq: '⊇',
  cup: '∪',
  cap: '∩',
  emptyset: '∅',
  varnothing: '∅',
  land: '∧',
  lor: '∨',
  neg: '¬',
  lnot: '¬',
  therefore: '∴',
  because: '∵',
  // Arrows
  to: '→',
  rightarrow: '→',
  gets: '←',
  leftarrow: '←',
  leftrightarrow: '↔',
  Rightarrow: '⇒',
  Leftarrow: '⇐',
  Leftrightarrow: '⇔',
  iff: '⟺',
  implies: '⟹',
  mapsto: '↦',
  uparrow: '↑',
  downarrow: '↓',
  // Misc
  ell: 'ℓ',
  hbar: 'ℏ',
  Re: 'ℜ',
  Im: 'ℑ',
  dots: '…',
  ldots: '…',
  cdots: '⋯',
  vdots: '⋮',
  ddots: '⋱',
  prime: '′',
};

const BIG_OPERATORS: Record<string, string> = {
  sum: '∑',
  prod: '∏',
  coprod: '∐',
  int: '∫',
  iint: '∬',
  iiint: '∭',
  oint: '∮',
  bigcup: '⋃',
  bigcap: '⋂',
  bigoplus: '⨁',
  bigotimes: '⨂',
};

const FUNCTION_NAMES = new Set([
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'arcsin',
  'arccos',
  'arctan',
  'sinh',
  'cosh',
  'tanh',
  'log',
  'ln',
  'lg',
  'exp',
  'det',
  'rank',
  'dim',
  'arg',
  'lim',
  'sup',
  'inf',
  'max',
  'min',
  'gcd',
  'lcm',
  'mod',
  'Pr',
]);

const TEXT_STYLES = new Set([
  'text',
  'textrm',
  'textup',
  'mathrm',
  'mathbf',
  'boldsymbol',
  'mathit',
  'mathcal',
  'mathbb',
  'mathsf',
  'mathtt',
  'operatorname',
]);

const ACCENTS: Record<string, string> = {
  hat: '\u0302',
  widehat: '\u0302',
  bar: '\u0304',
  overline: '\u0304',
  tilde: '\u0303',
  widetilde: '\u0303',
  dot: '\u0307',
  ddot: '\u0308',
  vec: '\u20D7',
};

type MathNode =
  | { type: 'text'; value: string; style?: 'roman' | 'bold' | 'mono' | 'italic' }
  | { type: 'op'; value: string }
  | { type: 'group'; items: MathNode[] }
  | { type: 'frac'; num: MathNode; den: MathNode }
  | { type: 'sqrt'; body: MathNode; index?: MathNode }
  | { type: 'script'; base: MathNode; sub?: MathNode; sup?: MathNode; stacked?: boolean }
  | { type: 'accent'; symbol: string; body: MathNode; overline?: boolean; vec?: boolean }
  | { type: 'delim'; left: string; right: string; body: MathNode }
  | { type: 'matrix'; env: string; rows: MathNode[][] }
  | { type: 'space'; width: string };

interface ParserState {
  src: string;
  pos: number;
}

function skipWs(state: ParserState) {
  while (state.pos < state.src.length && /\s/.test(state.src[state.pos])) {
    state.pos += 1;
  }
}

function readBracedRaw(state: ParserState): string {
  skipWs(state);
  if (state.src[state.pos] !== '{') return '';
  state.pos += 1;
  let depth = 1;
  let out = '';
  while (state.pos < state.src.length && depth > 0) {
    const ch = state.src[state.pos];
    if (ch === '\\' && state.pos + 1 < state.src.length) {
      out += ch + state.src[state.pos + 1];
      state.pos += 2;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') depth -= 1;
    if (depth > 0) out += ch;
    state.pos += 1;
  }
  return out;
}

function readOptionalBracketRaw(state: ParserState): string | undefined {
  skipWs(state);
  if (state.src[state.pos] !== '[') return undefined;
  state.pos += 1;
  let depth = 1;
  let out = '';
  while (state.pos < state.src.length && depth > 0) {
    const ch = state.src[state.pos];
    if (ch === '[') depth += 1;
    else if (ch === ']') depth -= 1;
    if (depth > 0) out += ch;
    state.pos += 1;
  }
  return out;
}

function readCommandName(state: ParserState): string {
  // Assumes state.src[state.pos] === '\\'
  state.pos += 1;
  if (state.pos >= state.src.length) return '';
  const first = state.src[state.pos];
  if (!/[A-Za-z]/.test(first)) {
    state.pos += 1;
    return first;
  }
  let name = '';
  while (state.pos < state.src.length && /[A-Za-z]/.test(state.src[state.pos])) {
    name += state.src[state.pos];
    state.pos += 1;
  }
  return name;
}

function readDelimToken(state: ParserState): string {
  skipWs(state);
  if (state.pos >= state.src.length) return '';
  const ch = state.src[state.pos];
  if (ch === '\\') {
    const cmd = readCommandName(state);
    if (cmd === '{' || cmd === 'lbrace') return '{';
    if (cmd === '}' || cmd === 'rbrace') return '}';
    if (cmd === '|') return '‖';
    if (cmd === 'langle') return '⟨';
    if (cmd === 'rangle') return '⟩';
    if (cmd === 'lfloor') return '⌊';
    if (cmd === 'rfloor') return '⌋';
    if (cmd === 'lceil') return '⌈';
    if (cmd === 'rceil') return '⌉';
    return GREEK_AND_SYMBOLS[cmd] ?? '';
  }
  state.pos += 1;
  return ch === '.' ? '' : ch;
}

function parseAtom(state: ParserState): MathNode {
  skipWs(state);
  if (state.pos >= state.src.length) {
    return { type: 'text', value: '' };
  }

  const ch = state.src[state.pos];

  if (ch === '{') {
    const inner = readBracedRaw(state);
    return parseExpression(inner);
  }

  if (ch === '\\') {
    const cmd = readCommandName(state);

    if (cmd === ',' || cmd === 'thinspace') return { type: 'space', width: '0.18em' };
    if (cmd === ':' || cmd === ';') return { type: 'space', width: '0.28em' };
    if (cmd === 'quad') return { type: 'space', width: '0.9em' };
    if (cmd === 'qquad') return { type: 'space', width: '1.6em' };
    if (cmd === '!') return { type: 'space', width: '0' };
    if (cmd === ' ') return { type: 'space', width: '0.28em' };
    if (cmd === '{' || cmd === '}' || cmd === '%' || cmd === '$' || cmd === '&' || cmd === '#') {
      return { type: 'text', value: cmd, style: 'roman' };
    }
    if (cmd === '|') return { type: 'text', value: '‖', style: 'roman' };

    if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
      const num = parseAtom(state);
      const den = parseAtom(state);
      return { type: 'frac', num, den };
    }

    if (cmd === 'sqrt') {
      const idxRaw = readOptionalBracketRaw(state);
      const body = parseAtom(state);
      return {
        type: 'sqrt',
        body,
        index: idxRaw ? parseExpression(idxRaw) : undefined,
      };
    }

    if (cmd in ACCENTS) {
      const body = parseAtom(state);
      return {
        type: 'accent',
        symbol: ACCENTS[cmd],
        body,
        overline: cmd === 'bar' || cmd === 'overline',
        vec: cmd === 'vec',
      };
    }

    if (TEXT_STYLES.has(cmd)) {
      const rawText = readBracedRaw(state);
      if (cmd === 'mathbf' || cmd === 'boldsymbol') {
        const inner = parseExpression(rawText);
        return { type: 'group', items: [{ ...inner, ...(inner.type === 'text' ? { style: 'bold' } : {}) }] };
      }
      const style: 'roman' | 'bold' | 'mono' | 'italic' =
        cmd === 'mathtt'
          ? 'mono'
          : cmd === 'mathit'
          ? 'italic'
          : 'roman';
      return { type: 'text', value: rawText, style };
    }

    if (cmd === 'left') {
      const left = readDelimToken(state);
      let depth = 1;
      let inner = '';
      let right = '';
      while (state.pos < state.src.length && depth > 0) {
        if (state.src.startsWith('\\left', state.pos) && !/[A-Za-z]/.test(state.src[state.pos + 5] || '')) {
          depth += 1;
          inner += '\\left';
          state.pos += 5;
          continue;
        }
        if (state.src.startsWith('\\right', state.pos) && !/[A-Za-z]/.test(state.src[state.pos + 6] || '')) {
          depth -= 1;
          state.pos += 6;
          if (depth === 0) {
            right = readDelimToken(state);
            break;
          }
          inner += '\\right';
          continue;
        }
        inner += state.src[state.pos];
        state.pos += 1;
      }
      return {
        type: 'delim',
        left,
        right,
        body: parseExpression(inner),
      };
    }

    if (cmd === 'begin') {
      const env = readBracedRaw(state).trim();
      const endMarker = `\\end{${env}}`;
      const endIdx = state.src.indexOf(endMarker, state.pos);
      const rawBody =
        endIdx >= 0 ? state.src.slice(state.pos, endIdx) : state.src.slice(state.pos);
      state.pos = endIdx >= 0 ? endIdx + endMarker.length : state.src.length;

      const rowStrings = rawBody.split(/\\\\/);
      const rows = rowStrings
        .map((r) => r.trim())
        .filter((r, idx, arr) => r.length > 0 || idx < arr.length - 1)
        .map((rowStr) => rowStr.split('&').map((cell) => parseExpression(cell)));
      return { type: 'matrix', env, rows };
    }

    if (cmd in BIG_OPERATORS) {
      return { type: 'op', value: BIG_OPERATORS[cmd] };
    }

    if (FUNCTION_NAMES.has(cmd)) {
      return { type: 'text', value: cmd, style: 'roman' };
    }

    if (cmd in GREEK_AND_SYMBOLS) {
      return { type: 'text', value: GREEK_AND_SYMBOLS[cmd], style: 'roman' };
    }

    if (cmd === 'tag') {
      const tagVal = readBracedRaw(state);
      return { type: 'text', value: ` (${tagVal})`, style: 'roman' };
    }

    return { type: 'text', value: cmd, style: 'roman' };
  }

  // Numbers & punctuation vs italic math identifiers
  if (/[0-9.,;:!?()[\]|/+=<>*-]/.test(ch)) {
    state.pos += 1;
    if (ch === '-') return { type: 'text', value: '−', style: 'roman' };
    return { type: 'text', value: ch, style: 'roman' };
  }

  state.pos += 1;
  return { type: 'text', value: ch, style: /[A-Za-z]/.test(ch) ? 'italic' : 'roman' };
}

function parseExpression(src: string): MathNode {
  const state: ParserState = { src, pos: 0 };
  const items: MathNode[] = [];

  while (state.pos < state.src.length) {
    skipWs(state);
    if (state.pos >= state.src.length) break;

    // Ignore stray closing brace
    if (state.src[state.pos] === '}') {
      state.pos += 1;
      continue;
    }

    // Handle explicit line breaks outside environments
    if (state.src.startsWith('\\\\', state.pos)) {
      state.pos += 2;
      items.push({ type: 'space', width: '0.8em' });
      continue;
    }

    const base = parseAtom(state);
    let sub: MathNode | undefined;
    let sup: MathNode | undefined;

    while (true) {
      skipWs(state);
      if (state.src[state.pos] === '_' && !sub) {
        state.pos += 1;
        sub = parseAtom(state);
      } else if (state.src[state.pos] === '^' && !sup) {
        state.pos += 1;
        sup = parseAtom(state);
      } else if (state.src[state.pos] === "'") {
        state.pos += 1;
        sup = sup
          ? { type: 'group', items: [sup, { type: 'text', value: '′', style: 'roman' }] }
          : { type: 'text', value: '′', style: 'roman' };
      } else {
        break;
      }
    }

    if (sub || sup) {
      const stacked =
        base.type === 'op' || (base.type === 'text' && base.value === 'lim');
      items.push({ type: 'script', base, sub, sup, stacked });
    } else {
      items.push(base);
    }
  }

  return items.length === 1 ? items[0] : { type: 'group', items };
}

function renderMathNode(node: MathNode, keyPrefix: string): React.ReactNode {
  switch (node.type) {
    case 'space':
      return (
        <span
          key={keyPrefix}
          aria-hidden="true"
          style={{ display: 'inline-block', width: node.width }}
        />
      );

    case 'text': {
      if (!node.value) return null;
      const cls =
        node.style === 'bold'
          ? 'font-semibold not-italic'
          : node.style === 'mono'
          ? 'font-mono not-italic text-[0.9em]'
          : node.style === 'italic'
          ? 'italic'
          : 'not-italic';
      const spaced =
        ['=', '+', '−', '→', '⇒', '⇔', '≤', '≥', '≈', '≠', '∝', '×', '÷'].includes(
          node.value
        )
          ? `px-[0.18em] ${cls}`
          : cls;
      return (
        <span key={keyPrefix} className={spaced}>
          {node.value}
        </span>
      );
    }

    case 'op':
      return (
        <span key={keyPrefix} className="not-italic text-[1.28em] leading-none px-[0.12em]">
          {node.value}
        </span>
      );

    case 'group':
      return (
        <span key={keyPrefix} className="inline-flex items-baseline flex-wrap">
          {node.items.map((item, idx) => renderMathNode(item, `${keyPrefix}-${idx}`))}
        </span>
      );

    case 'frac':
      return (
        <span
          key={keyPrefix}
          className="inline-flex flex-col items-center align-middle mx-[0.22em] text-[0.86em] leading-tight"
        >
          <span className="px-1 pb-[1px] border-b border-current">
            {renderMathNode(node.num, `${keyPrefix}-n`)}
          </span>
          <span className="px-1 pt-[2px]">
            {renderMathNode(node.den, `${keyPrefix}-d`)}
          </span>
        </span>
      );

    case 'sqrt':
      return (
        <span key={keyPrefix} className="inline-flex items-baseline mx-[0.1em]">
          {node.index && (
            <sup className="text-[0.65em] mr-[1px] not-italic">
              {renderMathNode(node.index, `${keyPrefix}-idx`)}
            </sup>
          )}
          <span aria-hidden="true" className="not-italic text-[1.08em] leading-none select-none">
            √
          </span>
          <span className="border-t border-current pl-[0.12em] pr-[0.18em] pt-[1px]">
            {renderMathNode(node.body, `${keyPrefix}-b`)}
          </span>
        </span>
      );

    case 'accent': {
      if (node.overline) {
        return (
          <span key={keyPrefix} className="inline-block border-t border-current pt-[1px]">
            {renderMathNode(node.body, `${keyPrefix}-o`)}
          </span>
        );
      }
      if (node.vec) {
        return (
          <span key={keyPrefix} className="inline-flex flex-col items-center leading-none">
            <span aria-hidden="true" className="text-[0.62em] -mb-[0.2em] not-italic">
              →
            </span>
            <span>{renderMathNode(node.body, `${keyPrefix}-v`)}</span>
          </span>
        );
      }
      return (
        <span key={keyPrefix} className="inline-flex items-baseline">
          {renderMathNode(node.body, `${keyPrefix}-a`)}
          <span aria-hidden="true">{node.symbol}</span>
        </span>
      );
    }

    case 'script':
      if (node.stacked) {
        return (
          <span
            key={keyPrefix}
            className="inline-flex flex-col items-center align-middle mx-[0.16em] leading-none"
          >
            {node.sup && (
              <span className="text-[0.65em] pb-[2px] not-italic">
                {renderMathNode(node.sup, `${keyPrefix}-sup`)}
              </span>
            )}
            <span>{renderMathNode(node.base, `${keyPrefix}-base`)}</span>
            {node.sub && (
              <span className="text-[0.65em] pt-[2px] not-italic">
                {renderMathNode(node.sub, `${keyPrefix}-sub`)}
              </span>
            )}
          </span>
        );
      }
      return (
        <span key={keyPrefix} className="inline-flex items-baseline">
          {renderMathNode(node.base, `${keyPrefix}-base`)}
          {node.sub && node.sup ? (
            <span className="inline-flex flex-col text-[0.7em] leading-none ml-[1px] align-middle">
              <span>{renderMathNode(node.sup, `${keyPrefix}-sup`)}</span>
              <span className="mt-[1px]">{renderMathNode(node.sub, `${keyPrefix}-sub`)}</span>
            </span>
          ) : (
            <>
              {node.sub && (
                <sub className="text-[0.72em] leading-none ml-[1px]">
                  {renderMathNode(node.sub, `${keyPrefix}-sub`)}
                </sub>
              )}
              {node.sup && (
                <sup className="text-[0.72em] leading-none ml-[1px]">
                  {renderMathNode(node.sup, `${keyPrefix}-sup`)}
                </sup>
              )}
            </>
          )}
        </span>
      );

    case 'delim':
      return (
        <span key={keyPrefix} className="inline-flex items-baseline">
          {node.left && (
            <span className="not-italic text-[1.12em] pr-[0.06em]">{node.left}</span>
          )}
          {renderMathNode(node.body, `${keyPrefix}-body`)}
          {node.right && (
            <span className="not-italic text-[1.12em] pl-[0.06em]">{node.right}</span>
          )}
        </span>
      );

    case 'matrix': {
      const leftBracket =
        node.env === 'pmatrix'
          ? '('
          : node.env === 'vmatrix'
          ? '|'
          : node.env === 'cases'
          ? '{'
          : node.env === 'aligned' || node.env === 'align'
          ? ''
          : '[';
      const rightBracket =
        node.env === 'pmatrix'
          ? ')'
          : node.env === 'vmatrix'
          ? '|'
          : node.env === 'cases' || node.env === 'aligned' || node.env === 'align'
          ? ''
          : ']';

      return (
        <span
          key={keyPrefix}
          className="inline-flex items-center align-middle mx-[0.2em]"
        >
          {leftBracket && (
            <span
              aria-hidden="true"
              className="not-italic font-light text-[2em] leading-none pr-1 select-none"
            >
              {leftBracket}
            </span>
          )}
          <span className="inline-grid gap-x-3 gap-y-1">
            {node.rows.map((row, ri) => (
              <span key={ri} className="flex items-baseline justify-start gap-3">
                {row.map((cell, ci) => (
                  <span key={ci} className="min-w-[1.1em] text-center">
                    {renderMathNode(cell, `${keyPrefix}-r${ri}c${ci}`)}
                  </span>
                ))}
              </span>
            ))}
          </span>
          {rightBracket && (
            <span
              aria-hidden="true"
              className="not-italic font-light text-[2em] leading-none pl-1 select-none"
            >
              {rightBracket}
            </span>
          )}
        </span>
      );
    }
  }
}

export const InlineFormula: React.FC<FormulaRendererProps> = ({ tex }) => {
  const ast = parseExpression(tex);
  return (
    <span
      className="inline-flex items-baseline font-serif text-[1.02em] text-[var(--text-primary)] px-0.5 tabular-nums"
      aria-label={tex}
    >
      {renderMathNode(ast, 'in')}
    </span>
  );
};

export const FormulaBlock: React.FC<{ tex: string; label?: string }> = ({ tex, label }) => {
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<'rendered' | 'tex' | 'split'>('rendered');

  const normalized = tex.replace(/\r\n/g, '\n').trim();
  const hasEnvironment = /\\begin\{(bmatrix|pmatrix|vmatrix|cases|aligned|align)\}/.test(
    normalized
  );

  // Split multi-line display equations on \\ unless inside a matrix/aligned environment
  const lines = hasEnvironment
    ? [normalized]
    : normalized
        .split(/\\\\|\n/)
        .map((l) => l.trim())
        .filter(Boolean);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(normalized);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard fallback ignored quietly
    }
  };

  const renderedBody = (
    <div className="px-4 py-4 overflow-x-auto flex flex-col items-center justify-center gap-2.5 text-center">
      {lines.map((line, idx) => (
        <div
          key={idx}
          className="font-serif text-base md:text-lg text-[var(--text-primary)] leading-relaxed tabular-nums"
        >
          {renderMathNode(parseExpression(line), `blk-${idx}`)}
        </div>
      ))}
    </div>
  );

  const highlightedTexBody = (
    <pre className="p-3.5 font-mono text-xs leading-relaxed text-[var(--text-primary)] bg-[var(--bg-surface)]/70 overflow-x-auto whitespace-pre-wrap">
      <code>{highlightTexTokens(normalized, 'fblk')}</code>
    </pre>
  );

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/80 px-3 py-1.5 text-[11px] text-[var(--text-muted)]">
        <span className="font-semibold text-[var(--text-secondary)]">
          {label || 'Engineering Equation'}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <div
            role="group"
            aria-label="Formula display mode"
            className="inline-flex items-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
          >
            {(
              [
                { id: 'rendered', label: 'Rendered', Icon: Eye },
                { id: 'tex', label: 'TeX', Icon: Code },
                { id: 'split', label: 'Split', Icon: Columns2 },
              ] as const
            ).map(({ id, label: btnLabel, Icon }) => {
              const active = viewMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewMode(id)}
                  className={`cursor-pointer inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{btnLabel}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="cursor-pointer inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-300">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy TeX</span>
              </>
            )}
          </button>
        </div>
      </div>

      {viewMode === 'rendered' && renderedBody}
      {viewMode === 'tex' && highlightedTexBody}
      {viewMode === 'split' && (
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
          {renderedBody}
          {highlightedTexBody}
        </div>
      )}
    </div>
  );
};
