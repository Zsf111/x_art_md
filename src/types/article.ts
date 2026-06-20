export interface ArticleAuthor {
  name: string;
  handle: string;
  avatarUrl?: string;
}

export interface Article {
  title?: string;
  author?: ArticleAuthor;
  publishedAt?: string;
  url: string;
  sourceType: 'ssr_html' | 'fxtwitter_article' | 'fxtwitter_text' | 'stdin';
  body: string;
  plainText?: string;
}
