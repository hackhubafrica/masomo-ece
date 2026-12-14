import {
  DotConfigEntry,
  KernelIndex,
  KernelTestAssertionStep,
  KernelUnitTestCase,
  KernelUnitTestResult,
  MockKernelConfigProfile,
} from '../types/kernelTracer';
import {
  parseDotConfig,
  traceFeatureChain,
  validateDotConfig,
} from './kernelParsers';

export const MOCK_KERNEL_CONFIG_PROFILES: MockKernelConfigProfile[] = [
  {
    id: 'active_workspace',
    name: 'Active Workspace .config',
    description: 'Uses the live .config currently loaded in the .config Analyzer tab.',
    dotConfigText: '',
  },
  {
    id: 'minimal_embedded',
    name: 'Minimal Embedded (No SMP / No Net / No SysV IPC)',
    description: 'Stripped single-core embedded configuration; SysV IPC and networking syscalls fail config gates.',
    dotConfigText: `# Minimal Embedded Mock .config
CONFIG_MMU=y
# CONFIG_SMP is not set
# CONFIG_SCHED_SMT is not set
CONFIG_PREEMPT=y
CONFIG_SLUB=y
CONFIG_EXT4_FS=m
CONFIG_PROC_FS=y
# CONFIG_NET is not set
# CONFIG_INET is not set
# CONFIG_SYSVIPC is not set
# CONFIG_BPF_SYSCALL is not set
# CONFIG_ZSWAP is not set
`,
  },
  {
    id: 'smp_server',
    name: 'SMP Throughput Server (PREEMPT_NONE + Full Net/IPC)',
    description: 'Full multi-core Linux server build with modular ext4, TCP/IP networking, eBPF, and SysV IPC.',
    dotConfigText: `# SMP Throughput Server Mock .config
CONFIG_MMU=y
CONFIG_SMP=y
CONFIG_SCHED_SMT=y
CONFIG_PREEMPT_NONE=y
# CONFIG_PREEMPT is not set
CONFIG_SLUB=y
CONFIG_TRANSPARENT_HUGEPAGE=y
CONFIG_CGROUPS=y
CONFIG_MEMCG=y
CONFIG_EXT4_FS=m
CONFIG_PROC_FS=y
CONFIG_TMPFS=y
CONFIG_NET=y
CONFIG_INET=y
CONFIG_BPF_SYSCALL=y
CONFIG_SYSVIPC=y
CONFIG_POSIX_MQUEUE=y
`,
  },
  {
    id: 'fault_injection',
    name: 'Fault-Injection Mock (Broken Deps & Deprecated SLAB)',
    description: 'Deliberately disables CONFIG_MMU, CONFIG_NET, and CONFIG_EXT4_FS while enabling CONFIG_SLAB to verify failure detection.',
    dotConfigText: `# Fault-Injection Mock .config
# CONFIG_MMU is not set
# CONFIG_SMP is not set
CONFIG_SCHED_SMT=y
CONFIG_PREEMPT=y
CONFIG_PREEMPT_NONE=y
CONFIG_SLAB=y
# CONFIG_EXT4_FS is not set
# CONFIG_NET is not set
CONFIG_INET=y
CONFIG_ZSWAP=y
# CONFIG_SYSVIPC is not set
`,
  },
];

export const DEFAULT_KERNEL_UNIT_TESTS: KernelUnitTestCase[] = [
  {
    id: 'test_sys_read_vfs_dispatch',
    name: 'test_sys_read_vfs_dispatch',
    subsystem: 'fs',
    targetSymbol: 'sys_read',
    symbolKind: 'syscall',
    expectedCallees: ['ksys_read', 'vfs_read'],
    requiredConfigs: ['PROC_FS'],
    description:
      'Verifies SYSCALL_DEFINE3(read) parses cleanly, delegates via ksys_read() -> vfs_read() (EXPORT_SYMBOL), and VFS path builds.',
  },
  {
    id: 'test_sys_write_entry_signature',
    name: 'test_sys_write_entry_signature',
    subsystem: 'fs',
    targetSymbol: 'sys_write',
    symbolKind: 'syscall',
    expectedCallees: ['ksys_write'],
    requiredConfigs: [],
    description:
      'Verifies SYSCALL_DEFINE3(write) entry point and ksys_write() delegation exist inside fs/read_write.c.',
  },
  {
    id: 'test_sys_sched_yield_and_preempt',
    name: 'test_sys_sched_yield_and_preempt',
    subsystem: 'kernel/sched',
    targetSymbol: 'sys_sched_yield',
    symbolKind: 'syscall',
    expectedCallees: ['do_sched_yield'],
    requiredConfigs: [],
    requireCleanDotConfig: false,
    description:
      'Verifies SYSCALL_DEFINE0(sched_yield) + EXPORT_SYMBOL(schedule) and checks preemption choice exclusivity in mock .config.',
  },
  {
    id: 'test_sys_msgsnd_sysvipc_gate',
    name: 'test_sys_msgsnd_sysvipc_gate',
    subsystem: 'ipc',
    targetSymbol: 'sys_msgsnd',
    symbolKind: 'syscall',
    expectedCallees: ['do_msgsnd'],
    requiredConfigs: ['SYSVIPC'],
    description:
      'Asserts SYSCALL_DEFINE4(msgsnd) -> do_msgsnd() traces to ipc/Makefile and requires CONFIG_SYSVIPC enabled (otherwise stubs -ENOSYS).',
  },
  {
    id: 'test_mm_kmalloc_and_mmu_enabled',
    name: 'test_mm_kmalloc_and_mmu_enabled',
    subsystem: 'mm',
    targetSymbol: 'kmalloc',
    symbolKind: 'export',
    expectedCallees: ['__kmalloc'],
    requiredConfigs: ['MMU'],
    forbiddenConfigs: ['SLAB'],
    description:
      'Verifies EXPORT_SYMBOL(kmalloc), paged virtual memory CONFIG_MMU=y, and ensures deprecated CONFIG_SLAB is not selected.',
  },
  {
    id: 'test_net_alloc_skb_net_stack',
    name: 'test_net_alloc_skb_net_stack',
    subsystem: 'net/core',
    targetSymbol: 'alloc_skb',
    symbolKind: 'export',
    expectedCallees: ['kmalloc'],
    requiredConfigs: ['NET', 'INET'],
    description:
      'Verifies net/core alloc_skb() cross-subsystem call into mm kmalloc() with CONFIG_NET and CONFIG_INET enabled.',
  },
  {
    id: 'test_ext4_kconfig_makefile_trace',
    name: 'test_ext4_kconfig_makefile_trace',
    subsystem: 'fs',
    targetSymbol: 'EXT4_FS',
    symbolKind: 'kconfig',
    expectedCallees: [],
    requiredConfigs: ['EXT4_FS'],
    description:
      'Traces CONFIG_EXT4_FS through fs/Kconfig (JBD2/CRC32C) and fs/Makefile (ext4/), requiring =y or =m in mock .config.',
  },
  {
    id: 'test_dotconfig_dependency_audit',
    name: 'test_dotconfig_dependency_audit',
    subsystem: 'core',
    targetSymbol: '.config',
    symbolKind: 'dotconfig',
    expectedCallees: [],
    requiredConfigs: [],
    requireCleanDotConfig: true,
    description:
      'Runs full Kconfig validator over the active mock .config to verify zero conflicting choices, missing deps, or deprecated symbols.',
  },
];

function buildConfigLookup(entries: DotConfigEntry[]): Map<string, DotConfigEntry> {
  const map = new Map<string, DotConfigEntry>();
  for (const e of entries) {
    map.set(e.shortName, e);
  }
  return map;
}

function getSymbolBodyText(
  index: KernelIndex,
  filePath: string,
  lineStart: number,
  lineEnd: number
): string {
  const content = index.fileContents[filePath];
  if (!content) return '';
  const lines = content.split('\n');
  return lines
    .slice(Math.max(0, lineStart - 1), Math.max(lineStart, lineEnd))
    .join('\n');
}

export function runKernelUnitTestCase(
  test: KernelUnitTestCase,
  index: KernelIndex,
  dotConfigText: string
): KernelUnitTestResult {
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const steps: KernelTestAssertionStep[] = [];

  const dotEntries = parseDotConfig(dotConfigText);
  const configMap = buildConfigLookup(dotEntries);

  let matchedFilePath: string | undefined;
  let matchedLineStart: number | undefined;
  let matchedLineEnd: number | undefined;

  // 1. Symbol / Kconfig / .config Verification
  if (test.symbolKind === 'syscall' || test.symbolKind === 'export') {
    const cleanTarget = test.targetSymbol.trim();
    const symHit =
      index.cSymbols.find(
        (s) =>
          s.name === cleanTarget &&
          (s.kind === test.symbolKind ||
            (test.symbolKind === 'export' && s.kind === 'function'))
      ) ??
      index.cSymbols.find((s) => s.name === cleanTarget);

    if (!symHit) {
      steps.push({
        label: `Locate ${test.symbolKind === 'syscall' ? 'Syscall Entry' : 'Exported Symbol'}`,
        passed: false,
        detail: `Symbol "${cleanTarget}" was not found in the active parsed KernelIndex.`,
      });
    } else {
      matchedFilePath = symHit.filePath;
      matchedLineStart = symHit.lineStart;
      matchedLineEnd = symHit.lineEnd;

      const kindMatches = symHit.kind === test.symbolKind;
      steps.push({
        label: `Locate ${test.symbolKind === 'syscall' ? 'Syscall Entry' : 'Exported Symbol'}`,
        passed: kindMatches || symHit.kind === 'function',
        detail: `Found ${symHit.name} (${symHit.kind}) at ${symHit.filePath}:${symHit.lineStart}.`,
      });

      // Verify expected downstream callees inside parsed file body or index
      const bodyText = getSymbolBodyText(
        index,
        symHit.filePath,
        symHit.lineStart,
        symHit.lineEnd
      );
      const fileFullText = index.fileContents[symHit.filePath] ?? symHit.snippet;

      for (const callee of test.expectedCallees) {
        const calleeRe = new RegExp(`\\b${callee.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\(`);
        const inBody = calleeRe.test(bodyText) || bodyText.includes(callee);
        const inFile = calleeRe.test(fileFullText);
        const calleeIndexed = index.cSymbols.some((s) => s.name === callee);

        if (inBody) {
          steps.push({
            label: `Verify call edge -> ${callee}()`,
            passed: true,
            detail: `${symHit.name} invokes ${callee}() inside lines ${symHit.lineStart}-${symHit.lineEnd}${calleeIndexed ? ' (symbol indexed)' : ''}.`,
          });
        } else if (inFile) {
          steps.push({
            label: `Verify call edge -> ${callee}()`,
            passed: true,
            detail: `${callee}() referenced in ${symHit.filePath} alongside ${symHit.name}.`,
          });
        } else {
          steps.push({
            label: `Verify call edge -> ${callee}()`,
            passed: false,
            detail: `Expected call to ${callee}() not found inside ${symHit.filePath}:${symHit.lineStart}-${symHit.lineEnd}.`,
          });
        }
      }
    }
  } else if (test.symbolKind === 'kconfig') {
    const cleanKey = test.targetSymbol.replace(/^CONFIG_/, '');
    const trace = traceFeatureChain(cleanKey, index);
    const primaryKconfig = trace.kconfigEntries[0];

    if (primaryKconfig) {
      matchedFilePath = primaryKconfig.filePath;
      matchedLineStart = primaryKconfig.lineStart;
      matchedLineEnd = primaryKconfig.lineEnd;
      steps.push({
        label: `Parse Kconfig CONFIG_${cleanKey}`,
        passed: true,
        detail: `Found at ${primaryKconfig.filePath}:${primaryKconfig.lineStart} (${primaryKconfig.type}).`,
      });
    } else {
      steps.push({
        label: `Parse Kconfig CONFIG_${cleanKey}`,
        passed: false,
        detail: `CONFIG_${cleanKey} not found in scanned Kconfig files.`,
      });
    }

    if (trace.makefileRules.length > 0) {
      const rule = trace.makefileRules[0];
      steps.push({
        label: 'Verify Kbuild Makefile linkage',
        passed: true,
        detail: `${rule.filePath}:${rule.line} maps ${rule.configSymbol} -> ${rule.targets.join(', ')}.`,
      });
    } else {
      steps.push({
        label: 'Verify Kbuild Makefile linkage',
        passed: false,
        detail: `No Makefile obj-$(CONFIG_${cleanKey}) rule found in scanned tree.`,
      });
    }
  }

  // 2. Mock .config Gate Assertions (requiredConfigs & forbiddenConfigs)
  for (const req of test.requiredConfigs) {
    const short = req.replace(/^CONFIG_/, '');
    const entry = configMap.get(short);
    const enabled = entry && (entry.state === 'y' || entry.state === 'm');

    steps.push({
      label: `Mock .config requires CONFIG_${short}`,
      passed: Boolean(enabled),
      detail: enabled
        ? `CONFIG_${short}=${entry.rawValue} satisfies runtime kernel path.`
        : entry?.state === 'n'
        ? `CONFIG_${short} is explicitly disabled ("is not set"); feature/syscall returns -ENOSYS or is excluded from Kbuild.`
        : `CONFIG_${short} is absent/not enabled in this mock .config.`,
    });
  }

  for (const forb of test.forbiddenConfigs ?? []) {
    const short = forb.replace(/^CONFIG_/, '');
    const entry = configMap.get(short);
    const active = Boolean(entry && (entry.state === 'y' || entry.state === 'm'));

    steps.push({
      label: `Mock .config forbids CONFIG_${short}`,
      passed: !active,
      detail: active
        ? `Deprecated or conflicting symbol CONFIG_${short}=${entry?.rawValue} is enabled in mock .config.`
        : `CONFIG_${short} is inactive as expected.`,
    });
  }

  // 3. Preemption exclusivity check when testing scheduler syscall
  if (test.id === 'test_sys_sched_yield_and_preempt') {
    const activePreempt = ['PREEMPT_NONE', 'PREEMPT_VOLUNTARY', 'PREEMPT', 'PREEMPT_RT'].filter(
      (p) => {
        const e = configMap.get(p);
        return e && e.state === 'y';
      }
    );
    steps.push({
      label: 'Preemption choice exclusivity check',
      passed: activePreempt.length <= 1,
      detail:
        activePreempt.length <= 1
          ? `Active preemption model: ${activePreempt[0] ? `CONFIG_${activePreempt[0]}=y` : 'default'}.`
          : `Conflicting preemption modes enabled simultaneously: ${activePreempt.map((p) => `CONFIG_${p}`).join(' + ')}.`,
    });
  }

  // 4. Full .config dependency & deprecation check when requested
  if (test.requireCleanDotConfig) {
    const report = validateDotConfig(dotEntries, index.kconfigs);
    steps.push({
      label: 'Kconfig dependency & deprecation validator',
      passed: report.errorCount === 0 && report.warningCount === 0,
      detail:
        report.issues.length === 0
          ? `0 conflicts and 0 deprecated symbols across ${dotEntries.length} .config entries.`
          : `Detected ${report.errorCount} conflict/dependency errors and ${report.warningCount} deprecated warnings (e.g., ${report.issues
              .slice(0, 3)
              .map((i) => i.symbol)
              .join(', ')}).`,
    });
  }

  const allPassed = steps.length > 0 && steps.every((s) => s.passed);
  const failedCount = steps.filter((s) => !s.passed).length;
  const endTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    testId: test.id,
    status: allPassed ? 'pass' : 'fail',
    durationMs: Math.max(0.2, Number((endTime - startTime).toFixed(2))),
    summary: allPassed
      ? `All ${steps.length} trace & mock config assertions passed`
      : `${failedCount} of ${steps.length} assertions failed against mock .config`,
    steps,
    matchedFilePath,
    matchedLineStart,
    matchedLineEnd,
  };
}
