// --- DraftJS types (from FixTweet article content) ---

export interface DraftJSBlock {
  key?: string;
  text: string;
  type: string;
  depth?: number;
  inlineStyleRanges: InlineStyleRange[];
  entityRanges: EntityRange[];
  data?: Record<string, unknown>;
}

export interface InlineStyleRange {
  offset: number;
  length: number;
  style: string;
}

export interface EntityRange {
  offset: number;
  length: number;
  key: number;
}

export interface DraftJSEntity {
  type: string;
  mutability?: string;
  data: Record<string, unknown>;
}

export interface DraftJSContent {
  blocks: DraftJSBlock[];
  media?: Map<string, { url: string; video: boolean }>;
  entityMap?: Record<string, DraftJSEntity>;
}

// --- FixTweet API response types ---

export interface FixTweetArticle {
  title?: string;
  cover_image?: string;
  content: DraftJSContent;
}

export interface FixTweetMedia {
  url: string;
  type: 'photo' | 'video' | 'gif';
  altText?: string;
  width?: number;
  height?: number;
}

export interface FixTweetAuthor {
  name: string;
  screen_name: string;
  avatar_url?: string;
}

export interface FixTweetTweet {
  text: string;
  author?: FixTweetAuthor;
  date?: string;
  article?: FixTweetArticle;
  media?: FixTweetMedia[];
}

export interface FixTweetResponse {
  code: number;
  tweet: FixTweetTweet | null;
  message?: string;
}
