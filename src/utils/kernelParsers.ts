import {
  CSymbolHit,
  DotConfigEntry,
  DotConfigValidationIssue,
  DotConfigValidationReport,
  FeatureTraceResult,
  KconfigEntry,
  KconfigValueType,
  KernelIndex,
  KernelSourceConfig,
  MakefileRule,
} from '../types/kernelTracer';

export function buildGitHubBlobUrl(
  owner: string,
  repo: string,
  ref: string,
  filePath: string,
  lineStart?: number,
  lineEnd?: number
): string {
  const cleanOwner = encodeURIComponent(owner.trim() || 'torvalds');
  const cleanRepo = encodeURIComponent(repo.trim() || 'linux');
  const cleanRef = encodeURIComponent(ref.trim() || 'master');
  const cleanPath = filePath
    .replace(/^\/+/, '')
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const base = `https://github.com/${cleanOwner}/${cleanRepo}/blob/${cleanRef}/${cleanPath}`;
  if (!lineStart || lineStart < 1) return base;
  if (lineEnd && lineEnd > lineStart) {
    return `${base}#L${lineStart}-L${lineEnd}`;
  }
  return `${base}#L${lineStart}`;
}

export function buildGitHubSearchUrl(owner: string, repo: string, query: string): string {
  const q = encodeURIComponent(`${query.trim()} repo:${owner}/${repo}`);
  return `https://github.com/search?q=${q}&type=code`;
}

export function parseRepoSpec(raw: string): { owner: string; repo: string } | null {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  return { owner: parts[0], repo: parts[1] };
}

export function inferSubsystem(filePath: string): string {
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

function extractConfigIdentifiers(expr: string): string[] {
  const matches = expr.match(/\b[A-Z][A-Z0-9_]{1,}\b/g);
  if (!matches) return [];
  const ignored = new Set([
    'AND',
    'OR',
    'NOT',
    'IF',
    'IS',
    'THE',
    'FOR',
    'ON',
    'OFF',
    'YES',
    'NO',
    'MOD',
    'EXPERT',
  ]);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of matches) {
    if (ignored.has(m) || m.length < 2) continue;
    if (!seen.has(m)) {
      seen.add(m);
      out.push(m);
    }
  }
  return out;
}

export function parseKconfigFile(content: string, filePath: string): KconfigEntry[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const entries: KconfigEntry[] = [];
  const subsystem = inferSubsystem(filePath);

  let current: KconfigEntry | null = null;
  let inHelp = false;
  let helpIndent = 0;
  const helpLines: string[] = [];
  let activeChoiceGroup: string | null = null;
  let choiceSeq = 0;

  const flush = (endLine: number) => {
    if (!current) return;
    current.lineEnd = Math.max(current.lineStart, endLine);
    current.help = helpLines.join('\n').trim();
    entries.push(current);
    current = null;
    inHelp = false;
    helpIndent = 0;
    helpLines.length = 0;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const lineNum = i + 1;
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (inHelp && current) {
      if (!trimmed) {
        helpLines.push('');
        continue;
      }
      const indent = rawLine.search(/\S/);
      if (indent >= helpIndent || (helpIndent === 0 && indent > 0)) {
        if (helpIndent === 0) helpIndent = indent;
        helpLines.push(trimmed);
        continue;
      }
      inHelp = false;
    }

    const configMatch = rawLine.match(/^\s*(?:config|menuconfig)\s+([A-Za-z0-9_]+)\s*$/);
    if (configMatch) {
      flush(lineNum - 1);
      const isMenuConfig = rawLine.trimStart().startsWith('menuconfig');
      current = {
        symbol: configMatch[1],
        type: isMenuConfig ? 'menuconfig' : 'unknown',
        prompt: '',
        dependsOn: [],
        selects: [],
        implies: [],
        choiceGroup: activeChoiceGroup ?? undefined,
        help: '',
        subsystem,
        filePath,
        lineStart: lineNum,
        lineEnd: lineNum,
      };
      continue;
    }

    if (/^\s*choice\b/.test(rawLine)) {
      flush(lineNum - 1);
      choiceSeq += 1;
      activeChoiceGroup = `${filePath}#choice-${choiceSeq}`;
      continue;
    }

    if (/^\s*endchoice\b/.test(rawLine)) {
      flush(lineNum - 1);
      activeChoiceGroup = null;
      continue;
    }

    if (
      /^\s*(?:menu|endmenu|if\s+|endif|comment|source)\b/.test(rawLine)
    ) {
      flush(lineNum - 1);
      continue;
    }

    if (!current) continue;

    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const typeMatch = trimmed.match(
      /^(bool|tristate|int|hex|string|def_bool|def_tristate)(?:\s+"([^"]*)")?/
    );
    if (typeMatch) {
      const rawType = typeMatch[1];
      const mappedType: KconfigValueType =
        rawType === 'def_bool'
          ? 'bool'
          : rawType === 'def_tristate'
          ? 'tristate'
          : (rawType as KconfigValueType);
      if (current.type === 'unknown') {
        current.type = mappedType;
      }
      if (typeMatch[2] && !current.prompt) {
        current.prompt = typeMatch[2];
      }
      if (rawType.startsWith('def_')) {
        const rest = trimmed.slice(rawType.length).trim();
        if (rest && !current.defaultVal) current.defaultVal = rest;
      }
      continue;
    }

    const promptMatch = trimmed.match(/^prompt\s+"([^"]+)"/);
    if (promptMatch) {
      current.prompt = promptMatch[1];
      continue;
    }

    const defaultMatch = trimmed.match(/^default\s+(.+)$/);
    if (defaultMatch && !current.defaultVal) {
      current.defaultVal = defaultMatch[1].trim();
      continue;
    }

    const dependsMatch = trimmed.match(/^depends\s+on\s+(.+)$/);
    if (dependsMatch) {
      // Strip negated dependencies (!SYMBOL) and comparison RHS so required symbols stay clean
      const positiveOnlyExpr = dependsMatch[1]
        .replace(/!\s*[A-Za-z0-9_]+/g, '')
        .replace(/=\s*[ymn]/g, '');
      if (!positiveOnlyExpr.includes('||')) {
        for (const dep of extractConfigIdentifiers(positiveOnlyExpr)) {
          if (!current.dependsOn.includes(dep)) current.dependsOn.push(dep);
        }
      }
      continue;
    }

    const selectMatch = trimmed.match(/^select\s+([A-Za-z0-9_]+)/);
    if (selectMatch) {
      if (!current.selects.includes(selectMatch[1])) {
        current.selects.push(selectMatch[1]);
      }
      continue;
    }

    const implyMatch = trimmed.match(/^imply\s+([A-Za-z0-9_]+)/);
    if (implyMatch) {
      if (!current.implies.includes(implyMatch[1])) {
        current.implies.push(implyMatch[1]);
      }
      continue;
    }

    if (/^(help|---help---)\s*$/.test(trimmed)) {
      inHelp = true;
      helpIndent = 0;
    }
  }

  flush(lines.length);
  return entries;
}

function resolveRelativeTarget(dirPath: string, token: string): { path: string; isDir: boolean } {
  const clean = token.trim().replace(/^\.\//, '');
  const isDir = clean.endsWith('/');
  const withoutSlash = clean.replace(/\/+$/, '');
  const joined = dirPath ? `${dirPath}/${withoutSlash}` : withoutSlash;
  if (isDir) {
    return { path: `${joined}/`, isDir: true };
  }
  if (withoutSlash.endsWith('.o')) {
    return { path: `${joined.slice(0, -2)}.c`, isDir: false };
  }
  return { path: joined, isDir: false };
}

export function parseMakefileContent(content: string, filePath: string): MakefileRule[] {
  const rawLines = content.replace(/\r\n/g, '\n').split('\n');
  const logicalLines: Array<{ lineNum: number; text: string }> = [];
  const subsystem = inferSubsystem(filePath);

  const slashIdx = filePath.lastIndexOf('/');
  const dirPath = slashIdx >= 0 ? filePath.slice(0, slashIdx) : '';

  for (let i = 0; i < rawLines.length; i += 1) {
    const startNum = i + 1;
    let combined = rawLines[i];
    while (combined.trimEnd().endsWith('\\') && i + 1 < rawLines.length) {
      combined = combined.trimEnd().slice(0, -1) + ' ' + rawLines[i + 1].trim();
      i += 1;
    }
    const noComment = combined.split('#')[0].trim();
    if (noComment) {
      logicalLines.push({ lineNum: startNum, text: noComment });
    }
  }

  // First pass: collect composite object expansions like `sched-y := ...` or `foo-objs += ...`
  const compositeMap = new Map<string, string[]>();
  for (const { text } of logicalLines) {
    const compMatch = text.match(/^([A-Za-z0-9_.-]+)-(?:y|objs)\s*[:+]?=\s*(.+)$/);
    if (!compMatch) continue;
    const modName = compMatch[1];
    if (modName === 'obj') continue;
    const tokens = compMatch[2].split(/\s+/).filter(Boolean);
    const existing = compositeMap.get(modName) ?? [];
    for (const tok of tokens) {
      if (!tok.startsWith('$(')) existing.push(tok);
    }
    compositeMap.set(modName, existing);
  }

  const rules: MakefileRule[] = [];
  for (const { lineNum, text } of logicalLines) {
    const objMatch = text.match(/^obj-(\$\((CONFIG_[A-Za-z0-9_]+)\)|y|m)\s*[:+]?=\s*(.+)$/);
    if (!objMatch) continue;

    const rawCond = objMatch[1];
    const configKey = objMatch[2] ?? `obj-${rawCond}`;
    const buildMode: MakefileRule['buildMode'] =
      rawCond === 'y'
        ? 'y'
        : rawCond === 'm'
        ? 'm'
        : 'conditional';

    const tokens = objMatch[3].split(/\s+/).filter(Boolean);
    const targets: string[] = [];
    const subdirs: string[] = [];

    for (const tok of tokens) {
      if (tok.startsWith('$(')) continue;
      if (tok.endsWith('/')) {
        const resolved = resolveRelativeTarget(dirPath, tok);
        subdirs.push(resolved.path);
        targets.push(resolved.path);
        continue;
      }
      if (tok.endsWith('.o')) {
        const baseName = tok.slice(0, -2);
        const compositeParts = compositeMap.get(baseName);
        if (compositeParts && compositeParts.length > 0) {
          for (const part of compositeParts) {
            const res = resolveRelativeTarget(dirPath, part);
            if (!targets.includes(res.path)) targets.push(res.path);
          }
        } else {
          const res = resolveRelativeTarget(dirPath, tok);
          if (!targets.includes(res.path)) targets.push(res.path);
        }
      }
    }

    if (targets.length === 0 && subdirs.length === 0) continue;

    rules.push({
      configSymbol: configKey,
      buildMode,
      targets,
      subdirs,
      rawLine: text,
      subsystem,
      filePath,
      line: lineNum,
    });
  }

  return rules;
}

function buildLineSnippet(lines: string[], centerIdx: number, before = 1, after = 4): string {
  const start = Math.max(0, centerIdx - before);
  const end = Math.min(lines.length - 1, centerIdx + after);
  return lines.slice(start, end + 1).join('\n');
}

function findBlockEndLine(lines: string[], startIdx: number, maxSpan = 28): number {
  let depth = 0;
  let sawOpen = false;
  const limit = Math.min(lines.length - 1, startIdx + maxSpan);
  for (let i = startIdx; i <= limit; i += 1) {
    const line = lines[i];
    for (const ch of line) {
      if (ch === '{') {
        depth += 1;
        sawOpen = true;
      } else if (ch === '}') {
        depth -= 1;
        if (sawOpen && depth <= 0) {
          return i + 1;
        }
      }
    }
  }
  return Math.min(lines.length, startIdx + 5);
}

export function parseCSymbols(content: string, filePath: string): CSymbolHit[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const hits: CSymbolHit[] = [];
  const subsystem = inferSubsystem(filePath);
  const seenIds = new Set<string>();

  const pushHit = (hit: CSymbolHit) => {
    if (seenIds.has(hit.id)) return;
    seenIds.add(hit.id);
    hits.push(hit);
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const lineNum = i + 1;

    // 1. Syscall definitions: SYSCALL_DEFINE3(read, ...)
    const syscallMatch = line.match(/^\s*(?:COMPAT_)?SYSCALL_DEFINE[0-6]?\(\s*([A-Za-z0-9_]+)/);
    if (syscallMatch) {
      const name = syscallMatch[1];
      const lineEnd = findBlockEndLine(lines, i, 24);
      pushHit({
        id: `${filePath}:${lineNum}:syscall:${name}`,
        kind: 'syscall',
        name: `sys_${name}`,
        signature: line.trim(),
        subsystem,
        filePath,
        lineStart: lineNum,
        lineEnd,
        snippet: buildLineSnippet(lines, i, 0, 6),
      });
      continue;
    }

    // 2. Top-level struct definitions
    const structMatch = line.match(/^struct\s+([A-Za-z0-9_]+)\s*\{/);
    if (structMatch) {
      const name = structMatch[1];
      const lineEnd = findBlockEndLine(lines, i, 32);
      pushHit({
        id: `${filePath}:${lineNum}:struct:${name}`,
        kind: 'struct',
        name: `struct ${name}`,
        signature: line.trim(),
        subsystem,
        filePath,
        lineStart: lineNum,
        lineEnd,
        snippet: buildLineSnippet(lines, i, 0, 8),
      });
      continue;
    }

    // 3. Kernel ops vtables (file_operations, sched_class, net_device_ops, drivers)
    const opsMatch = line.match(
      /^(?:static\s+)?(?:const\s+)?struct\s+(file_operations|inode_operations|address_space_operations|net_device_ops|proto_ops|sched_class|vm_operations_struct|platform_driver|pci_driver|usb_driver|dev_pm_ops|seq_operations)\s+([A-Za-z0-9_]+)\s*=/
    );
    if (opsMatch) {
      const structType = opsMatch[1];
      const varName = opsMatch[2];
      const lineEnd = findBlockEndLine(lines, i, 24);
      pushHit({
        id: `${filePath}:${lineNum}:ops:${varName}`,
        kind: 'ops',
        name: varName,
        signature: `struct ${structType} ${varName}`,
        subsystem,
        filePath,
        lineStart: lineNum,
        lineEnd,
        snippet: buildLineSnippet(lines, i, 0, 7),
      });
      continue;
    }

    // 4. EXPORT_SYMBOL / EXPORT_SYMBOL_GPL
    const exportMatch = line.match(/^\s*EXPORT_SYMBOL(?:_GPL|_NS|_NS_GPL)?\(\s*([A-Za-z0-9_]+)\s*\)/);
    if (exportMatch) {
      const name = exportMatch[1];
      pushHit({
        id: `${filePath}:${lineNum}:export:${name}`,
        kind: 'export',
        name,
        signature: line.trim(),
        subsystem,
        filePath,
        lineStart: lineNum,
        lineEnd: lineNum,
        snippet: buildLineSnippet(lines, i, 3, 1),
      });
      continue;
    }

    // 5. Module / Subsystem initcalls
    const initMatch = line.match(
      /^\s*(module_init|early_initcall|pure_initcall|core_initcall|postcore_initcall|arch_initcall|subsys_initcall|fs_initcall|device_initcall|late_initcall)\(\s*([A-Za-z0-9_]+)\s*\)/
    );
    if (initMatch) {
      const name = initMatch[2];
      pushHit({
        id: `${filePath}:${lineNum}:init:${name}`,
        kind: 'init',
        name,
        signature: line.trim(),
        subsystem,
        filePath,
        lineStart: lineNum,
        lineEnd: lineNum,
        snippet: buildLineSnippet(lines, i, 2, 1),
      });
      continue;
    }

    // 6. Non-static C functions & __init entrypoints at column 0
    if (/^[A-Za-z_]/.test(line) && !/^(static|typedef|extern|struct|enum|union|#|return|if|else|for|while|switch)\b/.test(line)) {
      const fnMatch = line.match(
        /^(?:asmlinkage\s+|noinline\s+|__init\s+|__visible\s+|const\s+|unsigned\s+|inline\s+|struct\s+[A-Za-z0-9_]+\s*\*?\s*|[A-Za-z_][A-Za-z0-9_]*\s*\*?\s+)+([A-Za-z_][A-Za-z0-9_]*)\s*\([^;]*$/
      );
      if (fnMatch) {
        const fnName = fnMatch[1];
        const nextLine = lines[i + 1]?.trim() ?? '';
        if (
          fnName.length >= 3 &&
          (line.includes('{') || nextLine === '{' || nextLine.endsWith('{'))
        ) {
          const lineEnd = findBlockEndLine(lines, i, 26);
          pushHit({
            id: `${filePath}:${lineNum}:fn:${fnName}`,
            kind: 'function',
            name: fnName,
            signature: line.trim(),
            subsystem,
            filePath,
            lineStart: lineNum,
            lineEnd,
            snippet: buildLineSnippet(lines, i, 0, 5),
          });
        }
      }
    }
  }

  return hits;
}

export function parseDotConfig(content: string): DotConfigEntry[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const entries: DotConfigEntry[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const lineNum = i + 1;
    const trimmed = lines[i].trim();
    if (!trimmed) continue;

    const unsetMatch = trimmed.match(/^#\s*(CONFIG_[A-Za-z0-9_]+)\s+is not set$/);
    if (unsetMatch) {
      const symbol = unsetMatch[1];
      const shortName = symbol.replace(/^CONFIG_/, '');
      entries.push({
        symbol,
        shortName,
        state: 'n',
        rawValue: 'is not set',
        line: lineNum,
        subsystemGuess: guessSubsystemFromConfigName(shortName),
      });
      continue;
    }

    if (trimmed.startsWith('#')) continue;

    const setMatch = trimmed.match(/^(CONFIG_[A-Za-z0-9_]+)=(.+)$/);
    if (setMatch) {
      const symbol = setMatch[1];
      const shortName = symbol.replace(/^CONFIG_/, '');
      const rawValue = setMatch[2].trim();
      const state: DotConfigEntry['state'] =
        rawValue === 'y' ? 'y' : rawValue === 'm' ? 'm' : 'value';
      entries.push({
        symbol,
        shortName,
        state,
        rawValue,
        line: lineNum,
        subsystemGuess: guessSubsystemFromConfigName(shortName),
      });
    }
  }

  return entries;
}

function guessSubsystemFromConfigName(shortName: string): string {
  const upper = shortName.toUpperCase();
  if (/^(SCHED|PREEMPT|SMP|CFS|RT_|NO_HZ|FAIR|TASK|PID|CGROUP|BPF|SECCOMP|FUTEX)/.test(upper)) {
    return 'kernel';
  }
  if (/^(MM|MMU|SLAB|SLUB|ZSWAP|TRANSPARENT_HUGEPAGE|CMA|PAGE|SWAP|KSM|COMPACTION)/.test(upper)) {
    return 'mm';
  }
  if (/^(EXT4|BTRFS|XFS|F2FS|TMPFS|PROC_FS|SYSFS|OVERLAY_FS|VFS|NFS|FAT|NTFS)/.test(upper)) {
    return 'fs';
  }
  if (/^(NET|INET|IPV6|TCP|UDP|NETFILTER|NF_|WIREGUARD|BPF_JIT|XDP|VLAN|BRIDGE)/.test(upper)) {
    return 'net';
  }
  if (/^(USB|PCI|NVME|DRM|SND|INPUT|I2C|SPI|GPIO|PWM|TTY|SERIAL|BLK|ATA|VIRTIO|HID)/.test(upper)) {
    return 'drivers';
  }
  if (/^(X86|ARM64|RISCV|KVM|ACPI|EFI)/.test(upper)) {
    return 'arch';
  }
  if (/^(SECURITY|LSM|SELINUX|APPARMOR|AUDIT|KEYS)/.test(upper)) {
    return 'security';
  }
  return 'core';
}

export function traceFeatureChain(symbolInput: string, index: KernelIndex): FeatureTraceResult {
  const symbol = symbolInput.trim().replace(/^CONFIG_/, '');
  const configKey = `CONFIG_${symbol}`;

  const kconfigEntries = index.kconfigs.filter((k) => k.symbol === symbol);
  const upstreamSet = new Set<string>();
  const downstreamSet = new Set<string>();

  for (const entry of kconfigEntries) {
    entry.dependsOn.forEach((d) => upstreamSet.add(d));
    entry.selects.forEach((s) => upstreamSet.add(s));
    entry.implies.forEach((im) => upstreamSet.add(im));
  }

  for (const candidate of index.kconfigs) {
    if (
      candidate.symbol !== symbol &&
      (candidate.dependsOn.includes(symbol) ||
        candidate.selects.includes(symbol) ||
        candidate.implies.includes(symbol))
    ) {
      downstreamSet.add(candidate.symbol);
    }
  }

  const makefileRules = index.makefileRules.filter(
    (r) => r.configSymbol === configKey || r.configSymbol.startsWith(`${configKey}_`)
  );

  const sourceSet = new Set<string>();
  for (const rule of makefileRules) {
    for (const target of rule.targets) {
      if (!target.endsWith('/')) {
        sourceSet.add(target);
      } else {
        // Include any indexed .c files inside referenced subdirectory
        for (const p of index.indexedPaths) {
          if (p.startsWith(target) && (p.endsWith('.c') || p.endsWith('.h'))) {
            sourceSet.add(p);
          }
        }
      }
    }
  }

  const symbolLower = symbol.toLowerCase();
  const tokenParts = symbolLower.split('_').filter((p) => p.length >= 3);

  // If Makefile yielded files, gather C symbols inside those files first
  const relatedSymbols: CSymbolHit[] = [];
  const seenSymbolIds = new Set<string>();

  for (const sym of index.cSymbols) {
    if (sourceSet.has(sym.filePath)) {
      seenSymbolIds.add(sym.id);
      relatedSymbols.push(sym);
    }
  }

  // Also match C symbols whose identifier or file path closely corresponds to the config token
  if (relatedSymbols.length < 12) {
    for (const sym of index.cSymbols) {
      if (seenSymbolIds.has(sym.id)) continue;
      const hay = `${sym.name} ${sym.filePath}`.toLowerCase();
      if (hay.includes(symbolLower) || (tokenParts.length > 0 && tokenParts.every((p) => hay.includes(p)))) {
        seenSymbolIds.add(sym.id);
        relatedSymbols.push(sym);
        sourceSet.add(sym.filePath);
      }
      if (relatedSymbols.length >= 16) break;
    }
  }

  return {
    symbol,
    configKey,
    kconfigEntries,
    upstreamDeps: Array.from(upstreamSet),
    downstreamDependents: Array.from(downstreamSet).slice(0, 16),
    makefileRules,
    sourceFiles: Array.from(sourceSet),
    relatedSymbols,
  };
}

export function formatTraceAsMarkdown(
  trace: FeatureTraceResult,
  sourceConfig: KernelSourceConfig
): string {
  const primaryKconfig = trace.kconfigEntries[0];
  const lines: string[] = [
    `## Linux Kernel Trace: \`${trace.configKey}\``,
    '',
    `- **Repository:** \`${sourceConfig.owner}/${sourceConfig.repo}\` (\`${sourceConfig.ref}\`)`,
  ];

  if (primaryKconfig) {
    const kUrl = buildGitHubBlobUrl(
      sourceConfig.owner,
      sourceConfig.repo,
      sourceConfig.ref,
      primaryKconfig.filePath,
      primaryKconfig.lineStart,
      primaryKconfig.lineEnd
    );
    lines.push(
      `- **Subsystem:** \`${primaryKconfig.subsystem}\``,
      `- **Prompt & Type:** ${primaryKconfig.prompt || trace.symbol} (\`${primaryKconfig.type}\`)`,
      `- **Kconfig Source:** [${primaryKconfig.filePath}#L${primaryKconfig.lineStart}](${kUrl})`
    );
    if (trace.upstreamDeps.length > 0) {
      lines.push(`- **Dependencies / Selects:** ${trace.upstreamDeps.map((d) => `\`${d}\``).join(', ')}`);
    }
  }

  if (trace.makefileRules.length > 0) {
    lines.push('', '### Kbuild Makefile Linkage', '| Makefile | Line | Target Objects / Source |', '| :--- | ---: | :--- |');
    for (const rule of trace.makefileRules) {
      const mUrl = buildGitHubBlobUrl(
        sourceConfig.owner,
        sourceConfig.repo,
        sourceConfig.ref,
        rule.filePath,
        rule.line
      );
      lines.push(
        `| [${rule.filePath}](${mUrl}) | ${rule.line} | \`${rule.targets.join(', ')}\` |`
      );
    }
  }

  if (trace.relatedSymbols.length > 0) {
    lines.push('', '### Traced C Implementation & Symbols', '| Symbol | Kind | GitHub Location |', '| :--- | :--- | :--- |');
    for (const sym of trace.relatedSymbols.slice(0, 12)) {
      const sUrl = buildGitHubBlobUrl(
        sourceConfig.owner,
        sourceConfig.repo,
        sourceConfig.ref,
        sym.filePath,
        sym.lineStart,
        sym.lineEnd
      );
      lines.push(
        `| \`${sym.name}\` | ${sym.kind} | [${sym.filePath}#L${sym.lineStart}](${sUrl}) |`
      );
    }
  }

  if (primaryKconfig?.help) {
    lines.push('', '### Kconfig Help Summary', '', `> ${primaryKconfig.help.replace(/\n/g, ' ')}`);
  }

  return lines.join('\n');
}

interface DeprecatedSymbolRule {
  reason: string;
  replacement?: string;
}

const KNOWN_DEPRECATED_SYMBOLS: Record<string, DeprecatedSymbolRule> = {
  SLAB: {
    reason: 'Classic SLAB allocator was deprecated and removed in Linux 6.8 due to redundant maintenance overhead.',
    replacement: 'SLUB',
  },
  SLOB: {
    reason: 'Simple List Of Blocks (SLOB) allocator was removed in Linux 6.4; use SLUB_TINY for constrained devices.',
    replacement: 'SLUB',
  },
  REISERFS_FS: {
    reason: 'ReiserFS was marked obsolete in Linux 6.6 and removed in Linux 6.13.',
    replacement: 'EXT4_FS',
  },
  IDE: {
    reason: 'Legacy drivers/ide subsystem was removed in Linux 5.14 in favor of libata.',
    replacement: 'ATA',
  },
  SYSCTL_SYSCALL: {
    reason: 'Binary sys_sysctl() syscall wrapper was removed in Linux 5.5; use /proc/sys instead.',
    replacement: 'PROC_SYSCTL',
  },
  INET_LRO: {
    reason: 'Legacy Large Receive Offload (LRO) was removed in favor of Generic Receive Offload (GRO).',
    replacement: 'INET',
  },
  NO_BOOTMEM: {
    reason: 'bootmem allocator compatibility option was removed after full migration to memblock.',
  },
  FB_VESA: {
    reason: 'Legacy vesafb driver is superseded by SimpleDRM / EFI framebuffer drivers on modern kernels.',
    replacement: 'DRM_SIMPLEDRM',
  },
  ANDROID_LOGGER: {
    reason: 'In-kernel Android logger ring buffer was removed from staging; modern Android uses userspace logd/pstore.',
    replacement: 'PSTORE',
  },
  ACPI_PROCFS_POWER: {
    reason: 'Legacy /proc/acpi/battery procfs interface was deprecated and removed in favor of sysfs.',
    replacement: 'POWER_SUPPLY',
  },
  NF_CONNTRACK_PROCFS: {
    reason: 'Legacy /proc/net/nf_conntrack interface was deprecated in favor of nfnetlink.',
    replacement: 'NF_CONNTRACK_NETLINK',
  },
  EXT3_FS: {
    reason: 'Standalone ext3 module was merged into ext4 driver; enable CONFIG_EXT4_FS instead.',
    replacement: 'EXT4_FS',
  },
  STAGING_MEDIA: {
    reason: 'Staging media drivers lack stable ABI guarantees and are deprecated once promoted to drivers/media.',
    replacement: 'MEDIA_SUPPORT',
  },
};

const CRITICAL_DEPENDENCY_RULES: Record<string, { deps: string[]; note?: string }> = {
  SCHED_SMT: { deps: ['SMP'], note: 'SMT sibling scheduling requires Symmetric Multi-Processing.' },
  TRANSPARENT_HUGEPAGE: { deps: ['MMU'], note: 'Transparent hugepages require paged virtual memory (MMU).' },
  MEMCG: { deps: ['CGROUPS'], note: 'Memory controller requires Control Groups (CGROUPS).' },
  CGROUP_SCHED: { deps: ['CGROUPS'], note: 'Group CPU scheduling requires Control Groups (CGROUPS).' },
  FAIR_GROUP_SCHED: { deps: ['CGROUPS'], note: 'Fair group scheduling requires Control Groups (CGROUPS).' },
  CFS_BANDWIDTH: { deps: ['CGROUP_SCHED'], note: 'CFS bandwidth throttling requires CGROUP_SCHED.' },
  INET: { deps: ['NET'], note: 'TCP/IPv4 networking stack requires Networking support (NET).' },
  IPV6: { deps: ['NET'], note: 'IPv6 protocol support requires Networking support (NET).' },
  NETFILTER: { deps: ['NET'], note: 'Packet filtering framework requires Networking support (NET).' },
  BPF_JIT: { deps: ['BPF_SYSCALL'], note: 'eBPF JIT compiler requires BPF_SYSCALL in standard configurations.' },
  ZSWAP: { deps: ['SWAP'], note: 'Compressed swap cache requires swap device support (SWAP).' },
  SLUB_DEBUG: { deps: ['SLUB'], note: 'SLUB debugging requires the SLUB allocator.' },
  KVM_INTEL: { deps: ['KVM'], note: 'Intel VT-x module requires base KVM hypervisor support.' },
  KVM_AMD: { deps: ['KVM'], note: 'AMD-V module requires base KVM hypervisor support.' },
};

const BUILTIN_CHOICE_GROUPS: Array<{
  id: string;
  label: string;
  preferred?: string;
  members: string[];
}> = [
  {
    id: 'builtin:preemption',
    label: 'Kernel Preemption Model',
    preferred: 'PREEMPT',
    members: ['PREEMPT_NONE', 'PREEMPT_VOLUNTARY', 'PREEMPT', 'PREEMPT_RT'],
  },
  {
    id: 'builtin:slab',
    label: 'Kernel Slab Allocator',
    preferred: 'SLUB',
    members: ['SLAB', 'SLUB', 'SLOB'],
  },
  {
    id: 'builtin:tick',
    label: 'Timer Tick / NO_HZ Mode',
    preferred: 'NO_HZ_IDLE',
    members: ['HZ_PERIODIC', 'NO_HZ_IDLE', 'NO_HZ_FULL'],
  },
];

export function validateDotConfig(
  entries: DotConfigEntry[],
  kconfigs: KconfigEntry[]
): DotConfigValidationReport {
  const issues: DotConfigValidationIssue[] = [];

  const entriesByShort = new Map<string, DotConfigEntry[]>();
  const latestByShort = new Map<string, DotConfigEntry>();
  const enabledSet = new Set<string>();
  const disabledSet = new Set<string>();

  for (const entry of entries) {
    const bucket = entriesByShort.get(entry.shortName) ?? [];
    bucket.push(entry);
    entriesByShort.set(entry.shortName, bucket);
    latestByShort.set(entry.shortName, entry);
  }

  for (const [shortName, entry] of latestByShort.entries()) {
    if (entry.state === 'y' || entry.state === 'm') {
      enabledSet.add(shortName);
    } else if (entry.state === 'n') {
      disabledSet.add(shortName);
    }
  }

  const kconfigBySymbol = new Map<string, KconfigEntry>();
  const kconfigsByChoice = new Map<string, KconfigEntry[]>();
  for (const kc of kconfigs) {
    if (!kconfigBySymbol.has(kc.symbol)) {
      kconfigBySymbol.set(kc.symbol, kc);
    }
    if (kc.choiceGroup) {
      const grp = kconfigsByChoice.get(kc.choiceGroup) ?? [];
      grp.push(kc);
      kconfigsByChoice.set(kc.choiceGroup, grp);
    }
  }

  // 1. Duplicate definitions in .config
  for (const [shortName, bucket] of entriesByShort.entries()) {
    if (bucket.length <= 1) continue;
    const states = new Set(bucket.map((b) => b.state));
    const first = bucket[0];
    const last = bucket[bucket.length - 1];
    const conflicting = states.size > 1;
    issues.push({
      id: `dup:${shortName}:${last.line}`,
      symbol: last.symbol,
      shortName,
      line: last.line,
      severity: conflicting ? 'error' : 'warning',
      kind: 'duplicate_entry',
      title: conflicting ? 'Conflicting Duplicate Symbol' : 'Duplicate .config Line',
      detail: conflicting
        ? `${last.symbol} was first set on line ${first.line} (${first.state === 'n' ? 'not set' : `=${first.rawValue}`}) and overridden on line ${last.line}.`
        : `${last.symbol} appears ${bucket.length} times (lines ${bucket.map((b) => b.line).join(', ')}).`,
      relatedSymbols: [shortName],
      fix: {
        label: `Remove L${last.line}`,
        actionType: 'remove_duplicate',
        targetSymbol: shortName,
        line: last.line,
      },
    });
  }

  // 2. Deprecated / Obsolete / Removed symbols (curated catalog + parsed Kconfig help/prompt)
  for (const [shortName, entry] of latestByShort.entries()) {
    if (entry.state === 'n') continue;
    const known = KNOWN_DEPRECATED_SYMBOLS[shortName];
    const kc = kconfigBySymbol.get(shortName);
    const helpLooksDeprecated =
      kc &&
      (/\b(deprecated|obsolete)\b/i.test(kc.prompt) ||
        /(?:is|are|marked)\s+(?:now\s+)?(?:deprecated|obsolete)/i.test(kc.help));

    if (known || helpLooksDeprecated) {
      const replacement = known?.replacement;
      issues.push({
        id: `deprecated:${shortName}:${entry.line}`,
        symbol: entry.symbol,
        shortName,
        line: entry.line,
        severity: 'warning',
        kind: 'deprecated',
        title: replacement ? `Deprecated -> Use CONFIG_${replacement}` : 'Deprecated / Obsolete Symbol',
        detail:
          known?.reason ??
          `Loaded Kconfig metadata marks ${entry.symbol} as deprecated/obsolete.`,
        relatedSymbols: replacement ? [replacement] : [],
        replacement: replacement ? `CONFIG_${replacement}` : undefined,
        fix: replacement
          ? {
              label: `Switch to CONFIG_${replacement}`,
              actionType: 'replace_symbol',
              targetSymbol: shortName,
              replacementSymbol: replacement,
            }
          : {
              label: `Disable ${entry.symbol}`,
              actionType: 'disable_symbol',
              targetSymbol: shortName,
            },
      });
    }
  }

  // 3. Mutually exclusive Kconfig choice conflicts
  const checkedChoicePairs = new Set<string>();
  const evaluateChoiceMembers = (groupLabel: string, memberSymbols: string[], preferred?: string) => {
    const activeMembers = memberSymbols
      .filter((sym) => enabledSet.has(sym))
      .map((sym) => latestByShort.get(sym)!)
      .filter(Boolean);

    if (activeMembers.length <= 1) return;

    const sortedActive = [...activeMembers].sort((a, b) => a.line - b.line);
    const pairKey = sortedActive.map((m) => m.shortName).join('|');
    if (checkedChoicePairs.has(pairKey)) return;
    checkedChoicePairs.add(pairKey);

    const keepEntry =
      (preferred && sortedActive.find((m) => m.shortName === preferred)) ||
      sortedActive.find((m) => !KNOWN_DEPRECATED_SYMBOLS[m.shortName]) ||
      sortedActive[0];

    for (const conflictEntry of sortedActive) {
      if (conflictEntry.shortName === keepEntry.shortName) continue;
      issues.push({
        id: `choice:${conflictEntry.shortName}:${conflictEntry.line}`,
        symbol: conflictEntry.symbol,
        shortName: conflictEntry.shortName,
        line: conflictEntry.line,
        severity: 'error',
        kind: 'choice_conflict',
        title: `Mutually Exclusive ${groupLabel}`,
        detail: `${conflictEntry.symbol} conflicts with ${keepEntry.symbol} (line ${keepEntry.line}) inside the same single-choice Kconfig block.`,
        relatedSymbols: [keepEntry.shortName],
        fix: {
          label: `Disable ${conflictEntry.symbol}`,
          actionType: 'disable_symbol',
          targetSymbol: conflictEntry.shortName,
        },
      });
    }
  };

  for (const grp of BUILTIN_CHOICE_GROUPS) {
    evaluateChoiceMembers(grp.label, grp.members, grp.preferred);
  }
  for (const [choiceId, members] of kconfigsByChoice.entries()) {
    const groupLabel = members[0]?.subsystem
      ? `${members[0].subsystem} Choice`
      : choiceId;
    evaluateChoiceMembers(
      groupLabel,
      members.map((m) => m.symbol)
    );
  }

  // 4. Missing or explicitly disabled dependencies & unsatisfied select rules
  const recordedDeps = new Set<string>();
  for (const shortName of enabledSet) {
    const entry = latestByShort.get(shortName);
    if (!entry) continue;

    const critical = CRITICAL_DEPENDENCY_RULES[shortName];
    if (critical) {
      for (const dep of critical.deps) {
        if (!enabledSet.has(dep)) {
          const key = `${shortName}->${dep}`;
          recordedDeps.add(key);
          const explicitlyDisabled = disabledSet.has(dep);
          issues.push({
            id: `dep:${key}:${entry.line}`,
            symbol: entry.symbol,
            shortName,
            line: entry.line,
            severity: 'error',
            kind: 'missing_dependency',
            title: explicitlyDisabled
              ? `Requires Disabled CONFIG_${dep}`
              : `Missing CONFIG_${dep}`,
            detail: `${entry.symbol} depends on CONFIG_${dep}, which is ${explicitlyDisabled ? 'explicitly disabled (# is not set)' : 'missing/not enabled'}. ${critical.note ?? ''}`.trim(),
            relatedSymbols: [dep],
            fix: {
              label: `Enable CONFIG_${dep}=y`,
              actionType: 'enable_symbol',
              targetSymbol: dep,
            },
          });
        }
      }
    }

    const kc = kconfigBySymbol.get(shortName);
    if (kc) {
      for (const dep of kc.dependsOn) {
        const key = `${shortName}->${dep}`;
        if (recordedDeps.has(key)) continue;
        // Flag Kconfig dependencies whenever the prerequisite is explicitly disabled in .config
        if (disabledSet.has(dep)) {
          recordedDeps.add(key);
          issues.push({
            id: `kdep:${key}:${entry.line}`,
            symbol: entry.symbol,
            shortName,
            line: entry.line,
            severity: 'error',
            kind: 'missing_dependency',
            title: `Unsatisfied Kconfig Dependency (CONFIG_${dep})`,
            detail: `${kc.filePath}:${kc.lineStart} states ${shortName} depends on ${dep}, which is explicitly disabled in this .config.`,
            relatedSymbols: [dep],
            fix: {
              label: `Enable CONFIG_${dep}=y`,
              actionType: 'enable_symbol',
              targetSymbol: dep,
            },
          });
        }
      }

      for (const sel of kc.selects) {
        if (disabledSet.has(sel)) {
          issues.push({
            id: `sel:${shortName}->${sel}:${entry.line}`,
            symbol: entry.symbol,
            shortName,
            line: entry.line,
            severity: 'error',
            kind: 'unsatisfied_select',
            title: `Selected Symbol CONFIG_${sel} Disabled`,
            detail: `${entry.symbol} selects CONFIG_${sel} in ${kc.filePath}:${kc.lineStart}, but CONFIG_${sel} is explicitly marked "is not set".`,
            relatedSymbols: [sel],
            fix: {
              label: `Enable CONFIG_${sel}=y`,
              actionType: 'enable_symbol',
              targetSymbol: sel,
            },
          });
        }
      }
    }
  }

  issues.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'error' ? -1 : 1;
    return a.line - b.line;
  });

  const issueByLine: Record<number, DotConfigValidationIssue[]> = {};
  const issueBySymbol: Record<string, DotConfigValidationIssue[]> = {};
  const affectedSymbols = new Set<string>();
  let errorCount = 0;
  let warningCount = 0;

  for (const issue of issues) {
    if (issue.severity === 'error') errorCount += 1;
    else warningCount += 1;
    affectedSymbols.add(issue.shortName);
    if (!issueByLine[issue.line]) issueByLine[issue.line] = [];
    issueByLine[issue.line].push(issue);
    if (!issueBySymbol[issue.shortName]) issueBySymbol[issue.shortName] = [];
    issueBySymbol[issue.shortName].push(issue);
  }

  return {
    issues,
    errorCount,
    warningCount,
    affectedSymbolCount: affectedSymbols.size,
    issueByLine,
    issueBySymbol,
  };
}

export function applyDotConfigAutoFix(
  dotConfigText: string,
  issue: DotConfigValidationIssue
): string {
  const fix = issue.fix;
  if (!fix) return dotConfigText;

  const lines = dotConfigText.replace(/\r\n/g, '\n').split('\n');

  const setSymbolState = (shortSym: string, enabled: boolean) => {
    const fullSym = `CONFIG_${shortSym}`;
    const setRegex = new RegExp(`^\\s*${fullSym}=.*$`);
    const unsetRegex = new RegExp(`^\\s*#\\s*${fullSym}\\s+is not set\\s*$`);
    let replaced = false;

    for (let i = 0; i < lines.length; i += 1) {
      if (setRegex.test(lines[i]) || unsetRegex.test(lines[i])) {
        if (!replaced) {
          lines[i] = enabled ? `${fullSym}=y` : `# ${fullSym} is not set`;
          replaced = true;
        }
      }
    }

    if (!replaced && enabled) {
      const insertAt = Math.max(0, issue.line - 1);
      lines.splice(insertAt, 0, `${fullSym}=y`);
    }
  };

  if (fix.actionType === 'disable_symbol') {
    setSymbolState(fix.targetSymbol, false);
  } else if (fix.actionType === 'enable_symbol') {
    setSymbolState(fix.targetSymbol, true);
  } else if (fix.actionType === 'replace_symbol') {
    setSymbolState(fix.targetSymbol, false);
    if (fix.replacementSymbol) {
      setSymbolState(fix.replacementSymbol, true);
    }
  } else if (fix.actionType === 'remove_duplicate' && fix.line) {
    const idx = fix.line - 1;
    if (idx >= 0 && idx < lines.length) {
      lines.splice(idx, 1);
    }
  }

  return lines.join('\n');
}
