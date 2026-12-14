import { KNOWLEDGE_NODE_MAP } from '../data/knowledgeGraphData';
import { CourseId } from '../types/ece433';
import { StudyNote } from '../types/notes';

export type FlashcardKind = 'definition' | 'bullet' | 'highlight' | 'table';

export interface GeneratedFlashcard {
  id: string;
  noteId: string;
  noteTitle: string;
  course: CourseId;
  topicId: string;
  topicTitle: string;
  kind: FlashcardKind;
  section: string;
  prompt: string;
  answer: string;
}

function stripMarkdownDecorators(text: string): string {
  return text
    .replace(/==/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

function stripFrontmatter(raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n[\s\S]*?\n---\n?([\s\S]*)$/);
  return match ? match[1] : normalized;
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparatorRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseDefinitionFromText(rawText: string): { term: string; definition: string } | null {
  const text = rawText.trim();

  // Pattern 1: **Term:** Definition or **Term**: Definition
  const boldColon = text.match(/^(?:==)?\*\*([^*\n]{2,80}?):?\*\*\s*:?\s+(.+)$/);
  if (boldColon) {
    const term = stripMarkdownDecorators(boldColon[1]).replace(/:$/, '').trim();
    const definition = boldColon[2].replace(/==$/, '').trim();
    if (term.length >= 2 && definition.length >= 4) {
      return { term, definition };
    }
  }

  // Pattern 2: **Term** — Definition or **Term** - Definition
  const boldDash = text.match(/^(?:==)?\*\*([^*\n]{2,80}?)\*\*\s+[—–-]{1,2}\s+(.+)$/);
  if (boldDash) {
    const term = stripMarkdownDecorators(boldDash[1]).trim();
    const definition = boldDash[2].replace(/==$/, '').trim();
    if (term.length >= 2 && definition.length >= 4) {
      return { term, definition };
    }
  }

  // Pattern 3: Plain Term: Definition (avoid URLs like http:// or https://)
  const plainColon = text.match(/^([A-Za-z0-9][^:\n]{1,55}?):\s+(.+)$/);
  if (plainColon) {
    const candidateTerm = stripMarkdownDecorators(plainColon[1]).trim();
    const definition = plainColon[2].trim();
    if (
      candidateTerm.length >= 2 &&
      !/^https?$/i.test(candidateTerm) &&
      candidateTerm.split(/\s+/).length <= 7 &&
      definition.length >= 6
    ) {
      return { term: candidateTerm, definition };
    }
  }

  return null;
}

export function extractFlashcardsFromNote(note: StudyNote): GeneratedFlashcard[] {
  const body = stripFrontmatter(note.content);
  const lines = body.split('\n');

  const topicTitle =
    note.topicId === 'general'
      ? 'General Course Note'
      : KNOWLEDGE_NODE_MAP[note.topicId]?.title ?? note.topicId;

  const cards: GeneratedFlashcard[] = [];
  const seenKeys = new Set<string>();

  const pushCard = (
    kind: FlashcardKind,
    section: string,
    prompt: string,
    answer: string
  ) => {
    const cleanAnswer = answer.trim();
    const cleanPrompt = prompt.trim();
    if (!cleanAnswer || !cleanPrompt) return;
    const dedupeKey = `${kind}:${stripMarkdownDecorators(cleanAnswer).toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);

    cards.push({
      id: `${note.id}::fc-${cards.length + 1}`,
      noteId: note.id,
      noteTitle: note.title,
      course: note.course,
      topicId: note.topicId,
      topicTitle,
      kind,
      section: section || note.title,
      prompt: cleanPrompt,
      answer: cleanAnswer,
    });
  };

  let inCodeFence = false;
  let currentSection = '';
  let bulletCountInSection = 0;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
      i += 1;
      continue;
    }

    if (inCodeFence || !trimmed) {
      i += 1;
      continue;
    }

    // Markdown heading updates context section
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      currentSection = stripMarkdownDecorators(headingMatch[2]);
      bulletCountInSection = 0;
      i += 1;
      continue;
    }

    // Markdown table block
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      isTableSeparatorRow(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed).map(stripMarkdownDecorators);
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const cells = splitTableRow(lines[i]);
        if (cells.length >= 2 && cells[0]) {
          const subject = stripMarkdownDecorators(cells[0]);
          const detailLines: string[] = [];
          for (let col = 1; col < cells.length; col += 1) {
            if (!cells[col]) continue;
            const colLabel = headers[col] || `Detail ${col}`;
            detailLines.push(`- **${colLabel}:** ${cells[col]}`);
          }
          if (subject && detailLines.length > 0) {
            const contextSuffix = currentSection ? ` (${currentSection})` : '';
            pushCard(
              'table',
              currentSection || note.title,
              `**${subject}** — What is its application & key property?${contextSuffix}`,
              detailLines.join('\n')
            );
          }
        }
        i += 1;
      }
      continue;
    }

    // Blockquote block
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const quoteText = quoteLines.join(' ').trim();
      if (quoteText.length >= 10) {
        const def = parseDefinitionFromText(quoteText);
        if (def) {
          pushCard(
            'definition',
            currentSection || note.title,
            `Explain **${def.term}**${currentSection ? ` (${currentSection})` : ''}`,
            def.definition
          );
        } else {
          const kind: FlashcardKind = quoteText.includes('==') ? 'highlight' : 'bullet';
          pushCard(
            kind,
            currentSection || note.title,
            `Key takeaway from **${currentSection || note.title}**`,
            quoteText
          );
        }
      }
      continue;
    }

    // Bullet or numbered list item
    const listMatch = trimmed.match(/^(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?(.+)$/);
    if (listMatch) {
      const itemText = listMatch[1].trim();
      const plainLength = stripMarkdownDecorators(itemText).length;
      if (plainLength >= 8) {
        const def = parseDefinitionFromText(itemText);
        if (def) {
          pushCard(
            'definition',
            currentSection || note.title,
            `Define **${def.term}**${currentSection ? ` (${currentSection})` : ''}`,
            def.definition
          );
        } else {
          bulletCountInSection += 1;
          const isHighlight = itemText.includes('==');
          const sectionBase = currentSection || note.title;
          const isQuestionHeading = sectionBase.endsWith('?');
          const prompt = isHighlight
            ? `Highlighted takeaway — **${sectionBase}**`
            : isQuestionHeading && bulletCountInSection === 1
            ? sectionBase
            : `${sectionBase} — Key Point ${bulletCountInSection}`;

          pushCard(
            isHighlight ? 'highlight' : 'bullet',
            sectionBase,
            prompt,
            itemText
          );
        }
      }
      i += 1;
      continue;
    }

    // Standalone paragraph definition or highlighted sentence
    const paragraphDef = parseDefinitionFromText(trimmed);
    if (paragraphDef) {
      pushCard(
        'definition',
        currentSection || note.title,
        `Define **${paragraphDef.term}**${currentSection ? ` (${currentSection})` : ''}`,
        paragraphDef.definition
      );
      i += 1;
      continue;
    }

    if (trimmed.includes('==') && stripMarkdownDecorators(trimmed).length >= 10) {
      pushCard(
        'highlight',
        currentSection || note.title,
        `Highlighted concept — **${currentSection || note.title}**`,
        trimmed
      );
    }

    i += 1;
  }

  return cards;
}

export function extractFlashcardsFromNotes(notes: StudyNote[]): GeneratedFlashcard[] {
  const allCards: GeneratedFlashcard[] = [];
  for (const note of notes) {
    allCards.push(...extractFlashcardsFromNote(note));
  }
  return allCards;
}
