import type { DraftJSContent, DraftJSBlock, DraftJSEntity } from '../types/api.js';

interface Mark {
  start: number;
  end: number;
  open: string;
  close: string;
}

const STYLE_MAP: Record<string, { open: string; close: string }> = {
  BOLD: { open: '**', close: '**' },
  ITALIC: { open: '*', close: '*' },
  STRIKETHROUGH: { open: '~~', close: '~~' },
  CODE: { open: '`', close: '`' },
  UNDERLINE: { open: '<u>', close: '</u>' },
};

export function draftjsToMarkdown(content: DraftJSContent): string {
  const { blocks, entityMap } = content;

  if (!blocks || blocks.length === 0) return '';

  const output: string[] = [];
  let prevType = '';
  let orderedCount = 0;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const prev = i > 0 ? blocks[i - 1] : null;

    // Reset ordered list counter when not in a list or starting a new group
    if (block.type !== 'ordered-list-item') {
      orderedCount = 0;
    }
    if (block.type !== prev?.type || prev?.depth !== block.depth) {
      if (block.type === 'ordered-list-item') orderedCount = 0;
    }

    const text = applyInlineStyles(block, entityMap);
    const line = formatBlock(block, text, () => {
      orderedCount++;
      return orderedCount;
    });

    output.push(line);

    prevType = block.type;
  }

  return output.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function applyInlineStyles(block: DraftJSBlock, entityMap: Record<string, DraftJSEntity>): string {
  const marks: Mark[] = [];

  // Collect inline style marks
  for (const range of block.inlineStyleRanges) {
    const def = STYLE_MAP[range.style];
    if (def) {
      marks.push({
        start: range.offset,
        end: range.offset + range.length,
        open: def.open,
        close: def.close,
      });
    }
  }

  // Collect entity marks
  for (const range of block.entityRanges) {
    const entity = entityMap[String(range.key)];
    if (!entity) continue;

    const entityMark = getEntityMark(entity);
    if (entityMark) {
      marks.push({
        start: range.offset,
        end: range.offset + range.length,
        ...entityMark,
      });
    }
  }

  // Sort marks by start position, then by length desc (innermost first)
  marks.sort((a, b) => a.start - b.start || b.end - a.end);

  // Build character-by-character with markers
  const chars = [...block.text];
  let result = '';

  for (let i = 0; i <= chars.length; i++) {
    // Close marks ending at this position (in reverse order = outermost first)
    const closing = marks.filter((m) => m.end === i).reverse();
    for (const m of closing) {
      result += m.close;
    }

    // Open marks starting at this position
    const opening = marks.filter((m) => m.start === i);
    for (const m of opening) {
      result += m.open;
    }

    if (i < chars.length) {
      result += chars[i];
    }
  }

  return result;
}

function getEntityMark(entity: DraftJSEntity): { open: string; close: string } | null {
  switch (entity.type) {
    case 'LINK': {
      const url = String(entity.data.url || '');
      const escapedUrl = url.replace(/[()]/g, '\\$&');
      return { open: '[', close: `](${escapedUrl})` };
    }
    case 'IMAGE': {
      const src = String(entity.data.src || '');
      const alt = String(entity.data.alt || '');
      const escapedSrc = src.replace(/[()]/g, '\\$&');
      return { open: `![${alt}](`, close: `${escapedSrc})` };
    }
    default:
      return null;
  }
}

function formatBlock(
  block: DraftJSBlock,
  text: string,
  nextOrdered: () => number
): string {
  const depth = block.depth || 0;
  const indent = '  '.repeat(depth);

  switch (block.type) {
    case 'header-one':
      return `# ${text}`;
    case 'header-two':
      return `## ${text}`;
    case 'header-three':
      return `### ${text}`;
    case 'header-four':
      return `#### ${text}`;
    case 'header-five':
      return `##### ${text}`;
    case 'header-six':
      return `###### ${text}`;
    case 'blockquote':
      return `${indent}> ${text}`;
    case 'code-block':
      return `\`\`\`${indent}\n${text}\n\`\`\``;
    case 'unordered-list-item':
      return `${indent}- ${text}`;
    case 'ordered-list-item':
      return `${indent}${nextOrdered()}. ${text}`;
    case 'atomic':
      return formatAtomic(block);
    case 'unstyled':
    default:
      return text || '';
  }
}

function formatAtomic(block: DraftJSBlock): string {
  // Atomic blocks often have no text — check data for image/media
  if (block.data?.url) {
    return `![${block.data.alt || ''}](${block.data.url})`;
  }
  return '';
}
