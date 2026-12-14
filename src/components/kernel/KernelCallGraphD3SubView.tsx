import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileJson,
  FileText,
  GitBranch,
  ImageDown,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Network,
  Pause,
  Pin,
  PinOff,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { KernelIndex, KernelSourceConfig } from '../../types/kernelTracer';
import {
  buildKernelCallGraph,
  KernelCallGraphData,
  KernelCallGraphNode,
  KernelGraphEdgeRelation,
  serializeCallGraphToDot,
} from '../../utils/kernelCallGraph';
import { buildGitHubBlobUrl } from '../../utils/kernelParsers';
import { KernelCodeViewer } from './KernelCodeViewer';

interface KernelCallGraphD3SubViewProps {
  index: KernelIndex;
  sourceConfig: KernelSourceConfig;
  onInspectFile: (filePath: string, lineStart?: number, lineEnd?: number, hint?: string) => void;
  viewerState: {
    filePath: string | null;
    content: string | null;
    loading: boolean;
    error: string | null;
    highlightStart?: number;
    highlightEnd?: number;
    titleHint?: string;
  };
  externalGraphFocus?: { subsystem?: string; symbol?: string; seq: number } | null;
  onExportPdfReport?: (ctx: {
    graphData: KernelCallGraphData;
    layoutMode: GraphLayoutMode;
    subsystemFilter: string;
    onlyExportedAndCross: boolean;
    svgElement: SVGSVGElement | null;
    isDark: boolean;
  }) => Promise<void> | void;
  onExportJsonSnapshot?: (ctx: {
    graphData: KernelCallGraphData;
    layoutMode: GraphLayoutMode;
    subsystemFilter: string;
    onlyExportedAndCross: boolean;
  }) => void;
}

type GraphLayoutMode = 'hierarchy' | 'force';

interface SpringPhysicsConfig {
  stiffness: number;
  restLength: number;
  repulsion: number;
  damping: number;
  clusterStrength: number;
}

const DEFAULT_PHYSICS_CONFIG: SpringPhysicsConfig = {
  stiffness: 0.55,
  restLength: 88,
  repulsion: 260,
  damping: 0.32,
  clusterStrength: 0.16,
};

interface SimNode extends d3.SimulationNodeDatum {
  id: string;
  data: KernelCallGraphNode;
  hasChildren: boolean;
  isCollapsed: boolean;
  hiddenDescendantCount: number;
  isPinned: boolean;
}

interface SimLink extends d3.SimulationLinkDatum<SimNode> {
  id: string;
  relation: KernelGraphEdgeRelation;
  crossSubsystem: boolean;
}

const SVG_WIDTH = 920;
const SVG_HEIGHT = 520;
const MINIMAP_WIDTH = 184;
const MINIMAP_HEIGHT = 108;
const MINIMAP_PAD = 8;
const TRANSITION_MS = 380;

export const KernelCallGraphD3SubView: React.FC<KernelCallGraphD3SubViewProps> = ({
  index,
  sourceConfig,
  onInspectFile,
  viewerState,
  externalGraphFocus,
  onExportPdfReport,
  onExportJsonSnapshot,
}) => {
  const [layoutMode, setLayoutMode] = useState<GraphLayoutMode>('hierarchy');
  const [subsystemFilter, setSubsystemFilter] = useState('all');
  const [onlyExportedAndCross, setOnlyExportedAndCross] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [collapsedNodeIds, setCollapsedNodeIds] = useState<Set<string>>(() => new Set());
  const [pinnedNodeIds, setPinnedNodeIds] = useState<Set<string>>(() => new Set());
  const [physicsConfig, setPhysicsConfig] = useState<SpringPhysicsConfig>(
    DEFAULT_PHYSICS_CONFIG
  );
  const [physicsPaused, setPhysicsPaused] = useState(false);
  const [hoveredInfo, setHoveredInfo] = useState<{
    node: KernelCallGraphNode;
    hasChildren: boolean;
    isCollapsed: boolean;
    hiddenCount: number;
    x: number;
    y: number;
  } | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark')
  );
  const [copiedDot, setCopiedDot] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [showMinimap, setShowMinimap] = useState(true);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const minimapSvgRef = useRef<SVGSVGElement | null>(null);
  const minimapZoomTextRef = useRef<HTMLSpanElement | null>(null);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const zoomInitializedRef = useRef(false);
  const zoomTransformRef = useRef<d3.ZoomTransform>(d3.zoomIdentity);
  const minimapBoundsRef = useRef<{
    minX: number;
    minY: number;
    scale: number;
    offsetX: number;
    offsetY: number;
  }>({
    minX: 0,
    minY: 0,
    scale: MINIMAP_WIDTH / SVG_WIDTH,
    offsetX: 0,
    offsetY: 0,
  });
  const minimapDragRef = useRef<{
    active: boolean;
    offsetWorldX: number;
    offsetWorldY: number;
  }>({ active: false, offsetWorldX: 0, offsetWorldY: 0 });
  const prevPosRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const toggleOriginRef = useRef<{ x: number; y: number } | null>(null);
  const simulationRef = useRef<d3.Simulation<SimNode, SimLink> | null>(null);
  const simNodesRef = useRef<SimNode[]>([]);
  const simLinksRef = useRef<SimLink[]>([]);
  const hoveredNodeIdRef = useRef<string | null>(null);
  const activeNodeIdRef = useRef<string | null>(null);
  const isDarkRef = useRef<boolean>(isDark);
  const syncMinimapRef = useRef<(() => void) | null>(null);
  const physicsConfigRef = useRef<SpringPhysicsConfig>(physicsConfig);
  const physicsPausedRef = useRef<boolean>(physicsPaused);
  const pinnedNodeIdsRef = useRef<Set<string>>(pinnedNodeIds);

  useEffect(() => {
    physicsConfigRef.current = physicsConfig;
  }, [physicsConfig]);

  useEffect(() => {
    physicsPausedRef.current = physicsPaused;
  }, [physicsPaused]);

  useEffect(() => {
    pinnedNodeIdsRef.current = pinnedNodeIds;
  }, [pinnedNodeIds]);

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  const graphData = useMemo(
    () =>
      buildKernelCallGraph(index, {
        subsystemFilter,
        onlyExportedAndCross,
        maxNodes: 72,
      }),
    [index, subsystemFilter, onlyExportedAndCross]
  );

  // Clear stale collapsed IDs when the underlying graph changes
  useEffect(() => {
    const validIds = new Set(graphData.nodes.map((n) => n.id));
    setCollapsedNodeIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [graphData.nodes]);

  useEffect(() => {
    if (!externalGraphFocus) return;
    setCollapsedNodeIds(new Set());
    if (externalGraphFocus.subsystem) {
      setSubsystemFilter(externalGraphFocus.subsystem);
    }
    if (externalGraphFocus.symbol) {
      setSearchQuery(externalGraphFocus.symbol);
      const matchedNode = graphData.nodes.find(
        (n) => n.label === externalGraphFocus.symbol
      );
      if (matchedNode) {
        setSelectedNodeId(matchedNode.id);
      }
    } else if (externalGraphFocus.subsystem) {
      setSearchQuery('');
      setSelectedNodeId(`sub:${externalGraphFocus.subsystem}`);
    }
  }, [externalGraphFocus, graphData.nodes]);

  // Compute visible nodes/edges respecting collapsed nodes + hidden descendant counts
  const {
    visibleGraph,
    hasChildrenMap,
    hiddenCountByNode,
  } = useMemo<{
    visibleGraph: KernelCallGraphData;
    hasChildrenMap: Map<string, boolean>;
    hiddenCountByNode: Map<string, number>;
  }>(() => {
    const outgoing = new Map<string, string[]>();
    for (const edge of graphData.edges) {
      if (edge.source === edge.target) continue;
      const list = outgoing.get(edge.source) ?? [];
      if (!list.includes(edge.target)) list.push(edge.target);
      outgoing.set(edge.source, list);
    }

    const hasChildren = new Map<string, boolean>();
    for (const n of graphData.nodes) {
      hasChildren.set(n.id, (outgoing.get(n.id)?.length ?? 0) > 0);
    }

    // Traverse from Tier-0 subsystem roots (or zero-inDegree roots) stopping at collapsed nodes
    const seeds = graphData.nodes
      .filter((n) => n.kind === 'subsystem' || n.inDegree === 0)
      .map((n) => n.id);
    const visibleIds = new Set<string>();
    const queue: string[] = [...seeds];
    for (const s of seeds) visibleIds.add(s);

    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (collapsedNodeIds.has(curr)) continue;
      for (const nextId of outgoing.get(curr) ?? []) {
        if (!visibleIds.has(nextId)) {
          visibleIds.add(nextId);
          queue.push(nextId);
        }
      }
    }

    // Count hidden reachable descendants per collapsed node
    const hiddenCounts = new Map<string, number>();
    for (const cId of collapsedNodeIds) {
      const reached = new Set<string>();
      const q = [...(outgoing.get(cId) ?? [])];
      while (q.length > 0) {
        const cur = q.shift()!;
        if (cur === cId || reached.has(cur)) continue;
        reached.add(cur);
        for (const nxt of outgoing.get(cur) ?? []) {
          if (!reached.has(nxt)) q.push(nxt);
        }
      }
      let hidden = 0;
      for (const r of reached) {
        if (!visibleIds.has(r)) hidden += 1;
      }
      hiddenCounts.set(cId, hidden);
    }

    const visNodes = graphData.nodes.filter((n) => visibleIds.has(n.id));
    const visEdges = graphData.edges.filter(
      (e) => visibleIds.has(e.source) && visibleIds.has(e.target)
    );

    return {
      visibleGraph: {
        nodes: visNodes,
        edges: visEdges,
        subsystems: graphData.subsystems,
        exportedCount: visNodes.filter((n) => n.isExported).length,
        crossSubsystemEdgeCount: visEdges.filter((e) => e.crossSubsystem).length,
      },
      hasChildrenMap: hasChildren,
      hiddenCountByNode: hiddenCounts,
    };
  }, [graphData, collapsedNodeIds]);

  const handleToggleCollapseNode = useCallback(
    (nodeId: string, originPos?: { x: number; y: number }) => {
      toggleOriginRef.current =
        originPos ?? prevPosRef.current.get(nodeId) ?? null;
      setCollapsedNodeIds((prev) => {
        const next = new Set(prev);
        if (next.has(nodeId)) {
          next.delete(nodeId);
        } else {
          next.add(nodeId);
        }
        return next;
      });
    },
    []
  );

  const handleExpandAll = () => {
    toggleOriginRef.current = null;
    setCollapsedNodeIds(new Set());
  };

  const handleCollapseSubsystems = () => {
    toggleOriginRef.current = null;
    const subIds = graphData.nodes
      .filter((n) => n.kind === 'subsystem')
      .map((n) => n.id);
    setCollapsedNodeIds(new Set(subIds));
  };

  // Default selected node to an interesting cross-subsystem function/export
  const activeNode = useMemo(() => {
    if (selectedNodeId) {
      const found = visibleGraph.nodes.find((n) => n.id === selectedNodeId);
      if (found) return found;
    }
    return (
      visibleGraph.nodes.find((n) => n.isExported) ??
      visibleGraph.nodes.find((n) => n.kind === 'syscall') ??
      visibleGraph.nodes[0] ??
      null
    );
  }, [visibleGraph.nodes, selectedNodeId]);

  const { callersOfSelected, calleesOfSelected } = useMemo(() => {
    if (!activeNode) {
      return { callersOfSelected: [], calleesOfSelected: [] };
    }
    const nodeById = new Map(graphData.nodes.map((n) => [n.id, n]));
    const callersMap = new Map<
      string,
      { node: KernelCallGraphNode; relation: KernelGraphEdgeRelation; cross: boolean }
    >();
    const calleesMap = new Map<
      string,
      { node: KernelCallGraphNode; relation: KernelGraphEdgeRelation; cross: boolean }
    >();
    const rank = (r: KernelGraphEdgeRelation) =>
      r === 'exports' ? 3 : r === 'calls' ? 2 : 1;

    for (const edge of graphData.edges) {
      if (edge.target === activeNode.id) {
        const src = nodeById.get(edge.source);
        if (src) {
          const prev = callersMap.get(src.id);
          if (!prev || rank(edge.relation) > rank(prev.relation)) {
            callersMap.set(src.id, {
              node: src,
              relation: edge.relation,
              cross: edge.crossSubsystem,
            });
          }
        }
      }
      if (edge.source === activeNode.id) {
        const tgt = nodeById.get(edge.target);
        if (tgt) {
          const prev = calleesMap.get(tgt.id);
          if (!prev || rank(edge.relation) > rank(prev.relation)) {
            calleesMap.set(tgt.id, {
              node: tgt,
              relation: edge.relation,
              cross: edge.crossSubsystem,
            });
          }
        }
      }
    }
    return {
      callersOfSelected: Array.from(callersMap.values()),
      calleesOfSelected: Array.from(calleesMap.values()),
    };
  }, [activeNode, graphData.nodes, graphData.edges]);

  const syncMinimap = useCallback(() => {
    const miniEl = minimapSvgRef.current;
    if (!miniEl) return;

    const nodes = simNodesRef.current;
    const links = simLinksRef.current;

    let minX = 0;
    let minY = 0;
    let maxX = SVG_WIDTH;
    let maxY = SVG_HEIGHT;
    for (const n of nodes) {
      const nx = n.x ?? SVG_WIDTH / 2;
      const ny = n.y ?? SVG_HEIGHT / 2;
      if (nx - 44 < minX) minX = nx - 44;
      if (nx + 44 > maxX) maxX = nx + 44;
      if (ny - 32 < minY) minY = ny - 32;
      if (ny + 32 > maxY) maxY = ny + 32;
    }

    const worldW = Math.max(1, maxX - minX);
    const worldH = Math.max(1, maxY - minY);
    const innerW = MINIMAP_WIDTH - MINIMAP_PAD * 2;
    const innerH = MINIMAP_HEIGHT - MINIMAP_PAD * 2;
    const scale = Math.min(innerW / worldW, innerH / worldH);
    const offsetX = MINIMAP_PAD + (innerW - worldW * scale) / 2;
    const offsetY = MINIMAP_PAD + (innerH - worldH * scale) / 2;

    minimapBoundsRef.current = { minX, minY, scale, offsetX, offsetY };

    const toMX = (wx: number) => offsetX + (wx - minX) * scale;
    const toMY = (wy: number) => offsetY + (wy - minY) * scale;

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const getEndpointPt = (ep: string | number | SimNode) =>
      typeof ep === 'object' && ep !== null ? ep : nodeById.get(String(ep));

    const miniSvg = d3.select(miniEl);
    let linksG = miniSvg.select<SVGGElement>('g.minimap-links');
    if (linksG.empty()) linksG = miniSvg.append('g').attr('class', 'minimap-links');
    let nodesG = miniSvg.select<SVGGElement>('g.minimap-nodes');
    if (nodesG.empty()) nodesG = miniSvg.append('g').attr('class', 'minimap-nodes');
    let vpRect = miniSvg.select<SVGRectElement>('rect.minimap-viewport');
    if (vpRect.empty()) vpRect = miniSvg.append('rect').attr('class', 'minimap-viewport');

    const dark = isDarkRef.current;

    linksG
      .selectAll<SVGLineElement, SimLink>('line.minimap-link')
      .data(links, (d) => d.id)
      .join('line')
      .attr('class', 'minimap-link')
      .attr('x1', (d) => toMX(getEndpointPt(d.source)?.x ?? 0))
      .attr('y1', (d) => toMY(getEndpointPt(d.source)?.y ?? 0))
      .attr('x2', (d) => toMX(getEndpointPt(d.target)?.x ?? 0))
      .attr('y2', (d) => toMY(getEndpointPt(d.target)?.y ?? 0))
      .attr('stroke', (d) =>
        d.crossSubsystem
          ? dark
            ? '#f59e0b'
            : '#d97706'
          : dark
          ? '#475569'
          : '#cbd5e1'
      )
      .attr('stroke-width', (d) => (d.crossSubsystem ? 0.9 : 0.6))
      .attr('opacity', (d) => (d.crossSubsystem ? 0.72 : 0.45));

    const hoveredId = hoveredNodeIdRef.current;
    const focusedId = activeNodeIdRef.current;

    nodesG
      .selectAll<SVGCircleElement, SimNode>('circle.minimap-node')
      .data(nodes, (d) => d.id)
      .join('circle')
      .attr('class', 'minimap-node')
      .attr('cx', (d) => toMX(d.x ?? SVG_WIDTH / 2))
      .attr('cy', (d) => toMY(d.y ?? SVG_HEIGHT / 2))
      .attr('r', (d) =>
        d.id === hoveredId
          ? 3.8
          : d.id === focusedId
          ? 3.2
          : d.data.kind === 'subsystem'
          ? 2.8
          : d.data.isExported
          ? 2.2
          : 1.7
      )
      .attr('fill', (d) => {
        if (d.id === hoveredId || d.id === focusedId) return '#f59e0b';
        if (d.data.kind === 'subsystem') return dark ? '#38bdf8' : '#0284c7';
        if (d.data.isExported || d.data.kind === 'export') {
          return dark ? '#34d399' : '#059669';
        }
        if (d.data.kind === 'ops') return dark ? '#fbbf24' : '#d97706';
        return dark ? '#94a3b8' : '#64748b';
      })
      .attr('stroke', (d) =>
        d.id === hoveredId || d.id === focusedId
          ? dark
            ? '#fef3c7'
            : '#ffffff'
          : 'none'
      )
      .attr('stroke-width', (d) =>
        d.id === hoveredId || d.id === focusedId ? 0.9 : 0
      );

    const t = zoomTransformRef.current;
    const vx = -t.x / t.k;
    const vy = -t.y / t.k;
    const vw = SVG_WIDTH / t.k;
    const vh = SVG_HEIGHT / t.k;

    vpRect
      .attr('x', toMX(vx))
      .attr('y', toMY(vy))
      .attr('width', Math.max(8, vw * scale))
      .attr('height', Math.max(6, vh * scale))
      .attr('rx', 2)
      .attr('fill', dark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(2, 132, 199, 0.12)')
      .attr('stroke', dark ? '#38bdf8' : '#0284c7')
      .attr('stroke-width', 1.25);

    if (minimapZoomTextRef.current) {
      minimapZoomTextRef.current.textContent = `${Math.round(t.k * 100)}%`;
    }
  }, []);

  useEffect(() => {
    syncMinimapRef.current = syncMinimap;
  }, [syncMinimap]);

  useEffect(() => {
    if (showMinimap) {
      syncMinimap();
    }
  }, [showMinimap, syncMinimap, isDark]);

  // Render D3 interactive SVG graph with smooth enter/update/exit transitions
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);

    const palette = isDark
      ? {
          bg: '#0b1120',
          grid: '#1e293b',
          text: '#f8fafc',
          textMuted: '#94a3b8',
          subsystemFill: '#1e3a8a',
          subsystemStroke: '#38bdf8',
          syscallFill: '#0c4a6e',
          syscallStroke: '#38bdf8',
          exportFill: '#064e3b',
          exportStroke: '#34d399',
          opsFill: '#451a03',
          opsStroke: '#fbbf24',
          fnFill: '#1e293b',
          fnStroke: '#64748b',
          edgeContains: '#334155',
          edgeCalls: '#38bdf8',
          edgeExports: '#10b981',
          edgeCross: '#f59e0b',
          toggleBg: '#0f172a',
          toggleStroke: '#38bdf8',
          toggleCollapsedBg: '#92400e',
          toggleCollapsedStroke: '#fbbf24',
        }
      : {
          bg: '#f8fafc',
          grid: '#e2e8f0',
          text: '#0f172a',
          textMuted: '#64748b',
          subsystemFill: '#e0f2fe',
          subsystemStroke: '#0284c7',
          syscallFill: '#f0f9ff',
          syscallStroke: '#0369a1',
          exportFill: '#d1fae5',
          exportStroke: '#059669',
          opsFill: '#fef3c7',
          opsStroke: '#d97706',
          fnFill: '#ffffff',
          fnStroke: '#94a3b8',
          edgeContains: '#cbd5e1',
          edgeCalls: '#0284c7',
          edgeExports: '#059669',
          edgeCross: '#d97706',
          toggleBg: '#ffffff',
          toggleStroke: '#0284c7',
          toggleCollapsedBg: '#fef3c7',
          toggleCollapsedStroke: '#d97706',
        };

    // Ensure persistent <defs> and <g.kernel-graph-root> layers exist so zoom & positions animate cleanly
    let defs = svg.select<SVGDefsElement>('defs.kernel-defs');
    if (defs.empty()) {
      defs = svg.append('defs').attr('class', 'kernel-defs');
    }
    const markerSpecs = [
      { id: 'arrow-contains', color: palette.edgeContains },
      { id: 'arrow-calls', color: palette.edgeCalls },
      { id: 'arrow-exports', color: palette.edgeExports },
      { id: 'arrow-cross', color: palette.edgeCross },
    ];
    for (const m of markerSpecs) {
      let marker = defs.select<SVGMarkerElement>(`#${m.id}`);
      if (marker.empty()) {
        marker = defs
          .append('marker')
          .attr('id', m.id)
          .attr('viewBox', '0 -4 8 8')
          .attr('refX', 18)
          .attr('refY', 0)
          .attr('markerWidth', 6)
          .attr('markerHeight', 6)
          .attr('orient', 'auto');
        marker.append('path').attr('d', 'M0,-4L8,0L0,4');
      }
      marker.select('path').attr('fill', m.color);
    }

    let rootGroup = svg.select<SVGGElement>('g.kernel-graph-root');
    if (rootGroup.empty()) {
      rootGroup = svg.append('g').attr('class', 'kernel-graph-root');
    }
    let linkGroup = rootGroup.select<SVGGElement>('g.links');
    if (linkGroup.empty()) {
      linkGroup = rootGroup.append('g').attr('class', 'links');
    }
    let nodeGroup = rootGroup.select<SVGGElement>('g.nodes');
    if (nodeGroup.empty()) {
      nodeGroup = rootGroup.append('g').attr('class', 'nodes');
    }

    if (!zoomInitializedRef.current) {
      const zoomBehavior = d3
        .zoom<SVGSVGElement, unknown>()
        .scaleExtent([0.35, 2.8])
        .on('zoom', (event) => {
          zoomTransformRef.current = event.transform;
          rootGroup.attr('transform', event.transform.toString());
          syncMinimapRef.current?.();
        });
      zoomRef.current = zoomBehavior;
      svg.call(zoomBehavior);
      zoomInitializedRef.current = true;
    }

    if (visibleGraph.nodes.length === 0) {
      linkGroup.selectAll('*').remove();
      nodeGroup.selectAll('*').remove();
      simNodesRef.current = [];
      simLinksRef.current = [];
      syncMinimapRef.current?.();
      return;
    }

    const q = searchQuery.trim().toLowerCase();
    const focusedId = activeNode?.id ?? null;
    activeNodeIdRef.current = focusedId;

    const neighborSet = new Set<string>();
    if (focusedId) {
      neighborSet.add(focusedId);
      for (const e of visibleGraph.edges) {
        if (e.source === focusedId) neighborSet.add(e.target);
        if (e.target === focusedId) neighborSet.add(e.source);
      }
    }

    const simNodes: SimNode[] = visibleGraph.nodes.map((n) => ({
      id: n.id,
      data: n,
      hasChildren: Boolean(hasChildrenMap.get(n.id)),
      isCollapsed: collapsedNodeIds.has(n.id),
      hiddenDescendantCount: hiddenCountByNode.get(n.id) ?? 0,
      isPinned: pinnedNodeIdsRef.current.has(n.id),
    }));

    const simLinks: SimLink[] = visibleGraph.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      relation: e.relation,
      crossSubsystem: e.crossSubsystem,
    }));

    // Assign deterministic layered hierarchy coordinates (and initial seed coords for force)
    const tiers = [0, 1, 2, 3];
    const nodesByTier = new Map<number, SimNode[]>();
    for (const t of tiers) nodesByTier.set(t, []);
    for (const sn of simNodes) {
      const t = Math.min(3, Math.max(0, sn.data.tier));
      nodesByTier.get(t)!.push(sn);
    }
    for (const [tier, list] of nodesByTier.entries()) {
      list.sort((a, b) => {
        if (a.data.subsystem !== b.data.subsystem) {
          return a.data.subsystem.localeCompare(b.data.subsystem);
        }
        return a.data.label.localeCompare(b.data.label);
      });
      const x = 90 + tier * 245;
      const count = Math.max(1, list.length);
      const spacing = Math.max(36, Math.min(62, (SVG_HEIGHT - 70) / count));
      const startY = Math.max(40, (SVG_HEIGHT - (count - 1) * spacing) / 2);
      list.forEach((item, idx) => {
        const prev = prevPosRef.current.get(item.id);
        if (layoutMode === 'force' && prev) {
          item.x = prev.x;
          item.y = prev.y;
          if (item.isPinned) {
            item.fx = prev.x;
            item.fy = prev.y;
          }
        } else {
          item.x = x;
          item.y = startY + idx * spacing;
          if (layoutMode === 'force' && item.isPinned) {
            item.fx = item.x;
            item.fy = item.y;
          }
        }
      });
    }

    const nodeLookup = new Map(simNodes.map((n) => [n.id, n]));
    const fallbackOrigin = toggleOriginRef.current;

    const getEdgeColor = (d: SimLink) => {
      if (d.crossSubsystem) return palette.edgeCross;
      if (d.relation === 'exports') return palette.edgeExports;
      if (d.relation === 'calls') return palette.edgeCalls;
      return palette.edgeContains;
    };

    const getMarkerId = (d: SimLink) => {
      if (d.crossSubsystem) return 'url(#arrow-cross)';
      if (d.relation === 'exports') return 'url(#arrow-exports)';
      if (d.relation === 'calls') return 'url(#arrow-calls)';
      return 'url(#arrow-contains)';
    };

    const resolveEndpointId = (ep: string | number | SimNode): string => {
      if (typeof ep === 'object' && ep !== null) return ep.id;
      return String(ep);
    };

    const resolveEndpointNode = (ep: string | number | SimNode): SimNode | undefined => {
      if (typeof ep === 'object' && ep !== null) return ep;
      return nodeLookup.get(String(ep));
    };

    const computeEdgePath = (d: SimLink, usePrev = false) => {
      const s = resolveEndpointNode(d.source);
      const t = resolveEndpointNode(d.target);
      if (!s || !t) return '';
      const sPrev = usePrev ? prevPosRef.current.get(s.id) : undefined;
      const tPrev = usePrev ? prevPosRef.current.get(t.id) : undefined;
      const sx = sPrev?.x ?? s.x ?? fallbackOrigin?.x ?? 0;
      const sy = sPrev?.y ?? s.y ?? fallbackOrigin?.y ?? 0;
      const tx = tPrev?.x ?? t.x ?? fallbackOrigin?.x ?? 0;
      const ty = tPrev?.y ?? t.y ?? fallbackOrigin?.y ?? 0;
      if (layoutMode === 'hierarchy') {
        const midX = (sx + tx) / 2;
        return `M${sx},${sy} C${midX},${sy} ${midX},${ty} ${tx},${ty}`;
      }
      const dx = tx - sx;
      const dy = ty - sy;
      const dr = Math.sqrt(dx * dx + dy * dy) * 1.6 || 1;
      return `M${sx},${sy}A${dr},${dr} 0 0,1 ${tx},${ty}`;
    };

    const targetLinkOpacity = (d: SimLink) => {
      const sId = resolveEndpointId(d.source);
      const tId = resolveEndpointId(d.target);
      if (focusedId && !neighborSet.has(sId) && !neighborSet.has(tId)) return 0.18;
      if (focusedId && (sId === focusedId || tId === focusedId)) return 0.95;
      return d.relation === 'contains' ? 0.55 : 0.8;
    };

    const targetNodeOpacity = (d: SimNode) => {
      const matchesSearch =
        !q ||
        d.data.label.toLowerCase().includes(q) ||
        d.data.subsystem.toLowerCase().includes(q);
      if (q) return matchesSearch ? 1 : 0.22;
      if (focusedId && !neighborSet.has(d.id)) return 0.42;
      return 1;
    };

    const getFill = (n: KernelCallGraphNode) => {
      if (n.kind === 'subsystem') return palette.subsystemFill;
      if (n.isExported || n.kind === 'export') return palette.exportFill;
      if (n.kind === 'syscall') return palette.syscallFill;
      if (n.kind === 'ops') return palette.opsFill;
      return palette.fnFill;
    };

    const getStroke = (n: KernelCallGraphNode) => {
      if (n.kind === 'subsystem') return palette.subsystemStroke;
      if (n.isExported || n.kind === 'export') return palette.exportStroke;
      if (n.kind === 'syscall') return palette.syscallStroke;
      if (n.kind === 'ops') return palette.opsStroke;
      return palette.fnStroke;
    };

    // Data Join for Links with Smooth Enter/Update/Exit Transitions
    const linkSelection = linkGroup
      .selectAll<SVGPathElement, SimLink>('path.graph-link')
      .data(simLinks, (d) => d.id)
      .join(
        (enter) =>
          enter
            .append('path')
            .attr('class', 'graph-link')
            .attr('fill', 'none')
            .attr('stroke', (d) => getEdgeColor(d))
            .attr('stroke-width', (d) => (d.crossSubsystem || d.relation === 'exports' ? 1.8 : 1.25))
            .attr('stroke-dasharray', (d) => (d.relation === 'exports' ? '5,3' : null))
            .attr('marker-end', (d) => getMarkerId(d))
            .attr('opacity', 0)
            .attr('d', (d) => computeEdgePath(d, true)),
        (update) => update,
        (exit) =>
          exit
            .transition()
            .duration(220)
            .ease(d3.easeCubicIn)
            .attr('opacity', 0)
            .remove()
      );

    linkSelection
      .transition()
      .duration(TRANSITION_MS)
      .ease(d3.easeCubicOut)
      .attr('stroke', (d) => getEdgeColor(d))
      .attr('stroke-width', (d) => (d.crossSubsystem || d.relation === 'exports' ? 1.8 : 1.25))
      .attr('stroke-dasharray', (d) => (d.relation === 'exports' ? '5,3' : null))
      .attr('marker-end', (d) => getMarkerId(d))
      .attr('opacity', (d) => targetLinkOpacity(d))
      .attr('d', (d) => computeEdgePath(d, false));

    // Data Join for Nodes with Smooth Enter/Update/Exit Transitions
    const nodeSelection = nodeGroup
      .selectAll<SVGGElement, SimNode>('g.graph-node')
      .data(simNodes, (d) => d.id)
      .join(
        (enter) => {
          const g = enter
            .append('g')
            .attr('class', 'graph-node')
            .attr('cursor', 'pointer')
            .attr('opacity', 0)
            .attr('transform', (d) => {
              const ox = fallbackOrigin?.x ?? d.x ?? SVG_WIDTH / 2;
              const oy = fallbackOrigin?.y ?? d.y ?? SVG_HEIGHT / 2;
              return `translate(${ox},${oy}) scale(0.62)`;
            });

          g.append('circle').attr('class', 'node-hover-pulse-outer');
          g.append('circle').attr('class', 'node-hover-pulse');
          g.append('circle').attr('class', 'node-pin-ring');
          g.append('circle').attr('class', 'node-core');
          g.append('circle').attr('class', 'node-export-dot');
          g.append('text').attr('class', 'node-label');

          const toggleG = g.append('g').attr('class', 'node-toggle-badge');
          toggleG.append('circle').attr('class', 'toggle-ring');
          toggleG.append('text').attr('class', 'toggle-glyph');

          return g;
        },
        (update) => update,
        (exit) =>
          exit
            .transition()
            .duration(240)
            .ease(d3.easeCubicIn)
            .attr('opacity', 0)
            .attr('transform', (d) => {
              const tx = fallbackOrigin?.x ?? d.x ?? 0;
              const ty = fallbackOrigin?.y ?? d.y ?? 0;
              return `translate(${tx},${ty}) scale(0.55)`;
            })
            .remove()
      );

    // Bind interactive handlers including pulse & neighbor highlights on hover
    nodeSelection
      .on('click', (event, d) => {
        event.stopPropagation();
        setSelectedNodeId(d.id);
        if (d.data.filePath) {
          onInspectFile(
            d.data.filePath,
            d.data.lineStart,
            d.data.lineEnd,
            d.data.label
          );
        }
      })
      .on('dblclick', (event, d) => {
        event.stopPropagation();
        event.preventDefault();
        if (d.hasChildren) {
          handleToggleCollapseNode(d.id, { x: d.x ?? 0, y: d.y ?? 0 });
        }
      })
      .on('mouseenter', (event, d) => {
        hoveredNodeIdRef.current = d.id;
        d3.select(event.currentTarget as SVGGElement).classed('is-hovered', true);

        const hoverNeighbors = new Set<string>([d.id]);
        for (const l of simLinks) {
          const sId = resolveEndpointId(l.source);
          const tId = resolveEndpointId(l.target);
          if (sId === d.id) hoverNeighbors.add(tId);
          if (tId === d.id) hoverNeighbors.add(sId);
        }

        nodeSelection
          .classed('is-hover-neighbor', (n) => hoverNeighbors.has(n.id) && n.id !== d.id)
          .attr('opacity', (n) => (hoverNeighbors.has(n.id) ? 1 : 0.3));

        linkSelection
          .attr('opacity', (l) => {
            const sId = resolveEndpointId(l.source);
            const tId = resolveEndpointId(l.target);
            return sId === d.id || tId === d.id ? 0.98 : 0.14;
          })
          .attr('stroke-width', (l) => {
            const sId = resolveEndpointId(l.source);
            const tId = resolveEndpointId(l.target);
            if (sId === d.id || tId === d.id) return 2.5;
            return l.crossSubsystem || l.relation === 'exports' ? 1.8 : 1.25;
          });

        const rect = svgEl.getBoundingClientRect();
        setHoveredInfo({
          node: d.data,
          hasChildren: d.hasChildren,
          isCollapsed: d.isCollapsed,
          hiddenCount: d.hiddenDescendantCount,
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        });
        syncMinimapRef.current?.();
      })
      .on('mousemove', (event) => {
        const rect = svgEl.getBoundingClientRect();
        const nx = event.clientX - rect.left;
        const ny = event.clientY - rect.top;
        setHoveredInfo((prev) => (prev ? { ...prev, x: nx, y: ny } : prev));
      })
      .on('mouseleave', (event) => {
        hoveredNodeIdRef.current = null;
        d3.select(event.currentTarget as SVGGElement).classed('is-hovered', false);

        nodeSelection
          .classed('is-hover-neighbor', false)
          .attr('opacity', (n) => targetNodeOpacity(n));

        linkSelection
          .attr('opacity', (l) => targetLinkOpacity(l))
          .attr('stroke-width', (l) =>
            l.crossSubsystem || l.relation === 'exports' ? 1.8 : 1.25
          );

        setHoveredInfo(null);
        syncMinimapRef.current?.();
      });

    // Style hover pulse rings matching node type & focus color
    const getNodeBaseRadius = (d: SimNode) =>
      d.data.kind === 'subsystem'
        ? 14
        : d.data.isExported
        ? 10
        : d.data.kind === 'syscall'
        ? 9
        : 7.5;

    nodeSelection
      .select<SVGCircleElement>('circle.node-hover-pulse')
      .attr('r', (d) => getNodeBaseRadius(d))
      .attr('fill', 'none')
      .attr('stroke', (d) =>
        d.isCollapsed || d.id === focusedId ? palette.edgeCross : getStroke(d.data)
      )
      .attr('stroke-width', 2)
      .attr('opacity', 0);

    nodeSelection
      .select<SVGCircleElement>('circle.node-hover-pulse-outer')
      .attr('r', (d) => getNodeBaseRadius(d))
      .attr('fill', 'none')
      .attr('stroke', (d) =>
        d.isCollapsed || d.id === focusedId ? palette.edgeCross : getStroke(d.data)
      )
      .attr('stroke-width', 1.4)
      .attr('opacity', 0);

    // Subtle dashed outer ring when node is pinned in Spring Physics mode
    nodeSelection
      .select<SVGCircleElement>('circle.node-pin-ring')
      .attr('r', (d) =>
        d.data.kind === 'subsystem' ? 18.5 : d.data.isExported ? 14.5 : 12.5
      )
      .attr('fill', 'none')
      .attr('stroke', palette.edgeCross)
      .attr('stroke-width', 1.5)
      .attr('stroke-dasharray', '3,2')
      .attr('opacity', (d) =>
        layoutMode === 'force' && pinnedNodeIds.has(d.id) ? 0.9 : 0
      );

    // Style & animate core circles
    nodeSelection
      .select<SVGCircleElement>('circle.node-core')
      .transition()
      .duration(TRANSITION_MS)
      .ease(d3.easeCubicOut)
      .attr('r', (d) =>
        d.data.kind === 'subsystem'
          ? 14
          : d.data.isExported
          ? 10
          : d.data.kind === 'syscall'
          ? 9
          : 7.5
      )
      .attr('fill', (d) => getFill(d.data))
      .attr('stroke', (d) =>
        d.isCollapsed
          ? palette.edgeCross
          : d.id === focusedId
          ? palette.edgeCross
          : getStroke(d.data)
      )
      .attr('stroke-width', (d) =>
        d.id === focusedId || d.isCollapsed ? 2.8 : d.data.isExported ? 2.2 : 1.5
      );

    nodeSelection
      .select<SVGCircleElement>('circle.node-export-dot')
      .attr('r', (d) => (d.data.isExported ? 4 : 0))
      .attr('fill', palette.exportStroke)
      .attr('opacity', (d) => (d.data.isExported ? 1 : 0));

    nodeSelection
      .select<SVGTextElement>('text.node-label')
      .attr('x', (d) => (d.data.kind === 'subsystem' ? 18 : 13))
      .attr('y', 4)
      .attr('font-family', 'IBM Plex Mono, ui-monospace, monospace')
      .attr('font-size', (d) => (d.data.kind === 'subsystem' ? '11.5px' : '10.5px'))
      .attr('font-weight', (d) =>
        d.data.kind === 'subsystem' || d.data.isExported || d.id === focusedId
          ? '700'
          : '500'
      )
      .attr('fill', (d) =>
        d.id === focusedId
          ? palette.text
          : d.data.kind === 'subsystem'
          ? palette.text
          : palette.textMuted
      )
      .text((d) => {
        const base =
          d.data.label.length > 26 ? `${d.data.label.slice(0, 24)}…` : d.data.label;
        return d.isCollapsed && d.hiddenDescendantCount > 0
          ? `${base} (+${d.hiddenDescendantCount})`
          : base;
      });

    // Interactive Expand / Collapse Toggle Handle on Nodes with Children
    const toggleBadge = nodeSelection
      .select<SVGGElement>('g.node-toggle-badge')
      .attr('transform', (d) =>
        d.data.kind === 'subsystem' ? 'translate(-13,-11)' : 'translate(-10,-9)'
      )
      .attr('display', (d) => (d.hasChildren ? null : 'none'))
      .attr('cursor', 'pointer')
      .on('click', (event, d) => {
        event.stopPropagation();
        handleToggleCollapseNode(d.id, { x: d.x ?? 0, y: d.y ?? 0 });
      });

    toggleBadge
      .select<SVGCircleElement>('circle.toggle-ring')
      .attr('r', 6.5)
      .attr('fill', (d) =>
        d.isCollapsed ? palette.toggleCollapsedBg : palette.toggleBg
      )
      .attr('stroke', (d) =>
        d.isCollapsed ? palette.toggleCollapsedStroke : palette.toggleStroke
      )
      .attr('stroke-width', 1.4);

    toggleBadge
      .select<SVGTextElement>('text.toggle-glyph')
      .attr('x', 0)
      .attr('y', 3.2)
      .attr('text-anchor', 'middle')
      .attr('font-family', 'IBM Plex Mono, ui-monospace, monospace')
      .attr('font-size', '10px')
      .attr('font-weight', '700')
      .attr('fill', (d) =>
        d.isCollapsed ? palette.toggleCollapsedStroke : palette.toggleStroke
      )
      .text((d) => (d.isCollapsed ? '+' : '−'));

    const updatePositionsImmediate = () => {
      linkSelection.attr('d', (d) => computeEdgePath(d, false));
      nodeSelection.attr('transform', (d) => {
        prevPosRef.current.set(d.id, { x: d.x ?? 0, y: d.y ?? 0 });
        return `translate(${d.x ?? 0},${d.y ?? 0}) scale(1)`;
      });
      syncMinimapRef.current?.();
    };

    simNodesRef.current = simNodes;
    simLinksRef.current = simLinks;

    if (layoutMode === 'hierarchy') {
      simulationRef.current?.stop();
      simulationRef.current = null;

      nodeSelection
        .transition()
        .duration(TRANSITION_MS)
        .ease(d3.easeCubicOut)
        .attr('opacity', (d) => targetNodeOpacity(d))
        .attr('transform', (d) => {
          prevPosRef.current.set(d.id, { x: d.x ?? 0, y: d.y ?? 0 });
          return `translate(${d.x ?? 0},${d.y ?? 0}) scale(1)`;
        });

      syncMinimapRef.current?.();
      toggleOriginRef.current = null;
      return;
    }

    // Smooth opacity & initial placement before spring-physics ticks take over
    nodeSelection
      .transition()
      .duration(260)
      .ease(d3.easeCubicOut)
      .attr('opacity', (d) => targetNodeOpacity(d));

    const cfg = physicsConfigRef.current;
    simNodesRef.current = simNodes;

    // Custom force 1: organic subsystem cluster cohesion around dynamic centroids
    const subsystemClusterForce = (alpha: number) => {
      const strength = physicsConfigRef.current.clusterStrength;
      if (strength <= 0) return;
      const centroids = new Map<string, { sx: number; sy: number; count: number }>();
      for (const n of simNodes) {
        const sub = n.data.subsystem;
        const bucket = centroids.get(sub) ?? { sx: 0, sy: 0, count: 0 };
        const weight = n.data.kind === 'subsystem' ? 2.2 : 1;
        bucket.sx += (n.x ?? 0) * weight;
        bucket.sy += (n.y ?? 0) * weight;
        bucket.count += weight;
        centroids.set(sub, bucket);
      }
      for (const n of simNodes) {
        if (n.fx != null || n.fy != null) continue;
        const bucket = centroids.get(n.data.subsystem);
        if (!bucket || bucket.count === 0) continue;
        const cx = bucket.sx / bucket.count;
        const cy = bucket.sy / bucket.count;
        const k = alpha * strength;
        n.vx = (n.vx ?? 0) + (cx - (n.x ?? 0)) * k;
        n.vy = (n.vy ?? 0) + (cy - (n.y ?? 0)) * k;
      }
    };

    // Custom force 2: soft elastic viewport containment so particles never drift out of frame
    const elasticBoundaryForce = () => {
      const padX = 46;
      const padRight = 95;
      const padY = 38;
      for (const n of simNodes) {
        if (n.fx != null && n.fy != null) continue;
        const x = n.x ?? SVG_WIDTH / 2;
        const y = n.y ?? SVG_HEIGHT / 2;
        if (x < padX) n.vx = (n.vx ?? 0) + (padX - x) * 0.22;
        else if (x > SVG_WIDTH - padRight) {
          n.vx = (n.vx ?? 0) + (SVG_WIDTH - padRight - x) * 0.22;
        }
        if (y < padY) n.vy = (n.vy ?? 0) + (padY - y) * 0.22;
        else if (y > SVG_HEIGHT - padY) {
          n.vy = (n.vy ?? 0) + (SVG_HEIGHT - padY - y) * 0.22;
        }
      }
    };

    const simulation = d3
      .forceSimulation<SimNode>(simNodes)
      .velocityDecay(cfg.damping)
      .alphaDecay(0.018)
      .force(
        'link',
        d3
          .forceLink<SimNode, SimLink>(simLinks)
          .id((d) => d.id)
          .distance((d) => {
            const base = physicsConfigRef.current.restLength;
            if (d.crossSubsystem) return base * 1.45;
            if (d.relation === 'exports') return base * 1.15;
            if (d.relation === 'contains') return base * 0.72;
            return base;
          })
          .strength((d) => {
            const k = physicsConfigRef.current.stiffness;
            if (d.relation === 'contains') return Math.min(1, k * 1.15);
            if (d.crossSubsystem) return k * 0.65;
            return k;
          })
      )
      .force(
        'charge',
        d3.forceManyBody<SimNode>().strength((d) => {
          const base = -physicsConfigRef.current.repulsion;
          const massBoost = d.data.kind === 'subsystem' ? 1.45 : d.data.isExported ? 1.2 : 1;
          return base * massBoost;
        })
      )
      .force('center', d3.forceCenter(SVG_WIDTH / 2 - 36, SVG_HEIGHT / 2))
      .force(
        'collide',
        d3
          .forceCollide<SimNode>((d) =>
            d.data.kind === 'subsystem' ? 38 : d.data.isExported ? 31 : 25
          )
          .strength(0.85)
      )
      .force('cluster', subsystemClusterForce)
      .force('bounds', elasticBoundaryForce)
      .on('tick', updatePositionsImmediate);

    if (physicsPausedRef.current) {
      simulation.stop();
      updatePositionsImmediate();
    }

    simulationRef.current = simulation;

    const dragBehavior = d3
      .drag<SVGGElement, SimNode>()
      .on('start', (event, d) => {
        if (!event.active && !physicsPausedRef.current) {
          simulation.alphaTarget(0.35).restart();
        }
        d.fx = d.x;
        d.fy = d.y;
      })
      .on('drag', (event, d) => {
        d.fx = event.x;
        d.fy = event.y;
        if (physicsPausedRef.current) {
          d.x = event.x;
          d.y = event.y;
          updatePositionsImmediate();
        }
      })
      .on('end', (event, d) => {
        if (!event.active && !physicsPausedRef.current) {
          simulation.alphaTarget(0);
        }
        if (!pinnedNodeIdsRef.current.has(d.id)) {
          d.fx = null;
          d.fy = null;
        }
      });

    nodeSelection.call(dragBehavior);
    toggleOriginRef.current = null;

    return () => {
      simulation.stop();
      if (simulationRef.current === simulation) {
        simulationRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    visibleGraph,
    layoutMode,
    searchQuery,
    activeNode?.id,
    collapsedNodeIds,
    pinnedNodeIds,
    isDark,
    hasChildrenMap,
    hiddenCountByNode,
  ]);

  // Live-update spring-physics parameters & pause/resume without tearing down DOM
  useEffect(() => {
    const sim = simulationRef.current;
    if (!sim || layoutMode !== 'force') return;

    sim.velocityDecay(physicsConfig.damping);

    const linkForce = sim.force<d3.ForceLink<SimNode, SimLink>>('link');
    if (linkForce) {
      linkForce
        .distance((d) => {
          const base = physicsConfig.restLength;
          if (d.crossSubsystem) return base * 1.45;
          if (d.relation === 'exports') return base * 1.15;
          if (d.relation === 'contains') return base * 0.72;
          return base;
        })
        .strength((d) => {
          const k = physicsConfig.stiffness;
          if (d.relation === 'contains') return Math.min(1, k * 1.15);
          if (d.crossSubsystem) return k * 0.65;
          return k;
        });
    }

    const chargeForce = sim.force<d3.ForceManyBody<SimNode>>('charge');
    if (chargeForce) {
      chargeForce.strength((d) => {
        const base = -physicsConfig.repulsion;
        const massBoost = d.data.kind === 'subsystem' ? 1.45 : d.data.isExported ? 1.2 : 1;
        return base * massBoost;
      });
    }

    for (const node of simNodesRef.current) {
      if (pinnedNodeIds.has(node.id)) {
        node.fx = node.x;
        node.fy = node.y;
      } else {
        node.fx = null;
        node.fy = null;
      }
    }

    if (physicsPaused) {
      sim.stop();
    } else {
      sim.alpha(0.42).restart();
    }
  }, [physicsConfig, physicsPaused, pinnedNodeIds, layoutMode]);

  const handleReheatSprings = () => {
    setPhysicsPaused(false);
    const sim = simulationRef.current;
    if (!sim) return;
    // Give particles a subtle radial impulse for organic re-settling
    for (const node of simNodesRef.current) {
      if (node.fx != null || node.fy != null) continue;
      node.vx = (node.vx ?? 0) + (Math.random() - 0.5) * 8;
      node.vy = (node.vy ?? 0) + (Math.random() - 0.5) * 8;
    }
    sim.alpha(0.92).restart();
  };

  const handleTogglePinNode = (nodeId: string) => {
    setPinnedNodeIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const handleZoom = (factor: number) => {
    if (!svgRef.current || !zoomRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(220)
      .call(zoomRef.current.scaleBy, factor);
  };

  const handleResetZoom = () => {
    if (!svgRef.current || !zoomRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(240)
      .call(zoomRef.current.transform, d3.zoomIdentity);
  };

  const buildExportSlug = () => {
    const scope = subsystemFilter === 'all' ? 'all-subsystems' : subsystemFilter;
    return `${sourceConfig.repo}-${scope}`
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleFitToGraph = () => {
    const svgEl = svgRef.current;
    const zoomBehavior = zoomRef.current;
    const nodes = simNodesRef.current;
    if (!svgEl || !zoomBehavior || nodes.length === 0) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of nodes) {
      const x = n.x ?? 0;
      const y = n.y ?? 0;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    const pad = 55;
    const bw = Math.max(120, maxX - minX + pad * 2);
    const bh = Math.max(100, maxY - minY + pad * 2);
    const k = Math.max(
      0.35,
      Math.min(2.2, Math.min(SVG_WIDTH / bw, SVG_HEIGHT / bh))
    );
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const tx = SVG_WIDTH / 2 - cx * k;
    const ty = SVG_HEIGHT / 2 - cy * k;

    d3.select(svgEl)
      .transition()
      .duration(260)
      .ease(d3.easeCubicOut)
      .call(zoomBehavior.transform, d3.zoomIdentity.translate(tx, ty).scale(k));
  };

  const panMainCanvasToWorld = (worldX: number, worldY: number, smooth = false) => {
    const svgEl = svgRef.current;
    const zoomBehavior = zoomRef.current;
    if (!svgEl || !zoomBehavior) return;
    const k = zoomTransformRef.current.k;
    const nextX = SVG_WIDTH / 2 - worldX * k;
    const nextY = SVG_HEIGHT / 2 - worldY * k;
    const nextTransform = d3.zoomIdentity.translate(nextX, nextY).scale(k);
    const sel = d3.select(svgEl);
    if (smooth) {
      sel
        .transition()
        .duration(180)
        .ease(d3.easeCubicOut)
        .call(zoomBehavior.transform, nextTransform);
    } else {
      sel.call(zoomBehavior.transform, nextTransform);
    }
  };

  const minimapClientToWorld = (clientX: number, clientY: number) => {
    const miniEl = minimapSvgRef.current;
    if (!miniEl) return null;
    const rect = miniEl.getBoundingClientRect();
    const mx = ((clientX - rect.left) / Math.max(1, rect.width)) * MINIMAP_WIDTH;
    const my = ((clientY - rect.top) / Math.max(1, rect.height)) * MINIMAP_HEIGHT;
    const { minX, minY, scale, offsetX, offsetY } = minimapBoundsRef.current;
    return {
      worldX: minX + (mx - offsetX) / Math.max(0.0001, scale),
      worldY: minY + (my - offsetY) / Math.max(0.0001, scale),
    };
  };

  const handleMinimapPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.stopPropagation();
    const pt = minimapClientToWorld(e.clientX, e.clientY);
    if (!pt) return;

    e.currentTarget.setPointerCapture(e.pointerId);

    const t = zoomTransformRef.current;
    const vx = -t.x / t.k;
    const vy = -t.y / t.k;
    const vw = SVG_WIDTH / t.k;
    const vh = SVG_HEIGHT / t.k;
    const vCenterX = vx + vw / 2;
    const vCenterY = vy + vh / 2;

    const insideViewport =
      pt.worldX >= vx &&
      pt.worldX <= vx + vw &&
      pt.worldY >= vy &&
      pt.worldY <= vy + vh;

    if (insideViewport) {
      minimapDragRef.current = {
        active: true,
        offsetWorldX: pt.worldX - vCenterX,
        offsetWorldY: pt.worldY - vCenterY,
      };
    } else {
      minimapDragRef.current = {
        active: true,
        offsetWorldX: 0,
        offsetWorldY: 0,
      };
      panMainCanvasToWorld(pt.worldX, pt.worldY, true);
    }
  };

  const handleMinimapPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!minimapDragRef.current.active) return;
    e.stopPropagation();
    const pt = minimapClientToWorld(e.clientX, e.clientY);
    if (!pt) return;
    panMainCanvasToWorld(
      pt.worldX - minimapDragRef.current.offsetWorldX,
      pt.worldY - minimapDragRef.current.offsetWorldY,
      false
    );
  };

  const handleMinimapPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (minimapDragRef.current.active) {
      minimapDragRef.current.active = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleExportSvg = () => {
    const svgEl = svgRef.current;
    if (!svgEl || visibleGraph.nodes.length === 0) return;

    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll('.node-hover-pulse, .node-hover-pulse-outer').forEach((el) => el.remove());
    clone.querySelectorAll('.is-hovered, .is-hover-neighbor').forEach((el) => {
      el.classList.remove('is-hovered', 'is-hover-neighbor');
    });
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    clone.setAttribute('width', String(SVG_WIDTH));
    clone.setAttribute('height', String(SVG_HEIGHT));
    clone.setAttribute('viewBox', `0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`);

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

    const serializer = new XMLSerializer();
    const svgMarkup = `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(clone)}`;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, `kernel-callgraph-${buildExportSlug()}.svg`);
  };

  const handleExportDot = () => {
    if (visibleGraph.nodes.length === 0) return;
    const dotContent = serializeCallGraphToDot(visibleGraph, {
      owner: sourceConfig.owner,
      repo: sourceConfig.repo,
      ref: sourceConfig.ref,
      subsystemFilter,
    });
    const blob = new Blob([dotContent], { type: 'text/vnd.graphviz;charset=utf-8' });
    triggerDownload(blob, `kernel-callgraph-${buildExportSlug()}.dot`);
  };

  const handleCopyDot = async () => {
    if (visibleGraph.nodes.length === 0) return;
    const dotContent = serializeCallGraphToDot(visibleGraph, {
      owner: sourceConfig.owner,
      repo: sourceConfig.repo,
      ref: sourceConfig.ref,
      subsystemFilter,
    });
    try {
      await navigator.clipboard.writeText(dotContent);
      setCopiedDot(true);
      window.setTimeout(() => setCopiedDot(false), 1800);
    } catch {
      handleExportDot();
    }
  };

  const handleTriggerPdfReport = async () => {
    if (!onExportPdfReport || visibleGraph.nodes.length === 0 || exportingPdf) return;
    setExportingPdf(true);
    try {
      await onExportPdfReport({
        graphData: visibleGraph,
        layoutMode,
        subsystemFilter,
        onlyExportedAndCross,
        svgElement: svgRef.current,
        isDark,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleTriggerJsonSnapshot = () => {
    if (!onExportJsonSnapshot || visibleGraph.nodes.length === 0) return;
    onExportJsonSnapshot({
      graphData: visibleGraph,
      layoutMode,
      subsystemFilter,
      onlyExportedAndCross,
    });
  };

  const activeHasChildren = activeNode ? Boolean(hasChildrenMap.get(activeNode.id)) : false;
  const activeIsCollapsed = activeNode ? collapsedNodeIds.has(activeNode.id) : false;
  const activeHiddenCount = activeNode ? hiddenCountByNode.get(activeNode.id) ?? 0 : 0;

  return (
    <div className="space-y-4">
      {/* Toolbar & Filters */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Subsystem & Exported Symbol Call-Hierarchy Graph
            </h3>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {visibleGraph.nodes.length} / {graphData.nodes.length} nodes visible ·{' '}
              {visibleGraph.edges.length} edges · {visibleGraph.exportedCount} EXPORT_SYMBOL ·{' '}
              {visibleGraph.crossSubsystemEdgeCount} cross-subsystem calls
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1">
              <button
                type="button"
                onClick={() => setLayoutMode('hierarchy')}
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  layoutMode === 'hierarchy'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>Call Hierarchy</span>
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('force')}
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  layoutMode === 'force'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Network className="h-3.5 w-3.5" />
                <span>Spring Physics</span>
              </button>
            </div>

            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={visibleGraph.nodes.length === 0}
                onClick={handleExportSvg}
                title="Download visible graph as standalone SVG image"
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-sky-500 hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <ImageDown className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                <span>Export SVG</span>
              </button>
              <button
                type="button"
                disabled={visibleGraph.nodes.length === 0}
                onClick={handleExportDot}
                title="Download Graphviz DOT (.dot) source file"
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-emerald-500 hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Export DOT</span>
              </button>
              <button
                type="button"
                disabled={visibleGraph.nodes.length === 0}
                onClick={handleCopyDot}
                title="Copy Graphviz DOT markup to clipboard"
                className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                {copiedDot ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Copied DOT</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy DOT</span>
                  </>
                )}
              </button>
              {onExportPdfReport && (
                <button
                  type="button"
                  disabled={visibleGraph.nodes.length === 0 || exportingPdf}
                  onClick={handleTriggerPdfReport}
                  title="Export D3 graph diagram, active feature trace, and trace logs as a PDF architectural report"
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-rose-500 hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <FileText className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                  <span>{exportingPdf ? 'Building PDF...' : 'Export PDF'}</span>
                </button>
              )}
              {onExportJsonSnapshot && (
                <button
                  type="button"
                  disabled={visibleGraph.nodes.length === 0}
                  onClick={handleTriggerJsonSnapshot}
                  title="Download structured JSON architectural snapshot including graph nodes, edges, .config validation, unit tests, and trace logs"
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-amber-500 hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <FileJson className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Export JSON</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Highlight symbol or subsystem (e.g. kmalloc, vfs_read, sched)..."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] pl-8 pr-3 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
          </div>

          <select
            value={subsystemFilter}
            onChange={(e) => setSubsystemFilter(e.target.value)}
            aria-label="Filter call graph by subsystem"
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          >
            <option value="all">All Subsystems</option>
            {graphData.subsystems.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyExportedAndCross((v) => !v)}
            className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              onlyExportedAndCross
                ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {onlyExportedAndCross
              ? 'Showing Exports & Cross-Subsystem Only'
              : 'Exports & Cross-Subsystem Only'}
          </button>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              disabled={collapsedNodeIds.size === 0}
              onClick={handleExpandAll}
              title="Expand all collapsed hierarchy branches"
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <ChevronsUpDown className="h-3.5 w-3.5" />
              <span>Expand All</span>
            </button>
            <button
              type="button"
              onClick={handleCollapseSubsystems}
              title="Collapse all subsystem trees"
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              <ChevronsDownUp className="h-3.5 w-3.5" />
              <span>Collapse Subsystems</span>
            </button>
          </div>

          <div className="flex items-center gap-1 ml-auto">
            <button
              type="button"
              onClick={() => handleZoom(1.22)}
              title="Zoom In"
              className="cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleZoom(0.82)}
              title="Zoom Out"
              className="cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              title="Reset Graph View"
              className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Tunable Spring-Physics Particle Controls (only when Spring Physics is active) */}
        {layoutMode === 'force' && (
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-[var(--text-primary)]">
                  Spring-Physics Particle Simulation
                </span>
                <div className="inline-flex items-center gap-1">
                  {(
                    [
                      {
                        label: 'Organic',
                        cfg: DEFAULT_PHYSICS_CONFIG,
                      },
                      {
                        label: 'Tight Clusters',
                        cfg: {
                          stiffness: 0.9,
                          restLength: 64,
                          repulsion: 190,
                          damping: 0.36,
                          clusterStrength: 0.28,
                        },
                      },
                      {
                        label: 'Wide Trace',
                        cfg: {
                          stiffness: 0.38,
                          restLength: 132,
                          repulsion: 420,
                          damping: 0.26,
                          clusterStrength: 0.08,
                        },
                      },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setPhysicsPaused(false);
                        setPhysicsConfig(preset.cfg);
                      }}
                      className="cursor-pointer rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-sky-500 hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPhysicsPaused((p) => !p)}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-sky-500 whitespace-nowrap shrink-0"
                >
                  {physicsPaused ? (
                    <>
                      <Play className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                      <span>Freeze</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleReheatSprings}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Reheat Springs</span>
                </button>

                {pinnedNodeIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setPinnedNodeIds(new Set())}
                    className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0 tabular-nums"
                  >
                    <PinOff className="h-3 w-3" />
                    <span>Unpin ({pinnedNodeIds.size})</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-[11px]">
              <label className="space-y-1">
                <div className="flex items-center justify-between text-[var(--text-secondary)] tabular-nums">
                  <span>Spring Stiffness</span>
                  <span className="font-mono font-semibold text-[var(--text-primary)]">
                    {physicsConfig.stiffness.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={1.1}
                  step={0.05}
                  value={physicsConfig.stiffness}
                  onChange={(e) =>
                    setPhysicsConfig((prev) => ({
                      ...prev,
                      stiffness: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-sky-600 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex items-center justify-between text-[var(--text-secondary)] tabular-nums">
                  <span>Rest Length</span>
                  <span className="font-mono font-semibold text-[var(--text-primary)]">
                    {physicsConfig.restLength}px
                  </span>
                </div>
                <input
                  type="range"
                  min={48}
                  max={160}
                  step={4}
                  value={physicsConfig.restLength}
                  onChange={(e) =>
                    setPhysicsConfig((prev) => ({
                      ...prev,
                      restLength: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-sky-600 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex items-center justify-between text-[var(--text-secondary)] tabular-nums">
                  <span>Particle Repulsion</span>
                  <span className="font-mono font-semibold text-[var(--text-primary)]">
                    {physicsConfig.repulsion}
                  </span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={560}
                  step={20}
                  value={physicsConfig.repulsion}
                  onChange={(e) =>
                    setPhysicsConfig((prev) => ({
                      ...prev,
                      repulsion: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-sky-600 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex items-center justify-between text-[var(--text-secondary)] tabular-nums">
                  <span>Damping</span>
                  <span className="font-mono font-semibold text-[var(--text-primary)]">
                    {physicsConfig.damping.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.12}
                  max={0.6}
                  step={0.02}
                  value={physicsConfig.damping}
                  onChange={(e) =>
                    setPhysicsConfig((prev) => ({
                      ...prev,
                      damping: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-sky-600 cursor-pointer"
                />
              </label>
            </div>
          </div>
        )}

        {/* Clean Unboxed Legend */}
        <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-sky-600 bg-sky-100 dark:bg-sky-900 inline-block" />
            <span>Subsystem Root</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-emerald-600 bg-emerald-500 inline-block" />
            <span>EXPORT_SYMBOL</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-amber-500 bg-amber-100 dark:bg-amber-950 inline-block" />
            <span>Ops Table</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-amber-500 inline-block" />
            <span>Cross-Subsystem Call</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-emerald-600 inline-block" />
            <span>Export Linkage</span>
          </span>
          <span className="ml-auto text-[11px] text-[var(--text-muted)]">
            {layoutMode === 'force'
              ? 'Drag particles to pull connected springs · Double-click node to collapse'
              : 'Click + / − badge or double-click node to expand/collapse branch'}
          </span>
        </div>
      </div>

      {/* Main Split: D3 Canvas + Node Call Hierarchy Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 relative rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] overflow-hidden">
          {visibleGraph.nodes.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center text-xs text-[var(--text-muted)]">
              <p className="font-semibold text-[var(--text-primary)]">
                No C call edges found in the active filter
              </p>
              <p className="mt-1">
                Try switching Subsystem to All Subsystems or turning off Exports & Cross-Subsystem Only.
              </p>
            </div>
          )}
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            className={
              visibleGraph.nodes.length === 0
                ? 'hidden'
                : 'w-full h-[460px] md:h-[520px] block select-none'
            }
            aria-label="Interactive D3 Linux kernel call hierarchy dependency graph"
          />

          {hoveredInfo && (
            <div
              className="pointer-events-none absolute z-20 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs shadow-sm max-w-[270px]"
              style={{
                left: Math.min(hoveredInfo.x + 12, 540),
                top: Math.max(8, hoveredInfo.y - 10),
              }}
            >
              <div className="font-mono font-bold text-[var(--text-primary)] truncate">
                {hoveredInfo.node.label}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {hoveredInfo.node.kind} · {hoveredInfo.node.subsystem}
                {hoveredInfo.node.isExported ? ' · EXPORT_SYMBOL' : ''}
              </div>
              {hoveredInfo.node.filePath && (
                <div className="mt-0.5 font-mono text-[10px] text-sky-700 dark:text-sky-300 truncate tabular-nums">
                  {hoveredInfo.node.filePath}:{hoveredInfo.node.lineStart}
                </div>
              )}
              <div className="mt-1 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                {hoveredInfo.node.inDegree} callers · {hoveredInfo.node.outDegree} callees
                {hoveredInfo.hasChildren
                  ? hoveredInfo.isCollapsed
                    ? ` · Collapsed (+${hoveredInfo.hiddenCount} hidden)`
                    : ' · Double-click to collapse'
                  : ''}
              </div>
            </div>
          )}

          {/* Dynamic Interactive Minimap Navigator */}
          {visibleGraph.nodes.length > 0 && (
            <div className="absolute bottom-3 right-3 z-20">
              {showMinimap ? (
                <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-2.5 py-1 text-[10px] text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--text-secondary)] whitespace-nowrap">
                      Minimap
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        ref={minimapZoomTextRef}
                        className="font-mono tabular-nums text-[10px] text-[var(--text-muted)]"
                      >
                        100%
                      </span>
                      <button
                        type="button"
                        onClick={handleFitToGraph}
                        title="Fit visible graph to viewport"
                        className="cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
                      >
                        <Maximize2 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowMinimap(false)}
                        title="Hide minimap"
                        className="cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
                      >
                        <Minimize2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <svg
                    ref={minimapSvgRef}
                    viewBox={`0 0 ${MINIMAP_WIDTH} ${MINIMAP_HEIGHT}`}
                    onPointerDown={handleMinimapPointerDown}
                    onPointerMove={handleMinimapPointerMove}
                    onPointerUp={handleMinimapPointerUp}
                    onPointerCancel={handleMinimapPointerUp}
                    aria-label="Interactive D3 dependency graph minimap"
                    className="block w-[164px] h-[96px] sm:w-[184px] sm:h-[108px] bg-[var(--bg-surface-subtle)] cursor-grab active:cursor-grabbing touch-none select-none"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowMinimap(true)}
                  title="Show interactive minimap"
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] shadow-sm whitespace-nowrap shrink-0"
                >
                  <MapIcon className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Minimap</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right Inspector Panel */}
        <aside className="xl:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
          {!activeNode ? (
            <p className="text-xs text-[var(--text-muted)]">
              Click any node in the graph to inspect its callers, callees, and GitHub source lines.
            </p>
          ) : (
            <>
              <div className="space-y-2 border-b border-[var(--border-subtle)] pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <span>{activeNode.subsystem}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeNode.kind}</span>
                    {activeNode.isExported && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          EXPORT_SYMBOL
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {layoutMode === 'force' && (
                      <button
                        type="button"
                        onClick={() => handleTogglePinNode(activeNode.id)}
                        className={`cursor-pointer inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          pinnedNodeIds.has(activeNode.id)
                            ? 'border-amber-400 dark:border-amber-700 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                            : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {pinnedNodeIds.has(activeNode.id) ? (
                          <>
                            <PinOff className="h-3 w-3" />
                            <span>Unpin</span>
                          </>
                        ) : (
                          <>
                            <Pin className="h-3 w-3" />
                            <span>Pin Particle</span>
                          </>
                        )}
                      </button>
                    )}

                    {activeHasChildren && (
                      <button
                        type="button"
                        onClick={() => handleToggleCollapseNode(activeNode.id)}
                        className={`cursor-pointer inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          activeIsCollapsed
                            ? 'border-amber-400 dark:border-amber-700 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                            : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {activeIsCollapsed ? (
                          <>
                            <ChevronsUpDown className="h-3 w-3" />
                            <span>Expand Branch (+{activeHiddenCount})</span>
                          </>
                        ) : (
                          <>
                            <ChevronsDownUp className="h-3 w-3" />
                            <span>Collapse Branch</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <h4 className="font-mono text-base font-bold text-[var(--text-primary)] break-all">
                  {activeNode.label}
                </h4>
                {activeNode.signature && (
                  <p className="font-mono text-[11px] text-[var(--text-secondary)] break-all">
                    {activeNode.signature}
                  </p>
                )}
              </div>

              {activeNode.filePath && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      onInspectFile(
                        activeNode.filePath!,
                        activeNode.lineStart,
                        activeNode.lineEnd,
                        activeNode.label
                      )
                    }
                    className="cursor-pointer inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:underline"
                  >
                    <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {activeNode.filePath}:{activeNode.lineStart ?? 1}
                    </span>
                  </button>

                  <a
                    href={buildGitHubBlobUrl(
                      sourceConfig.owner,
                      sourceConfig.repo,
                      sourceConfig.ref,
                      activeNode.filePath,
                      activeNode.lineStart,
                      activeNode.lineEnd
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>GitHub</span>
                  </a>
                </div>
              )}

              {/* Callers (Upstream) */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                  Called / Owned By ({callersOfSelected.length})
                </div>
                {callersOfSelected.length === 0 ? (
                  <div className="text-xs text-[var(--text-muted)]">Top-level root node</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {callersOfSelected.map(({ node, relation, cross }) => (
                      <button
                        key={`in-${node.id}-${relation}`}
                        type="button"
                        onClick={() => {
                          setSelectedNodeId(node.id);
                          if (node.filePath) {
                            onInspectFile(
                              node.filePath,
                              node.lineStart,
                              node.lineEnd,
                              node.label
                            );
                          }
                        }}
                        className={`cursor-pointer rounded border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                          cross
                            ? 'border-amber-400 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                            : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] hover:border-sky-500'
                        }`}
                      >
                        {node.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Callees (Downstream) */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                  Calls / Exports ({calleesOfSelected.length})
                </div>
                {calleesOfSelected.length === 0 ? (
                  <div className="text-xs text-[var(--text-muted)]">Leaf symbol in scanned scope</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {calleesOfSelected.map(({ node, relation, cross }) => (
                      <button
                        key={`out-${node.id}-${relation}`}
                        type="button"
                        onClick={() => {
                          // If target was collapsed inside activeNode, automatically expand it on click
                          if (activeIsCollapsed) {
                            handleToggleCollapseNode(activeNode.id);
                          }
                          setSelectedNodeId(node.id);
                          if (node.filePath) {
                            onInspectFile(
                              node.filePath,
                              node.lineStart,
                              node.lineEnd,
                              node.label
                            );
                          }
                        }}
                        className={`cursor-pointer rounded border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                          node.isExported
                            ? 'border-emerald-400 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                            : cross
                            ? 'border-amber-400 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                            : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] hover:border-sky-500'
                        }`}
                      >
                        {node.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </div>

      {/* Inline Code Viewer for the Clicked Call-Graph Node */}
      <KernelCodeViewer
        filePath={viewerState.filePath}
        content={viewerState.content}
        loading={viewerState.loading}
        error={viewerState.error}
        highlightStart={viewerState.highlightStart}
        highlightEnd={viewerState.highlightEnd}
        sourceConfig={sourceConfig}
        titleHint={viewerState.titleHint}
      />
    </div>
  );
};
