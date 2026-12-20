export type Inline =
  | { kind: 'text'; text: string; styles: string[] }
  | { kind: 'link'; url: string; children: Inline[] }
  | { kind: 'image'; url: string; alt: string };

export type DocumentBlock =
  | { kind: 'paragraph' | 'quote'; children: Inline[] }
  | { kind: 'heading'; level: number; children: Inline[] }
  | { kind: 'list'; ordered: boolean; depth: number; children: Inline[] }
  | { kind: 'code' | 'markdown'; text: string }
  | { kind: 'divider' };

export type ArticleDocument = DocumentBlock[];
