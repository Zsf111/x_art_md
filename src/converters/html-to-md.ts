import TurndownService from 'turndown';

const td = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  emDelimiter: '*',
});

// Remove link hrefs that are just t.co tracking URLs — keep the text
td.addRule('tco-links', {
  filter: (node) => {
    if (node.nodeName !== 'A') return false;
    const href = node.getAttribute('href') || '';
    return URL.parse(href, 'https://x.com')?.hostname === 't.co';
  },
  replacement: (content) => content,
});

export function htmlToMarkdown(html: string): string {
  return td.turndown(html);
}
