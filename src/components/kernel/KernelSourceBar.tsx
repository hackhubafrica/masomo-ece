import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FolderOpen,
  GitBranch,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { KernelScanStats, KernelSourceConfig } from '../../types/kernelTracer';
import {
  GitHubRepoSummary,
  KERNEL_SUBSYSTEM_OPTIONS,
  ScanProgressUpdate,
  supportsLocalDirectoryPicker,
} from '../../utils/kernelIngestion';

interface KernelSourceBarProps {
  sourceConfig: KernelSourceConfig;
  repoInput: string;
  refInput: string;
  patToken: string;
  selectedSubsystems: string[];
  isScanning: boolean;
  scanProgress: ScanProgressUpdate | null;
  scanError: string | null;
  repoSummary: GitHubRepoSummary | null;
  stats: KernelScanStats;
  onChangeRepoInput: (val: string) => void;
  onChangeRefInput: (val: string) => void;
  onChangePatToken: (val: string) => void;
  onToggleSubsystem: (sub: string) => void;
  onScanGitHub: () => void;
  onOpenLocalPicker: () => void;
  onUploadLocalFolderFallback: (files: FileList) => void;
  onResetCurated: () => void;
}

export const KernelSourceBar: React.FC<KernelSourceBarProps> = ({
  sourceConfig,
  repoInput,
  refInput,
  patToken,
  selectedSubsystems,
  isScanning,
  scanProgress,
  scanError,
  repoSummary,
  stats,
  onChangeRepoInput,
  onChangeRefInput,
  onChangePatToken,
  onToggleSubsystem,
  onScanGitHub,
  onOpenLocalPicker,
  onUploadLocalFolderFallback,
  onResetCurated,
}) => {
  const [showSubsystems, setShowSubsystems] = useState(false);
  const [showPat, setShowPat] = useState(false);
  const folderFallbackRef = useRef<HTMLInputElement | null>(null);
  const canUseNativeDirPicker = supportsLocalDirectoryPicker();

  const sourceLabel =
    sourceConfig.mode === 'curated'
      ? `Curated Seed (${sourceConfig.owner}/${sourceConfig.repo} @ ${sourceConfig.ref})`
      : sourceConfig.mode === 'github'
      ? `Live GitHub (${sourceConfig.owner}/${sourceConfig.repo} @ ${sourceConfig.ref})`
      : `Local Tree (${sourceConfig.localRootName || 'local-linux'}) -> GitHub ${sourceConfig.owner}/${sourceConfig.repo}`;

  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
      {/* Row 1: Summary telemetry & mode status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Linux Kernel Source Ingestion
            </h2>
            <span className="text-xs text-[var(--text-muted)]">·</span>
            <span className="font-mono text-xs font-medium text-sky-700 dark:text-sky-300 truncate">
              {sourceLabel}
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)] tabular-nums">
            {stats.kconfigCount} Kconfig options · {stats.makefileRuleCount} Makefile rules ·{' '}
            {stats.cSymbolCount} C symbols & syscalls · {stats.indexedPathsCount} indexed paths
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSubsystems((v) => !v)}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Subsystems ({selectedSubsystems.length})</span>
            {showSubsystems ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {sourceConfig.mode !== 'curated' && (
            <button
              type="button"
              onClick={onResetCurated}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Curated Seed</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: GitHub Repo, Branch/Tag, Session PAT, Local Folder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end">
        <div className="lg:col-span-3 space-y-1">
          <label
            htmlFor="kernel-github-repo"
            className="block text-[11px] font-semibold text-[var(--text-muted)]"
          >
            GitHub Repository (owner/repo)
          </label>
          <div className="relative">
            <GitBranch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              id="kernel-github-repo"
              type="text"
              value={repoInput}
              onChange={(e) => onChangeRepoInput(e.target.value)}
              placeholder="torvalds/linux"
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] pl-8 pr-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
          </div>
        </div>

        <div className="lg:col-span-2 space-y-1">
          <label
            htmlFor="kernel-github-ref"
            className="block text-[11px] font-semibold text-[var(--text-muted)]"
          >
            Tag / Branch
          </label>
          <input
            id="kernel-github-ref"
            type="text"
            value={refInput}
            onChange={(e) => onChangeRefInput(e.target.value)}
            list="kernel-ref-suggestions"
            placeholder="v6.12 or master"
            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          />
          <datalist id="kernel-ref-suggestions">
            <option value="master" />
            <option value="v6.12" />
            <option value="v6.11" />
            <option value="v6.6" />
            {repoSummary?.tags.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>

        <div className="lg:col-span-3 space-y-1">
          <label
            htmlFor="kernel-github-pat"
            className="block text-[11px] font-semibold text-[var(--text-muted)]"
          >
            Optional GitHub PAT (session only)
          </label>
          <div className="relative flex items-center">
            <KeyRound className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              id="kernel-github-pat"
              type={showPat ? 'text' : 'password'}
              value={patToken}
              onChange={(e) => onChangePatToken(e.target.value)}
              placeholder="Higher rate limit & Code Search"
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] pl-8 pr-8 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
            <button
              type="button"
              onClick={() => setShowPat((v) => !v)}
              aria-label={showPat ? 'Hide token' : 'Show token'}
              className="cursor-pointer absolute right-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {showPat ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-wrap items-center gap-2 lg:justify-end">
          <button
            type="button"
            disabled={isScanning}
            onClick={onScanGitHub}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isScanning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>{isScanning ? 'Scanning...' : 'Scan GitHub Subsystems'}</span>
          </button>

          <button
            type="button"
            disabled={isScanning}
            onClick={() => {
              if (canUseNativeDirPicker) {
                onOpenLocalPicker();
              } else {
                folderFallbackRef.current?.click();
              }
            }}
            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Open Local Kernel Folder</span>
          </button>

          <input
            ref={folderFallbackRef}
            type="file"
            multiple
            // @ts-expect-error webkitdirectory is standard in Chromium/WebKit/Gecko folder uploads
            webkitdirectory=""
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadLocalFolderFallback(e.target.files);
                e.target.value = '';
              }
            }}
          />
        </div>
      </div>

      {/* Collapsible Subsystem Selector */}
      {showSubsystems && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              Select GitHub Subsystems to Stream & Parse (prevents 100k-entry tree truncation)
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">
              Click Scan GitHub Subsystems after adjusting scope
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {KERNEL_SUBSYSTEM_OPTIONS.map((opt) => {
              const active = selectedSubsystems.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onToggleSubsystem(opt.id)}
                  className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-sky-500 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Streaming Scan Progress */}
      {isScanning && scanProgress && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-3 py-2 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-[11px] text-[var(--text-secondary)] truncate max-w-[70%]">
              {scanProgress.phase}
            </span>
            <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              {scanProgress.filesScanned}
              {scanProgress.totalQueued > 0 ? ` / ${scanProgress.totalQueued}` : ''} files ·{' '}
              {scanProgress.kconfigsFound} Kconfig · {scanProgress.cSymbolsFound} symbols
            </span>
          </div>
          {scanProgress.totalQueued > 0 && (
            <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
              <div
                className="h-full bg-sky-600 transition-all duration-150"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((scanProgress.filesScanned / scanProgress.totalQueued) * 100)
                  )}%`,
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Error State */}
      {scanError && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{scanError}</span>
        </div>
      )}
    </section>
  );
};
