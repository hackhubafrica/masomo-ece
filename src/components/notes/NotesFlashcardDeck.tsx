import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  FileText,
  Layers,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import { StudyNote } from '../../types/notes';
import {
  extractFlashcardsFromNotes,
  FlashcardKind,
  GeneratedFlashcard,
} from '../../utils/noteFlashcards';
import { MarkdownRenderer } from './MarkdownRenderer';

interface NotesFlashcardDeckProps {
  courseCode: string;
  accentButtonClass: string;
  courseNotes: StudyNote[];
  filteredNotes: StudyNote[];
  activeDraftNote: StudyNote | null;
  onBackToEditor: (noteId?: string) => void;
}

type FlashcardSourceScope = 'current' | 'filtered' | 'all';
type FlashcardKindFilter = 'all' | FlashcardKind;

const MASTERY_STORAGE_KEY = 'ece_notes_flashcard_mastery_v1';

interface FlashcardProgressMap {
  mastered: Record<string, boolean>;
  review: Record<string, boolean>;
}

function loadFlashcardProgress(): FlashcardProgressMap {
  try {
    const raw = window.localStorage.getItem(MASTERY_STORAGE_KEY);
    if (!raw) return { mastered: {}, review: {} };
    const parsed = JSON.parse(raw) as Partial<FlashcardProgressMap>;
    return {
      mastered: parsed.mastered && typeof parsed.mastered === 'object' ? parsed.mastered : {},
      review: parsed.review && typeof parsed.review === 'object' ? parsed.review : {},
    };
  } catch {
    return { mastered: {}, review: {} };
  }
}

function saveFlashcardProgress(progress: FlashcardProgressMap): void {
  try {
    window.localStorage.setItem(MASTERY_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

const KIND_LABELS: Record<FlashcardKind, string> = {
  definition: 'Definition',
  bullet: 'Bullet Point',
  highlight: 'Highlighted',
  table: 'Table Entry',
};

function cardStableKey(card: GeneratedFlashcard): string {
  return `${card.noteId}::${card.kind}::${card.prompt.slice(0, 60)}`;
}

export const NotesFlashcardDeck: React.FC<NotesFlashcardDeckProps> = ({
  courseCode,
  accentButtonClass,
  courseNotes,
  filteredNotes,
  activeDraftNote,
  onBackToEditor,
}) => {
  const [sourceScope, setSourceScope] = useState<FlashcardSourceScope>('all');
  const [kindFilter, setKindFilter] = useState<FlashcardKindFilter>('all');
  const [reviewOnly, setReviewOnly] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState<number>(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [progress, setProgress] = useState<FlashcardProgressMap>(loadFlashcardProgress);

  useEffect(() => {
    saveFlashcardProgress(progress);
  }, [progress]);

  const scopedNotes = useMemo(() => {
    if (sourceScope === 'current') {
      return activeDraftNote ? [activeDraftNote] : [];
    }
    if (sourceScope === 'filtered') {
      return filteredNotes;
    }
    return courseNotes;
  }, [sourceScope, activeDraftNote, filteredNotes, courseNotes]);

  const rawExtractedCards = useMemo(
    () => extractFlashcardsFromNotes(scopedNotes),
    [scopedNotes]
  );

  const kindCounts = useMemo(() => {
    const counts: Record<FlashcardKind, number> = {
      definition: 0,
      bullet: 0,
      highlight: 0,
      table: 0,
    };
    for (const card of rawExtractedCards) {
      counts[card.kind] += 1;
    }
    return counts;
  }, [rawExtractedCards]);

  const activeDeck = useMemo(() => {
    let list = rawExtractedCards;
    if (kindFilter !== 'all') {
      list = list.filter((c) => c.kind === kindFilter);
    }
    if (reviewOnly) {
      list = list.filter((c) => !progress.mastered[cardStableKey(c)]);
    }
    if (shuffleSeed > 0 && list.length > 1) {
      const copy = [...list];
      let seed = shuffleSeed;
      for (let idx = copy.length - 1; idx > 0; idx -= 1) {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        const swapIdx = seed % (idx + 1);
        const temp = copy[idx];
        copy[idx] = copy[swapIdx];
        copy[swapIdx] = temp;
      }
      return copy;
    }
    return list;
  }, [rawExtractedCards, kindFilter, reviewOnly, progress.mastered, shuffleSeed]);

  useEffect(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
  }, [sourceScope, kindFilter, reviewOnly, shuffleSeed, courseCode]);

  const safeIndex = activeDeck.length > 0 ? Math.min(currentIndex, activeDeck.length - 1) : 0;
  const currentCard = activeDeck[safeIndex];

  const masteredInDeckCount = useMemo(
    () =>
      rawExtractedCards.filter((c) => Boolean(progress.mastered[cardStableKey(c)])).length,
    [rawExtractedCards, progress.mastered]
  );

  const reviewInDeckCount = useMemo(
    () =>
      rawExtractedCards.filter(
        (c) =>
          Boolean(progress.review[cardStableKey(c)]) &&
          !progress.mastered[cardStableKey(c)]
      ).length,
    [rawExtractedCards, progress.review, progress.mastered]
  );

  const goNext = () => {
    if (activeDeck.length === 0) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % activeDeck.length);
  };

  const goPrev = () => {
    if (activeDeck.length === 0) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + activeDeck.length) % activeDeck.length);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((v) => !v);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (activeDeck.length > 0) {
          setIsFlipped(false);
          setCurrentIndex((prev) => (prev + 1) % activeDeck.length);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (activeDeck.length > 0) {
          setIsFlipped(false);
          setCurrentIndex((prev) => (prev - 1 + activeDeck.length) % activeDeck.length);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDeck.length]);

  const markCardMastered = (card: GeneratedFlashcard) => {
    const key = cardStableKey(card);
    setProgress((prev) => {
      const nextReview = { ...prev.review };
      delete nextReview[key];
      return {
        mastered: { ...prev.mastered, [key]: true },
        review: nextReview,
      };
    });
    if (activeDeck.length > 1) {
      setIsFlipped(false);
      setCurrentIndex((prev) => (prev + 1) % activeDeck.length);
    }
  };

  const markCardReview = (card: GeneratedFlashcard) => {
    const key = cardStableKey(card);
    setProgress((prev) => {
      const nextMastered = { ...prev.mastered };
      delete nextMastered[key];
      return {
        mastered: nextMastered,
        review: { ...prev.review, [key]: true },
      };
    });
    if (activeDeck.length > 1) {
      setIsFlipped(false);
      setCurrentIndex((prev) => (prev + 1) % activeDeck.length);
    }
  };

  const resetDeckProgress = () => {
    const keysToClear = new Set(rawExtractedCards.map(cardStableKey));
    setProgress((prev) => {
      const nextMastered = { ...prev.mastered };
      const nextReview = { ...prev.review };
      for (const k of keysToClear) {
        delete nextMastered[k];
        delete nextReview[k];
      }
      return { mastered: nextMastered, review: nextReview };
    });
    setReviewOnly(false);
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  const masteryPct =
    rawExtractedCards.length > 0
      ? Math.round((masteredInDeckCount / rawExtractedCards.length) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Deck Controls & Source Scope Bar */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">
              Extract From:
            </span>
            <div
              role="group"
              aria-label="Flashcard source notes scope"
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1"
            >
              {(
                [
                  { id: 'all', label: `All ${courseCode} (${courseNotes.length})` },
                  { id: 'filtered', label: `Filtered (${filteredNotes.length})` },
                  { id: 'current', label: 'Current Note' },
                ] as const
              ).map((opt) => {
                const active = sourceScope === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSourceScope(opt.id)}
                    aria-pressed={active}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShuffleSeed((s) => (s === 0 ? Date.now() % 99991 : 0))}
              aria-pressed={shuffleSeed > 0}
              className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                shuffleSeed > 0
                  ? 'border-sky-600 dark:border-sky-500 bg-sky-50 dark:bg-sky-950/35 text-sky-800 dark:text-sky-200'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>{shuffleSeed > 0 ? 'Shuffled' : 'Shuffle'}</span>
            </button>

            <button
              type="button"
              onClick={() => setReviewOnly((v) => !v)}
              aria-pressed={reviewOnly}
              disabled={rawExtractedCards.length === 0}
              className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-45 whitespace-nowrap shrink-0 tabular-nums ${
                reviewOnly
                  ? 'border-amber-500 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>
                Unmastered Only ({Math.max(0, rawExtractedCards.length - masteredInDeckCount)})
              </span>
            </button>

            {masteredInDeckCount + reviewInDeckCount > 0 && (
              <button
                type="button"
                onClick={resetDeckProgress}
                className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Deck</span>
              </button>
            )}
          </div>
        </div>

        {/* Card Kind Filter Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter flashcards by type">
            {(
              [
                { id: 'all', label: 'All Cards', count: rawExtractedCards.length },
                { id: 'definition', label: 'Definitions', count: kindCounts.definition },
                { id: 'bullet', label: 'Bullet Points', count: kindCounts.bullet },
                { id: 'highlight', label: 'Highlighted', count: kindCounts.highlight },
                { id: 'table', label: 'Tables', count: kindCounts.table },
              ] as const
            ).map((item) => {
              const active = kindFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setKindFilter(item.id)}
                  aria-pressed={active}
                  className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    active
                      ? 'border-sky-600 dark:border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label} ({item.count})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-xs text-[var(--text-muted)] tabular-nums shrink-0">
            <span>
              Mastered {masteredInDeckCount} / {rawExtractedCards.length} ({masteryPct}%)
            </span>
            {reviewInDeckCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 dark:text-amber-300 font-medium">
                  {reviewInDeckCount} flagged
                </span>
              </>
            )}
          </div>
        </div>
      </section>

      {activeDeck.length === 0 ? (
        <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-4">
          <FileText className="h-8 w-8 mx-auto text-[var(--text-muted)] opacity-65" />
          <div className="space-y-1 max-w-lg mx-auto">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              {rawExtractedCards.length === 0
                ? 'No extractable flashcards found in this scope'
                : reviewOnly
                ? 'All flashcards in this deck are mastered'
                : 'No flashcards match this card type filter'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {rawExtractedCards.length === 0
                ? 'Write notes with **Term:** Definition lines, bullet lists (- Key point), ==highlighted insights==, or Markdown tables to automatically build flashcards.'
                : reviewOnly
                ? 'Reset deck progress or toggle off Unmastered Only to review every card again.'
                : 'Select All Cards to study every extracted definition and bullet point.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {reviewOnly && (
              <button
                type="button"
                onClick={() => setReviewOnly(false)}
                className="cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] whitespace-nowrap"
              >
                Show All Cards
              </button>
            )}
            <button
              type="button"
              onClick={() => onBackToEditor()}
              className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap ${accentButtonClass}`}
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Return to Note Editor</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Stage: Active Interactive Flashcard */}
          <section className="lg:col-span-8 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
            {/* Progress Bar & Card Header */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-[var(--text-primary)]">
                    Card {safeIndex + 1} of {activeDeck.length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{KIND_LABELS[currentCard.kind]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-[260px]">{currentCard.noteTitle}</span>
                </div>

                <button
                  type="button"
                  onClick={() => onBackToEditor(currentCard.noteId)}
                  className="cursor-pointer inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Open Source Note</span>
                </button>
              </div>

              <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface-muted)] overflow-hidden">
                <div
                  className="h-full bg-sky-600 dark:bg-sky-500 transition-all duration-200"
                  style={{ width: `${Math.round(((safeIndex + 1) / activeDeck.length) * 100)}%` }}
                />
              </div>
            </div>

            {/* Interactive Flip Card */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setIsFlipped((v) => !v)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIsFlipped((v) => !v);
                }
              }}
              aria-label={isFlipped ? 'Flashcard answer side, click to show prompt' : 'Flashcard prompt side, click to reveal answer'}
              className={`cursor-pointer min-h-[290px] rounded-xl border p-6 flex flex-col justify-between transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500/50 ${
                isFlipped
                  ? 'border-sky-500/60 dark:border-sky-500/50 bg-[var(--bg-surface-subtle)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-muted)]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {isFlipped ? 'Answer' : 'Prompt'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{currentCard.topicTitle}</span>
                  {currentCard.section !== currentCard.noteTitle && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{currentCard.section}</span>
                    </>
                  )}
                </div>

                {progress.mastered[cardStableKey(currentCard)] ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                    <Check className="h-3.5 w-3.5" />
                    <span>Mastered</span>
                  </span>
                ) : progress.review[cardStableKey(currentCard)] ? (
                  <span className="font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                    Needs Review
                  </span>
                ) : null}
              </div>

              <div className="my-6 space-y-4">
                {!isFlipped ? (
                  <div className="text-base md:text-lg font-semibold text-[var(--text-primary)] leading-relaxed">
                    <MarkdownRenderer markdown={currentCard.prompt} />
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="text-xs font-medium text-[var(--text-muted)] border-b border-[var(--border-subtle)] pb-2.5">
                      <MarkdownRenderer markdown={currentCard.prompt} />
                    </div>
                    <div className="text-sm text-[var(--text-primary)]">
                      <MarkdownRenderer markdown={currentCard.answer} />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>
                  {isFlipped
                    ? 'Click card or press Space to view prompt'
                    : 'Click card or press Space to reveal answer'}
                </span>
                <span>Use Left / Right arrows to navigate</span>
              </div>
            </div>

            {/* Study Navigation & Self-Check Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={goPrev}
                  disabled={activeDeck.length <= 1}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Previous</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsFlipped((v) => !v)}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] whitespace-nowrap shrink-0"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{isFlipped ? 'Show Prompt' : 'Reveal Answer'}</span>
                </button>

                <button
                  type="button"
                  onClick={goNext}
                  disabled={activeDeck.length <= 1}
                  className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => markCardReview(currentCard)}
                  className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/35 px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/60 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Needs Review</span>
                </button>

                <button
                  type="button"
                  onClick={() => markCardMastered(currentCard)}
                  className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${accentButtonClass}`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Got It</span>
                </button>
              </div>
            </div>
          </section>

          {/* Right Deck Outline: Quick Jump List */}
          <aside className="lg:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
              <h2 className="text-xs font-bold text-[var(--text-primary)]">
                Extracted Deck Outline
              </h2>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {activeDeck.length} cards
              </span>
            </div>

            <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-0.5">
              {activeDeck.map((card, idx) => {
                const isSelected = idx === safeIndex;
                const key = cardStableKey(card);
                const isMastered = Boolean(progress.mastered[key]);
                const isFlagged = Boolean(progress.review[key]) && !isMastered;
                const previewText = card.prompt.replace(/\*\*|==|`/g, '');

                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setIsFlipped(false);
                    }}
                    className={`cursor-pointer w-full rounded-lg border p-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-sky-600 dark:border-sky-500 bg-sky-50/70 dark:bg-sky-950/30'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-muted)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] tabular-nums">
                      <span>
                        {String(idx + 1).padStart(2, '0')} · {KIND_LABELS[card.kind]}
                      </span>
                      {isMastered ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                          <Check className="h-3 w-3" />
                          <span>Mastered</span>
                        </span>
                      ) : isFlagged ? (
                        <span className="font-semibold text-amber-700 dark:text-amber-300">
                          Review
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-[var(--text-primary)] line-clamp-2">
                      {previewText}
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--text-muted)] truncate">
                      {card.noteTitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
