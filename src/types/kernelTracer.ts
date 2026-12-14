export type KernelSourceMode = 'curated' | 'github' | 'local';

export type KernelTracerSubTab =
  | 'features'
  | 'callgraph'
  | 'dotconfig'
  | 'symbols'
  | 'tests'
  | 'architecture';

export type KconfigValueType =
  | 'bool'
  | 'tristate'
  | 'int'
  | 'hex'
  | 'string'
  | 'menuconfig'
  | 'unknown';

export interface KconfigEntry {
  symbol: string; // Without CONFIG_ prefix, e.g. 'SCHED_SMT'
  type: KconfigValueType;
  prompt: string;
  defaultVal?: string;
  dependsOn: string[];
  selects: string[];
  implies: string[];
  choiceGroup?: string;
  help: string;
  subsystem: string;
  filePath: string;
  lineStart: number;
  lineEnd: number;
}

export interface MakefileRule {
  configSymbol: string; // e.g. 'CONFIG_SMP' or 'obj-y'
  buildMode: 'y' | 'm' | 'conditional' | 'always';
  targets: string[]; // Resolved .c / .o / directory paths relative to repo root
  subdirs: string[];
  rawLine: string;
  subsystem: string;
  filePath: string;
  line: number;
}

export type CSymbolKind = 'syscall' | 'struct' | 'export' | 'init' | 'ops' | 'function';

export interface CSymbolHit {
  id: string;
  kind: CSymbolKind;
  name: string;
  signature: string;
  subsystem: string;
  filePath: string;
  lineStart: number;
  lineEnd: number;
  snippet: string;
}

export type DotConfigState = 'y' | 'm' | 'n' | 'value';

export interface DotConfigEntry {
  symbol: string; // Full CONFIG_... name
  shortName: string; // Without CONFIG_ prefix
  state: DotConfigState;
  rawValue: string;
  line: number;
  subsystemGuess: string;
}

export type DotConfigIssueSeverity = 'error' | 'warning';

export type DotConfigIssueKind =
  | 'deprecated'
  | 'missing_dependency'
  | 'unsatisfied_select'
  | 'choice_conflict'
  | 'duplicate_entry';

export interface DotConfigValidationFix {
  label: string;
  actionType: 'disable_symbol' | 'enable_symbol' | 'replace_symbol' | 'remove_duplicate';
  targetSymbol: string; // Without CONFIG_ prefix
  replacementSymbol?: string; // Without CONFIG_ prefix
  line?: number;
}

export interface DotConfigValidationIssue {
  id: string;
  symbol: string; // Full CONFIG_... name
  shortName: string; // Without CONFIG_ prefix
  line: number;
  severity: DotConfigIssueSeverity;
  kind: DotConfigIssueKind;
  title: string;
  detail: string;
  relatedSymbols: string[];
  replacement?: string;
  fix?: DotConfigValidationFix;
}

export interface DotConfigValidationReport {
  issues: DotConfigValidationIssue[];
  errorCount: number;
  warningCount: number;
  affectedSymbolCount: number;
  issueByLine: Record<number, DotConfigValidationIssue[]>;
  issueBySymbol: Record<string, DotConfigValidationIssue[]>;
}

export interface KernelSourceConfig {
  mode: KernelSourceMode;
  owner: string;
  repo: string;
  ref: string;
  loadedSubsystems: string[];
  localRootName?: string;
}

export interface KernelScanStats {
  filesScanned: number;
  kconfigCount: number;
  makefileRuleCount: number;
  cSymbolCount: number;
  indexedPathsCount: number;
}

export interface KernelIndex {
  kconfigs: KconfigEntry[];
  makefileRules: MakefileRule[];
  cSymbols: CSymbolHit[];
  indexedPaths: string[];
  fileContents: Record<string, string>;
  stats: KernelScanStats;
}

export interface FeatureTraceResult {
  symbol: string; // Without CONFIG_
  configKey: string; // CONFIG_...
  kconfigEntries: KconfigEntry[];
  upstreamDeps: string[];
  downstreamDependents: string[];
  makefileRules: MakefileRule[];
  sourceFiles: string[];
  relatedSymbols: CSymbolHit[];
}

export interface KernelTraceBookmark {
  id: string;
  symbol: string;
  owner: string;
  repo: string;
  ref: string;
  subsystem: string;
  summary: string;
  githubUrl: string;
  savedAt: number;
}

export type ArchitectureFlowId =
  | 'syscall_read'
  | 'sched_tick'
  | 'page_fault'
  | 'net_rx'
  | 'driver_io';

export interface ArchitectureStep {
  stepNumber: number;
  title: string;
  linuxLayer: string;
  linuxMechanism: string;
  linuxFilePath: string;
  linuxLine: number;
  linuxSymbol: string;
  microkernelLayer: string;
  microkernelMechanism: string;
  privilegeBoundaryCrossed: boolean;
}

export interface ArchitectureComparisonScenario {
  id: ArchitectureFlowId;
  title: string;
  subsystemTag: string;
  summary: string;
  linuxPrivilegeCrossings: number;
  microkernelIpcHops: number;
  linuxFaultImpact: string;
  microkernelFaultImpact: string;
  steps: ArchitectureStep[];
}

export interface MockKernelConfigProfile {
  id: string;
  name: string;
  description: string;
  dotConfigText: string;
}

export interface KernelTestAssertionStep {
  label: string;
  passed: boolean;
  detail: string;
}

export interface KernelUnitTestCase {
  id: string;
  name: string;
  subsystem: string;
  targetSymbol: string;
  symbolKind: 'syscall' | 'export' | 'kconfig' | 'dotconfig';
  expectedCallees: string[];
  requiredConfigs: string[];
  forbiddenConfigs?: string[];
  requireCleanDotConfig?: boolean;
  description: string;
  isCustom?: boolean;
}

export interface KernelUnitTestResult {
  testId: string;
  status: 'pass' | 'fail';
  durationMs: number;
  summary: string;
  steps: KernelTestAssertionStep[];
  matchedFilePath?: string;
  matchedLineStart?: number;
  matchedLineEnd?: number;
}

export type KernelTraceLogCategory =
  | 'index'
  | 'feature_trace'
  | 'symbol_inspect'
  | 'call_graph'
  | 'dotconfig'
  | 'unit_test'
  | 'search';

export interface KernelTraceLogEntry {
  id: string;
  timestamp: number;
  category: KernelTraceLogCategory;
  target: string;
  summary: string;
  filePath?: string;
  lineStart?: number;
  githubUrl?: string;
}
