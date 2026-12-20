import type { DraftJSContent } from '../types/api.js';
import { parseDraft } from '../parsers/draftjs.js';
import { renderMarkdown } from '../renderers/markdown.js';

export function draftjsToMarkdown(content: DraftJSContent): string {
  return renderMarkdown(parseDraft(content));
}
