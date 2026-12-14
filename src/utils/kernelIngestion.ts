import {
  CSymbolHit,
  KconfigEntry,
  KernelIndex,
  KernelScanStats,
  MakefileRule,
} from '../types/kernelTracer';
import {
  parseCSymbols,
  parseKconfigFile,
  parseMakefileContent,
} from './kernelParsers';

export interface GitHubRepoSummary {
  owner: string;
  repo: string;
  defaultBranch: string;
  description: string;
  stars: number;
  tags: string[];
  rateLimitRemaining?: number;
}

export interface GitHubCodeSearchResult {
  filePath: string;
  repository: string;
  htmlUrl: string;
  fragments: string[];
}

export interface ScanProgressUpdate {
  phase: string;
  filesScanned: number;
  totalQueued: number;
  kconfigsFound: number;
  makefileRulesFound: number;
  cSymbolsFound: number;
}

export type LocalFileLoaderMap = Map<string, () => Promise<string>>;

export interface LocalKernelScanOutput {
  rootName: string;
  index: KernelIndex;
  fileLoaders: LocalFileLoaderMap;
  detectedDotConfig?: string;
}

const SKIP_DIRS = new Set([
  '.git',
  '.github',
  '.vscode',
  'Documentation',
  'LICENSES',
  'samples',
  'scripts',
  'tools',
  'certs',
  'usr',
]);

const DEFAULT_SUBSYSTEMS_ON_SCAN = [
  'init',
  'ipc',
  'kernel/sched',
  'mm',
  'fs',
  'net/core',
];

export const KERNEL_SUBSYSTEM_OPTIONS = [
  { id: 'init', label: 'init/ (Boot & start_kernel)' },
  { id: 'ipc', label: 'ipc/ (SysV & POSIX IPC)' },
  { id: 'kernel/sched', label: 'kernel/sched/ (CFS & EEVDF)' },
  { id: 'kernel', label: 'kernel/ (Core syscalls & IRQ)' },
  { id: 'mm', label: 'mm/ (Virtual memory & SLUB)' },
  { id: 'fs', label: 'fs/ (VFS, read/write & filesystems)' },
  { id: 'net/core', label: 'net/core/ (sk_buff, NAPI & sockets)' },
  { id: 'drivers/char', label: 'drivers/char/ (Character & tty)' },
  { id: 'arch/x86/kernel', label: 'arch/x86/kernel/ (x86 entry & traps)' },
  { id: 'security', label: 'security/ (LSM & capabilities)' },
];

export const UPSTREAM_DEFCONFIG_PRESETS = [
  { label: 'x86_64_defconfig', path: 'arch/x86/configs/x86_64_defconfig' },
  { label: 'arm64 defconfig', path: 'arch/arm64/configs/defconfig' },
  { label: 'riscv defconfig', path: 'arch/riscv/configs/defconfig' },
];

function buildGitHubHeaders(token?: string, accept?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: accept ?? 'application/vnd.github+json',
  };
  const trimmed = token?.trim();
  if (trimmed) {
    headers.Authorization = `Bearer ${trimmed}`;
  }
  return headers;
}

export async function fetchGitHubRepoSummary(
  owner: string,
  repo: string,
  token?: string
): Promise<GitHubRepoSummary> {
  const cleanOwner = encodeURIComponent(owner.trim());
  const cleanRepo = encodeURIComponent(repo.trim());
  const res = await fetch(`https://api.github.com/repos/${cleanOwner}/${cleanRepo}`, {
    headers: buildGitHubHeaders(token),
  });

  const remainingHeader = res.headers.get('x-ratelimit-remaining');
  const rateLimitRemaining =
    remainingHeader !== null ? Number.parseInt(remainingHeader, 10) : undefined;

  if (!res.ok) {
    if (res.status === 403 || res.status === 429) {
      throw new Error(
        'GitHub API rate limit reached. Add an optional session-only Personal Access Token or open a local kernel folder.'
      );
    }
    if (res.status === 404) {
      throw new Error(`Repository "${owner}/${repo}" was not found on GitHub.`);
    }
    throw new Error(`GitHub returned HTTP ${res.status} while checking ${owner}/${repo}.`);
  }

  const data = (await res.json()) as {
    default_branch?: string;
    description?: string;
    stargazers_count?: number;
  };

  let tags: string[] = [];
  try {
    const tagRes = await fetch(
      `https://api.github.com/repos/${cleanOwner}/${cleanRepo}/tags?per_page=10`,
      { headers: buildGitHubHeaders(token) }
    );
    if (tagRes.ok) {
      const tagData = (await tagRes.json()) as Array<{ name: string }>;
      tags = tagData.map((t) => t.name).filter(Boolean);
    }
  } catch {
    // Tags are optional helper metadata
  }

  return {
    owner,
    repo,
    defaultBranch: data.default_branch || 'master',
    description: data.description || 'Linux kernel source tree',
    stars: data.stargazers_count ?? 0,
    tags,
    rateLimitRemaining: Number.isFinite(rateLimitRemaining) ? rateLimitRemaining : undefined,
  };
}

export async function fetchGitHubRawOrApiFile(
  owner: string,
  repo: string,
  ref: string,
  filePath: string,
  token?: string
): Promise<string> {
  const cleanPath = filePath.replace(/^\/+/, '');
  const cleanOwner = encodeURIComponent(owner.trim());
  const cleanRepo = encodeURIComponent(repo.trim());
  const cleanRef = encodeURIComponent(ref.trim() || 'master');

  if (token?.trim()) {
    const encodedPath = cleanPath
      .split('/')
      .map((s) => encodeURIComponent(s))
      .join('/');
    const apiRes = await fetch(
      `https://api.github.com/repos/${cleanOwner}/${cleanRepo}/contents/${encodedPath}?ref=${cleanRef}`,
      { headers: buildGitHubHeaders(token, 'application/vnd.github.raw+json') }
    );
    if (!apiRes.ok) {
      throw new Error(`Unable to fetch ${cleanPath} from GitHub (HTTP ${apiRes.status}).`);
    }
    return await apiRes.text();
  }

  const rawUrl = `https://raw.githubusercontent.com/${cleanOwner}/${cleanRepo}/${cleanRef}/${cleanPath}`;
  const rawRes = await fetch(rawUrl);
  if (!rawRes.ok) {
    throw new Error(`Unable to fetch raw file ${cleanPath} (HTTP ${rawRes.status}).`);
  }
  return await rawRes.text();
}

interface GitTreeItem {
  path: string;
  mode: string;
  type: 'blob' | 'tree';
  sha: string;
  size?: number;
}

async function resolveSubtreeSha(
  owner: string,
  repo: string,
  ref: string,
  dirPath: string,
  token?: string
): Promise<string | null> {
  const segments = dirPath.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  let currentSha = encodeURIComponent(ref.trim() || 'master');

  for (const seg of segments) {
    const res = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
        repo
      )}/git/trees/${currentSha}`,
      { headers: buildGitHubHeaders(token) }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { tree?: GitTreeItem[] };
    const found = data.tree?.find((entry) => entry.type === 'tree' && entry.path === seg);
    if (!found) return null;
    currentSha = found.sha;
  }

  return currentSha;
}

function isKconfigFile(path: string): boolean {
  const base = path.split('/').pop() ?? '';
  return base === 'Kconfig' || base.startsWith('Kconfig.');
}

function isMakefile(path: string): boolean {
  const base = path.split('/').pop() ?? '';
  return base === 'Makefile' || base === 'Kbuild';
}

function isCSourceFile(path: string): boolean {
  return path.endsWith('.c') || path.endsWith('.h');
}

async function mapWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      await worker(items[idx]);
    }
  });
  await Promise.all(workers);
}

export async function scanGitHubSubsystems(
  owner: string,
  repo: string,
  ref: string,
  subsystems: string[],
  token?: string,
  onProgress?: (progress: ScanProgressUpdate) => void
): Promise<KernelIndex> {
  const chosenSubsystems =
    subsystems.length > 0 ? subsystems : DEFAULT_SUBSYSTEMS_ON_SCAN;

  const allPathsSet = new Set<string>();
  const kconfigs: KconfigEntry[] = [];
  const makefileRules: MakefileRule[] = [];
  const cSymbols: CSymbolHit[] = [];
  const fileContents: Record<string, string> = {};

  const kconfigQueue: string[] = [];
  const makefileQueue: string[] = [];
  const cFileCandidates: string[] = [];

  onProgress?.({
    phase: `Listing GitHub directory trees (${chosenSubsystems.join(', ')})...`,
    filesScanned: 0,
    totalQueued: 0,
    kconfigsFound: 0,
    makefileRulesFound: 0,
    cSymbolsFound: 0,
  });

  for (const sub of chosenSubsystems) {
    const subtreeSha = await resolveSubtreeSha(owner, repo, ref, sub, token);
    if (!subtreeSha) continue;

    const treeRes = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
        repo
      )}/git/trees/${subtreeSha}?recursive=1`,
      { headers: buildGitHubHeaders(token) }
    );
    if (!treeRes.ok) {
      if (treeRes.status === 403 || treeRes.status === 429) {
        throw new Error(
          'GitHub API rate limit reached while reading tree metadata. Add a session PAT or open a local folder.'
        );
      }
      continue;
    }

    const treeData = (await treeRes.json()) as { tree?: GitTreeItem[] };
    for (const item of treeData.tree ?? []) {
      if (item.type !== 'blob') continue;
      const fullPath = `${sub.replace(/\/+$/, '')}/${item.path}`;
      allPathsSet.add(fullPath);

      if (isKconfigFile(fullPath)) {
        kconfigQueue.push(fullPath);
      } else if (isMakefile(fullPath)) {
        makefileQueue.push(fullPath);
      } else if (isCSourceFile(fullPath) && (item.size ?? 0) < 280_000) {
        cFileCandidates.push(fullPath);
      }
    }
  }

  // Prioritize Kconfig + Makefiles + top C files (up to a fast browser-friendly slice of 42 C files)
  const prioritizedCFiles = cFileCandidates
    .sort((a, b) => {
      const aScore =
        (a.endsWith('/core.c') || a.endsWith('/main.c') || a.endsWith('read_write.c') ? 0 : 1) +
        (a.endsWith('.c') ? 0 : 2);
      const bScore =
        (b.endsWith('/core.c') || b.endsWith('/main.c') || b.endsWith('read_write.c') ? 0 : 1) +
        (b.endsWith('.c') ? 0 : 2);
      return aScore - bScore;
    })
    .slice(0, 42);

  const fetchQueue = [
    ...kconfigQueue.slice(0, 35),
    ...makefileQueue.slice(0, 35),
    ...prioritizedCFiles,
  ];

  let filesScanned = 0;
  const totalQueued = fetchQueue.length;

  await mapWithConcurrency(fetchQueue, 6, async (path) => {
    try {
      const content = await fetchGitHubRawOrApiFile(owner, repo, ref, path, token);
      fileContents[path] = content;

      if (isKconfigFile(path)) {
        kconfigs.push(...parseKconfigFile(content, path));
      } else if (isMakefile(path)) {
        makefileRules.push(...parseMakefileContent(content, path));
      } else if (isCSourceFile(path)) {
        cSymbols.push(...parseCSymbols(content, path));
      }
    } catch {
      // Skip individual transient fetch error so remaining tree completes cleanly
    } finally {
      filesScanned += 1;
      onProgress?.({
        phase: `Parsing ${path}`,
        filesScanned,
        totalQueued,
        kconfigsFound: kconfigs.length,
        makefileRulesFound: makefileRules.length,
        cSymbolsFound: cSymbols.length,
      });
    }
  });

  const indexedPaths = Array.from(allPathsSet).sort();
  const stats: KernelScanStats = {
    filesScanned,
    kconfigCount: kconfigs.length,
    makefileRuleCount: makefileRules.length,
    cSymbolCount: cSymbols.length,
    indexedPathsCount: indexedPaths.length,
  };

  return {
    kconfigs,
    makefileRules,
    cSymbols,
    indexedPaths,
    fileContents,
    stats,
  };
}

export async function searchGitHubCodeApi(
  owner: string,
  repo: string,
  query: string,
  token: string
): Promise<GitHubCodeSearchResult[]> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new Error(
      'GitHub Code Search API requires a Personal Access Token (session-only). Add a token in the Source Bar or search your locally scanned tree.'
    );
  }

  const q = encodeURIComponent(`${query.trim()} repo:${owner}/${repo}`);
  const res = await fetch(`https://api.github.com/search/code?q=${q}&per_page=20`, {
    headers: buildGitHubHeaders(cleanToken, 'application/vnd.github.text-match+json'),
  });

  if (!res.ok) {
    if (res.status === 403 || res.status === 429) {
      throw new Error('GitHub Code Search rate limit exceeded. Wait a few seconds and retry.');
    }
    throw new Error(`GitHub Code Search returned HTTP ${res.status}.`);
  }

  const data = (await res.json()) as {
    items?: Array<{
      path: string;
      html_url: string;
      repository?: { full_name?: string };
      text_matches?: Array<{ fragment?: string }>;
    }>;
  };

  return (data.items ?? []).map((item) => ({
    filePath: item.path,
    repository: item.repository?.full_name ?? `${owner}/${repo}`,
    htmlUrl: item.html_url,
    fragments: (item.text_matches ?? [])
      .map((m) => m.fragment?.trim() || '')
      .filter(Boolean),
  }));
}

export function supportsLocalDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

interface CollectedLocalFile {
  relPath: string;
  size: number;
  readText: () => Promise<string>;
}

function shouldSkipPath(relPath: string): boolean {
  const parts = relPath.split('/');
  if (parts.some((p) => SKIP_DIRS.has(p))) return true;
  if (/\.(o|ko|cmd|mod|a|so|bin|dtb|png|jpg|svg|pdf|gz|xz)$/i.test(relPath)) return true;
  return false;
}

function normalizeKernelRelPath(rawRelPath: string, stripFirstSegment: boolean): string {
  const clean = rawRelPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!stripFirstSegment) return clean;
  const idx = clean.indexOf('/');
  return idx >= 0 ? clean.slice(idx + 1) : clean;
}

async function processCollectedLocalFiles(
  rootName: string,
  collected: CollectedLocalFile[],
  onProgress?: (progress: ScanProgressUpdate) => void
): Promise<LocalKernelScanOutput> {
  const fileLoaders: LocalFileLoaderMap = new Map();
  const indexedPaths: string[] = [];

  const kconfigs: KconfigEntry[] = [];
  const makefileRules: MakefileRule[] = [];
  const cSymbols: CSymbolHit[] = [];
  const fileContents: Record<string, string> = {};
  let detectedDotConfig: string | undefined;

  const parseQueue: CollectedLocalFile[] = [];

  for (const item of collected) {
    if (shouldSkipPath(item.relPath)) continue;
    fileLoaders.set(item.relPath, item.readText);
    indexedPaths.push(item.relPath);

    if (
      item.relPath === '.config' ||
      isKconfigFile(item.relPath) ||
      isMakefile(item.relPath) ||
      (isCSourceFile(item.relPath) && item.size < 320_000)
    ) {
      parseQueue.push(item);
    }
  }

  // Prioritize .config, Kconfig, Makefile first, then C source files (bounded cleanly so even a full 80k Linux checkout parses fast)
  parseQueue.sort((a, b) => {
    const rank = (p: string) =>
      p === '.config' ? 0 : isKconfigFile(p) ? 1 : isMakefile(p) ? 2 : 3;
    return rank(a.relPath) - rank(b.relPath);
  });

  const maxToParse = Math.min(parseQueue.length, 450);
  let filesScanned = 0;

  for (let i = 0; i < maxToParse; i += 1) {
    const entry = parseQueue[i];
    try {
      const content = await entry.readText();
      if (entry.relPath === '.config') {
        detectedDotConfig = content;
      } else if (isKconfigFile(entry.relPath)) {
        fileContents[entry.relPath] = content;
        kconfigs.push(...parseKconfigFile(content, entry.relPath));
      } else if (isMakefile(entry.relPath)) {
        fileContents[entry.relPath] = content;
        makefileRules.push(...parseMakefileContent(content, entry.relPath));
      } else if (isCSourceFile(entry.relPath)) {
        if (Object.keys(fileContents).length < 180) {
          fileContents[entry.relPath] = content;
        }
        cSymbols.push(...parseCSymbols(content, entry.relPath));
      }
    } catch {
      // Ignore individual unreadable file cleanly
    }

    filesScanned += 1;
    if (filesScanned % 15 === 0 || filesScanned === maxToParse) {
      onProgress?.({
        phase: `Indexing ${entry.relPath}`,
        filesScanned,
        totalQueued: maxToParse,
        kconfigsFound: kconfigs.length,
        makefileRulesFound: makefileRules.length,
        cSymbolsFound: cSymbols.length,
      });
      await new Promise((r) => window.setTimeout(r, 0));
    }
  }

  indexedPaths.sort();
  return {
    rootName,
    fileLoaders,
    detectedDotConfig,
    index: {
      kconfigs,
      makefileRules,
      cSymbols,
      indexedPaths,
      fileContents,
      stats: {
        filesScanned,
        kconfigCount: kconfigs.length,
        makefileRuleCount: makefileRules.length,
        cSymbolCount: cSymbols.length,
        indexedPathsCount: indexedPaths.length,
      },
    },
  };
}

interface DirectoryHandleLike {
  name: string;
  kind: 'directory' | 'file';
  values?: () => AsyncIterable<DirectoryHandleLike>;
  getFile?: () => Promise<File>;
}

export async function pickAndScanLocalKernelDirectory(
  onProgress?: (progress: ScanProgressUpdate) => void
): Promise<LocalKernelScanOutput> {
  const picker = (
    window as unknown as {
      showDirectoryPicker?: (opts?: { mode?: 'read' }) => Promise<DirectoryHandleLike>;
    }
  ).showDirectoryPicker;
  if (!picker) {
    throw new Error('Directory picker is not supported in this browser.');
  }

  const rootHandle = await picker({ mode: 'read' });
  const collected: CollectedLocalFile[] = [];

  onProgress?.({
    phase: `Scanning ${rootHandle.name}/ directory tree...`,
    filesScanned: 0,
    totalQueued: 0,
    kconfigsFound: 0,
    makefileRulesFound: 0,
    cSymbolsFound: 0,
  });

  async function walk(handle: DirectoryHandleLike, prefix: string, depth: number): Promise<void> {
    if (!handle.values || depth > 7 || collected.length >= 12000) return;
    for await (const child of handle.values()) {
      const relPath = prefix ? `${prefix}/${child.name}` : child.name;
      if (child.kind === 'directory') {
        if (SKIP_DIRS.has(child.name)) continue;
        await walk(child, relPath, depth + 1);
      } else if (child.kind === 'file' && child.getFile) {
        if (shouldSkipPath(relPath)) continue;
        const fileHandle = child;
        collected.push({
          relPath,
          size: 0,
          readText: async () => {
            const f = await fileHandle.getFile!();
            return await f.text();
          },
        });
      }
    }
  }

  await walk(rootHandle, '', 0);
  return processCollectedLocalFiles(rootHandle.name, collected, onProgress);
}

export async function scanUploadedKernelFileList(
  fileList: FileList,
  onProgress?: (progress: ScanProgressUpdate) => void
): Promise<LocalKernelScanOutput> {
  const files = Array.from(fileList);
  const firstRel = (files[0] as File & { webkitRelativePath?: string })?.webkitRelativePath || '';
  const rootName = firstRel.split('/')[0] || 'local-linux';
  const hasSharedRoot = Boolean(firstRel.includes('/'));

  const collected: CollectedLocalFile[] = files.map((file) => {
    const rawRel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const relPath = normalizeKernelRelPath(rawRel, hasSharedRoot);
    return {
      relPath,
      size: file.size,
      readText: () => file.text(),
    };
  });

  return processCollectedLocalFiles(rootName, collected, onProgress);
}
