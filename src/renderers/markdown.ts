import type { ArticleDocument, Inline } from '../types/document.js';

function fence(text: string, min: number) {
  let size = min;
  for (const match of text.matchAll(/`+/g)) size = Math.max(size, match[0].length + 1);
  return '`'.repeat(size);
}

function escapeText(text: string) {
  return text.replace(/[\\*`\[\]<>_]/g, '\\$&');
}

function renderInline(nodes: Inline[]): string {
  const styled = (node?: Inline) => node?.kind === 'text' && node.styles.length > 0;
  return nodes.map((node, i) => {
    if (node.kind !== 'text') {
      const url = node.url.replace(/[()]/g, '\\$&').replace(/ /g, '%20');
      const label = node.kind === 'image' ? '!' + '[' + escapeText(node.alt) : '[' + renderInline(node.children);
      return `${label}](${url})`;
    }
    const { text, styles } = node;
    if (!styles.length || !text.trim()) return escapeText(text);
    const html = styled(nodes[i-1]) || styled(nodes[i+1]);
    const raw = text.trim();
    let value = escapeText(raw);
    if (styles.includes('CODE')) {
      const ticks = fence(raw, 1);
      const pad = /^`|`$/.test(raw) ? ' ' : '';
      value = ticks + pad + raw + pad + ticks;
    }
    if (styles.includes('UNDERLINE')) value = '<u>' + value + '</u>';
    if (styles.includes('STRIKETHROUGH')) value = html ? '<del>' + value + '</del>' : '~~' + value + '~~';
    if (styles.includes('ITALIC')) value = html ? '<em>' + value + '</em>' : '*' + value + '*';
    if (styles.includes('BOLD')) value = html ? '<strong>' + value + '</strong>' : '**' + value + '**';
    return text.slice(0, text.indexOf(raw)) + value + text.slice(text.trimEnd().length);
  }).join('');
}

export function renderMarkdown(document: ArticleDocument): string {
  const groups: string[] = [];
  const levels: { count: number; width: number }[] = [];
  for (const block of document) {
    const text = 'children' in block ? renderInline(block.children) : '';
    if (block.kind === 'list') {
      const depth = Math.min(block.depth, levels.length);
      if (!levels.length) groups.push('');
      const count = block.ordered ? (levels[depth]?.count ?? 0) + 1 : 0;
      const marker = count ? count + '. ' : '- ';
      levels.length = depth;
      const indent = ' '.repeat(levels.reduce((n, l) => n + l.width, 0));
      levels.push({ count, width: marker.length });
      const i = groups.length - 1;
      groups[i] += (groups[i] ? '\n' : '') + indent + marker + text;
      continue;
    }
    levels.length = 0;
    switch (block.kind) {
      case 'heading': groups.push('#'.repeat(block.level) + ' ' + text); break;
      case 'quote': groups.push(text.replace(/^/gm, '> ')); break;
      case 'divider': groups.push('---'); break;
      case 'code': {
        const ticks = fence(block.text, 3);
        groups.push([ticks, block.text, ticks].join('\n'));
        break;
      }
      case 'markdown': groups.push(block.text.trimEnd()); break;
      case 'paragraph':
        if (text.trim()) groups.push(text.replace(/^(#{1,6}|[-+])(?=\s)/gm, '\\$1')
          .replace(/^(\d+)\.(?=\s)/gm, '$1\\.'));
    }
  }
  const body = groups.join('\n\n').trim();
  return body ? body + '\n' : '';
}
