import { Token, TokenType, SQL_KEYWORDS, OPERATORS, PUNCTUATION } from '../types';

export class Lexer {
  private input: string;
  private position: number = 0;
  private line: number = 1;
  private column: number = 1;

  constructor(input: string) {
    this.input = input;
  }

  tokenize(): Token[] {
    const tokens: Token[] = [];

    while (!this.isAtEnd()) {
      const token = this.nextToken();
      if (token.type !== 'WHITESPACE') {
        tokens.push(token);
      }
    }

    tokens.push({
      type: 'EOF',
      value: '',
      position: this.position,
      line: this.line,
      column: this.column,
    });

    return tokens;
  }

  private nextToken(): Token {
    const startPosition = this.position;
    const startLine = this.line;
    const startColumn = this.column;
    const char = this.current();

    // Skip comments
    if (char === '-' && this.peek() === '-') {
      return this.readLineComment(startPosition, startLine, startColumn);
    }

    if (this.isWhitespace(char)) {
      return this.readWhitespace(startPosition, startLine, startColumn);
    }

    if (char === "'" || char === '"') {
      return this.readString(startPosition, startLine, startColumn);
    }

    if (this.isDigit(char) || (char === '-' && this.isDigit(this.peek()))) {
      return this.readNumber(startPosition, startLine, startColumn);
    }

    if (this.isAlpha(char) || char === '_') {
      return this.readIdentifierOrKeyword(startPosition, startLine, startColumn);
    }

    if (this.isOperatorStart(char)) {
      return this.readOperator(startPosition, startLine, startColumn);
    }

    if (PUNCTUATION.has(char)) {
      this.advance();
      return {
        type: 'PUNCTUATION',
        value: char,
        position: startPosition,
        line: startLine,
        column: startColumn,
      };
    }

    this.advance();
    return {
      type: 'OPERATOR',
      value: char,
      position: startPosition,
      line: startLine,
      column: startColumn,
    };
  }

  private readLineComment(startPos: number, startLine: number, startCol: number): Token {
    while (!this.isAtEnd() && this.current() !== '\n') {
      this.advance();
    }
    return {
      type: 'WHITESPACE',
      value: this.input.slice(startPos, this.position),
      position: startPos,
      line: startLine,
      column: startCol,
    };
  }

  private readWhitespace(startPos: number, startLine: number, startCol: number): Token {
    while (!this.isAtEnd() && this.isWhitespace(this.current())) {
      if (this.current() === '\n') {
        this.line++;
        this.column = 0;
      }
      this.advance();
    }
    return {
      type: 'WHITESPACE',
      value: this.input.slice(startPos, this.position),
      position: startPos,
      line: startLine,
      column: startCol,
    };
  }

  private readString(startPos: number, startLine: number, startCol: number): Token {
    const quote = this.current();
    this.advance();
    let value = '';

    while (!this.isAtEnd() && this.current() !== quote) {
      if (this.current() === '\\') {
        this.advance();
        if (!this.isAtEnd()) {
          const escaped = this.current();
          switch (escaped) {
            case 'n': value += '\n'; break;
            case 't': value += '\t'; break;
            case 'r': value += '\r'; break;
            default: value += escaped;
          }
        }
      } else {
        value += this.current();
      }
      this.advance();
    }

    if (!this.isAtEnd()) this.advance();

    return {
      type: 'STRING',
      value,
      position: startPos,
      line: startLine,
      column: startCol,
    };
  }

  private readNumber(startPos: number, startLine: number, startCol: number): Token {
    let value = '';

    if (this.current() === '-') {
      value += this.current();
      this.advance();
    }

    while (!this.isAtEnd() && this.isDigit(this.current())) {
      value += this.current();
      this.advance();
    }

    if (this.current() === '.' && this.isDigit(this.peek())) {
      value += this.current();
      this.advance();
      while (!this.isAtEnd() && this.isDigit(this.current())) {
        value += this.current();
        this.advance();
      }
    }

    return {
      type: 'NUMBER',
      value,
      position: startPos,
      line: startLine,
      column: startCol,
    };
  }

  private readIdentifierOrKeyword(startPos: number, startLine: number, startCol: number): Token {
    let value = '';

    while (!this.isAtEnd() && this.isAlphaNumeric(this.current())) {
      value += this.current();
      this.advance();
    }

    const upperValue = value.toUpperCase();
    const type: TokenType = SQL_KEYWORDS.has(upperValue) ? 'KEYWORD' : 'IDENTIFIER';

    return {
      type,
      value: type === 'KEYWORD' ? upperValue : value,
      position: startPos,
      line: startLine,
      column: startCol,
    };
  }

  private readOperator(startPos: number, startLine: number, startCol: number): Token {
    let value = this.current();
    this.advance();

    const twoChar = value + this.current();
    if (OPERATORS.has(twoChar) || twoChar === '<>') {
      value = twoChar;
      this.advance();
    }

    return {
      type: 'OPERATOR',
      value,
      position: startPos,
      line: startLine,
      column: startCol,
    };
  }

  private current(): string {
    return this.input[this.position] || '';
  }

  private peek(): string {
    return this.input[this.position + 1] || '';
  }

  private advance(): void {
    if (!this.isAtEnd()) {
      this.position++;
      this.column++;
    }
  }

  private isAtEnd(): boolean {
    return this.position >= this.input.length;
  }

  private isWhitespace(char: string): boolean {
    return /\s/.test(char);
  }

  private isDigit(char: string): boolean {
    return /[0-9]/.test(char);
  }

  private isAlpha(char: string): boolean {
    return /[a-zA-Z_]/.test(char);
  }

  private isAlphaNumeric(char: string): boolean {
    return /[a-zA-Z0-9_]/.test(char);
  }

  private isOperatorStart(char: string): boolean {
    return OPERATORS.has(char) || ['!', '<', '>'].includes(char);
  }
}

export function tokenize(sql: string): Token[] {
  return new Lexer(sql).tokenize();
}
