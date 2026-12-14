import React, { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Cpu,
  ExternalLink,
  FileJson,
  FileText,
  FlaskConical,
  GitFork,
  Network,
  ScrollText,
  Search,
  Sliders,
  Trash2,
} from 'lucide-react';
import {
  ARCHITECTURE_SCENARIOS,
  buildCuratedKernelIndex,
  DEFAULT_KERNEL_SOURCE_CONFIG,
  SAMPLE_DOT_CONFIG,
} from '../../data/kernelTracerSeed';
import { CourseId } from '../../types/ece433';
import {
  CSymbolKind,
  FeatureTraceResult,
  KernelIndex,
  KernelSourceConfig,
  KernelTraceBookmark,
  KernelTraceLogCategory,
  KernelTraceLogEntry,
  KernelTracerSubTab,
} from '../../types/kernelTracer';
import { StudyNote } from '../../types/notes';
import { buildKernelCallGraph, KernelCallGraphData } from '../../utils/kernelCallGraph';
import {
  fetchGitHubRawOrApiFile,
  fetchGitHubRepoSummary,
  GitHubRepoSummary,
  LocalFileLoaderMap,
  pickAndScanLocalKernelDirectory,
  scanGitHubSubsystems,
  ScanProgressUpdate,
  scanUploadedKernelFileList,
} from '../../utils/kernelIngestion';
import {
  buildGitHubBlobUrl,
  formatTraceAsMarkdown,
  parseRepoSpec,
  traceFeatureChain,
} from '../../utils/kernelParsers';
import {
  exportArchitecturalJsonSnapshot,
  exportArchitecturalPdfReport,
} from '../../utils/kernelReportExport';
import { KernelSearchHit } from '../../utils/kernelSearch';
import { KernelArchitectureLabSubView } from './KernelArchitectureLabSubView';
import { KernelCallGraphD3SubView } from './KernelCallGraphD3SubView';
import { KernelDotConfigSubView } from './KernelDotConfigSubView';
import { KernelFeatureTracerSubView } from './KernelFeatureTracerSubView';
import { KernelGlobalSearchBar } from './KernelGlobalSearchBar';
import { KernelSourceBar } from './KernelSourceBar';
import { KernelSymbolExplorerSubView } from './KernelSymbolExplorerSubView';
import { KernelTestRunnerSubView } from './KernelTestRunnerSubView';

interface KernelTracerViewProps {
  activeCourse: CourseId;
  onSaveNote: (note: StudyNote) => void;
  onOpenNotes: () => void;
}

const BOOKMARKS_STORAGE_KEY = 'ece_kernel_trace_bookmarks_v1';

function loadSavedBookmarks(): KernelTraceBookmark[] {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as KernelTraceBookmark[]) : [];
  } catch {
    return [];
  }
}

function saveBookmarks(list: KernelTraceBookmark[]): void {
  try {
    window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota errors cleanly
  }
}

export const KernelTracerView: React.FC<KernelTracerViewProps> = ({
  activeCourse,
  onSaveNote,
  onOpenNotes,
}) => {
  const [subTab, setSubTab] = useState<KernelTracerSubTab>('features');
  const [sourceConfig, setSourceConfig] = useState<KernelSourceConfig>(
    DEFAULT_KERNEL_SOURCE_CONFIG
  );
  const [kernelIndex, setKernelIndex] = useState<KernelIndex>(() =>
    buildCuratedKernelIndex()
  );
  const [dotConfigText, setDotConfigText] = useState<string>(SAMPLE_DOT_CONFIG);

  const [repoInput, setRepoInput] = useState('torvalds/linux');
  const [refInput, setRefInput] = useState('v6.12');
  // Session-only PAT: strictly held in memory and never saved to localStorage
  const [patToken, setPatToken] = useState('');
  const [selectedSubsystems, setSelectedSubsystems] = useState<string[]>([
    'init',
    'ipc',
    'kernel/sched',
    'mm',
    'fs',
    'net/core',
  ]);
  const [repoSummary, setRepoSummary] = useState<GitHubRepoSummary | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<ScanProgressUpdate | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const [selectedSymbol, setSelectedSymbol] = useState('PREEMPT');
  const [bookmarks, setBookmarks] = useState<KernelTraceBookmark[]>(() =>
    loadSavedBookmarks()
  );
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [showTraceLogs, setShowTraceLogs] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [traceLogs, setTraceLogs] = useState<KernelTraceLogEntry[]>(() => {
    const now = Date.now();
    return [
      {
        id: `tlog-init-feature-${now}`,
        timestamp: now,
        category: 'feature_trace',
        target: 'CONFIG_PREEMPT',
        summary: 'Initialized default Kconfig -> Makefile -> C trace path',
        filePath: 'kernel/sched/core.c',
        lineStart: 1,
      },
      {
        id: `tlog-init-index-${now - 1}`,
        timestamp: now - 1,
        category: 'index',
        target: `${DEFAULT_KERNEL_SOURCE_CONFIG.owner}/${DEFAULT_KERNEL_SOURCE_CONFIG.repo}@${DEFAULT_KERNEL_SOURCE_CONFIG.ref}`,
        summary: 'Loaded curated multi-subsystem Linux kernel snapshot',
      },
    ];
  });
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [externalSubsystemReq, setExternalSubsystemReq] = useState<{
    subsystem: string;
    seq: number;
  } | null>(null);
  const [externalGraphFocus, setExternalGraphFocus] = useState<{
    subsystem?: string;
    symbol?: string;
    seq: number;
  } | null>(null);
  const [externalSymbolFilter, setExternalSymbolFilter] = useState<{
    query: string;
    kind: 'all' | CSymbolKind;
    seq: number;
  } | null>(null);

  const localLoadersRef = useRef<LocalFileLoaderMap>(new Map());

  const [viewerState, setViewerState] = useState<{
    filePath: string | null;
    content: string | null;
    loading: boolean;
    error: string | null;
    highlightStart?: number;
    highlightEnd?: number;
    titleHint?: string;
  }>({
    filePath: 'kernel/sched/core.c',
    content: kernelIndex.fileContents['kernel/sched/core.c'] ?? null,
    loading: false,
    error: null,
    highlightStart: 1,
    highlightEnd: 24,
    titleHint: 'scheduler_tick & schedule',
  });

  const bookmarkedSymbolSet = useMemo(
    () => new Set(bookmarks.map((b) => b.symbol)),
    [bookmarks]
  );

  const activeFeatureTrace = useMemo(
    () => traceFeatureChain(selectedSymbol, kernelIndex),
    [selectedSymbol, kernelIndex]
  );

  const defaultCallGraph = useMemo(
    () => buildKernelCallGraph(kernelIndex, { maxNodes: 72 }),
    [kernelIndex]
  );

  const appendTraceLog = (entry: {
    category: KernelTraceLogCategory;
    target: string;
    summary: string;
    filePath?: string;
    lineStart?: number;
    githubUrl?: string;
  }) => {
    const now = Date.now();
    setTraceLogs((prev) => {
      const top = prev[0];
      if (
        top &&
        top.category === entry.category &&
        top.target === entry.target &&
        top.filePath === entry.filePath &&
        now - top.timestamp < 2500
      ) {
        return prev;
      }
      const next: KernelTraceLogEntry = {
        id: `tlog-${now}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: now,
        ...entry,
      };
      return [next, ...prev].slice(0, 150);
    });
  };

  const handleSelectFeatureSymbol = (sym: string) => {
    setSelectedSymbol(sym);
    appendTraceLog({
      category: 'feature_trace',
      target: `CONFIG_${sym}`,
      summary: 'Traced Kconfig dependencies, Makefile rules, and C symbols',
    });
  };

  const handleChangeDotConfig = (nextText: string) => {
    setDotConfigText(nextText);
    const lineCount = nextText.split(/\r?\n/).filter((l) => l.trim().startsWith('CONFIG_') || l.includes('is not set')).length;
    appendTraceLog({
      category: 'dotconfig',
      target: '.config',
      summary: `Updated kernel .config (${lineCount} symbol directives)`,
    });
  };

  const handleInspectFile = async (
    filePath: string,
    lineStart?: number,
    lineEnd?: number,
    hint?: string
  ) => {
    const githubUrl = buildGitHubBlobUrl(
      sourceConfig.owner,
      sourceConfig.repo,
      sourceConfig.ref,
      filePath,
      lineStart,
      lineEnd
    );
    appendTraceLog({
      category: 'symbol_inspect',
      target: hint || filePath,
      summary: `Inspected ${filePath}${lineStart ? `:${lineStart}` : ''}`,
      filePath,
      lineStart,
      githubUrl,
    });

    const cached = kernelIndex.fileContents[filePath];
    if (cached !== undefined) {
      setViewerState({
        filePath,
        content: cached,
        loading: false,
        error: null,
        highlightStart: lineStart,
        highlightEnd: lineEnd,
        titleHint: hint,
      });
      return;
    }

    setViewerState({
      filePath,
      content: null,
      loading: true,
      error: null,
      highlightStart: lineStart,
      highlightEnd: lineEnd,
      titleHint: hint,
    });

    try {
      const localLoader = localLoadersRef.current.get(filePath);
      const fetched = localLoader
        ? await localLoader()
        : await fetchGitHubRawOrApiFile(
            sourceConfig.owner,
            sourceConfig.repo,
            sourceConfig.ref,
            filePath,
            patToken
          );

      setKernelIndex((prev) => ({
        ...prev,
        fileContents: {
          ...prev.fileContents,
          [filePath]: fetched,
        },
      }));

      setViewerState({
        filePath,
        content: fetched,
        loading: false,
        error: null,
        highlightStart: lineStart,
        highlightEnd: lineEnd,
        titleHint: hint,
      });
    } catch (err) {
      setViewerState({
        filePath,
        content: null,
        loading: false,
        error:
          err instanceof Error
            ? err.message
            : `Could not load ${filePath} inline.`,
        highlightStart: lineStart,
        highlightEnd: lineEnd,
        titleHint: hint,
      });
    }
  };

  const handleToggleSubsystem = (sub: string) => {
    setSelectedSubsystems((prev) =>
      prev.includes(sub) ? prev.filter((item) => item !== sub) : [...prev, sub]
    );
  };

  const handleScanGitHub = async () => {
    const parsed = parseRepoSpec(repoInput);
    if (!parsed) {
      setScanError('Enter a valid GitHub repository such as "torvalds/linux".');
      return;
    }
    const targetRef = refInput.trim() || 'master';
    setIsScanning(true);
    setScanError(null);
    localLoadersRef.current.clear();

    try {
      const summary = await fetchGitHubRepoSummary(
        parsed.owner,
        parsed.repo,
        patToken
      );
      setRepoSummary(summary);

      const nextIndex = await scanGitHubSubsystems(
        parsed.owner,
        parsed.repo,
        targetRef,
        selectedSubsystems,
        patToken,
        (prog) => setScanProgress(prog)
      );

      setKernelIndex(nextIndex);
      setSourceConfig({
        mode: 'github',
        owner: parsed.owner,
        repo: parsed.repo,
        ref: targetRef,
        loadedSubsystems:
          selectedSubsystems.length > 0
            ? selectedSubsystems
            : ['init', 'ipc', 'kernel/sched', 'mm', 'fs', 'net/core'],
      });
      if (nextIndex.kconfigs.length > 0) {
        setSelectedSymbol(nextIndex.kconfigs[0].symbol);
      }
      appendTraceLog({
        category: 'index',
        target: `${parsed.owner}/${parsed.repo}@${targetRef}`,
        summary: `Scanned ${nextIndex.stats.filesScanned} GitHub files (${nextIndex.stats.cSymbolCount} C symbols, ${nextIndex.stats.kconfigCount} Kconfigs)`,
      });
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'GitHub scan failed unexpectedly.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleOpenLocalPicker = async () => {
    setIsScanning(true);
    setScanError(null);
    const parsed = parseRepoSpec(repoInput) ?? { owner: 'torvalds', repo: 'linux' };
    const targetRef = refInput.trim() || 'master';

    try {
      const result = await pickAndScanLocalKernelDirectory((prog) =>
        setScanProgress(prog)
      );
      localLoadersRef.current = result.fileLoaders;
      setKernelIndex(result.index);
      if (result.detectedDotConfig) {
        setDotConfigText(result.detectedDotConfig);
      }
      setSourceConfig({
        mode: 'local',
        owner: parsed.owner,
        repo: parsed.repo,
        ref: targetRef,
        loadedSubsystems: ['local-checkout'],
        localRootName: result.rootName,
      });
      if (result.index.kconfigs.length > 0) {
        setSelectedSymbol(result.index.kconfigs[0].symbol);
      }
      appendTraceLog({
        category: 'index',
        target: result.rootName,
        summary: `Scanned local directory (${result.index.stats.filesScanned} files, ${result.index.stats.cSymbolCount} C symbols)`,
      });
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setScanError(
          err instanceof Error ? err.message : 'Failed to read local kernel folder.'
        );
      }
    } finally {
      setIsScanning(false);
    }
  };

  const handleUploadLocalFallback = async (files: FileList) => {
    setIsScanning(true);
    setScanError(null);
    const parsed = parseRepoSpec(repoInput) ?? { owner: 'torvalds', repo: 'linux' };
    const targetRef = refInput.trim() || 'master';

    try {
      const result = await scanUploadedKernelFileList(files, (prog) =>
        setScanProgress(prog)
      );
      localLoadersRef.current = result.fileLoaders;
      setKernelIndex(result.index);
      if (result.detectedDotConfig) {
        setDotConfigText(result.detectedDotConfig);
      }
      setSourceConfig({
        mode: 'local',
        owner: parsed.owner,
        repo: parsed.repo,
        ref: targetRef,
        loadedSubsystems: ['local-checkout'],
        localRootName: result.rootName,
      });
      if (result.index.kconfigs.length > 0) {
        setSelectedSymbol(result.index.kconfigs[0].symbol);
      }
      appendTraceLog({
        category: 'index',
        target: result.rootName,
        summary: `Scanned uploaded kernel directory (${result.index.stats.filesScanned} files, ${result.index.stats.cSymbolCount} C symbols)`,
      });
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Failed to process uploaded directory.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleResetCurated = () => {
    localLoadersRef.current.clear();
    const seed = buildCuratedKernelIndex();
    setKernelIndex(seed);
    setSourceConfig(DEFAULT_KERNEL_SOURCE_CONFIG);
    setRepoInput('torvalds/linux');
    setRefInput('v6.12');
    setScanError(null);
    setScanProgress(null);
    setSelectedSymbol('PREEMPT');
    setDotConfigText(SAMPLE_DOT_CONFIG);
    setViewerState({
      filePath: 'kernel/sched/core.c',
      content: seed.fileContents['kernel/sched/core.c'] ?? null,
      loading: false,
      error: null,
      highlightStart: 1,
      highlightEnd: 24,
      titleHint: 'scheduler_tick & schedule',
    });
    appendTraceLog({
      category: 'index',
      target: 'torvalds/linux@v6.12 (curated)',
      summary: 'Reset workspace to curated Linux kernel v6.12 snapshot',
    });
  };

  const handleToggleBookmark = (trace: FeatureTraceResult) => {
    const exists = bookmarks.some((b) => b.symbol === trace.symbol);
    let next: KernelTraceBookmark[];
    if (exists) {
      next = bookmarks.filter((b) => b.symbol !== trace.symbol);
    } else {
      const k = trace.kconfigEntries[0];
      const githubUrl = k
        ? buildGitHubBlobUrl(
            sourceConfig.owner,
            sourceConfig.repo,
            sourceConfig.ref,
            k.filePath,
            k.lineStart,
            k.lineEnd
          )
        : `https://github.com/${sourceConfig.owner}/${sourceConfig.repo}`;
      const newItem: KernelTraceBookmark = {
        id: `ktrace-${trace.symbol}-${Date.now()}`,
        symbol: trace.symbol,
        owner: sourceConfig.owner,
        repo: sourceConfig.repo,
        ref: sourceConfig.ref,
        subsystem: k?.subsystem ?? 'kernel',
        summary: k?.prompt || `${trace.makefileRules.length} Makefile rules`,
        githubUrl,
        savedAt: Date.now(),
      };
      next = [newItem, ...bookmarks];
    }
    setBookmarks(next);
    saveBookmarks(next);
  };

  const handleSendTraceToNotes = (trace: FeatureTraceResult) => {
    const now = Date.now();
    const markdown = formatTraceAsMarkdown(trace, sourceConfig);
    const note: StudyNote = {
      id: `note-kernel-${trace.symbol.toLowerCase()}-${now}`,
      course: activeCourse,
      topicId: 'general',
      title: `Linux Kernel Trace · ${trace.configKey}`,
      content: markdown,
      tags: ['linux-kernel', 'kconfig', trace.kconfigEntries[0]?.subsystem.split('/')[0] ?? 'kernel'],
      isHighlighted: true,
      createdAt: now,
      updatedAt: now,
    };
    onSaveNote(note);
    setSavedNotice(`Saved ${trace.configKey} trace to Notes`);
    window.setTimeout(() => setSavedNotice(null), 3200);
  };

  const handleTraceFromDotConfig = (shortSymbol: string) => {
    handleSelectFeatureSymbol(shortSymbol);
    setSubTab('features');
  };

  const handleOpenFromSearchToCallGraph = (opts: { subsystem?: string; symbol?: string }) => {
    setExternalGraphFocus({
      subsystem: opts.subsystem,
      symbol: opts.symbol,
      seq: Date.now(),
    });
    appendTraceLog({
      category: 'call_graph',
      target: opts.symbol || opts.subsystem || 'Call Hierarchy',
      summary: `Focused D3 call-hierarchy graph (${opts.subsystem ?? 'all subsystems'})`,
    });
    setSubTab('callgraph');
  };

  const handleOpenFromSearchToFeatures = (opts: { subsystem?: string; symbol?: string }) => {
    if (opts.subsystem) {
      setExternalSubsystemReq({ subsystem: opts.subsystem, seq: Date.now() });
    }
    if (opts.symbol) {
      handleSelectFeatureSymbol(opts.symbol);
    }
    setSubTab('features');
  };

  const handleInspectFromSearch = (hit: KernelSearchHit) => {
    setExternalSymbolFilter({
      query: hit.title,
      kind: hit.category === 'export' ? 'export' : hit.category === 'syscall' ? 'syscall' : 'all',
      seq: Date.now(),
    });
    appendTraceLog({
      category: 'search',
      target: hit.title,
      summary: `Jumped from search (${hit.category})`,
      filePath: hit.filePath,
      lineStart: hit.lineStart,
    });
    setSubTab('symbols');
    if (hit.filePath) {
      handleInspectFile(hit.filePath, hit.lineStart, hit.lineEnd, hit.title);
    }
  };

  const handleExportPdfReport = async (ctx?: {
    graphData: KernelCallGraphData;
    layoutMode: string;
    subsystemFilter: string;
    onlyExportedAndCross: boolean;
    svgElement: SVGSVGElement | null;
    isDark: boolean;
  }) => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const darkActive =
        ctx?.isDark ??
        (typeof document !== 'undefined' &&
          document.documentElement.classList.contains('dark'));
      await exportArchitecturalPdfReport({
        sourceConfig,
        index: kernelIndex,
        graphData: ctx?.graphData ?? defaultCallGraph,
        graphOptions: ctx
          ? {
              layoutMode: ctx.layoutMode,
              subsystemFilter: ctx.subsystemFilter,
              onlyExportedAndCross: ctx.onlyExportedAndCross,
            }
          : {
              layoutMode: 'hierarchy',
              subsystemFilter: 'all',
              onlyExportedAndCross: false,
            },
        activeTrace: activeFeatureTrace,
        dotConfigText,
        traceLogs,
        bookmarks,
        svgElement: ctx?.svgElement ?? null,
        isDark: darkActive,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportJsonSnapshot = (ctx?: {
    graphData: KernelCallGraphData;
    layoutMode: string;
    subsystemFilter: string;
    onlyExportedAndCross: boolean;
  }) => {
    exportArchitecturalJsonSnapshot({
      sourceConfig,
      index: kernelIndex,
      graphData: ctx?.graphData ?? defaultCallGraph,
      graphOptions: ctx
        ? {
            layoutMode: ctx.layoutMode,
            subsystemFilter: ctx.subsystemFilter,
            onlyExportedAndCross: ctx.onlyExportedAndCross,
          }
        : {
            layoutMode: 'hierarchy',
            subsystemFilter: 'all',
            onlyExportedAndCross: false,
          },
      activeTrace: activeFeatureTrace,
      dotConfigText,
      traceLogs,
      bookmarks,
    });
  };

  return (
    <div className="space-y-5">
      {/* Page Title & Quick Bookmarks Toggle */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Linux Kernel Source Parser & Feature Tracer
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Trace kernel features across <span className="font-mono">Kconfig</span>,{' '}
            <span className="font-mono">Makefile</span>, <span className="font-mono">.config</span>, and C source back to exact GitHub lines—and contrast Linux monolithic paths with microkernels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {savedNotice && (
            <button
              type="button"
              onClick={onOpenNotes}
              className="cursor-pointer rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:underline whitespace-nowrap shrink-0"
            >
              {savedNotice} · Open Notes
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowTraceLogs((v) => !v)}
            className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 tabular-nums ${
              showTraceLogs
                ? 'border-sky-500 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span>Trace Logs ({traceLogs.length})</span>
          </button>

          <button
            type="button"
            disabled={exportingPdf}
            onClick={() => handleExportPdfReport()}
            title="Download PDF architectural report with call graph, feature trace, .config validation, unit tests, and trace logs"
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-rose-500 hover:bg-[var(--bg-surface-muted)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
            <span>{exportingPdf ? 'Building PDF...' : 'Export PDF'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportJsonSnapshot()}
            title="Download JSON architectural snapshot of the current call graph, active trace, .config, unit tests, and trace logs"
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-amber-500 hover:bg-[var(--bg-surface-muted)] whitespace-nowrap shrink-0"
          >
            <FileJson className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBookmarks((v) => !v)}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0 tabular-nums"
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Saved Traces ({bookmarks.length})</span>
          </button>
        </div>
      </div>

      {/* Collapsible Session Trace Logs Shelf */}
      {showTraceLogs && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold text-[var(--text-primary)]">
                Session Kernel Trace Logs
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Chronological trace events included automatically in PDF architectural reports and JSON snapshots.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={traceLogs.length === 0}
                onClick={() => setTraceLogs([])}
                className="cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                Clear Logs
              </button>
            </div>
          </div>

          {traceLogs.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No trace events recorded yet. Inspect files, trace Kconfig features, edit .config, or explore the D3 graph to record events.
            </p>
          ) : (
            <div className="max-h-52 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
              {traceLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums shrink-0">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300 shrink-0">
                      {log.category}
                    </span>
                    <span className="font-mono font-semibold text-[var(--text-primary)] truncate">
                      {log.target}
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)] truncate">
                      — {log.summary}
                    </span>
                  </div>
                  {log.filePath && (
                    <button
                      type="button"
                      onClick={() =>
                        handleInspectFile(log.filePath!, log.lineStart, log.lineStart, log.target)
                      }
                      className="cursor-pointer font-mono text-[11px] text-sky-600 dark:text-sky-400 hover:underline shrink-0"
                    >
                      {log.filePath}
                      {log.lineStart ? `:${log.lineStart}` : ''}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Saved Bookmarks Shelf */}
      {showBookmarks && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-[var(--text-primary)]">
              Bookmarked Kernel Traces
            </h2>
            <span className="text-[11px] text-[var(--text-muted)]">
              Saved locally in your browser
            </span>
          </div>
          {bookmarks.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No kernel traces bookmarked yet. Click Bookmark inside any Feature Trace to save quick GitHub links here.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {bookmarks.map((bm) => (
                <div
                  key={bm.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSymbol(bm.symbol);
                      setSubTab('features');
                    }}
                    className="cursor-pointer text-left min-w-0 flex-1"
                  >
                    <div className="font-mono font-bold text-sky-700 dark:text-sky-300 truncate">
                      CONFIG_{bm.symbol}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">
                      {bm.summary}
                    </div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)] truncate">
                      {bm.owner}/{bm.repo}@{bm.ref} · {bm.subsystem}
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <a
                      href={bm.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      title="Open on GitHub"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        const next = bookmarks.filter((item) => item.id !== bm.id);
                        setBookmarks(next);
                        saveBookmarks(next);
                      }}
                      className="cursor-pointer p-1 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400"
                      title="Remove bookmark"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Source Bar */}
      <KernelSourceBar
        sourceConfig={sourceConfig}
        repoInput={repoInput}
        refInput={refInput}
        patToken={patToken}
        selectedSubsystems={selectedSubsystems}
        isScanning={isScanning}
        scanProgress={scanProgress}
        scanError={scanError}
        repoSummary={repoSummary}
        stats={kernelIndex.stats}
        onChangeRepoInput={setRepoInput}
        onChangeRefInput={setRefInput}
        onChangePatToken={setPatToken}
        onToggleSubsystem={handleToggleSubsystem}
        onScanGitHub={handleScanGitHub}
        onOpenLocalPicker={handleOpenLocalPicker}
        onUploadLocalFolderFallback={handleUploadLocalFallback}
        onResetCurated={handleResetCurated}
      />

      {/* Full-Text Search Filter for Subsystems, Exported Symbols & Syscall Entry Points */}
      <KernelGlobalSearchBar
        index={kernelIndex}
        sourceConfig={sourceConfig}
        onOpenInCallGraph={handleOpenFromSearchToCallGraph}
        onOpenInFeatureTracer={handleOpenFromSearchToFeatures}
        onInspectInSymbolExplorer={handleInspectFromSearch}
      />

      {/* Workbench Sub-Tab Switcher */}
      <div
        role="tablist"
        aria-label="Kernel tracer tools"
        className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1.5 w-fit"
      >
        {(
          [
            { id: 'features', label: 'Feature Tracer (Kconfig -> C)', Icon: GitFork },
            { id: 'callgraph', label: 'Call Hierarchy Graph (D3)', Icon: Network },
            { id: 'dotconfig', label: '.config Analyzer', Icon: Sliders },
            { id: 'symbols', label: 'C Symbols & Syscalls', Icon: Search },
            { id: 'tests', label: 'Module Unit Tests', Icon: FlaskConical },
            { id: 'architecture', label: 'Monolithic vs. Microkernel', Icon: Cpu },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSubTab(id);
                if (id === 'architecture') {
                  const firstStep = ARCHITECTURE_SCENARIOS[0].steps[0];
                  handleInspectFile(
                    firstStep.linuxFilePath,
                    firstStep.linuxLine,
                    firstStep.linuxLine + 6,
                    firstStep.linuxSymbol
                  );
                }
              }}
              className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Sub-View */}
      {subTab === 'features' && (
        <KernelFeatureTracerSubView
          index={kernelIndex}
          sourceConfig={sourceConfig}
          selectedSymbol={selectedSymbol}
          onSelectSymbol={handleSelectFeatureSymbol}
          bookmarkedSymbols={bookmarkedSymbolSet}
          onToggleBookmark={handleToggleBookmark}
          onSendTraceToNotes={handleSendTraceToNotes}
          onInspectFile={handleInspectFile}
          viewerState={viewerState}
          externalSubsystemRequest={externalSubsystemReq}
        />
      )}

      {subTab === 'callgraph' && (
        <KernelCallGraphD3SubView
          index={kernelIndex}
          sourceConfig={sourceConfig}
          onInspectFile={handleInspectFile}
          viewerState={viewerState}
          externalGraphFocus={externalGraphFocus}
          onExportPdfReport={handleExportPdfReport}
          onExportJsonSnapshot={handleExportJsonSnapshot}
        />
      )}

      {subTab === 'dotconfig' && (
        <KernelDotConfigSubView
          dotConfigText={dotConfigText}
          onChangeDotConfigText={handleChangeDotConfig}
          index={kernelIndex}
          sourceConfig={sourceConfig}
          patToken={patToken}
          onTraceSymbol={handleTraceFromDotConfig}
        />
      )}

      {subTab === 'symbols' && (
        <KernelSymbolExplorerSubView
          index={kernelIndex}
          sourceConfig={sourceConfig}
          patToken={patToken}
          onInspectFile={handleInspectFile}
          viewerState={viewerState}
          externalSymbolFilter={externalSymbolFilter}
        />
      )}

      {subTab === 'tests' && (
        <KernelTestRunnerSubView
          index={kernelIndex}
          sourceConfig={sourceConfig}
          activeDotConfigText={dotConfigText}
          onInspectFile={handleInspectFile}
          onOpenInCallGraph={handleOpenFromSearchToCallGraph}
          viewerState={viewerState}
        />
      )}

      {subTab === 'architecture' && (
        <KernelArchitectureLabSubView
          sourceConfig={sourceConfig}
          onInspectFile={handleInspectFile}
          viewerState={viewerState}
        />
      )}
    </div>
  );
};
