import {
  CSymbolHit,
  KernelIndex,
} from '../types/kernelTracer';

export type KernelGraphNodeKind =
  | 'subsystem'
  | 'syscall'
  | 'function'
  | 'export'
  | 'ops';

export type KernelGraphEdgeRelation = 'contains' | 'calls' | 'exports';

export interface KernelCallGraphNode {
  id: string;
  label: string;
  kind: KernelGraphNodeKind;
  subsystem: string;
  isExported: boolean;
  filePath?: string;
  lineStart?: number;
  lineEnd?: number;
  signature?: string;
  inDegree: number;
  outDegree: number;
  tier: number; // 0: subsystem, 1: entry/syscall/ops, 2: internal function, 3: exported / leaf callee
}

export interface KernelCallGraphEdge {
  id: string;
  source: string;
  target: string;
  relation: KernelGraphEdgeRelation;
  crossSubsystem: boolean;
}

export interface KernelCallGraphData {
  nodes: KernelCallGraphNode[];
  edges: KernelCallGraphEdge[];
  subsystems: string[];
  exportedCount: number;
  crossSubsystemEdgeCount: number;
}

const C_KEYWORDS = new Set([
  'if',
  'for',
  'while',
  'switch',
  'return',
  'sizeof',
  'typeof',
  'alignof',
  'offsetof',
  'unlikely',
  'likely',
  'BUG_ON',
  'WARN_ON',
  'WARN_ON_ONCE',
  'BUILD_BUG_ON',
  'container_of',
  'ARRAY_SIZE',
  'IS_ERR',
  'PTR_ERR',
  'ERR_PTR',
  'min',
  'max',
  'clamp',
  'defined',
  'READ_ONCE',
  'WRITE_ONCE',
  'smp_mb',
  'barrier',
]);

function extractCalleesFromLines(
  lines: string[],
  lineStart: number,
  lineEnd: number,
  selfName: string
): string[] {
  const startIdx = Math.max(0, lineStart - 1);
  const endIdx = Math.min(lines.length - 1, lineEnd - 1);
  const body = lines.slice(startIdx, endIdx + 1).join('\n');
  const found: string[] = [];
  const seen = new Set<string>();
  const re = /\b([A-Za-z_][A-Za-z0-9_]{2,})\s*\(/g;
  let match: RegExpExecArray | null;

  while ((match = re.exec(body)) !== null) {
    const name = match[1];
    if (name === selfName || C_KEYWORDS.has(name)) continue;
    if (!seen.has(name)) {
      seen.add(name);
      found.push(name);
    }
  }
  return found;
}

function extractOpsTargetsFromLines(
  lines: string[],
  lineStart: number,
  lineEnd: number
): string[] {
  const startIdx = Math.max(0, lineStart - 1);
  const endIdx = Math.min(lines.length - 1, lineEnd - 1);
  const body = lines.slice(startIdx, endIdx + 1).join('\n');
  const targets: string[] = [];
  const seen = new Set<string>();
  const re = /\.[A-Za-z0-9_]+\s*=\s*([A-Za-z_][A-Za-z0-9_]{2,})/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body)) !== null) {
    const fn = match[1];
    if (!seen.has(fn)) {
      seen.add(fn);
      targets.push(fn);
    }
  }
  return targets;
}

export function buildKernelCallGraph(
  index: KernelIndex,
  options?: {
    subsystemFilter?: string;
    onlyExportedAndCross?: boolean;
    maxNodes?: number;
  }
): KernelCallGraphData {
  const subsystemFilter = options?.subsystemFilter ?? 'all';
  const onlyExportedAndCross = options?.onlyExportedAndCross ?? false;
  const maxNodes = options?.maxNodes ?? 72;

  const exportedNames = new Set<string>();
  const symbolByName = new Map<string, CSymbolHit>();

  for (const sym of index.cSymbols) {
    if (sym.kind === 'export') {
      exportedNames.add(sym.name);
      if (!symbolByName.has(sym.name)) {
        symbolByName.set(sym.name, sym);
      }
      continue;
    }
    if (sym.kind === 'struct') continue;
    const existing = symbolByName.get(sym.name);
    // Prefer real function / syscall definitions over generic mentions
    if (!existing || existing.kind === 'export') {
      symbolByName.set(sym.name, sym);
    }
  }

  // Gather candidate function / syscall / ops / export symbols
  const activeSymbols = index.cSymbols.filter(
    (s) => s.kind !== 'struct' && (subsystemFilter === 'all' || s.subsystem === subsystemFilter)
  );

  const nodeMap = new Map<string, KernelCallGraphNode>();
  const edgeMap = new Map<string, KernelCallGraphEdge>();

  const ensureSubsystemNode = (sub: string): string => {
    const id = `sub:${sub}`;
    if (!nodeMap.has(id)) {
      nodeMap.set(id, {
        id,
        label: sub,
        kind: 'subsystem',
        subsystem: sub,
        isExported: false,
        inDegree: 0,
        outDegree: 0,
        tier: 0,
      });
    }
    return id;
  };

  const ensureSymbolNode = (
    name: string,
    sym: CSymbolHit | undefined,
    fallbackSubsystem: string
  ): string => {
    const id = `sym:${name}`;
    const isExp = exportedNames.has(name);
    if (!nodeMap.has(id)) {
      const kind: KernelGraphNodeKind =
        sym?.kind === 'syscall'
          ? 'syscall'
          : sym?.kind === 'ops'
          ? 'ops'
          : isExp
          ? 'export'
          : 'function';
      const tier =
        kind === 'syscall' || kind === 'ops' ? 1 : isExp ? 3 : 2;
      nodeMap.set(id, {
        id,
        label: name,
        kind,
        subsystem: sym?.subsystem ?? fallbackSubsystem,
        isExported: isExp,
        filePath: sym?.filePath,
        lineStart: sym?.lineStart,
        lineEnd: sym?.lineEnd,
        signature: sym?.signature,
        inDegree: 0,
        outDegree: 0,
        tier,
      });
    }
    return id;
  };

  const addEdge = (
    source: string,
    target: string,
    relation: KernelGraphEdgeRelation
  ) => {
    if (source === target) return;
    const sNode = nodeMap.get(source);
    const tNode = nodeMap.get(target);
    if (!sNode || !tNode) return;
    const key = `${source}->${target}:${relation}`;
    if (edgeMap.has(key)) return;
    const crossSubsystem =
      sNode.subsystem !== tNode.subsystem &&
      sNode.kind !== 'subsystem' &&
      tNode.kind !== 'subsystem';
    edgeMap.set(key, {
      id: key,
      source,
      target,
      relation,
      crossSubsystem,
    });
  };

  // Cache split lines per file
  const linesCache = new Map<string, string[]>();
  const getFileLines = (filePath: string): string[] | null => {
    if (linesCache.has(filePath)) return linesCache.get(filePath)!;
    const raw = index.fileContents[filePath];
    if (!raw) return null;
    const split = raw.replace(/\r\n/g, '\n').split('\n');
    linesCache.set(filePath, split);
    return split;
  };

  // Seed nodes + call edges from active symbols
  for (const sym of activeSymbols.slice(0, 60)) {
    if (nodeMap.size >= maxNodes) break;
    if (sym.kind === 'export') {
      const defSym = symbolByName.get(sym.name);
      const symId = ensureSymbolNode(sym.name, defSym ?? sym, sym.subsystem);
      const subId = ensureSubsystemNode(defSym?.subsystem ?? sym.subsystem);
      addEdge(subId, symId, 'exports');
      continue;
    }

    const subId = ensureSubsystemNode(sym.subsystem);
    const callerId = ensureSymbolNode(sym.name, sym, sym.subsystem);
    addEdge(subId, callerId, sym.kind === 'ops' ? 'exports' : 'contains');

    const lines = getFileLines(sym.filePath);
    if (!lines) continue;

    if (sym.kind === 'ops') {
      const hooks = extractOpsTargetsFromLines(lines, sym.lineStart, sym.lineEnd);
      for (const hookName of hooks.slice(0, 6)) {
        if (nodeMap.size >= maxNodes) break;
        const targetSym = symbolByName.get(hookName);
        const calleeId = ensureSymbolNode(
          hookName,
          targetSym,
          targetSym?.subsystem ?? sym.subsystem
        );
        addEdge(callerId, calleeId, 'calls');
      }
      continue;
    }

    const callees = extractCalleesFromLines(
      lines,
      sym.lineStart,
      sym.lineEnd,
      sym.name
    );

    for (const calleeName of callees.slice(0, 8)) {
      const targetSym = symbolByName.get(calleeName);
      // Include callees that are either defined/exported in the index OR prominent kernel primitives
      if (!targetSym && callees.indexOf(calleeName) > 2) continue;
      if (nodeMap.size >= maxNodes) break;

      const targetSub = targetSym?.subsystem ?? sym.subsystem;
      const calleeId = ensureSymbolNode(calleeName, targetSym, targetSub);
      if (targetSym && targetSym.subsystem !== sym.subsystem) {
        ensureSubsystemNode(targetSym.subsystem);
      }
      addEdge(
        callerId,
        calleeId,
        exportedNames.has(calleeName) ? 'exports' : 'calls'
      );
    }
  }

  let edges = Array.from(edgeMap.values());
  let nodes = Array.from(nodeMap.values());

  if (onlyExportedAndCross) {
    const keepIds = new Set<string>();
    for (const e of edges) {
      if (e.crossSubsystem || e.relation === 'exports') {
        keepIds.add(e.source);
        keepIds.add(e.target);
      }
    }
    for (const n of nodes) {
      if (n.isExported || n.kind === 'subsystem') {
        keepIds.add(n.id);
      }
    }
    nodes = nodes.filter((n) => keepIds.has(n.id));
    edges = edges.filter((e) => keepIds.has(e.source) && keepIds.has(e.target));
  }

  // Compute node degrees
  const inDeg = new Map<string, number>();
  const outDeg = new Map<string, number>();
  for (const e of edges) {
    outDeg.set(e.source, (outDeg.get(e.source) ?? 0) + 1);
    inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1);
  }

  nodes = nodes.map((n) => ({
    ...n,
    inDegree: inDeg.get(n.id) ?? 0,
    outDegree: outDeg.get(n.id) ?? 0,
  }));

  const subsystems = Array.from(
    new Set(nodes.map((n) => n.subsystem))
  ).sort();

  return {
    nodes,
    edges,
    subsystems,
    exportedCount: nodes.filter((n) => n.isExported).length,
    crossSubsystemEdgeCount: edges.filter((e) => e.crossSubsystem).length,
  };
}

function escapeDotString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function serializeCallGraphToDot(
  graphData: KernelCallGraphData,
  sourceMeta: { owner: string; repo: string; ref: string; subsystemFilter?: string }
): string {
  const scopeLabel =
    sourceMeta.subsystemFilter && sourceMeta.subsystemFilter !== 'all'
      ? ` (${sourceMeta.subsystemFilter})`
      : '';
  const graphTitle = `Linux Kernel Call & Export Graph — ${sourceMeta.owner}/${sourceMeta.repo}@${sourceMeta.ref}${scopeLabel}`;

  const lines: string[] = [
    'digraph LinuxKernelCallGraph {',
    '  rankdir=LR;',
    '  splines=true;',
    '  overlap=false;',
    `  label="${escapeDotString(graphTitle)}";`,
    '  labelloc="t";',
    '  fontsize=13;',
    '  fontname="IBM Plex Sans, sans-serif";',
    '  bgcolor="#f8fafc";',
    '  node [fontname="IBM Plex Mono, monospace", fontsize=10, style="filled,rounded", penwidth=1.4];',
    '  edge [fontname="IBM Plex Mono, monospace", fontsize=8];',
    '',
  ];

  const dotIdByNodeId = new Map<string, string>();
  graphData.nodes.forEach((node, idx) => {
    const dotId = `n_${idx}`;
    dotIdByNodeId.set(node.id, dotId);

    const locSuffix =
      node.filePath && node.lineStart ? `\\n${node.filePath}:${node.lineStart}` : '';
    const exportTag = node.isExported ? '\\n[EXPORT_SYMBOL]' : '';
    const labelText = `${node.label}${exportTag}${locSuffix}`;

    let shape = 'box';
    let fillcolor = '#ffffff';
    let color = '#94a3b8';
    let fontcolor = '#0f172a';
    let style = 'filled,rounded';

    if (node.kind === 'subsystem') {
      shape = 'folder';
      fillcolor = '#e0f2fe';
      color = '#0284c7';
      style = 'filled';
    } else if (node.isExported || node.kind === 'export') {
      shape = 'hexagon';
      fillcolor = '#d1fae5';
      color = '#059669';
      fontcolor = '#064e3b';
      style = 'filled';
    } else if (node.kind === 'syscall') {
      shape = 'ellipse';
      fillcolor = '#f0f9ff';
      color = '#0369a1';
      style = 'filled';
    } else if (node.kind === 'ops') {
      shape = 'diamond';
      fillcolor = '#fef3c7';
      color = '#d97706';
      fontcolor = '#451a03';
      style = 'filled';
    }

    lines.push(
      `  ${dotId} [label="${escapeDotString(labelText)}", shape="${shape}", style="${style}", fillcolor="${fillcolor}", color="${color}", fontcolor="${fontcolor}"];`
    );
  });

  lines.push('');

  for (const edge of graphData.edges) {
    const srcDot = dotIdByNodeId.get(edge.source);
    const tgtDot = dotIdByNodeId.get(edge.target);
    if (!srcDot || !tgtDot) continue;

    const attrs: string[] = [];
    if (edge.crossSubsystem) {
      attrs.push('color="#d97706"', 'penwidth=1.8', 'label="cross-sub"');
    } else if (edge.relation === 'exports') {
      attrs.push('style="dashed"', 'color="#059669"', 'penwidth=1.6', 'label="exports"');
    } else if (edge.relation === 'calls') {
      attrs.push('color="#0284c7"', 'penwidth=1.2');
    } else {
      attrs.push('color="#cbd5e1"', 'arrowhead="vee"');
    }

    lines.push(`  ${srcDot} -> ${tgtDot} [${attrs.join(', ')}];`);
  }

  lines.push('}');
  return lines.join('\n');
}
