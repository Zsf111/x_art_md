export class XmdError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'XmdError';
  }
}

export class UrlParseError extends XmdError {
  constructor(message: string) {
    super(message);
    this.name = 'UrlParseError';
  }
}

export class ScrapeError extends XmdError {
  constructor(message: string) {
    super(message);
    this.name = 'ScrapeError';
  }
}

export class ArticleContentError extends XmdError {
  constructor(message: string) {
    super(message);
    this.name = 'ArticleContentError';
  }
}

export class OutputError extends XmdError {
  constructor(message: string) {
    super(message);
    this.name = 'OutputError';
  }
}
