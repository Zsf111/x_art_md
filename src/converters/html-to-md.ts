import TurndownService from 'turndown';

const td = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  emDelimiter: '*',
});

// Remove link hrefs that are just t.co tracking URLs — keep the text
td.addRule('tco-links', {
  filter: (node, options) => {
    return (
      node.nodeName === 'A' &&
      (node as HTMLElement).getAttribute('href')?.includes('t.co') === true
    );
  },
  replacement: (content) => content,
});

export function htmlToMarkdown(html: string): string {
  return td.turndown(html);
}
