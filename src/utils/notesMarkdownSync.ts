import { CourseId } from '../types/ece433';
import { StudyNote } from '../types/notes';

const VALID_COURSES = new Set<CourseId>([
  'tec101',
  'tec103',
  'ece341',
  'ece382',
  'coe362',
  'coe363',
  'ece423',
  'ece433',
  'ece471',
  'ece481',
]);

function normalizeCourse(raw: string | undefined, fallback: CourseId): CourseId {
  if (!raw) return fallback;
  const clean = raw.trim().toLowerCase() as CourseId;
  return VALID_COURSES.has(clean) ? clean : fallback;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function noteFilename(note: StudyNote): string {
  const base = slugify(note.title) || slugify(note.id) || 'study-note';
  return `${note.course}-${base}.md`;
}

export function normalizeNoteTag(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9+_.-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export function normalizeNoteTags(rawTags: string[] | undefined): string[] {
  if (!rawTags || rawTags.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of rawTags) {
    const clean = normalizeNoteTag(tag);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }
  return result;
}

export function serializeNoteToMarkdown(note: StudyNote): string {
  const tags = normalizeNoteTags(note.tags);
  const lines = [
    '---',
    `id: ${note.id}`,
    `course: ${note.course}`,
    `topicId: ${note.topicId}`,
    `title: ${note.title.replace(/\r?\n/g, ' ')}`,
    ...(tags.length > 0 ? [`tags: [${tags.join(', ')}]`] : []),
    `isHighlighted: ${note.isHighlighted ? 'true' : 'false'}`,
    `createdAt: ${note.createdAt}`,
    `updatedAt: ${note.updatedAt}`,
    '---',
    note.content,
  ];
  return `${lines.join('\n')}\n`;
}

export interface PreparedMarkdownFile {
  note: StudyNote;
  filename: string;
  markdown: string;
}

export function buildUniqueNoteFilenames(
  notesToExport: StudyNote[]
): PreparedMarkdownFile[] {
  const usedNames = new Set<string>();
  return notesToExport.map((note, idx) => {
    let fname = noteFilename(note);
    if (usedNames.has(fname)) {
      const suffix = slugify(note.id).slice(-4) || String(idx + 1);
      fname = `${fname.replace(/\.md$/, '')}-${suffix}.md`;
    }
    usedNames.add(fname);
    return {
      note,
      filename: fname,
      markdown: serializeNoteToMarkdown(note),
    };
  });
}

export function buildSingleMarkdownBundle(
  notesToExport: StudyNote[],
  options?: {
    bundleTitle?: string;
    resolveTopicTitle?: (topicId: string) => string;
  }
): string {
  const sorted = [...notesToExport].sort((a, b) => {
    if (a.course !== b.course) return a.course.localeCompare(b.course);
    if (Boolean(a.isHighlighted) !== Boolean(b.isHighlighted)) {
      return a.isHighlighted ? -1 : 1;
    }
    return b.updatedAt - a.updatedAt;
  });

  const uniqueCourses = Array.from(
    new Set(sorted.map((n) => n.course.toUpperCase()))
  );
  const exportedIso = new Date().toISOString();
  const title = options?.bundleTitle?.trim() || 'Masomo Study Notes Export';

  const headerLines = [
    '---',
    `title: ${title}`,
    `exportedAt: ${exportedIso}`,
    `noteCount: ${sorted.length}`,
    `courses: [${uniqueCourses.join(', ')}]`,
    '---',
    '',
    `# ${title}`,
    '',
    `Exported **${sorted.length}** study note${sorted.length === 1 ? '' : 's'} across **${uniqueCourses.length}** course${uniqueCourses.length === 1 ? '' : 's'} on ${new Date().toLocaleDateString()}.`,
    '',
    '## Contents',
    '',
    ...sorted.map((note, index) => {
      const tags = normalizeNoteTags(note.tags);
      const tagText = tags.length > 0 ? ` · ${tags.map((t) => `#${t}`).join(' ')}` : '';
      return `${index + 1}. **${note.course.toUpperCase()}** — ${note.title}${tagText}`;
    }),
  ];

  const sections = sorted.map((note) => {
    const tags = normalizeNoteTags(note.tags);
    const topicLabel =
      note.topicId === 'general'
        ? 'General Course Note'
        : options?.resolveTopicTitle?.(note.topicId) ?? note.topicId;
    const updatedLabel = new Date(note.updatedAt).toLocaleString();
    const metaParts = [
      `**Course:** ${note.course.toUpperCase()}`,
      `**Topic:** ${topicLabel}`,
      `**Updated:** ${updatedLabel}`,
      ...(note.isHighlighted ? ['**Highlighted:** Yes'] : []),
      ...(tags.length > 0 ? [`**Tags:** ${tags.map((t) => `#${t}`).join(' ')}`] : []),
    ];

    return [
      `## ${note.course.toUpperCase()} · ${note.title}`,
      '',
      metaParts.join(' · '),
      '',
      note.content.trim() || '_No note body written yet._',
    ].join('\n');
  });

  return `${headerLines.join('\n')}\n\n---\n\n${sections.join('\n\n---\n\n')}\n`;
}

export function triggerMarkdownDownload(filename: string, body: string): void {
  const blob = new Blob([body], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadNotesIndividually(
  notesToExport: StudyNote[],
  onProgress?: (completed: number, total: number) => void
): Promise<PreparedMarkdownFile[]> {
  const prepared = buildUniqueNoteFilenames(notesToExport);
  for (let i = 0; i < prepared.length; i += 1) {
    const item = prepared[i];
    triggerMarkdownDownload(item.filename, item.markdown);
    onProgress?.(i + 1, prepared.length);
    if (i < prepared.length - 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 140));
    }
  }
  return prepared;
}

function parseFrontmatterTags(rawValue: string | undefined, extraListItems: string[]): string[] {
  const combined: string[] = [...extraListItems];
  if (rawValue) {
    const unwrapped = rawValue.trim().replace(/^\[|\]$/g, '');
    if (unwrapped) {
      for (const piece of unwrapped.split(',')) {
        const cleaned = piece.trim().replace(/^['"]|['"]$/g, '');
        if (cleaned) combined.push(cleaned);
      }
    }
  }
  return normalizeNoteTags(combined);
}

export function parseMarkdownWithFrontmatter(
  rawText: string,
  filename = 'imported-note.md',
  fallbackCourse: CourseId = 'coe362'
): StudyNote {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const fmMatch = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);

  const meta: Record<string, string> = {};
  const yamlTagListItems: string[] = [];
  let body = normalized;

  if (fmMatch) {
    const fmLines = fmMatch[1].split('\n');
    let readingTagsList = false;
    for (const line of fmLines) {
      if (readingTagsList && /^\s*-\s+(.+)$/.test(line)) {
        const item = line.replace(/^\s*-\s+/, '').trim().replace(/^['"]|['"]$/g, '');
        if (item) yamlTagListItems.push(item);
        continue;
      }
      readingTagsList = false;
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const key = line.slice(0, colonIdx).trim();
        const val = line.slice(colonIdx + 1).trim().replace(/^['"]|['"]$/g, '');
        meta[key] = val;
        if (key === 'tags' && !val) {
          readingTagsList = true;
        }
      }
    }
    body = fmMatch[2];
  }

  const courseFromFilename = filename.match(
    /^(tec101|tec103|ece341|ece382|coe362|coe363|ece423|ece433|ece471|ece481)-/i
  )?.[1];

  const course = normalizeCourse(meta.course ?? courseFromFilename, fallbackCourse);
  const h1Match = body.match(/^#\s+(.+)$/m);
  const fallbackTitle = filename.replace(/\.(md|markdown|txt)$/i, '').replace(/[-_]+/g, ' ');
  const title = (meta.title || h1Match?.[1] || fallbackTitle).trim();
  const id =
    meta.id ||
    `repo-${course}-${slugify(filename.replace(/\.(md|markdown)$/i, '')) || Date.now()}`;
  const topicId = meta.topicId || 'general';
  const tags = parseFrontmatterTags(meta.tags, yamlTagListItems);
  const isHighlighted =
    meta.isHighlighted === 'true' || body.includes('==');
  const now = Date.now();
  const createdAt = Number(meta.createdAt) || now;
  const updatedAt = Number(meta.updatedAt) || now;

  return {
    id,
    course,
    topicId,
    title,
    content: body.trim(),
    tags,
    isHighlighted,
    sourcePath: filename,
    createdAt,
    updatedAt,
  };
}

export interface RepoManifestEntry {
  filename: string;
}

export async function fetchBundledRepoNotes(): Promise<StudyNote[]> {
  const baseUrl = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
  const res = await fetch(`${baseUrl}notes/manifest.json`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Could not load ${baseUrl}notes/manifest.json (${res.status})`);
  }
  const entries = (await res.json()) as RepoManifestEntry[];
  const loaded: StudyNote[] = [];

  for (const entry of entries) {
    if (!entry?.filename) continue;
    const fileRes = await fetch(`${baseUrl}notes/${encodeURIComponent(entry.filename)}`, {
      cache: 'no-store',
    });
    if (!fileRes.ok) continue;
    const text = await fileRes.text();
    loaded.push(parseMarkdownWithFrontmatter(text, `notes/${entry.filename}`, 'coe362'));
  }
  return loaded;
}

export interface GitHubRepoTarget {
  owner: string;
  repo: string;
  path: string;
  ref?: string;
}

export interface GitHubRepoStatus {
  owner: string;
  repo: string;
  fullName: string;
  isPrivate: boolean;
  defaultBranch: string;
  viewerLogin?: string;
  htmlUrl: string;
}

export interface GitHubPushResult {
  owner: string;
  repo: string;
  branch: string;
  folderPath: string;
  created: number;
  updated: number;
  unchanged: number;
  folderUrl: string;
}

const VALID_GITHUB_SEGMENT = /^[A-Za-z0-9_.-]+$/;

function sanitizeRepoPath(rawPath: string): string {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!normalized) return '';
  const segments = normalized.split('/').filter(Boolean);
  for (const seg of segments) {
    if (seg === '.' || seg === '..' || /[\r\n?#]/.test(seg)) {
      throw new Error('Invalid folder path segment in GitHub target.');
    }
  }
  return segments.join('/');
}

function encodeRepoPath(path: string): string {
  if (!path) return '';
  return path
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

export function parseGitHubTarget(
  rawInput: string,
  explicitBranch?: string
): GitHubRepoTarget {
  const trimmed = rawInput.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('Enter a GitHub repository (e.g. username/ee-notes/notes).');
  }

  let owner = '';
  let repo = '';
  let path = '';
  let ref = explicitBranch?.trim() || undefined;

  const urlMatch = trimmed.match(
    /^https?:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?(?:\/tree\/([^/]+)(?:\/(.*))?)?$/i
  );

  if (urlMatch) {
    owner = urlMatch[1];
    repo = urlMatch[2].replace(/\.git$/i, '');
    if (!ref && urlMatch[3]) {
      ref = decodeURIComponent(urlMatch[3]);
    }
    path = urlMatch[4] ? decodeURIComponent(urlMatch[4]) : '';
  } else {
    const parts = trimmed.split('/').filter(Boolean);
    if (parts.length < 2) {
      throw new Error(
        'Enter owner/repo or owner/repo/folder (e.g. myuser/ee-notes/notes).'
      );
    }
    owner = parts[0];
    repo = parts[1].replace(/\.git$/i, '');
    path = parts.slice(2).join('/');
  }

  if (!VALID_GITHUB_SEGMENT.test(owner) || !VALID_GITHUB_SEGMENT.test(repo)) {
    throw new Error('Invalid GitHub owner or repository name.');
  }

  if (ref && (ref.includes('..') || /[\s?#\\]/.test(ref))) {
    throw new Error('Invalid GitHub branch name.');
  }

  return {
    owner,
    repo,
    path: sanitizeRepoPath(path),
    ref,
  };
}

function buildGitHubHeaders(token?: string, hasBody = false): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const cleanToken = token?.trim();
  if (cleanToken) {
    headers.Authorization = `Bearer ${cleanToken}`;
  }
  if (hasBody) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function encodeUtf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function decodeBase64ToUtf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

async function computeGitBlobSha(text: string): Promise<string | null> {
  try {
    if (!globalThis.crypto?.subtle) return null;
    const encoder = new TextEncoder();
    const contentBytes = encoder.encode(text);
    const headerBytes = encoder.encode(`blob ${contentBytes.length}\0`);
    const combined = new Uint8Array(headerBytes.length + contentBytes.length);
    combined.set(headerBytes, 0);
    combined.set(contentBytes, headerBytes.length);
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-1', combined);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

function formatGitHubApiError(status: number, fallbackMessage?: string): string {
  if (status === 401) {
    return 'GitHub rejected the Personal Access Token (401). Check that your token is valid and not expired.';
  }
  if (status === 403) {
    return 'GitHub denied access (403). Ensure your token has Contents read/write permission (or repo scope) and check rate limits.';
  }
  if (status === 404) {
    return 'Repository or folder not found (404). For private repos, provide a valid Personal Access Token.';
  }
  if (status === 409) {
    return 'GitHub conflict detected (409). Another commit modified the file—please retry.';
  }
  if (status === 422) {
    return fallbackMessage || 'GitHub could not process the request (422). Verify the branch name exists.';
  }
  return fallbackMessage || `GitHub API returned status ${status}.`;
}

async function extractErrorMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string };
    return formatGitHubApiError(res.status, data?.message);
  } catch {
    return formatGitHubApiError(res.status);
  }
}

interface GitHubContentItem {
  name: string;
  path: string;
  sha: string;
  type: 'file' | 'dir';
  content?: string;
  encoding?: string;
  download_url: string | null;
}

export async function verifyGitHubRepoAccess(
  repoSpec: string,
  token?: string
): Promise<GitHubRepoStatus> {
  const { owner, repo } = parseGitHubTarget(repoSpec);
  const headers = buildGitHubHeaders(token);

  const repoRes = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    { headers, cache: 'no-store' }
  );
  if (!repoRes.ok) {
    throw new Error(await extractErrorMessage(repoRes));
  }
  const repoData = (await repoRes.json()) as {
    full_name: string;
    private: boolean;
    default_branch: string;
    html_url: string;
  };

  let viewerLogin: string | undefined;
  if (token?.trim()) {
    try {
      const userRes = await fetch('https://api.github.com/user', {
        headers,
        cache: 'no-store',
      });
      if (userRes.ok) {
        const userData = (await userRes.json()) as { login?: string };
        viewerLogin = userData.login;
      }
    } catch {
      // Optional identity lookup failure does not block repo verification
    }
  }

  return {
    owner,
    repo,
    fullName: repoData.full_name,
    isPrivate: Boolean(repoData.private),
    defaultBranch: repoData.default_branch || 'main',
    viewerLogin,
    htmlUrl: `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
  };
}

export async function fetchGitHubRepoNotes(
  repoSpec: string,
  defaultCourse: CourseId,
  options?: { branch?: string; token?: string }
): Promise<StudyNote[]> {
  const { owner, repo, path, ref } = parseGitHubTarget(repoSpec, options?.branch);
  const token = options?.token?.trim();
  const headers = buildGitHubHeaders(token);
  const query = ref ? `?ref=${encodeURIComponent(ref)}` : '';
  const encodedPath = encodeRepoPath(path);
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    repo
  )}/contents/${encodedPath}${query}`;

  const res = await fetch(apiUrl, { headers, cache: 'no-store' });
  if (!res.ok) {
    throw new Error(await extractErrorMessage(res));
  }
  const data = (await res.json()) as GitHubContentItem | GitHubContentItem[];
  const items = Array.isArray(data) ? data : [data];
  const mdFiles = items.filter(
    (item) => item.type === 'file' && /\.(md|markdown)$/i.test(item.name)
  );

  if (mdFiles.length === 0) {
    throw new Error('No .md files were found in that GitHub repository folder.');
  }

  const notes: StudyNote[] = [];
  for (const item of mdFiles) {
    let rawText: string | null = null;
    if (item.content && item.encoding === 'base64') {
      rawText = decodeBase64ToUtf8(item.content);
    } else {
      const fileUrl = `https://api.github.com/repos/${encodeURIComponent(
        owner
      )}/${encodeURIComponent(repo)}/contents/${encodeRepoPath(item.path)}${query}`;
      const fileRes = await fetch(fileUrl, { headers, cache: 'no-store' });
      if (fileRes.ok) {
        const filePayload = (await fileRes.json()) as GitHubContentItem;
        if (filePayload.content && filePayload.encoding === 'base64') {
          rawText = decodeBase64ToUtf8(filePayload.content);
        }
      } else if (item.download_url && !token) {
        const rawRes = await fetch(item.download_url, { cache: 'no-store' });
        if (rawRes.ok) {
          rawText = await rawRes.text();
        }
      }
    }

    if (rawText !== null) {
      notes.push(
        parseMarkdownWithFrontmatter(
          rawText,
          `${owner}/${repo}/${item.path}`,
          defaultCourse
        )
      );
    }
  }

  if (notes.length === 0) {
    throw new Error('Could not decode Markdown file contents from GitHub.');
  }
  return notes;
}

export async function pushNotesToGitHubRepo(params: {
  repoSpec: string;
  branch?: string;
  token: string;
  notesToPush: StudyNote[];
  commitMessage?: string;
}): Promise<GitHubPushResult> {
  const token = params.token.trim();
  if (!token) {
    throw new Error('A GitHub Personal Access Token is required to push notes.');
  }
  if (params.notesToPush.length === 0) {
    throw new Error('There are no notes selected to export.');
  }

  const { owner, repo, path, ref } = parseGitHubTarget(params.repoSpec, params.branch);
  const headers = buildGitHubHeaders(token, true);

  // Verify repository and resolve branch if omitted
  const repoInfo = await verifyGitHubRepoAccess(params.repoSpec, token);
  const targetBranch = ref || repoInfo.defaultBranch || 'main';

  // Inspect target folder for existing file SHAs (404 means folder does not exist yet)
  const existingShaMap = new Map<string, string>();
  const encodedFolder = encodeRepoPath(path);
  const listUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    repo
  )}/contents/${encodedFolder}?ref=${encodeURIComponent(targetBranch)}`;

  const listRes = await fetch(listUrl, {
    headers: buildGitHubHeaders(token),
    cache: 'no-store',
  });
  if (listRes.ok) {
    const listData = (await listRes.json()) as GitHubContentItem | GitHubContentItem[];
    const items = Array.isArray(listData) ? listData : [listData];
    for (const item of items) {
      if (item.type === 'file') {
        existingShaMap.set(item.name, item.sha);
      }
    }
  } else if (listRes.status !== 404) {
    throw new Error(await extractErrorMessage(listRes));
  }

  const usedNames = new Set<string>();
  let created = 0;
  let updated = 0;
  let unchanged = 0;

  for (const note of params.notesToPush) {
    let fname = noteFilename(note);
    if (usedNames.has(fname)) {
      fname = `${fname.replace(/\.md$/, '')}-${note.id.slice(-4)}.md`;
    }
    usedNames.add(fname);

    const markdown = serializeNoteToMarkdown(note);
    const existingSha = existingShaMap.get(fname);

    if (existingSha) {
      const localSha = await computeGitBlobSha(markdown);
      if (localSha && localSha === existingSha) {
        unchanged += 1;
        continue;
      }
    }

    const fullFilePath = path ? `${path}/${fname}` : fname;
    const putUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
      repo
    )}/contents/${encodeRepoPath(fullFilePath)}`;

    const baseMsg = params.commitMessage?.trim();
    const message =
      baseMsg && params.notesToPush.length === 1
        ? baseMsg
        : baseMsg
        ? `${baseMsg} (${fname})`
        : `${existingSha ? 'Update' : 'Add'} study note: ${note.title}`;

    const bodyPayload: {
      message: string;
      content: string;
      branch: string;
      sha?: string;
    } = {
      message,
      content: encodeUtf8ToBase64(markdown),
      branch: targetBranch,
    };
    if (existingSha) {
      bodyPayload.sha = existingSha;
    }

    const putRes = await fetch(putUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify(bodyPayload),
    });

    if (!putRes.ok) {
      throw new Error(await extractErrorMessage(putRes));
    }

    if (existingSha) {
      updated += 1;
    } else {
      created += 1;
    }
  }

  const folderSuffix = encodedFolder ? `/tree/${encodeURIComponent(targetBranch)}/${encodedFolder}` : `/tree/${encodeURIComponent(targetBranch)}`;

  return {
    owner,
    repo,
    branch: targetBranch,
    folderPath: path || '/',
    created,
    updated,
    unchanged,
    folderUrl: `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}${folderSuffix}`,
  };
}

export async function parseUploadedMarkdownFiles(
  fileList: FileList,
  defaultCourse: CourseId
): Promise<StudyNote[]> {
  const notes: StudyNote[] = [];
  const files = Array.from(fileList).filter((f) =>
    /\.(md|markdown|txt)$/i.test(f.name)
  );
  for (const file of files) {
    const text = await file.text();
    const relPath =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    notes.push(parseMarkdownWithFrontmatter(text, relPath, defaultCourse));
  }
  return notes;
}

interface DirHandle {
  name: string;
  values(): AsyncIterable<{ kind: 'file' | 'directory'; name: string; getFile(): Promise<File> }>;
  getFileHandle(
    name: string,
    opts?: { create?: boolean }
  ): Promise<{
    createWritable(): Promise<{
      write(data: string): Promise<void>;
      close(): Promise<void>;
    }>;
  }>;
}

export function supportsDirectoryPicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker ===
      'function'
  );
}

export async function syncNotesToLocalDirectory(
  notesToSync: StudyNote[]
): Promise<{ folderName: string; count: number }> {
  const picker = (
    window as Window & {
      showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<DirHandle>;
    }
  ).showDirectoryPicker;
  if (!picker) {
    throw new Error('UNSUPPORTED_PICKER');
  }
  const dirHandle = await picker({ mode: 'readwrite' });
  const manifest: RepoManifestEntry[] = [];
  const usedNames = new Set<string>();

  for (const note of notesToSync) {
    let fname = noteFilename(note);
    if (usedNames.has(fname)) {
      fname = `${fname.replace(/\.md$/, '')}-${note.id.slice(-4)}.md`;
    }
    usedNames.add(fname);
    manifest.push({ filename: fname });

    const fileHandle = await dirHandle.getFileHandle(fname, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(serializeNoteToMarkdown(note));
    await writable.close();
  }

  const manifestHandle = await dirHandle.getFileHandle('manifest.json', { create: true });
  const manifestWritable = await manifestHandle.createWritable();
  await manifestWritable.write(`${JSON.stringify(manifest, null, 2)}\n`);
  await manifestWritable.close();

  return { folderName: dirHandle.name, count: notesToSync.length };
}

export async function readNotesFromLocalDirectory(
  defaultCourse: CourseId
): Promise<{ folderName: string; notes: StudyNote[] }> {
  const picker = (
    window as Window & {
      showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<DirHandle>;
    }
  ).showDirectoryPicker;
  if (!picker) {
    throw new Error('UNSUPPORTED_PICKER');
  }
  const dirHandle = await picker({ mode: 'read' });
  const parsed: StudyNote[] = [];

  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'file' && /\.(md|markdown)$/i.test(entry.name)) {
      const file = await entry.getFile();
      const text = await file.text();
      parsed.push(
        parseMarkdownWithFrontmatter(text, `${dirHandle.name}/${entry.name}`, defaultCourse)
      );
    }
  }
  return { folderName: dirHandle.name, notes: parsed };
}
