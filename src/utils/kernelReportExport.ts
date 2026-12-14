import { jsPDF } from 'jspdf';
import {
  DotConfigValidationReport,
  FeatureTraceResult,
  KernelIndex,
  KernelSourceConfig,
  KernelTraceBookmark,
  KernelTraceLogEntry,
  KernelUnitTestCase,
  KernelUnitTestResult,
} from '../types/kernelTracer';
import { KernelCallGraphData } from './kernelCallGraph';
import { buildGitHubBlobUrl, parseDotConfig, validateDotConfig } from './kernelParsers';
import { DEFAULT_KERNEL_UNIT_TESTS, runKernelUnitTestCase } from './kernelTestRunner';

export interface ArchitecturalExportPayload {
  sourceConfig: KernelSourceConfig;
  index: KernelIndex;
  graphData: KernelCallGraphData;
  graphOptions?: {
    layoutMode?: string;
    subsystemFilter?: string;
    onlyExportedAndCross?: boolean;
  };
  activeTrace: FeatureTraceResult;
  dotConfigText: string;
  traceLogs: KernelTraceLogEntry[];
  bookmarks: KernelTraceBookmark[];
  svgElement?: SVGSVGElement | null;
  isDark?: boolean;
}

export interface KernelArchitecturalSnapshot {
  schema: 'linux-kernel-architectural-snapshot/v1';
  exportedAt: string;
  source: KernelSourceConfig & { stats: KernelIndex['stats'] };
  callGraph: {
    layoutMode: string;
    subsystemFilter: string;
    onlyExportedAndCross: boolean;
    subsystems: string[];
    exportedCount: number;
    crossSubsystemEdgeCount: number;
    nodes: KernelCallGraphData['nodes'];
    edges: KernelCallGraphData['edges'];
  };
  activeFeatureTrace: {
    symbol: string;
    configKey: string;
    upstreamDeps: string[];
    downstreamDependents: string[];
    makefileRules: FeatureTraceResult['makefileRules'];
    sourceFiles: string[];
    relatedSymbols: Array<{
      name: string;
      kind: string;
      subsystem: string;
      filePath: string;
      lineStart: number;
      lineEnd: number;
      githubUrl: string;
    }>;
  };
  dotConfigValidation: {
    counts: {
      total: number;
      builtIn: number;
      module: number;
      disabled: number;
      value: number;
    };
    report: DotConfigValidationReport;
  };
  unitTestVerification: Array<{
    test: KernelUnitTestCase;
    result: KernelUnitTestResult;
  }>;
  bookmarks: KernelTraceBookmark[];
  traceLogs: KernelTraceLogEntry[];
}

function buildReportSlug(sourceConfig: KernelSourceConfig, suffix?: string): string {
  const raw = `${sourceConfig.repo}-${sourceConfig.ref}${suffix ? `-${suffix}` : ''}`;
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function buildArchitecturalSnapshot(
  payload: ArchitecturalExportPayload
): KernelArchitecturalSnapshot {
  const dotEntries = parseDotConfig(payload.dotConfigText);
  const report = validateDotConfig(dotEntries, payload.index.kconfigs);

  let builtIn = 0;
  let moduleCount = 0;
  let disabled = 0;
  let valueCount = 0;
  for (const e of dotEntries) {
    if (e.state === 'y') builtIn += 1;
    else if (e.state === 'm') moduleCount += 1;
    else if (e.state === 'n') disabled += 1;
    else valueCount += 1;
  }

  const unitTestVerification = DEFAULT_KERNEL_UNIT_TESTS.map((tc) => ({
    test: tc,
    result: runKernelUnitTestCase(tc, payload.index, payload.dotConfigText),
  }));

  return {
    schema: 'linux-kernel-architectural-snapshot/v1',
    exportedAt: new Date().toISOString(),
    source: {
      ...payload.sourceConfig,
      stats: payload.index.stats,
    },
    callGraph: {
      layoutMode: payload.graphOptions?.layoutMode ?? 'hierarchy',
      subsystemFilter: payload.graphOptions?.subsystemFilter ?? 'all',
      onlyExportedAndCross: Boolean(payload.graphOptions?.onlyExportedAndCross),
      subsystems: payload.graphData.subsystems,
      exportedCount: payload.graphData.exportedCount,
      crossSubsystemEdgeCount: payload.graphData.crossSubsystemEdgeCount,
      nodes: payload.graphData.nodes,
      edges: payload.graphData.edges,
    },
    activeFeatureTrace: {
      symbol: payload.activeTrace.symbol,
      configKey: payload.activeTrace.configKey,
      upstreamDeps: payload.activeTrace.upstreamDeps,
      downstreamDependents: payload.activeTrace.downstreamDependents,
      makefileRules: payload.activeTrace.makefileRules,
      sourceFiles: payload.activeTrace.sourceFiles,
      relatedSymbols: payload.activeTrace.relatedSymbols.map((sym) => ({
        name: sym.name,
        kind: sym.kind,
        subsystem: sym.subsystem,
        filePath: sym.filePath,
        lineStart: sym.lineStart,
        lineEnd: sym.lineEnd,
        githubUrl: buildGitHubBlobUrl(
          payload.sourceConfig.owner,
          payload.sourceConfig.repo,
          payload.sourceConfig.ref,
          sym.filePath,
          sym.lineStart,
          sym.lineEnd
        ),
      })),
    },
    dotConfigValidation: {
      counts: {
        total: dotEntries.length,
        builtIn,
        module: moduleCount,
        disabled,
        value: valueCount,
      },
      report,
    },
    unitTestVerification,
    bookmarks: payload.bookmarks,
    traceLogs: payload.traceLogs,
  };
}

export function exportArchitecturalJsonSnapshot(payload: ArchitecturalExportPayload): void {
  const snapshot = buildArchitecturalSnapshot(payload);
  const jsonText = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const slug = buildReportSlug(
    payload.sourceConfig,
    payload.graphOptions?.subsystemFilter && payload.graphOptions.subsystemFilter !== 'all'
      ? payload.graphOptions.subsystemFilter
      : undefined
  );
  triggerFileDownload(blob, `kernel-architecture-snapshot-${slug}.json`);
}

async function rasterizeSvgToPngDataUrl(
  svgEl: SVGSVGElement,
  isDark: boolean
): Promise<string | null> {
  try {
    const viewBox = svgEl.getAttribute('viewBox')?.split(/\s+/).map(Number);
    const width = viewBox && viewBox.length === 4 && viewBox[2] > 0 ? viewBox[2] : 920;
    const height = viewBox && viewBox.length === 4 && viewBox[3] > 0 ? viewBox[3] : 520;

    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll('.node-hover-pulse, .node-hover-pulse-outer').forEach((el) => el.remove());
    clone.querySelectorAll('.is-hovered, .is-hover-neighbor').forEach((el) => {
      el.classList.remove('is-hovered', 'is-hover-neighbor');
    });
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    clone.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bgRect.setAttribute('width', '100%');
    bgRect.setAttribute('height', '100%');
    bgRect.setAttribute('fill', isDark ? '#0b1120' : '#f8fafc');
    const rootG = clone.querySelector('.kernel-graph-root');
    if (rootG && rootG.parentNode === clone) {
      clone.insertBefore(bgRect, rootG);
    } else {
      clone.insertBefore(bgRect, clone.firstChild);
    }

    const svgText = new XMLSerializer().serializeToString(clone);
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;

    return await new Promise<string | null>((resolve) => {
      const img = new Image();
      const timeout = window.setTimeout(() => resolve(null), 1500);
      img.onload = () => {
        window.clearTimeout(timeout);
        try {
          const scale = 2;
          const canvas = document.createElement('canvas');
          canvas.width = width * scale;
          canvas.height = height * scale;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => {
        window.clearTimeout(timeout);
        resolve(null);
      };
      img.src = dataUrl;
    });
  } catch {
    return null;
  }
}

export async function exportArchitecturalPdfReport(
  payload: ArchitecturalExportPayload
): Promise<void> {
  const snapshot = buildArchitecturalSnapshot(payload);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const addSectionHeading = (title: string) => {
    ensureSpace(12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(title, margin, y);
    y += 2;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;
  };

  const addWrappedParagraph = (
    text: string,
    opts?: { font?: 'helvetica' | 'courier'; size?: number; color?: [number, number, number] }
  ) => {
    const font = opts?.font ?? 'helvetica';
    const size = opts?.size ?? 9;
    const color = opts?.color ?? [51, 65, 85];
    doc.setFont(font, 'normal');
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(text, contentWidth) as string[];
    for (const line of lines) {
      ensureSpace(5);
      doc.text(line, margin, y);
      y += 4.3;
    }
  };

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, y, contentWidth, 24, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(248, 250, 252);
  doc.text('Linux Kernel Architectural Dependency & Trace Report', margin + 5, y + 8.5);

  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Repo: ${snapshot.source.owner}/${snapshot.source.repo}@${snapshot.source.ref} (${snapshot.source.mode})`,
    margin + 5,
    y + 14.5
  );
  doc.text(
    `Generated: ${new Date(snapshot.exportedAt).toLocaleString()}`,
    margin + 5,
    y + 19.5
  );
  y += 30;

  // Source Metrics Strip
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(margin, y, contentWidth, 14, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const stats = snapshot.source.stats;
  doc.text(
    `Files: ${stats.filesScanned}   |   Kconfigs: ${stats.kconfigCount}   |   Makefile Rules: ${stats.makefileRuleCount}   |   C Symbols: ${stats.cSymbolCount}   |   Graph: ${snapshot.callGraph.nodes.length} nodes / ${snapshot.callGraph.edges.length} edges`,
    margin + 4,
    y + 8.5
  );
  y += 20;

  // Section 1: D3 Dependency Graph Diagram & Cross-Subsystem Edges
  addSectionHeading('1. Kernel Function Call & Exported Symbol Dependency Graph');
  addWrappedParagraph(
    `Layout: ${snapshot.callGraph.layoutMode} | Subsystem Scope: ${snapshot.callGraph.subsystemFilter} | EXPORT_SYMBOL nodes: ${snapshot.callGraph.exportedCount} | Cross-subsystem bridges: ${snapshot.callGraph.crossSubsystemEdgeCount}`,
    { size: 8.5, color: [71, 85, 105] }
  );
  y += 1.5;

  if (payload.svgElement) {
    const pngDataUrl = await rasterizeSvgToPngDataUrl(
      payload.svgElement,
      Boolean(payload.isDark)
    );
    if (pngDataUrl) {
      const imgWidth = contentWidth;
      const imgHeight = (imgWidth * 520) / 920;
      ensureSpace(imgHeight + 6);
      doc.setDrawColor(203, 213, 225);
      doc.rect(margin, y, imgWidth, imgHeight);
      doc.addImage(pngDataUrl, 'PNG', margin, y, imgWidth, imgHeight);
      y += imgHeight + 6;
    }
  }

  // Top Cross-Subsystem & Exported Call Edges Table
  const nodeLookup = new Map(snapshot.callGraph.nodes.map((n) => [n.id, n]));
  const highlightedEdges = snapshot.callGraph.edges
    .filter((e) => e.relation !== 'contains')
    .slice(0, 22);

  if (highlightedEdges.length > 0) {
    ensureSpace(12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('Call & Export Edges Summary:', margin, y);
    y += 4.5;

    for (const edge of highlightedEdges) {
      const src = nodeLookup.get(edge.source);
      const tgt = nodeLookup.get(edge.target);
      if (!src || !tgt) continue;
      const tag = edge.crossSubsystem
        ? '[CROSS-SUBSYSTEM]'
        : edge.relation === 'exports'
        ? '[EXPORT_SYMBOL]'
        : '[CALL]';
      addWrappedParagraph(
        `${src.label} (${src.subsystem}) -> ${tgt.label} (${tgt.subsystem})  ${tag}`,
        { font: 'courier', size: 8, color: [30, 41, 59] }
      );
    }
    y += 3;
  }

  // Section 2: Active Kconfig -> Makefile -> C Feature Trace
  addSectionHeading(`2. Active Feature Trace: ${snapshot.activeFeatureTrace.configKey}`);
  const trace = snapshot.activeFeatureTrace;
  addWrappedParagraph(
    `Upstream Deps: ${trace.upstreamDeps.length > 0 ? trace.upstreamDeps.join(', ') : 'None'} | Downstream Dependents: ${trace.downstreamDependents.length > 0 ? trace.downstreamDependents.join(', ') : 'None'}`,
    { size: 8.5 }
  );
  if (trace.makefileRules.length > 0) {
    for (const rule of trace.makefileRules.slice(0, 8)) {
      addWrappedParagraph(
        `Makefile ${rule.filePath}:${rule.line} -> ${rule.configSymbol} => ${rule.targets.join(', ')}`,
        { font: 'courier', size: 8, color: [3, 105, 161] }
      );
    }
  }
  if (trace.relatedSymbols.length > 0) {
    for (const sym of trace.relatedSymbols.slice(0, 10)) {
      addWrappedParagraph(
        `[${sym.kind}] ${sym.name} @ ${sym.filePath}:${sym.lineStart} (${sym.subsystem})`,
        { font: 'courier', size: 8, color: [30, 41, 59] }
      );
    }
  }
  y += 3;

  // Section 3: .config Validator & Module Unit Test Verification
  addSectionHeading('3. .config Validation & Syscall Unit Test Verification');
  const dc = snapshot.dotConfigValidation;
  addWrappedParagraph(
    `.config Entries: ${dc.counts.total} (Built-in =y: ${dc.counts.builtIn}, Module =m: ${dc.counts.module}, Disabled: ${dc.counts.disabled}) | Validator: ${dc.report.errorCount} conflict/dep errors, ${dc.report.warningCount} deprecated warnings`,
    { size: 8.5 }
  );
  if (dc.report.issues.length > 0) {
    for (const iss of dc.report.issues.slice(0, 10)) {
      addWrappedParagraph(
        `[${iss.severity.toUpperCase()}] L${iss.line} ${iss.symbol}: ${iss.title} — ${iss.detail}`,
        { font: 'courier', size: 7.8, color: iss.severity === 'error' ? [185, 28, 28] : [180, 83, 9] }
      );
    }
  }

  const passedTests = snapshot.unitTestVerification.filter(
    (t) => t.result.status === 'pass'
  ).length;
  addWrappedParagraph(
    `Module Unit Test Suite: ${passedTests} / ${snapshot.unitTestVerification.length} tests passed against active .config`,
    { size: 8.5 }
  );
  for (const item of snapshot.unitTestVerification) {
    addWrappedParagraph(
      `[${item.result.status.toUpperCase()}] ${item.test.name} (${item.result.durationMs} ms): ${item.result.summary}`,
      {
        font: 'courier',
        size: 7.8,
        color: item.result.status === 'pass' ? [4, 120, 87] : [185, 28, 28],
      }
    );
  }
  y += 3;

  // Section 4: Chronological Kernel Trace Logs
  addSectionHeading(`4. Session Kernel Trace Logs (${snapshot.traceLogs.length} entries)`);
  if (snapshot.traceLogs.length === 0) {
    addWrappedParagraph('No trace events recorded in this session yet.');
  } else {
    for (const log of snapshot.traceLogs.slice(0, 40)) {
      const ts = new Date(log.timestamp).toLocaleTimeString();
      const loc = log.filePath
        ? ` @ ${log.filePath}${log.lineStart ? `:${log.lineStart}` : ''}`
        : '';
      addWrappedParagraph(
        `[${ts}] [${log.category.toUpperCase()}] ${log.target}${loc} — ${log.summary}`,
        { font: 'courier', size: 7.8, color: [30, 41, 59] }
      );
    }
  }

  const slug = buildReportSlug(
    payload.sourceConfig,
    payload.graphOptions?.subsystemFilter && payload.graphOptions.subsystemFilter !== 'all'
      ? payload.graphOptions.subsystemFilter
      : undefined
  );
  doc.save(`kernel-architectural-report-${slug}.pdf`);
}
