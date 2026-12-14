import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Code,
  Code2,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Files,
  FileText,
  FolderOpen,
  FolderSync,
  GitBranch,
  Heading2,
  Highlighter,
  KeyRound,
  Layers,
  List,
  ListChecks,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  Quote,
  RefreshCw,
  Save,
  Search,
  Sigma,
  SplitSquareHorizontal,
  Table,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { COURSE_CATALOG_MAP } from '../../data/courseCatalog';
import {
  COURSE_RELATIONS,
  KNOWLEDGE_NODES,
  KNOWLEDGE_NODE_MAP,
} from '../../data/knowledgeGraphData';
import { CourseId } from '../../types/ece433';
import { StudyNote } from '../../types/notes';
import { extractFlashcardsFromNotes } from '../../utils/noteFlashcards';
import {
  buildSingleMarkdownBundle,
  downloadNotesIndividually,
  fetchBundledRepoNotes,
  fetchGitHubRepoNotes,
  GitHubRepoStatus,
  normalizeNoteTag,
  normalizeNoteTags,
  noteFilename,
  parseUploadedMarkdownFiles,
  pushNotesToGitHubRepo,
  readNotesFromLocalDirectory,
  serializeNoteToMarkdown,
  supportsDirectoryPicker,
  syncNotesToLocalDirectory,
  triggerMarkdownDownload,
  verifyGitHubRepoAccess,
} from '../../utils/notesMarkdownSync';
import {
  ExtractedMarkdownTable,
  extractTableRangeAtCursor,
  FormulaStudioPanel,
  TableBuilderPanel,
} from './MarkdownAssistPanels';
import {
  extractFormulasFromMarkdown,
  highlightMarkdownWithFormulas,
  highlightTexTokens,
} from './FormulaSyntaxHighlighter';
import { MarkdownRenderer } from './MarkdownRenderer';
import { NotesFlashcardDeck } from './NotesFlashcardDeck';

interface NotesViewProps {
  activeCourse: CourseId;
  notes: StudyNote[];
  onSaveNote: (note: StudyNote) => void;
  onImportNotes: (incoming: StudyNote[], sourceLabel: string) => void;
  onDeleteNote: (noteId: string) => void;
  onInspectTopic: (topicId: string) => void;
  onJumpToTopic: (course: CourseId, topicId: string) => void;
}

type EditorMode = 'write' | 'split' | 'preview';
type GitHubExportScope = 'current' | 'course' | 'all';

const GITHUB_CONFIG_STORAGE_KEY = 'ece_github_repo_config_v1';

function loadSavedGitHubConfig(): { repoSpec: string; branch: string } {
  try {
    const raw = window.localStorage.getItem(GITHUB_CONFIG_STORAGE_KEY);
    if (!raw) return { repoSpec: '', branch: '' };
    const parsed = JSON.parse(raw) as Partial<{ repoSpec: string; branch: string }>;
    return {
      repoSpec: typeof parsed.repoSpec === 'string' ? parsed.repoSpec : '',
      branch: typeof parsed.branch === 'string' ? parsed.branch : '',
    };
  } catch {
    return { repoSpec: '', branch: '' };
  }
}

function formatNoteDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

export const NotesView: React.FC<NotesViewProps> = ({
  activeCourse,
  notes,
  onSaveNote,
  onImportNotes,
  onDeleteNote,
  onInspectTopic,
  onJumpToTopic,
}) => {
  const courseCatalog = COURSE_CATALOG_MAP[activeCourse];
  const courseRelations = COURSE_RELATIONS[activeCourse];

  const courseTopics = useMemo(
    () => KNOWLEDGE_NODES.filter((node) => node.course === activeCourse),
    [activeCourse]
  );

  const groupedTopics = useMemo(() => {
    const groups: Record<string, typeof courseTopics> = {};
    for (const topic of courseTopics) {
      if (!groups[topic.moduleLabel]) {
        groups[topic.moduleLabel] = [];
      }
      groups[topic.moduleLabel].push(topic);
    }
    return Object.entries(groups);
  }, [courseTopics]);

  const courseNotes = useMemo(
    () =>
      notes
        .filter((n) => n.course === activeCourse)
        .sort((a, b) => {
          if (Boolean(a.isHighlighted) !== Boolean(b.isHighlighted)) {
            return a.isHighlighted ? -1 : 1;
          }
          return b.updatedAt - a.updatedAt;
        }),
    [notes, activeCourse]
  );

  const [selectedTopicFilter, setSelectedTopicFilter] = useState<string>('all');
  const [selectedTagFilter, setSelectedTagFilter] = useState<string>('all');
  const [onlyHighlighted, setOnlyHighlighted] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [notesWorkspaceMode, setNotesWorkspaceMode] = useState<'editor' | 'flashcards'>('editor');
  const [editorMode, setEditorMode] = useState<EditorMode>('split');
  const [isFullPreview, setIsFullPreview] = useState(false);
  const [syntaxHighlightEnabled, setSyntaxHighlightEnabled] = useState(true);
  const [activeComposer, setActiveComposer] = useState<'none' | 'table' | 'formula'>('none');
  const [studioInitialTex, setStudioInitialTex] = useState('');
  const [builderInitialTable, setBuilderInitialTable] = useState<ExtractedMarkdownTable | null>(null);

  const [draftId, setDraftId] = useState<string | null>(null);
  const [draftTopicId, setDraftTopicId] = useState<string>(
    courseTopics[0]?.id ?? 'general'
  );
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [draftHighlighted, setDraftHighlighted] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [justSavedAt, setJustSavedAt] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [showExportMenu, setShowExportMenu] = useState(false);
  const [exportScope, setExportScope] = useState<'all' | 'course'>('all');
  const [exportBusy, setExportBusy] = useState(false);
  const [exportNotice, setExportNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const [showSyncPanel, setShowSyncPanel] = useState(false);
  const [githubRepoInput, setGithubRepoInput] = useState(() => loadSavedGitHubConfig().repoSpec);
  const [githubBranchInput, setGithubBranchInput] = useState(() => loadSavedGitHubConfig().branch);
  // Personal access token is strictly held in React session memory (never persisted to localStorage)
  const [githubToken, setGithubToken] = useState('');
  const [showGithubToken, setShowGithubToken] = useState(false);
  const [githubExportScope, setGithubExportScope] = useState<GitHubExportScope>('course');
  const [githubCommitMessage, setGithubCommitMessage] = useState('');
  const [verifiedRepoStatus, setVerifiedRepoStatus] = useState<GitHubRepoStatus | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{
    kind: 'success' | 'error';
    text: string;
    linkUrl?: string;
    linkLabel?: string;
  } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const editorBackdropRef = useRef<HTMLPreElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const fileUploadRef = useRef<HTMLInputElement | null>(null);
  const folderUploadRef = useRef<HTMLInputElement | null>(null);

  const availableTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of courseNotes) {
      for (const tag of normalizeNoteTags(note.tags)) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.tag.localeCompare(b.tag)));
  }, [courseNotes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qWithoutHash = q.replace(/^#+/, '');
    return courseNotes.filter((n) => {
      const noteTags = normalizeNoteTags(n.tags);
      if (onlyHighlighted && !n.isHighlighted && !n.content.includes('==')) {
        return false;
      }
      if (selectedTopicFilter !== 'all' && n.topicId !== selectedTopicFilter) {
        return false;
      }
      if (selectedTagFilter !== 'all' && !noteTags.includes(selectedTagFilter)) {
        return false;
      }
      if (!q) return true;
      const linked = n.topicId !== 'general' ? KNOWLEDGE_NODE_MAP[n.topicId] : undefined;
      const topicTitle = linked ? linked.title.toLowerCase() : 'general course note';
      const moduleLabel = linked ? linked.moduleLabel.toLowerCase() : '';
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        topicTitle.includes(q) ||
        moduleLabel.includes(q) ||
        noteTags.some((tag) => tag.includes(qWithoutHash))
      );
    });
  }, [courseNotes, selectedTopicFilter, selectedTagFilter, onlyHighlighted, searchQuery]);

  const hasActiveFilters =
    selectedTopicFilter !== 'all' ||
    selectedTagFilter !== 'all' ||
    onlyHighlighted ||
    searchQuery.trim().length > 0;

  const resetAllFilters = () => {
    setSelectedTopicFilter('all');
    setSelectedTagFilter('all');
    setOnlyHighlighted(false);
    setSearchQuery('');
  };

  const annotatedTopicCount = useMemo(() => {
    const ids = new Set(
      courseNotes
        .map((n) => n.topicId)
        .filter((id) => id !== 'general' && Boolean(KNOWLEDGE_NODE_MAP[id]))
    );
    return ids.size;
  }, [courseNotes]);

  const highlightedCount = useMemo(
    () =>
      courseNotes.filter((n) => n.isHighlighted || n.content.includes('==')).length,
    [courseNotes]
  );

  const loadNoteIntoDraft = (note: StudyNote) => {
    setSelectedNoteId(note.id);
    setDraftId(note.id);
    setDraftTopicId(note.topicId);
    setDraftTitle(note.title);
    setDraftContent(note.content);
    setDraftTags(normalizeNoteTags(note.tags));
    setTagInput('');
    setDraftHighlighted(Boolean(note.isHighlighted));
    setHasUnsavedChanges(false);
    setConfirmDeleteId(null);
  };

  useEffect(() => {
    setSelectedTopicFilter('all');
    setSelectedTagFilter('all');
    setOnlyHighlighted(false);
    setSearchQuery('');
    setConfirmDeleteId(null);
    setJustSavedAt(null);

    const firstCourseNote = notes
      .filter((n) => n.course === activeCourse)
      .sort((a, b) => {
        if (Boolean(a.isHighlighted) !== Boolean(b.isHighlighted)) {
          return a.isHighlighted ? -1 : 1;
        }
        return b.updatedAt - a.updatedAt;
      })[0];

    if (firstCourseNote) {
      loadNoteIntoDraft(firstCourseNote);
    } else {
      const defaultTopic = KNOWLEDGE_NODES.find((node) => node.course === activeCourse);
      setSelectedNoteId(null);
      setDraftId(null);
      setDraftTopicId(defaultTopic?.id ?? 'general');
      setDraftTitle('');
      setDraftContent('');
      setDraftTags([]);
      setTagInput('');
      setDraftHighlighted(false);
      setHasUnsavedChanges(false);
    }
    // Reset draft when active course changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCourse]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        GITHUB_CONFIG_STORAGE_KEY,
        JSON.stringify({
          repoSpec: githubRepoInput,
          branch: githubBranchInput,
        })
      );
    } catch {
      // Ignore storage quota issues cleanly
    }
  }, [githubRepoInput, githubBranchInput]);

  const addDraftTags = (rawInput: string) => {
    const pieces = rawInput
      .split(',')
      .map((item) => normalizeNoteTag(item))
      .filter(Boolean);
    if (pieces.length === 0) return;
    setDraftTags((prev) => normalizeNoteTags([...prev, ...pieces]));
    setTagInput('');
    setHasUnsavedChanges(true);
  };

  const removeDraftTag = (tagToRemove: string) => {
    setDraftTags((prev) => prev.filter((t) => t !== tagToRemove));
    setHasUnsavedChanges(true);
  };

  const startNewNoteForTopic = (topicId?: string) => {
    const chosenId =
      topicId ??
      (selectedTopicFilter !== 'all'
        ? selectedTopicFilter
        : courseTopics[0]?.id ?? 'general');
    const topic = chosenId !== 'general' ? KNOWLEDGE_NODE_MAP[chosenId] : undefined;

    setSelectedNoteId(null);
    setDraftId(`note-${activeCourse}-${Date.now()}`);
    setDraftTopicId(chosenId);
    setDraftTitle(topic ? `${topic.title} — Study Notes` : `${courseCatalog.code} General Summary`);
    setDraftContent(
      topic
        ? `## ${topic.title}\n\n${topic.keyFormula ? `**Key Formula:** ==\`${topic.keyFormula}\`==\n\n` : ''}${topic.summary}\n\n### Key Takeaways & Exam Checks\n- [ ] Verify derivation steps\n- [ ] Practice numerical example\n`
        : `## ${courseCatalog.code} Overview Notes\n\n- `
    );
    setDraftTags(selectedTagFilter !== 'all' ? [selectedTagFilter] : []);
    setTagInput('');
    setDraftHighlighted(false);
    setHasUnsavedChanges(true);
    setConfirmDeleteId(null);
    window.setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const resolvePendingTags = () => {
    if (!tagInput.trim()) return normalizeNoteTags(draftTags);
    const pending = tagInput
      .split(',')
      .map((item) => normalizeNoteTag(item))
      .filter(Boolean);
    return normalizeNoteTags([...draftTags, ...pending]);
  };

  const handleSaveCurrent = () => {
    const cleanTitle =
      draftTitle.trim() ||
      (draftTopicId !== 'general' && KNOWLEDGE_NODE_MAP[draftTopicId]
        ? KNOWLEDGE_NODE_MAP[draftTopicId].title
        : `${courseCatalog.code} Study Note`);

    const finalTags = resolvePendingTags();
    const now = Date.now();
    const existing = selectedNoteId
      ? courseNotes.find((n) => n.id === selectedNoteId)
      : undefined;

    const idToSave = existing?.id ?? draftId ?? `note-${activeCourse}-${now}`;
    const noteToSave: StudyNote = {
      id: idToSave,
      course: activeCourse,
      topicId: draftTopicId,
      title: cleanTitle,
      content: draftContent,
      tags: finalTags,
      isHighlighted: draftHighlighted,
      sourcePath: existing?.sourcePath,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    onSaveNote(noteToSave);
    setSelectedNoteId(noteToSave.id);
    setDraftId(noteToSave.id);
    setDraftTitle(cleanTitle);
    setDraftTags(finalTags);
    setTagInput('');
    setHasUnsavedChanges(false);
    setJustSavedAt(now);
  };

  const handleConfirmDelete = (noteId: string) => {
    onDeleteNote(noteId);
    setConfirmDeleteId(null);
    if (selectedNoteId === noteId) {
      const remaining = courseNotes.filter((n) => n.id !== noteId);
      if (remaining.length > 0) {
        loadNoteIntoDraft(remaining[0]);
      } else {
        setSelectedNoteId(null);
        setDraftId(null);
        setDraftTopicId(courseTopics[0]?.id ?? 'general');
        setDraftTitle('');
        setDraftContent('');
        setDraftTags([]);
        setTagInput('');
        setDraftHighlighted(false);
        setHasUnsavedChanges(false);
      }
    }
  };

  const insertSnippet = (before: string, after = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) {
      setDraftContent((prev) => `${prev}${before}${placeholder}${after}`);
      setHasUnsavedChanges(true);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selectedText = draftContent.slice(start, end) || placeholder;
    const next =
      draftContent.slice(0, start) +
      before +
      selectedText +
      after +
      draftContent.slice(end);
    setDraftContent(next);
    setHasUnsavedChanges(true);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + before.length + selectedText.length + after.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const openFormulaStudio = (prefillTex?: string) => {
    if (activeComposer === 'formula' && !prefillTex) {
      setActiveComposer('none');
      return;
    }
    const el = textareaRef.current;
    const selectedText =
      el && el.selectionEnd > el.selectionStart
        ? draftContent.slice(el.selectionStart, el.selectionEnd).replace(/^\$\$|\$\$$/g, '').trim()
        : '';
    setStudioInitialTex(prefillTex?.trim() || selectedText);
    setActiveComposer('formula');
  };

  const openTableBuilder = () => {
    if (activeComposer === 'table') {
      setActiveComposer('none');
      setBuilderInitialTable(null);
      return;
    }
    const cursorPos = textareaRef.current?.selectionStart ?? 0;
    const detected = extractTableRangeAtCursor(draftContent, cursorPos);
    setBuilderInitialTable(detected);
    setActiveComposer('table');
  };

  const handleLoadTableAtCursor = (): boolean => {
    const cursorPos = textareaRef.current?.selectionStart ?? 0;
    const detected = extractTableRangeAtCursor(draftContent, cursorPos);
    if (!detected) return false;
    setBuilderInitialTable(detected);
    return true;
  };

  const handleApplyTable = (
    markdownTable: string,
    replaceRange: { start: number; end: number } | null
  ) => {
    if (replaceRange) {
      const next =
        draftContent.slice(0, replaceRange.start) +
        markdownTable +
        draftContent.slice(replaceRange.end);
      setDraftContent(next);
      setHasUnsavedChanges(true);
      setActiveComposer('none');
      setBuilderInitialTable(null);
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        const cursorPos = replaceRange.start + markdownTable.length;
        el.setSelectionRange(cursorPos, cursorPos);
      });
      return;
    }

    insertSnippet(`\n${markdownTable}\n`);
    setActiveComposer('none');
    setBuilderInitialTable(null);
  };

  const handleInsertFormulaBlock = (tex: string) => {
    insertSnippet(`\n$$\n${tex.trim()}\n$$\n`);
    setActiveComposer('none');
  };

  const handleInsertFormulaInline = (tex: string) => {
    const singleLine = tex.trim().replace(/\s*\n\s*/g, ' ');
    insertSnippet(`$${singleLine}$`);
    setActiveComposer('none');
  };

  const handleExportCurrentNote = () => {
    const now = Date.now();
    const noteObj: StudyNote = {
      id: draftId ?? `note-${activeCourse}-${now}`,
      course: activeCourse,
      topicId: draftTopicId,
      title: draftTitle.trim() || `${courseCatalog.code} Study Note`,
      content: draftContent,
      tags: resolvePendingTags(),
      isHighlighted: draftHighlighted,
      createdAt: now,
      updatedAt: now,
    };
    triggerMarkdownDownload(
      noteFilename(noteObj),
      serializeNoteToMarkdown(noteObj)
    );
  };

  const handleExportSingleFile = (scope: 'all' | 'course' = exportScope) => {
    const targetNotes = scope === 'all' ? notes : courseNotes;
    if (targetNotes.length === 0) {
      setExportNotice({
        kind: 'error',
        text: 'There are no saved study notes to export yet.',
      });
      setShowExportMenu(false);
      return;
    }

    const bundleTitle =
      scope === 'all'
        ? 'Masomo — All Saved Study Notes'
        : `${courseCatalog.code} (${courseCatalog.title}) — Study Notes`;
    const filename =
      scope === 'all'
        ? 'masomo-all-study-notes.md'
        : `${activeCourse}-study-notes.md`;

    const combined = buildSingleMarkdownBundle(targetNotes, {
      bundleTitle,
      resolveTopicTitle: (id) => KNOWLEDGE_NODE_MAP[id]?.title ?? id,
    });
    triggerMarkdownDownload(filename, combined);
    setExportNotice({
      kind: 'success',
      text: `Exported ${targetNotes.length} saved study note(s) into ${filename}.`,
    });
    setShowExportMenu(false);
  };

  const handleExportIndividualFiles = async (
    scope: 'all' | 'course' = exportScope
  ) => {
    const targetNotes = scope === 'all' ? notes : courseNotes;
    if (targetNotes.length === 0) {
      setExportNotice({
        kind: 'error',
        text: 'There are no saved study notes to export yet.',
      });
      setShowExportMenu(false);
      return;
    }

    setExportBusy(true);
    setShowExportMenu(false);
    setExportNotice({
      kind: 'success',
      text: `Preparing ${targetNotes.length} individual .md file(s)...`,
    });
    try {
      await downloadNotesIndividually(targetNotes, (done, total) => {
        setExportNotice({
          kind: 'success',
          text:
            done < total
              ? `Downloading individual .md files (${done}/${total})...`
              : `Downloaded ${total} individual .md file(s) with YAML frontmatter.`,
        });
      });
    } catch (err) {
      setExportNotice({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Could not download individual Markdown files.',
      });
    } finally {
      setExportBusy(false);
    }
  };

  const handlePullBundledRepo = async () => {
    setSyncBusy(true);
    setSyncStatus(null);
    try {
      const repoNotes = await fetchBundledRepoNotes();
      onImportNotes(repoNotes, 'Repository /notes/');
      setSyncStatus({
        kind: 'success',
        text: `Synced ${repoNotes.length} Markdown note(s) from repository /notes/ folder.`,
      });
    } catch (err) {
      setSyncStatus({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to load repository /notes/ folder.',
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleSyncToLocalFolder = async (
    scope: 'all' | 'course' = exportScope
  ) => {
    const targetNotes = scope === 'all' ? notes : courseNotes;
    if (targetNotes.length === 0) {
      setSyncStatus({
        kind: 'error',
        text: 'Create or save at least one note before syncing to a folder.',
      });
      return;
    }
    setSyncBusy(true);
    setSyncStatus(null);
    try {
      const res = await syncNotesToLocalDirectory(targetNotes);
      setSyncStatus({
        kind: 'success',
        text: `Wrote ${res.count} .md file(s) + manifest.json to local folder "${res.folderName}".`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message === 'UNSUPPORTED_PICKER' || /SecurityError|Cross origin|sub frame/i.test(message)) {
        setSyncStatus({
          kind: 'error',
          text: 'Direct folder write is blocked inside this embedded preview or browser. Use Export (.md) to save into your repo folder and Import Folder (.md) to render anytime.',
        });
      } else if (!/AbortError/i.test(message)) {
        setSyncStatus({
          kind: 'error',
          text: message || 'Could not sync notes to the chosen local folder.',
        });
      }
    } finally {
      setSyncBusy(false);
    }
  };

  const handleReadFromLocalFolder = async () => {
    if (!supportsDirectoryPicker()) {
      folderUploadRef.current?.click();
      return;
    }
    setSyncBusy(true);
    setSyncStatus(null);
    try {
      const res = await readNotesFromLocalDirectory(activeCourse);
      if (res.notes.length === 0) {
        setSyncStatus({
          kind: 'error',
          text: `No .md files were found in folder "${res.folderName}".`,
        });
        return;
      }
      onImportNotes(res.notes, `Folder "${res.folderName}"`);
      setSyncStatus({
        kind: 'success',
        text: `Loaded and rendered ${res.notes.length} Markdown note(s) from "${res.folderName}".`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (/SecurityError|Cross origin|sub frame/i.test(message)) {
        folderUploadRef.current?.click();
      } else if (!/AbortError/i.test(message)) {
        setSyncStatus({
          kind: 'error',
          text: message || 'Could not read .md files from that folder.',
        });
      }
    } finally {
      setSyncBusy(false);
    }
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setSyncBusy(true);
    setSyncStatus(null);
    try {
      const imported = await parseUploadedMarkdownFiles(files, activeCourse);
      if (imported.length === 0) {
        setSyncStatus({
          kind: 'error',
          text: 'No .md or .markdown files found in selection.',
        });
      } else {
        onImportNotes(imported, 'Selected .md files');
        const firstForActive = imported.find((n) => n.course === activeCourse);
        if (firstForActive) {
          loadNoteIntoDraft(firstForActive);
        }
        setSyncStatus({
          kind: 'success',
          text: `Imported and rendered ${imported.length} Markdown note(s) with frontmatter preserved.`,
        });
      }
    } catch (err) {
      setSyncStatus({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to parse selected Markdown files.',
      });
    } finally {
      setSyncBusy(false);
      e.target.value = '';
    }
  };

  const handleVerifyGitHubRepo = async () => {
    if (!githubRepoInput.trim()) return;
    setSyncBusy(true);
    setSyncStatus(null);
    try {
      const status = await verifyGitHubRepoAccess(githubRepoInput, githubToken);
      setVerifiedRepoStatus(status);
      if (!githubBranchInput.trim()) {
        setGithubBranchInput(status.defaultBranch);
      }
      setSyncStatus({
        kind: 'success',
        text: `Connected to ${status.fullName} (${status.isPrivate ? 'Private' : 'Public'}, default branch: ${status.defaultBranch})${status.viewerLogin ? ` as @${status.viewerLogin}` : ''}.`,
        linkUrl: status.htmlUrl,
        linkLabel: 'Open repository on GitHub',
      });
    } catch (err) {
      setVerifiedRepoStatus(null);
      setSyncStatus({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not verify GitHub repository access.',
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const handlePullFromGitHub = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!githubRepoInput.trim()) return;
    setSyncBusy(true);
    setSyncStatus(null);
    try {
      const imported = await fetchGitHubRepoNotes(githubRepoInput, activeCourse, {
        branch: githubBranchInput,
        token: githubToken,
      });
      onImportNotes(imported, `GitHub (${githubRepoInput.trim()})`);
      const firstForActive = imported.find((n) => n.course === activeCourse);
      if (firstForActive) {
        loadNoteIntoDraft(firstForActive);
      }
      setSyncStatus({
        kind: 'success',
        text: `Pulled and rendered ${imported.length} Markdown note(s) from GitHub.`,
      });
    } catch (err) {
      setSyncStatus({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to fetch notes from GitHub.',
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const handlePushToGitHub = async () => {
    if (!githubRepoInput.trim()) {
      setSyncStatus({
        kind: 'error',
        text: 'Enter your target GitHub repository path (e.g. username/ee-notes/notes).',
      });
      return;
    }
    if (!githubToken.trim()) {
      setSyncStatus({
        kind: 'error',
        text: 'Enter a GitHub Personal Access Token to push Markdown files.',
      });
      return;
    }

    let targetNotes: StudyNote[] = [];
    if (githubExportScope === 'current') {
      if (!draftTitle.trim() && !draftContent.trim()) {
        setSyncStatus({
          kind: 'error',
          text: 'Write or select a note before exporting the current note.',
        });
        return;
      }
      const now = Date.now();
      const existing = selectedNoteId
        ? courseNotes.find((n) => n.id === selectedNoteId)
        : undefined;
      const finalTags = resolvePendingTags();
      const currentNote: StudyNote = {
        id: existing?.id ?? draftId ?? `note-${activeCourse}-${now}`,
        course: activeCourse,
        topicId: draftTopicId,
        title:
          draftTitle.trim() ||
          (draftTopicId !== 'general' && KNOWLEDGE_NODE_MAP[draftTopicId]
            ? KNOWLEDGE_NODE_MAP[draftTopicId].title
            : `${courseCatalog.code} Study Note`),
        content: draftContent,
        tags: finalTags,
        isHighlighted: draftHighlighted,
        sourcePath: existing?.sourcePath,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      onSaveNote(currentNote);
      setSelectedNoteId(currentNote.id);
      setDraftId(currentNote.id);
      setDraftTags(finalTags);
      setTagInput('');
      setHasUnsavedChanges(false);
      setJustSavedAt(now);
      targetNotes = [currentNote];
    } else if (githubExportScope === 'course') {
      targetNotes = courseNotes;
    } else {
      targetNotes = notes;
    }

    if (targetNotes.length === 0) {
      setSyncStatus({
        kind: 'error',
        text: 'There are no saved notes in the selected export scope.',
      });
      return;
    }

    setSyncBusy(true);
    setSyncStatus(null);
    try {
      const result = await pushNotesToGitHubRepo({
        repoSpec: githubRepoInput,
        branch: githubBranchInput,
        token: githubToken,
        notesToPush: targetNotes,
        commitMessage: githubCommitMessage,
      });
      setSyncStatus({
        kind: 'success',
        text: `Synced ${targetNotes.length} note(s) to ${result.owner}/${result.repo} (${result.branch}) · ${result.created} created, ${result.updated} updated, ${result.unchanged} unchanged.`,
        linkUrl: result.folderUrl.startsWith('https://github.com/') ? result.folderUrl : undefined,
        linkLabel: 'View folder on GitHub',
      });
    } catch (err) {
      setSyncStatus({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to push notes to GitHub.',
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const courseFlashcardCount = useMemo(
    () => extractFlashcardsFromNotes(courseNotes).length,
    [courseNotes]
  );

  const activeDraftNote = useMemo<StudyNote | null>(() => {
    if (!draftTitle.trim() && !draftContent.trim()) return null;
    const now = Date.now();
    const existing = selectedNoteId
      ? courseNotes.find((n) => n.id === selectedNoteId)
      : undefined;
    return {
      id: existing?.id ?? draftId ?? `note-${activeCourse}-draft`,
      course: activeCourse,
      topicId: draftTopicId,
      title: draftTitle.trim() || `${courseCatalog.code} Current Note`,
      content: draftContent,
      tags: normalizeNoteTags(draftTags),
      isHighlighted: draftHighlighted,
      sourcePath: existing?.sourcePath,
      createdAt: existing?.createdAt ?? now,
      updatedAt: existing?.updatedAt ?? now,
    };
  }, [
    activeCourse,
    courseCatalog.code,
    courseNotes,
    draftContent,
    draftHighlighted,
    draftId,
    draftTags,
    draftTitle,
    draftTopicId,
    selectedNoteId,
  ]);

  const linkedTopic =
    draftTopicId !== 'general' ? KNOWLEDGE_NODE_MAP[draftTopicId] : undefined;

  const extractedFormulas = useMemo(
    () => extractFormulasFromMarkdown(draftContent),
    [draftContent]
  );

  const wordCount = useMemo(() => {
    const trimmed = draftContent.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [draftContent]);

  const highlightedEditorNodes = useMemo(
    () =>
      syntaxHighlightEnabled
        ? highlightMarkdownWithFormulas(draftContent)
        : null,
    [draftContent, syntaxHighlightEnabled]
  );

  const syncEditorBackdropScroll = (el: HTMLTextAreaElement) => {
    if (editorBackdropRef.current) {
      editorBackdropRef.current.scrollTop = el.scrollTop;
      editorBackdropRef.current.scrollLeft = el.scrollLeft;
    }
  };

  const toggleFullPreview = () => {
    setIsFullPreview((prev) => {
      const next = !prev;
      if (next) {
        setEditorMode('preview');
      } else if (editorMode === 'preview') {
        setEditorMode('split');
      }
      return next;
    });
  };

  useEffect(() => {
    if (!showExportMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setShowExportMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowExportMenu(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showExportMenu]);

  useEffect(() => {
    if (notesWorkspaceMode !== 'editor') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === 'p'
      ) {
        e.preventDefault();
        setIsFullPreview((prev) => {
          const next = !prev;
          if (next) {
            setEditorMode('preview');
          } else if (editorMode === 'preview') {
            setEditorMode('split');
          }
          return next;
        });
      } else if (e.key === 'Escape' && isFullPreview) {
        setIsFullPreview(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorMode, isFullPreview, notesWorkspaceMode]);

  return (
    <div className="space-y-6">
      {/* Hidden file/folder inputs for universal .md rendering */}
      <input
        ref={fileUploadRef}
        type="file"
        multiple
        accept=".md,.markdown,.txt"
        onChange={handleFilesSelected}
        className="hidden"
      />
      <input
        ref={folderUploadRef}
        type="file"
        multiple
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore webkitdirectory is supported on Chromium/WebKit/Firefox desktop browsers
        webkitdirectory=""
        onChange={handleFilesSelected}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-[var(--text-primary)] text-balance">
            {courseCatalog.code} Study Notes · {courseCatalog.title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-muted)] tabular-nums">
            <span>{courseNotes.length} saved notes</span>
            <span aria-hidden="true">·</span>
            <span>{highlightedCount} highlighted</span>
            <span aria-hidden="true">·</span>
            <span>
              {annotatedTopicCount} of {courseTopics.length} syllabus topics annotated
            </span>
            <span aria-hidden="true">·</span>
            <span>Persisted locally &amp; syncable as .md files</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Notes workspace mode"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={notesWorkspaceMode === 'editor'}
              onClick={() => setNotesWorkspaceMode('editor')}
              className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                notesWorkspaceMode === 'editor'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Editor</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={notesWorkspaceMode === 'flashcards'}
              onClick={() => setNotesWorkspaceMode('flashcards')}
              className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                notesWorkspaceMode === 'flashcards'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Flashcards ({courseFlashcardCount})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowSyncPanel((v) => !v)}
            aria-expanded={showSyncPanel}
            className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              showSyncPanel
                ? 'border-sky-600 dark:border-sky-500 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-200'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FolderSync className="h-3.5 w-3.5" />
            <span>GitHub &amp; Folder Sync</span>
          </button>

          {notes.length > 0 && (
            <div ref={exportMenuRef} className="relative">
              <button
                type="button"
                disabled={exportBusy}
                onClick={() => setShowExportMenu((v) => !v)}
                aria-expanded={showExportMenu}
                aria-haspopup="menu"
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                  showExportMenu
                    ? 'border-sky-600 dark:border-sky-500 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-200'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Download className="h-3.5 w-3.5" />
                <span>{exportBusy ? 'Exporting...' : 'Export Notes'}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    showExportMenu ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showExportMenu && (
                <div
                  role="menu"
                  aria-label="Export saved study notes options"
                  className="absolute right-0 z-30 mt-2 w-80 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 shadow-lg space-y-3"
                >
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                      Export Scope
                    </div>
                    <div
                      role="group"
                      aria-label="Notes export scope"
                      className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1"
                    >
                      <button
                        type="button"
                        onClick={() => setExportScope('all')}
                        aria-pressed={exportScope === 'all'}
                        className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap tabular-nums ${
                          exportScope === 'all'
                            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        All Notes ({notes.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setExportScope('course')}
                        aria-pressed={exportScope === 'course'}
                        className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap tabular-nums ${
                          exportScope === 'course'
                            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {courseCatalog.code} ({courseNotes.length})
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                    <button
                      type="button"
                      role="menuitem"
                      disabled={
                        (exportScope === 'all' ? notes.length : courseNotes.length) === 0
                      }
                      onClick={() => handleExportSingleFile(exportScope)}
                      className="cursor-pointer w-full flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2.5 text-left hover:border-sky-500/60 hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 transition-colors"
                    >
                      <FileText className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--text-primary)]">
                          Single Markdown File (.md)
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                          Combine {exportScope === 'all' ? notes.length : courseNotes.length} note
                          {(exportScope === 'all' ? notes.length : courseNotes.length) === 1
                            ? ''
                            : 's'}{' '}
                          with contents index into one .md file
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      disabled={
                        exportBusy ||
                        (exportScope === 'all' ? notes.length : courseNotes.length) === 0
                      }
                      onClick={() => handleExportIndividualFiles(exportScope)}
                      className="cursor-pointer w-full flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2.5 text-left hover:border-sky-500/60 hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 transition-colors"
                    >
                      <Files className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--text-primary)]">
                          Individual .md Files
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                          Download {exportScope === 'all' ? notes.length : courseNotes.length}{' '}
                          separate .md files with YAML frontmatter
                        </div>
                      </div>
                    </button>

                    {supportsDirectoryPicker() && (
                      <button
                        type="button"
                        role="menuitem"
                        disabled={
                          syncBusy ||
                          (exportScope === 'all' ? notes.length : courseNotes.length) === 0
                        }
                        onClick={() => {
                          setShowExportMenu(false);
                          setShowSyncPanel(true);
                          void handleSyncToLocalFolder(exportScope);
                        }}
                        className="cursor-pointer w-full flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2.5 text-left hover:border-sky-500/60 hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 transition-colors"
                      >
                        <FolderSync className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--text-primary)]">
                            Write Individual Files to Folder
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            Pick a local directory to write .md files + manifest
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setNotesWorkspaceMode('editor');
              startNewNoteForTopic();
            }}
            className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${courseRelations.accentButtonClass}`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Topic Note</span>
          </button>
        </div>
      </div>

      {exportNotice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            exportNotice.kind === 'success'
              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
              : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {exportNotice.kind === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
            )}
            <span className="truncate">{exportNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            aria-label="Dismiss export notification"
            className="cursor-pointer rounded p-1 opacity-75 hover:opacity-100 shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Repository / Local Folder Sync Panel */}
      {showSyncPanel && (
        <section
          aria-label="GitHub Repository and Local Folder Markdown Sync"
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Sync Markdown Notes with GitHub or Local Folder
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Notes serialize with YAML frontmatter (course, topicId, title, highlights) so they
                can be pushed to your GitHub repository or local folder and rendered back anytime.
              </p>
            </div>
            <button
              type="button"
              disabled={syncBusy}
              onClick={handlePullBundledRepo}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-50 whitespace-nowrap shrink-0 self-start md:self-auto"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
              <span>Pull Repo /notes/</span>
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Personal GitHub Repository PAT Sync */}
            <form
              onSubmit={handlePullFromGitHub}
              className="xl:col-span-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-4 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Personal GitHub Repository Sync</span>
                </div>
                {verifiedRepoStatus && (
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                    {verifiedRepoStatus.isPrivate && (
                      <Lock className="h-3 w-3 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <span>{verifiedRepoStatus.fullName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{verifiedRepoStatus.isPrivate ? 'Private' : 'Public'}</span>
                    {verifiedRepoStatus.viewerLogin && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>@{verifiedRepoStatus.viewerLogin}</span>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-8 space-y-1">
                  <label
                    htmlFor="github-repo-input"
                    className="block text-[11px] font-semibold text-[var(--text-muted)]"
                  >
                    Repository &amp; Folder Path
                  </label>
                  <input
                    id="github-repo-input"
                    type="text"
                    value={githubRepoInput}
                    onChange={(e) => {
                      setGithubRepoInput(e.target.value);
                      setVerifiedRepoStatus(null);
                    }}
                    placeholder="username/ee-notes/notes"
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </div>
                <div className="sm:col-span-4 space-y-1">
                  <label
                    htmlFor="github-branch-input"
                    className="block text-[11px] font-semibold text-[var(--text-muted)]"
                  >
                    Branch (optional)
                  </label>
                  <input
                    id="github-branch-input"
                    type="text"
                    value={githubBranchInput}
                    onChange={(e) => setGithubBranchInput(e.target.value)}
                    placeholder="main"
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="github-pat-input"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]"
                  >
                    <KeyRound className="h-3 w-3" />
                    <span>Personal Access Token (session memory only)</span>
                  </label>
                  {githubToken && (
                    <button
                      type="button"
                      onClick={() => {
                        setGithubToken('');
                        setVerifiedRepoStatus(null);
                      }}
                      className="cursor-pointer text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap"
                    >
                      Clear token
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      id="github-pat-input"
                      type={showGithubToken ? 'text' : 'password'}
                      autoComplete="off"
                      spellCheck={false}
                      value={githubToken}
                      onChange={(e) => {
                        setGithubToken(e.target.value);
                        setVerifiedRepoStatus(null);
                      }}
                      placeholder="Paste your GitHub Personal Access Token (needed to push or read private repos)"
                      className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-3 pr-9 py-1.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGithubToken((v) => !v)}
                      aria-label={showGithubToken ? 'Hide personal access token' : 'Show personal access token'}
                      className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      {showGithubToken ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={syncBusy || !githubRepoInput.trim()}
                    onClick={handleVerifyGitHubRepo}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Verify</span>
                  </button>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Needs <span className="font-mono">Contents: Read &amp; write</span> (fine-grained) or{' '}
                  <span className="font-mono">repo</span> scope. Kept in memory for this session only and never written to browser storage.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end pt-1 border-t border-[var(--border-subtle)]">
                <div className="sm:col-span-6 space-y-1">
                  <span className="block text-[11px] font-semibold text-[var(--text-muted)]">
                    Export Scope
                  </span>
                  <div
                    role="group"
                    aria-label="GitHub export scope"
                    className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1"
                  >
                    {(
                      [
                        { id: 'current', label: 'Current Note' },
                        { id: 'course', label: `${courseCatalog.code} (${courseNotes.length})` },
                        { id: 'all', label: `All (${notes.length})` },
                      ] as const
                    ).map((opt) => {
                      const active = githubExportScope === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setGithubExportScope(opt.id)}
                          aria-pressed={active}
                          className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                            active
                              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-6 space-y-1">
                  <label
                    htmlFor="github-commit-msg"
                    className="block text-[11px] font-semibold text-[var(--text-muted)]"
                  >
                    Commit Message (optional)
                  </label>
                  <input
                    id="github-commit-msg"
                    type="text"
                    value={githubCommitMessage}
                    onChange={(e) => setGithubCommitMessage(e.target.value)}
                    placeholder={`Sync ${courseCatalog.code} study notes`}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={syncBusy || !githubRepoInput.trim() || !githubToken.trim()}
                  onClick={handlePushToGitHub}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{syncBusy ? 'Syncing...' : 'Export & Push to GitHub'}</span>
                </button>
                <button
                  type="submit"
                  disabled={syncBusy || !githubRepoInput.trim()}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Pull &amp; Render from GitHub</span>
                </button>
              </div>
            </form>

            {/* Local Folder Sync */}
            <div className="xl:col-span-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-4 space-y-3">
              <div className="text-xs font-bold text-[var(--text-primary)]">
                Local Folder / Working Directory
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Write <span className="font-mono">.md</span> files directly to a local folder, or
                select an existing folder of Markdown notes to parse and render in the workspace.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => handleSyncToLocalFolder('all')}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <FolderSync className="h-3.5 w-3.5" />
                  <span>Push All to Folder</span>
                </button>
                <button
                  type="button"
                  disabled={syncBusy || notes.length === 0}
                  onClick={() => handleExportSingleFile('all')}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>All as 1 .md</span>
                </button>
                <button
                  type="button"
                  disabled={exportBusy || notes.length === 0}
                  onClick={() => handleExportIndividualFiles('all')}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Files className="h-3.5 w-3.5" />
                  <span>All Individual .md</span>
                </button>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={handleReadFromLocalFolder}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Load Folder (.md)</span>
                </button>
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => fileUploadRef.current?.click()}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Import .md Files</span>
                </button>
              </div>
            </div>
          </div>

          {syncStatus && (
            <div
              role="status"
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                syncStatus.kind === 'success'
                  ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                  : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {syncStatus.kind === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                )}
                <span>{syncStatus.text}</span>
              </div>
              {syncStatus.linkUrl && (
                <a
                  href={syncStatus.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline hover:opacity-80 whitespace-nowrap shrink-0"
                >
                  <span>{syncStatus.linkLabel ?? 'Open on GitHub'}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}
        </section>
      )}

      {notesWorkspaceMode === 'flashcards' ? (
        <NotesFlashcardDeck
          courseCode={courseCatalog.code}
          accentButtonClass={courseRelations.accentButtonClass}
          courseNotes={courseNotes}
          filteredNotes={filteredNotes}
          activeDraftNote={activeDraftNote}
          onBackToEditor={(noteId) => {
            if (noteId) {
              const target = courseNotes.find((n) => n.id === noteId);
              if (target) loadNoteIntoDraft(target);
            }
            setNotesWorkspaceMode('editor');
          }}
        />
      ) : (
      /* Main 2-Column Notes Workspace (expands to full width in Full Preview) */
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar: Search, Course Topic & Tag Filter Bar + Saved Notes */}
        {!isFullPreview && (
        <aside className="lg:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3.5">
          {/* Search & Filter Controls Above Notes List */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${courseCatalog.code} notes, topics, or #tags...`}
                aria-label="Search Markdown notes by title, content, topic, or tag"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] pl-8 pr-8 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="cursor-pointer absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Course Topic Filter */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="notes-topic-filter"
                  className="text-[11px] font-semibold text-[var(--text-muted)]"
                >
                  Course Topic
                </label>
                <button
                  type="button"
                  onClick={() => setOnlyHighlighted((v) => !v)}
                  aria-pressed={onlyHighlighted}
                  className={`cursor-pointer inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    onlyHighlighted
                      ? 'border-amber-400 dark:border-amber-600 bg-amber-100/80 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Highlighter className="h-3 w-3" />
                  <span>Highlighted ({highlightedCount})</span>
                </button>
              </div>

              <select
                id="notes-topic-filter"
                value={selectedTopicFilter}
                onChange={(e) => setSelectedTopicFilter(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              >
                <option value="all">
                  All {courseCatalog.code} Topics ({courseNotes.length})
                </option>
                <option value="general">
                  General Course Notes (
                  {courseNotes.filter((n) => n.topicId === 'general').length})
                </option>
                {groupedTopics.map(([modLabel, topics]) => (
                  <optgroup key={modLabel} label={modLabel}>
                    {topics.map((t) => {
                      const count = courseNotes.filter((n) => n.topicId === t.id).length;
                      return (
                        <option key={t.id} value={t.id}>
                          {t.title} ({count})
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>
            </div>

            {/* Custom Tag Filter Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
                  <Tag className="h-3 w-3" />
                  <span>Filter by Tag</span>
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="cursor-pointer text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    Reset filters
                  </button>
                )}
              </div>

              {availableTags.length > 0 ? (
                <div
                  role="group"
                  aria-label="Filter notes by custom tag"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedTagFilter('all')}
                    aria-pressed={selectedTagFilter === 'all'}
                    className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      selectedTagFilter === 'all'
                        ? 'border-sky-600 dark:border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    All Tags
                  </button>
                  {availableTags.map(({ tag, count }) => {
                    const active = selectedTagFilter === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSelectedTagFilter(active ? 'all' : tag)}
                        aria-pressed={active}
                        className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                          active
                            ? 'border-sky-600 dark:border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 font-semibold'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        #{tag} ({count})
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Add custom tags to a note in the editor to filter here.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)] tabular-nums">
            <span>
              Showing {filteredNotes.length} of {courseNotes.length} note
              {courseNotes.length === 1 ? '' : 's'}
            </span>
            {selectedTagFilter !== 'all' && (
              <span className="font-medium text-sky-700 dark:text-sky-400">
                #{selectedTagFilter}
              </span>
            )}
          </div>

          <div>
            {filteredNotes.length === 0 ? (
              <div className="py-6 text-center space-y-3">
                <FileText className="h-7 w-7 mx-auto text-[var(--text-muted)] opacity-60" />
                <div className="text-xs text-[var(--text-muted)] px-2">
                  {courseNotes.length === 0
                    ? `No saved notes for ${courseCatalog.code} yet. Pick a topic to create your first Markdown note.`
                    : 'No saved notes match your current search, topic, or tag filter.'}
                </div>
                {hasActiveFilters && courseNotes.length > 0 && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
                  >
                    Clear active filters
                  </button>
                )}
                {courseNotes.length === 0 && courseTopics.length > 0 && (
                  <div className="flex flex-col gap-1.5 pt-2 text-left">
                    <span className="text-[11px] font-semibold text-[var(--text-muted)] px-1">
                      Quick-start a topic note:
                    </span>
                    {courseTopics.slice(0, 4).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => startNewNoteForTopic(t.id)}
                        className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-left text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] transition-colors truncate"
                      >
                        + {t.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
                {filteredNotes.map((note) => {
                  const isActive = selectedNoteId === note.id;
                  const topicTitle =
                    note.topicId === 'general'
                      ? 'General Course Note'
                      : KNOWLEDGE_NODE_MAP[note.topicId]?.title ?? note.topicId;
                  const noteTags = normalizeNoteTags(note.tags);

                  return (
                    <div
                      key={note.id}
                      className={`rounded-lg border p-3 transition-colors ${
                        isActive
                          ? 'border-sky-600 dark:border-sky-500 bg-sky-50/60 dark:bg-sky-950/30'
                          : note.isHighlighted
                          ? 'border-amber-300 dark:border-amber-700/70 bg-amber-50/50 dark:bg-amber-950/20 hover:bg-amber-50/80 dark:hover:bg-amber-950/35'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-muted)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => loadNoteIntoDraft(note)}
                          className="cursor-pointer flex-1 text-left min-w-0"
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                            {note.isHighlighted && (
                              <Highlighter className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            )}
                            <span className="truncate">{note.title}</span>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] truncate tabular-nums">
                            <span className="truncate">{topicTitle}</span>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0">{formatNoteDate(note.updatedAt)}</span>
                          </div>
                          {noteTags.length > 0 && (
                            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                              {noteTags.map((tag, idx) => (
                                <React.Fragment key={tag}>
                                  {idx > 0 && <span aria-hidden="true">·</span>}
                                  <span
                                    className={
                                      selectedTagFilter === tag
                                        ? 'font-semibold text-sky-700 dark:text-sky-400'
                                        : undefined
                                    }
                                  >
                                    #{tag}
                                  </span>
                                </React.Fragment>
                              ))}
                            </div>
                          )}
                        </button>

                        {confirmDeleteId === note.id ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleConfirmDelete(note.id)}
                              className="cursor-pointer rounded bg-rose-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="cursor-pointer rounded border border-[var(--border-strong)] px-2 py-1 text-[10px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] whitespace-nowrap"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(note.id)}
                            aria-label={`Delete note ${note.title}`}
                            title="Delete note"
                            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
        )}

        {/* Right Workspace: Topic Association + Markdown Editor & Preview */}
        <section
          className={`${
            isFullPreview ? 'lg:col-span-12' : 'lg:col-span-8'
          } rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5`}
        >
          {/* Topic Association & Title (compact in Full Preview reading mode) */}
          {!isFullPreview && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-6 space-y-1">
              <label
                htmlFor="note-title-input"
                className="block text-[11px] font-semibold text-[var(--text-muted)]"
              >
                Note Title
              </label>
              <input
                id="note-title-input"
                type="text"
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                  setHasUnsavedChanges(true);
                }}
                placeholder={`e.g., ${courseTopics[0]?.title ?? 'Key Equations & Derivations'}`}
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>

            <div className="md:col-span-4 space-y-1">
              <label
                htmlFor="note-topic-select"
                className="block text-[11px] font-semibold text-[var(--text-muted)]"
              >
                Associated {courseCatalog.code} Topic
              </label>
              <select
                id="note-topic-select"
                value={draftTopicId}
                onChange={(e) => {
                  setDraftTopicId(e.target.value);
                  setHasUnsavedChanges(true);
                }}
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              >
                <option value="general">General {courseCatalog.code} Note</option>
                {groupedTopics.map(([modLabel, topics]) => (
                  <optgroup key={modLabel} label={modLabel}>
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={() => {
                  setDraftHighlighted((v) => !v);
                  setHasUnsavedChanges(true);
                }}
                aria-pressed={draftHighlighted}
                className={`cursor-pointer w-full inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  draftHighlighted
                    ? 'border-amber-400 dark:border-amber-600 bg-amber-100/80 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Highlighter className="h-3.5 w-3.5 shrink-0" />
                <span>{draftHighlighted ? 'Highlighted' : 'Highlight'}</span>
              </button>
            </div>
          </div>
          )}

          {/* Custom Tags & Topic Context (hidden in distraction-free Full Preview) */}
          {!isFullPreview && (
          <>
          {/* Custom Tags Editor Row */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="note-tag-input"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]"
              >
                <Tag className="h-3 w-3" />
                <span>Custom Tags</span>
              </label>
              {availableTags.some((item) => !draftTags.includes(item.tag)) && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-[var(--text-muted)]">Quick add:</span>
                  {availableTags
                    .filter((item) => !draftTags.includes(item.tag))
                    .slice(0, 4)
                    .map((item) => (
                      <button
                        key={item.tag}
                        type="button"
                        onClick={() => addDraftTags(item.tag)}
                        className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
                      >
                        + #{item.tag}
                      </button>
                    ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-3 py-2">
              {draftTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => removeDraftTag(tag)}
                  title={`Remove tag #${tag}`}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-xs font-medium text-[var(--text-primary)] hover:border-rose-400 dark:hover:border-rose-700 hover:text-rose-700 dark:hover:text-rose-300 whitespace-nowrap shrink-0"
                >
                  <span>#{tag}</span>
                  <X className="h-3 w-3 opacity-70" />
                </button>
              ))}
              <input
                id="note-tag-input"
                type="text"
                value={tagInput}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.includes(',')) {
                    addDraftTags(val);
                  } else {
                    setTagInput(val);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addDraftTags(tagInput);
                  } else if (e.key === 'Backspace' && !tagInput && draftTags.length > 0) {
                    removeDraftTag(draftTags[draftTags.length - 1]);
                  }
                }}
                placeholder="Add tag (press Enter or comma, e.g. exam-core, lab-2)..."
                className="flex-1 min-w-[180px] bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              {tagInput.trim() && (
                <button
                  type="button"
                  onClick={() => addDraftTags(tagInput)}
                  className="cursor-pointer rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
                >
                  Add Tag
                </button>
              )}
            </div>
          </div>

          {/* Linked Topic Context Strip */}
          {linkedTopic && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Linked Syllabus Topic: {linkedTopic.title}
                  <span className="font-normal text-[var(--text-muted)]">
                    {' '}
                    · {linkedTopic.moduleLabel}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  {linkedTopic.keyFormula && (
                    <button
                      type="button"
                      onClick={() =>
                        insertSnippet(`\n$$\n${linkedTopic.keyFormula}\n$$\n`)
                      }
                      className="cursor-pointer font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
                    >
                      Insert Formula Block
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onInspectTopic(linkedTopic.id)}
                    className="cursor-pointer inline-flex items-center gap-1 font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline whitespace-nowrap"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Inspect Topic</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onJumpToTopic(activeCourse, linkedTopic.id)}
                    className="cursor-pointer inline-flex items-center gap-1 font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Study Sprint</span>
                  </button>
                </div>
              </div>
              {linkedTopic.keyFormula && (
                <div className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                  {highlightTexTokens(linkedTopic.keyFormula, 'linked-topic')}
                </div>
              )}
            </div>
          )}
          </>
          )}

          {/* Markdown Toolbar & Mode Switch */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[var(--border-subtle)] py-2.5">
            {isFullPreview ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                <Eye className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                <span className="font-semibold text-[var(--text-secondary)]">
                  Full Markdown Preview
                </span>
                <span aria-hidden="true">·</span>
                <span>Press Esc or Ctrl+Shift+P to return to editor</span>
              </div>
            ) : (
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => insertSnippet('## ', '', 'Section Heading')}
                title="Insert Heading"
                className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
              >
                <Heading2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertSnippet('**', '**', 'bold text')}
                title="Bold"
                className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2.5 py-1 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
              >
                B
              </button>
              <button
                type="button"
                onClick={() => insertSnippet('*', '*', 'italic text')}
                title="Italic"
                className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2.5 py-1 text-xs italic text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
              >
                I
              </button>
              <button
                type="button"
                onClick={() => insertSnippet('==', '==', 'highlighted key insight')}
                title="Highlight selected text (==text==)"
                className="cursor-pointer inline-flex items-center gap-1 rounded border border-amber-300 dark:border-amber-700/70 bg-amber-100/70 dark:bg-amber-950/40 px-2 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-200/80 dark:hover:bg-amber-950/70"
              >
                <Highlighter className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Highlight</span>
              </button>
              <button
                type="button"
                onClick={() => insertSnippet('`', '`', 'formula')}
                title="Inline Code / Formula"
                className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
              >
                <Code className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertSnippet('\n- ', '', 'Key point')}
                title="Bullet List"
                className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertSnippet('\n- [ ] ', '', 'Practice problem')}
                title="Checklist Item"
                className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
              >
                <ListChecks className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertSnippet('\n> ', '', 'Important exam note')}
                title="Blockquote"
                className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
              >
                <Quote className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openFormulaStudio()}
                title="Open Engineering Formula Studio ($$...$$)"
                className={`cursor-pointer inline-flex items-center gap-1 rounded border px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeComposer === 'formula'
                    ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Sigma className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Formula</span>
              </button>
              <button
                type="button"
                onClick={openTableBuilder}
                title="Open Interactive Table Builder"
                className={`cursor-pointer inline-flex items-center gap-1 rounded border px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeComposer === 'table'
                    ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Table className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Table</span>
              </button>
            </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {(editorMode === 'write' || editorMode === 'split') && !isFullPreview && (
                <button
                  type="button"
                  onClick={() => setSyntaxHighlightEnabled((v) => !v)}
                  aria-pressed={syntaxHighlightEnabled}
                  title="Toggle TeX formula & Markdown syntax highlighting in the editor"
                  className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    syntaxHighlightEnabled
                      ? 'border-sky-500/60 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>Formula Syntax</span>
                </button>
              )}

              <div
                role="tablist"
                aria-label="Markdown editor view mode"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1"
              >
                {(
                  [
                    { id: 'write', label: 'Write', Icon: FileText },
                    { id: 'split', label: 'Split', Icon: SplitSquareHorizontal },
                    { id: 'preview', label: 'Preview', Icon: Eye },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = editorMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setEditorMode(id);
                        if (id !== 'preview') {
                          setIsFullPreview(false);
                        }
                      }}
                      className={`cursor-pointer inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={toggleFullPreview}
                aria-pressed={isFullPreview}
                title="Toggle Full-Width Markdown Preview (Ctrl+Shift+P)"
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  isFullPreview
                    ? 'border-sky-600 dark:border-sky-500 bg-sky-600 text-white'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isFullPreview ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span>Exit Full Preview</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span>Full Preview</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {activeComposer === 'formula' && (
            <FormulaStudioPanel
              initialTex={studioInitialTex}
              onInsertBlock={handleInsertFormulaBlock}
              onInsertInline={handleInsertFormulaInline}
              onClose={() => setActiveComposer('none')}
            />
          )}

          {activeComposer === 'table' && (
            <TableBuilderPanel
              initialTable={builderInitialTable}
              onLoadTableAtCursor={handleLoadTableAtCursor}
              onApplyTable={handleApplyTable}
              onClose={() => {
                setActiveComposer('none');
                setBuilderInitialTable(null);
              }}
            />
          )}

          {/* Editor + Live Preview Grid */}
          <div
            className={`grid gap-4 ${
              !isFullPreview && editorMode === 'split'
                ? 'grid-cols-1 xl:grid-cols-2'
                : 'grid-cols-1'
            }`}
          >
            {!isFullPreview && (editorMode === 'write' || editorMode === 'split') && (
              <div className="space-y-1.5">
                <label htmlFor="markdown-note-textarea" className="sr-only">
                  Markdown study note content
                </label>
                {syntaxHighlightEnabled ? (
                  <div className="relative w-full min-h-[380px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] focus-within:ring-2 focus-within:ring-sky-500/40 overflow-hidden">
                    <pre
                      ref={editorBackdropRef}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 m-0 overflow-y-auto whitespace-pre-wrap break-words p-3.5 font-mono text-xs leading-6 text-[var(--text-primary)] select-none"
                    >
                      {draftContent ? (
                        <>
                          {highlightedEditorNodes}
                          {draftContent.endsWith('\n') ? '\n' : null}
                        </>
                      ) : null}
                    </pre>
                    <textarea
                      id="markdown-note-textarea"
                      ref={textareaRef}
                      rows={16}
                      spellCheck={false}
                      value={draftContent}
                      onScroll={(e) => syncEditorBackdropScroll(e.currentTarget)}
                      onChange={(e) => {
                        setDraftContent(e.target.value);
                        setHasUnsavedChanges(true);
                        syncEditorBackdropScroll(e.currentTarget);
                      }}
                      placeholder={
                        'Write Markdown study notes here...\n\n# Key Equations\n- Use $$...$$ for display formula blocks and $...$ for inline math\n- Use | Col 1 | Col 2 | tables or click Table / Formula above\n- Use ==text== to highlight critical takeaways'
                      }
                      className="relative z-10 block w-full min-h-[380px] overflow-y-auto bg-transparent p-3.5 font-mono text-xs leading-6 text-transparent caret-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none resize-y selection:bg-sky-500/25"
                    />
                  </div>
                ) : (
                  <textarea
                    id="markdown-note-textarea"
                    ref={textareaRef}
                    rows={16}
                    value={draftContent}
                    onChange={(e) => {
                      setDraftContent(e.target.value);
                      setHasUnsavedChanges(true);
                    }}
                    placeholder={
                      'Write Markdown study notes here...\n\n# Key Equations\n- Use $$...$$ for display formula blocks and $...$ for inline math\n- Use | Col 1 | Col 2 | tables or click Table / Formula above\n- Use ==text== to highlight critical takeaways'
                    }
                    className="w-full min-h-[380px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] p-3.5 font-mono text-xs leading-6 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-sky-500/40 resize-y"
                  />
                )}
              </div>
            )}

            {(isFullPreview || editorMode === 'preview' || editorMode === 'split') && (
              <div
                className={`rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] ${
                  isFullPreview
                    ? 'p-6 sm:p-8'
                    : 'min-h-[380px] max-h-[540px] overflow-y-auto p-4'
                }`}
              >
                {isFullPreview ? (
                  <div className="mx-auto max-w-4xl space-y-6">
                    <div className="border-b border-[var(--border-subtle)] pb-4 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] text-balance">
                            {draftTitle.trim() || `${courseCatalog.code} Study Note`}
                          </h2>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)] tabular-nums">
                            <span className="font-semibold text-[var(--text-secondary)]">
                              {courseCatalog.code}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {linkedTopic ? linkedTopic.title : 'General Course Note'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{wordCount} words</span>
                            <span aria-hidden="true">·</span>
                            <span>{extractedFormulas.length} formula{extractedFormulas.length === 1 ? '' : 's'}</span>
                            {draftTags.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[var(--text-secondary)]">
                                  {draftTags.map((t) => `#${t}`).join(' ')}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setIsFullPreview(false);
                              setEditorMode('write');
                            }}
                            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] whitespace-nowrap"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Edit Markdown</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsFullPreview(false);
                              setEditorMode('split');
                            }}
                            className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] whitespace-nowrap"
                          >
                            <SplitSquareHorizontal className="h-3.5 w-3.5" />
                            <span>Split View</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <MarkdownRenderer markdown={draftContent} />
                  </div>
                ) : (
                  <>
                    <div className="mb-3 pb-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                      <span>Rendered Preview</span>
                      <span>
                        {wordCount} words · {extractedFormulas.length} formula{extractedFormulas.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <MarkdownRenderer markdown={draftContent} />
                  </>
                )}
              </div>
            )}
          </div>

          {/* Detected Formulas Strip (TeX syntax highlighted; click to load in Formula Studio) */}
          {extractedFormulas.length > 0 && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[var(--text-secondary)] tabular-nums">
                  Detected Formulas ({extractedFormulas.length})
                </span>
                <span className="text-[var(--text-muted)]">
                  Click any expression to inspect or edit in Formula Studio
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {extractedFormulas.slice(0, 12).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (isFullPreview) {
                        setIsFullPreview(false);
                        setEditorMode('split');
                      }
                      openFormulaStudio(item.tex);
                    }}
                    title={`Line ${item.line} (${item.kind}) — Open in Formula Studio`}
                    className="cursor-pointer inline-flex items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-left hover:border-sky-500/60 hover:bg-[var(--bg-surface-muted)] transition-colors max-w-full"
                  >
                    <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums shrink-0">
                      {item.kind === 'block' ? '$$' : '$'} L{item.line}
                    </span>
                    <code className="font-mono text-[11px] truncate max-w-[260px] text-[var(--text-primary)]">
                      {highlightTexTokens(item.tex.replace(/\s+/g, ' '), item.id)}
                    </code>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Footer Save Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
            <div className="text-xs text-[var(--text-muted)] tabular-nums">
              {hasUnsavedChanges ? (
                <span className="font-semibold text-amber-700 dark:text-amber-300">
                  Unsaved changes · Click Save Note to persist locally
                </span>
              ) : selectedNoteId ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-medium">
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    Saved locally
                    {justSavedAt ? ` at ${formatNoteDate(justSavedAt)}` : ''}
                  </span>
                </span>
              ) : (
                <span>Ready to write a new {courseCatalog.code} note</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!draftContent.trim() && !draftTitle.trim()}
                onClick={handleExportCurrentNote}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download .md</span>
              </button>

              <button
                type="button"
                onClick={handleSaveCurrent}
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${courseRelations.accentButtonClass}`}
              >
                <Save className="h-3.5 w-3.5" />
                <span>{selectedNoteId ? 'Save Changes' : 'Save Note'}</span>
              </button>
            </div>
          </div>
        </section>
      </div>
      )}
    </div>
  );
};
