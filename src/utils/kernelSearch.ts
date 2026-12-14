import { CSymbolHit, KernelIndex } from '../types/kernelTracer';

export type KernelSearchScope = 'all' | 'subsystem' | 'export' | 'syscall';

export interface KernelSearchMatchedLine {
  line: number;
  text: string;
}

export interface KernelSearchHit {
  id: string;
  category: 'subsystem' | 'export' | 'syscall';
  title: string;
  subtitle: string;
  subsystem: string;
  filePath?: string;
  lineStart?: number;
  lineEnd?: number;
  matchedLine?: KernelSearchMatchedLine;
  relatedKconfig?: string;
  score: number;
}

export interface KernelSearchResponse {
  hits: KernelSearchHit[];
  counts: {
    all: number;
    subsystem: number;
    export: number;
    syscall: number;
  };
  subsystems: string[];
}

function findBestMatchingLineInFile(
  fileContent: string | undefined,
  tokens: string[]
): KernelSearchMatchedLine | undefined {
  if (!fileContent || tokens.length === 0) return undefined;
  const lines = fileContent.split('\n');
  let bestLineIdx = -1;
  let bestScore = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    let lineScore = 0;
    for (const tok of tokens) {
      if (lower.includes(tok)) {
        lineScore += tok.length;
      }
    }
    if (lineScore > bestScore) {
      bestScore = lineScore;
      bestLineIdx = i;
    }
  }

  if (bestLineIdx === -1) return undefined;
  return {
    line: bestLineIdx + 1,
    text: lines[bestLineIdx].trim().slice(0, 140),
  };
}

function findMatchingLineNearRange(
  fileContent: string | undefined,
  lineStart: number,
  lineEnd: number,
  tokens: string[]
): KernelSearchMatchedLine | undefined {
  if (!fileContent) return undefined;
  const lines = fileContent.split('\n');
  const start = Math.max(0, lineStart - 1);
  const end = Math.min(lines.length - 1, Math.max(lineStart - 1, lineEnd - 1));

  if (tokens.length > 0) {
    for (let i = start; i <= end; i += 1) {
      const lower = lines[i].toLowerCase();
      if (tokens.some((tok) => lower.includes(tok))) {
        return {
          line: i + 1,
          text: lines[i].trim().slice(0, 140),
        };
      }
    }
  }

  const first = lines[start]?.trim();
  if (!first) return undefined;
  return {
    line: start + 1,
    text: first.slice(0, 140),
  };
}

function inferSubsystemForPath(filePath: string): string {
  const norm = filePath.replace(/^\/+/, '');
  const parts = norm.split('/').filter(Boolean);
  if (parts.length === 0) return 'root';
  if (parts.length === 1) return parts[0];
  if (parts[0] === 'kernel' || parts[0] === 'drivers' || parts[0] === 'net' || parts[0] === 'fs') {
    return `${parts[0]}/${parts[1]}`;
  }
  if (parts[0] === 'arch' && parts.length >= 3) {
    return `${parts[0]}/${parts[1]}/${parts[2]}`;
  }
  return parts[0];
}

export function searchKernelFullText(
  index: KernelIndex,
  rawQuery: string,
  options?: {
    scope?: KernelSearchScope;
    subsystemFilter?: string;
    limit?: number;
  }
): KernelSearchResponse {
  const scope = options?.scope ?? 'all';
  const subsystemFilter = options?.subsystemFilter ?? 'all';
  const limit = options?.limit ?? 80;

  const trimmedQuery = rawQuery.trim().toLowerCase();
  const tokens = trimmedQuery
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  // Aggregate subsystem inventory across Kconfigs, C symbols, and indexed paths
  interface SubsystemBucket {
    subsystem: string;
    files: Set<string>;
    kconfigs: string[];
    exports: number;
    syscalls: number;
    totalSymbols: number;
  }

  const subMap = new Map<string, SubsystemBucket>();
  const ensureBucket = (sub: string): SubsystemBucket => {
    const existing = subMap.get(sub);
    if (existing) return existing;
    const created: SubsystemBucket = {
      subsystem: sub,
      files: new Set<string>(),
      kconfigs: [],
      exports: 0,
      syscalls: 0,
      totalSymbols: 0,
    };
    subMap.set(sub, created);
    return created;
  };

  for (const path of index.indexedPaths) {
    const sub = inferSubsystemForPath(path);
    ensureBucket(sub).files.add(path);
  }
  for (const kc of index.kconfigs) {
    const b = ensureBucket(kc.subsystem);
    b.files.add(kc.filePath);
    b.kconfigs.push(kc.symbol);
  }
  for (const sym of index.cSymbols) {
    const b = ensureBucket(sym.subsystem);
    b.files.add(sym.filePath);
    b.totalSymbols += 1;
    if (sym.kind === 'export') b.exports += 1;
    if (sym.kind === 'syscall') b.syscalls += 1;
  }

  const allSubsystems = Array.from(subMap.keys()).sort();

  const subsystemHits: KernelSearchHit[] = [];
  const exportHits: KernelSearchHit[] = [];
  const syscallHits: KernelSearchHit[] = [];

  // 1. Subsystems full-text search
  for (const bucket of subMap.values()) {
    if (subsystemFilter !== 'all' && bucket.subsystem !== subsystemFilter) {
      continue;
    }

    const bucketFiles = Array.from(bucket.files);
    const kconfigText = index.kconfigs
      .filter((k) => k.subsystem === bucket.subsystem)
      .map((k) => `${k.symbol} ${k.prompt} ${k.help}`)
      .join(' ');
    const symbolText = index.cSymbols
      .filter((s) => s.subsystem === bucket.subsystem)
      .map((s) => `${s.name} ${s.signature}`)
      .join(' ');
    const fullFileText = bucketFiles
      .map((fp) => `${fp} ${index.fileContents[fp] ?? ''}`)
      .join('\n');

    const haystack = `${bucket.subsystem} ${kconfigText} ${symbolText} ${fullFileText}`.toLowerCase();

    if (tokens.length > 0 && !tokens.every((tok) => haystack.includes(tok))) {
      continue;
    }

    let score = 10;
    let matchedLine: KernelSearchMatchedLine | undefined;
    let matchedFilePath = bucketFiles[0];

    if (tokens.length > 0) {
      if (bucket.subsystem.toLowerCase().includes(trimmedQuery)) score += 90;
      else if (tokens.every((t) => bucket.subsystem.toLowerCase().includes(t))) score += 65;
      else if (kconfigText.toLowerCase().includes(trimmedQuery)) score += 35;

      for (const fp of bucketFiles) {
        const hitLine = findBestMatchingLineInFile(index.fileContents[fp], tokens);
        if (hitLine) {
          matchedLine = hitLine;
          matchedFilePath = fp;
          break;
        }
      }
    }

    subsystemHits.push({
      id: `sub:${bucket.subsystem}`,
      category: 'subsystem',
      title: bucket.subsystem,
      subtitle: `${bucketFiles.length} files · ${bucket.kconfigs.length} Kconfig · ${bucket.exports} exports · ${bucket.syscalls} syscalls`,
      subsystem: bucket.subsystem,
      filePath: matchedFilePath,
      lineStart: matchedLine?.line ?? 1,
      lineEnd: (matchedLine?.line ?? 1) + 4,
      matchedLine,
      relatedKconfig: bucket.kconfigs[0],
      score: score + bucket.exports * 2 + bucket.syscalls * 2,
    });
  }

  // Helper to find related Kconfig for a C symbol via Makefile targets or name match
  const findRelatedKconfig = (sym: CSymbolHit): string | undefined => {
    const rule = index.makefileRules.find(
      (r) => r.configSymbol.startsWith('CONFIG_') && r.targets.includes(sym.filePath)
    );
    if (rule) return rule.configSymbol.replace(/^CONFIG_/, '');
    const kc = index.kconfigs.find((k) => k.subsystem === sym.subsystem);
    return kc?.symbol;
  };

  // 2. Exported Symbols & Syscall Entry Points full-text search
  for (const sym of index.cSymbols) {
    if (sym.kind !== 'export' && sym.kind !== 'syscall') continue;
    if (subsystemFilter !== 'all' && sym.subsystem !== subsystemFilter) continue;

    const fileContent = index.fileContents[sym.filePath];
    const bodyText =
      fileContent !== undefined
        ? fileContent
            .split('\n')
            .slice(Math.max(0, sym.lineStart - 1), Math.max(sym.lineStart, sym.lineEnd))
            .join('\n')
        : sym.snippet;

    const macroHint =
      sym.kind === 'export' ? 'EXPORT_SYMBOL EXPORT_SYMBOL_GPL' : 'SYSCALL_DEFINE syscall entry';
    const haystack = `${sym.name} ${sym.signature} ${sym.subsystem} ${sym.filePath} ${sym.snippet} ${bodyText} ${macroHint}`.toLowerCase();

    if (tokens.length > 0 && !tokens.every((tok) => haystack.includes(tok))) {
      continue;
    }

    let score = 20;
    const nameLower = sym.name.toLowerCase();
    if (tokens.length > 0) {
      if (nameLower === trimmedQuery) score += 120;
      else if (nameLower.startsWith(trimmedQuery)) score += 90;
      else if (nameLower.includes(trimmedQuery)) score += 65;
      else if (sym.signature.toLowerCase().includes(trimmedQuery)) score += 40;
    }

    const matchedLine =
      tokens.length > 0
        ? findMatchingLineNearRange(fileContent, sym.lineStart, sym.lineEnd, tokens)
        : undefined;

    const hit: KernelSearchHit = {
      id: `${sym.kind}:${sym.id}`,
      category: sym.kind === 'export' ? 'export' : 'syscall',
      title: sym.name,
      subtitle: `${sym.signature} · ${sym.filePath}:${sym.lineStart}`,
      subsystem: sym.subsystem,
      filePath: sym.filePath,
      lineStart: sym.lineStart,
      lineEnd: sym.lineEnd,
      matchedLine,
      relatedKconfig: findRelatedKconfig(sym),
      score,
    };

    if (sym.kind === 'export') {
      exportHits.push(hit);
    } else {
      syscallHits.push(hit);
    }
  }

  subsystemHits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  exportHits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
  syscallHits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));

  let combined: KernelSearchHit[] = [];
  if (scope === 'subsystem') {
    combined = subsystemHits;
  } else if (scope === 'export') {
    combined = exportHits;
  } else if (scope === 'syscall') {
    combined = syscallHits;
  } else {
    combined = [...exportHits, ...syscallHits, ...subsystemHits].sort(
      (a, b) => b.score - a.score || a.title.localeCompare(b.title)
    );
  }

  return {
    hits: combined.slice(0, limit),
    counts: {
      all: subsystemHits.length + exportHits.length + syscallHits.length,
      subsystem: subsystemHits.length,
      export: exportHits.length,
      syscall: syscallHits.length,
    },
    subsystems: allSubsystems,
  };
}
