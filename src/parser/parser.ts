import {
  Token,
  TokenType,
  DataType,
  Statement,
  SelectStatement,
  InsertStatement,
  UpdateStatement,
  DeleteStatement,
  CreateTableStatement,
  DropTableStatement,
  CreateIndexStatement,
  Expression,
  ColumnRef,
  Literal,
  BinaryExpression,
  StarExpression,
  FunctionCall,
  TableRef,
  JoinNode,
  OrderByNode,
  ColumnDefinition,
  ColumnConstraint,
} from '../types';
import { Lexer } from './lexer';

export class Parser {
  private tokens: Token[];
  private position: number = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parse(): Statement {
    const token = this.current();

    switch (token.value) {
      case 'SELECT':
        return this.parseSelect();
      case 'INSERT':
        return this.parseInsert();
      case 'UPDATE':
        return this.parseUpdate();
      case 'DELETE':
        return this.parseDelete();
      case 'CREATE':
        return this.parseCreate();
      case 'DROP':
        return this.parseDrop();
      default:
        throw new Error(`Unexpected token: ${token.value} at line ${token.line}, column ${token.column}`);
    }
  }

  private parseSelect(): SelectStatement {
    this.expect('KEYWORD', 'SELECT');

    const distinct = this.matchKeyword('DISTINCT');
    const columns = this.parseSelectColumns();

    this.expect('KEYWORD', 'FROM');
    const from = this.parseTableRef();

    const joins = this.parseJoins();
    const where = this.parseWhere();
    const groupBy = this.parseGroupBy();
    const having = this.parseHaving();
    const orderBy = this.parseOrderBy();
    const { limit, offset } = this.parseLimitOffset();

    return {
      type: 'SelectStatement',
      distinct,
      columns,
      from,
      joins: joins.length > 0 ? joins : undefined,
      where,
      groupBy: groupBy.length > 0 ? groupBy : undefined,
      having,
      orderBy: orderBy.length > 0 ? orderBy : undefined,
      limit,
      offset,
    };
  }

  private parseSelectColumns(): (ColumnRef | StarExpression | FunctionCall)[] {
    const columns: (ColumnRef | StarExpression | FunctionCall)[] = [];

    do {
      if (this.check('OPERATOR', '*')) {
        this.advance();
        columns.push({ type: 'Star' });
      } else if (this.isAggregateFunction()) {
        columns.push(this.parseFunctionCall());
      } else {
        columns.push(this.parseColumnRef());
      }
    } while (this.match('PUNCTUATION', ','));

    return columns;
  }

  private parseColumnRef(): ColumnRef {
    const first = this.expect('IDENTIFIER').value;

    if (this.match('PUNCTUATION', '.')) {
      const column = this.expect('IDENTIFIER').value;
      const alias = this.parseAlias();
      return { type: 'ColumnRef', table: first, column, alias };
    }

    const alias = this.parseAlias();
    return { type: 'ColumnRef', column: first, alias };
  }

  private parseAlias(): string | undefined {
    if (this.matchKeyword('AS')) {
      return this.expect('IDENTIFIER').value;
    }
    if (this.check('IDENTIFIER') && !this.isKeyword(this.current().value)) {
      return this.advance().value;
    }
    return undefined;
  }

  private parseTableRef(): TableRef {
    const table = this.expect('IDENTIFIER').value;
    const alias = this.parseAlias();
    return { type: 'TableRef', table, alias };
  }

  private parseJoins(): JoinNode[] {
    const joins: JoinNode[] = [];

    while (this.isJoinKeyword()) {
      const joinType = this.parseJoinType();
      this.expect('KEYWORD', 'JOIN');
      const table = this.parseTableRef();
      this.expect('KEYWORD', 'ON');
      const on = this.parseExpression() as BinaryExpression;

      joins.push({ type: 'JoinNode', joinType, table, on });
    }

    return joins;
  }

  private parseJoinType(): 'INNER' | 'LEFT' | 'RIGHT' | 'OUTER' {
    if (this.matchKeyword('INNER')) return 'INNER';
    if (this.matchKeyword('LEFT')) {
      this.matchKeyword('OUTER');
      return 'LEFT';
    }
    if (this.matchKeyword('RIGHT')) {
      this.matchKeyword('OUTER');
      return 'RIGHT';
    }
    if (this.matchKeyword('OUTER')) return 'OUTER';
    return 'INNER';
  }

  private parseWhere(): Expression | undefined {
    if (!this.matchKeyword('WHERE')) return undefined;
    return this.parseExpression();
  }

  private parseExpression(): Expression {
    let left = this.parseComparison();

    while (this.checkKeyword('AND') || this.checkKeyword('OR')) {
      const operator = this.advance().value as 'AND' | 'OR';
      const right = this.parseComparison();
      left = { type: 'LogicalExpression', left, operator, right };
    }

    return left;
  }

  private parseComparison(): Expression {
    const left = this.parsePrimary();

    if (this.check('OPERATOR')) {
      const operator = this.advance().value;
      const right = this.parsePrimary();
      return { type: 'BinaryExpression', left, operator, right };
    }

    if (this.checkKeyword('IS')) {
      this.advance();
      const not = this.matchKeyword('NOT');
      this.expect('KEYWORD', 'NULL');
      return {
        type: 'BinaryExpression',
        left,
        operator: not ? 'IS NOT' : 'IS',
        right: { type: 'Literal', value: null, dataType: 'null' },
      };
    }

    if (this.checkKeyword('LIKE')) {
      this.advance();
      const right = this.parsePrimary();
      return { type: 'BinaryExpression', left, operator: 'LIKE', right };
    }

    return left;
  }

  private parsePrimary(): Expression {
    const token = this.current();

    if (token.type === 'NUMBER') {
      this.advance();
      const value = token.value.includes('.') ? parseFloat(token.value) : parseInt(token.value, 10);
      return { type: 'Literal', value, dataType: 'number' };
    }

    if (token.type === 'STRING') {
      this.advance();
      return { type: 'Literal', value: token.value, dataType: 'string' };
    }

    if (token.value === 'TRUE' || token.value === 'FALSE') {
      this.advance();
      return { type: 'Literal', value: token.value === 'TRUE', dataType: 'boolean' };
    }

    if (token.value === 'NULL') {
      this.advance();
      return { type: 'Literal', value: null, dataType: 'null' };
    }

    if (this.isAggregateFunction()) {
      return this.parseFunctionCall();
    }

    if (token.type === 'IDENTIFIER') {
      return this.parseColumnRef();
    }

    if (this.match('PUNCTUATION', '(')) {
      const expr = this.parseExpression();
      this.expect('PUNCTUATION', ')');
      return expr;
    }

    throw new Error(`Unexpected token in expression: ${token.value}`);
  }

  private parseFunctionCall(): FunctionCall {
    const name = this.advance().value;
    this.expect('PUNCTUATION', '(');

    const args: Expression[] = [];

    if (this.check('OPERATOR', '*')) {
      this.advance();
      args.push({ type: 'Star' });
    } else if (!this.check('PUNCTUATION', ')')) {
      do {
        args.push(this.parseExpression());
      } while (this.match('PUNCTUATION', ','));
    }

    this.expect('PUNCTUATION', ')');
    const alias = this.parseAlias();

    return { type: 'FunctionCall', name, args, alias };
  }

  private parseGroupBy(): ColumnRef[] {
    if (!this.matchKeyword('GROUP')) return [];
    this.expect('KEYWORD', 'BY');

    const columns: ColumnRef[] = [];
    do {
      columns.push(this.parseColumnRef());
    } while (this.match('PUNCTUATION', ','));

    return columns;
  }

  private parseHaving(): Expression | undefined {
    if (!this.matchKeyword('HAVING')) return undefined;
    return this.parseExpression();
  }

  private parseOrderBy(): OrderByNode[] {
    if (!this.matchKeyword('ORDER')) return [];
    this.expect('KEYWORD', 'BY');

    const orderBy: OrderByNode[] = [];
    do {
      const column = this.parseColumnRef();
      let direction: 'ASC' | 'DESC' = 'ASC';

      if (this.matchKeyword('DESC')) {
        direction = 'DESC';
      } else {
        this.matchKeyword('ASC');
      }

      orderBy.push({ type: 'OrderByNode', column, direction });
    } while (this.match('PUNCTUATION', ','));

    return orderBy;
  }

  private parseLimitOffset(): { limit?: number; offset?: number } {
    let limit: number | undefined;
    let offset: number | undefined;

    if (this.matchKeyword('LIMIT')) {
      limit = parseInt(this.expect('NUMBER').value, 10);
    }

    if (this.matchKeyword('OFFSET')) {
      offset = parseInt(this.expect('NUMBER').value, 10);
    }

    return { limit, offset };
  }

  private parseInsert(): InsertStatement {
    this.expect('KEYWORD', 'INSERT');
    this.expect('KEYWORD', 'INTO');

    const table = this.expect('IDENTIFIER').value;

    const columns: string[] = [];
    if (this.match('PUNCTUATION', '(')) {
      do {
        columns.push(this.expect('IDENTIFIER').value);
      } while (this.match('PUNCTUATION', ','));
      this.expect('PUNCTUATION', ')');
    }

    this.expect('KEYWORD', 'VALUES');

    const values: Literal[][] = [];
    do {
      this.expect('PUNCTUATION', '(');
      const row: Literal[] = [];
      do {
        row.push(this.parseLiteral());
      } while (this.match('PUNCTUATION', ','));
      this.expect('PUNCTUATION', ')');
      values.push(row);
    } while (this.match('PUNCTUATION', ','));

    return { type: 'InsertStatement', table, columns, values };
  }

  private parseLiteral(): Literal {
    const token = this.current();

    if (token.type === 'NUMBER') {
      this.advance();
      const value = token.value.includes('.') ? parseFloat(token.value) : parseInt(token.value, 10);
      return { type: 'Literal', value, dataType: 'number' };
    }

    if (token.type === 'STRING') {
      this.advance();
      return { type: 'Literal', value: token.value, dataType: 'string' };
    }

    if (token.value === 'TRUE' || token.value === 'FALSE') {
      this.advance();
      return { type: 'Literal', value: token.value === 'TRUE', dataType: 'boolean' };
    }

    if (token.value === 'NULL') {
      this.advance();
      return { type: 'Literal', value: null, dataType: 'null' };
    }

    throw new Error(`Expected literal value, got: ${token.value}`);
  }

  private parseUpdate(): UpdateStatement {
    this.expect('KEYWORD', 'UPDATE');
    const table = this.expect('IDENTIFIER').value;
    this.expect('KEYWORD', 'SET');

    const set: { column: string; value: Expression }[] = [];
    do {
      const column = this.expect('IDENTIFIER').value;
      this.expect('OPERATOR', '=');
      const value = this.parsePrimary();
      set.push({ column, value });
    } while (this.match('PUNCTUATION', ','));

    const where = this.parseWhere();

    return { type: 'UpdateStatement', table, set, where };
  }

  private parseDelete(): DeleteStatement {
    this.expect('KEYWORD', 'DELETE');
    this.expect('KEYWORD', 'FROM');
    const table = this.expect('IDENTIFIER').value;
    const where = this.parseWhere();

    return { type: 'DeleteStatement', table, where };
  }

  private parseCreate(): CreateTableStatement | CreateIndexStatement {
    this.expect('KEYWORD', 'CREATE');

    if (this.matchKeyword('UNIQUE')) {
      return this.parseCreateIndex(true);
    }

    if (this.checkKeyword('INDEX')) {
      return this.parseCreateIndex(false);
    }

    return this.parseCreateTable();
  }

  private parseCreateTable(): CreateTableStatement {
    this.expect('KEYWORD', 'TABLE');

    let ifNotExists = false;
    if (this.matchKeyword('IF')) {
      this.expect('KEYWORD', 'NOT');
      this.expect('KEYWORD', 'EXISTS');
      ifNotExists = true;
    }

    const table = this.expect('IDENTIFIER').value;
    this.expect('PUNCTUATION', '(');

    const columns: ColumnDefinition[] = [];
    do {
      columns.push(this.parseColumnDefinition());
    } while (this.match('PUNCTUATION', ','));

    this.expect('PUNCTUATION', ')');

    return { type: 'CreateTableStatement', table, columns, ifNotExists };
  }

  private parseColumnDefinition(): ColumnDefinition {
    const name = this.expect('IDENTIFIER').value;
    const { dataType, maxLength } = this.parseDataType();
    const constraints = this.parseColumnConstraints();

    return { type: 'ColumnDefinition', name, dataType, constraints, maxLength };
  }

  private parseDataType(): { dataType: DataType; maxLength?: number } {
    const token = this.expect('KEYWORD');
    let dataType: DataType;
    let maxLength: number | undefined;

    switch (token.value) {
      case 'INT':
      case 'INTEGER':
        dataType = 'INT';
        break;
      case 'VARCHAR':
        dataType = 'VARCHAR';
        if (this.match('PUNCTUATION', '(')) {
          maxLength = parseInt(this.expect('NUMBER').value, 10);
          this.expect('PUNCTUATION', ')');
        }
        break;
      case 'TEXT':
        dataType = 'TEXT';
        break;
      case 'BOOLEAN':
        dataType = 'BOOLEAN';
        break;
      case 'FLOAT':
      case 'DOUBLE':
        dataType = 'FLOAT';
        break;
      case 'DATE':
        dataType = 'DATE';
        break;
      case 'TIMESTAMP':
        dataType = 'TIMESTAMP';
        break;
      default:
        throw new Error(`Unknown data type: ${token.value}`);
    }

    return { dataType, maxLength };
  }

  private parseColumnConstraints(): ColumnConstraint[] {
    const constraints: ColumnConstraint[] = [];

    while (true) {
      if (this.matchKeyword('PRIMARY')) {
        this.expect('KEYWORD', 'KEY');
        constraints.push({ type: 'ColumnConstraint', constraint: 'PRIMARY KEY' });
      } else if (this.matchKeyword('UNIQUE')) {
        constraints.push({ type: 'ColumnConstraint', constraint: 'UNIQUE' });
      } else if (this.matchKeyword('NOT')) {
        this.expect('KEYWORD', 'NULL');
        constraints.push({ type: 'ColumnConstraint', constraint: 'NOT NULL' });
      } else if (this.matchKeyword('DEFAULT')) {
        const value = this.parseLiteral().value;
        constraints.push({ type: 'ColumnConstraint', constraint: 'DEFAULT', value });
      } else {
        break;
      }
    }

    return constraints;
  }

  private parseCreateIndex(unique: boolean): CreateIndexStatement {
    this.expect('KEYWORD', 'INDEX');
    const indexName = this.expect('IDENTIFIER').value;
    this.expect('KEYWORD', 'ON');
    const table = this.expect('IDENTIFIER').value;

    this.expect('PUNCTUATION', '(');
    const columns: string[] = [];
    do {
      columns.push(this.expect('IDENTIFIER').value);
    } while (this.match('PUNCTUATION', ','));
    this.expect('PUNCTUATION', ')');

    return { type: 'CreateIndexStatement', indexName, table, columns, unique };
  }

  private parseDrop(): DropTableStatement {
    this.expect('KEYWORD', 'DROP');
    this.expect('KEYWORD', 'TABLE');

    let ifExists = false;
    if (this.matchKeyword('IF')) {
      this.expect('KEYWORD', 'EXISTS');
      ifExists = true;
    }

    const table = this.expect('IDENTIFIER').value;

    return { type: 'DropTableStatement', table, ifExists };
  }

  // Helper methods
  private current(): Token {
    return this.tokens[this.position] || { type: 'EOF', value: '', position: -1, line: 0, column: 0 };
  }

  private advance(): Token {
    const token = this.current();
    this.position++;
    return token;
  }

  private check(type: TokenType, value?: string): boolean {
    const token = this.current();
    return token.type === type && (value === undefined || token.value === value);
  }

  private checkKeyword(value: string): boolean {
    return this.check('KEYWORD', value);
  }

  private match(type: TokenType, value?: string): boolean {
    if (this.check(type, value)) {
      this.advance();
      return true;
    }
    return false;
  }

  private matchKeyword(value: string): boolean {
    return this.match('KEYWORD', value);
  }

  private expect(type: TokenType, value?: string): Token {
    if (this.check(type, value)) {
      return this.advance();
    }
    const token = this.current();
    throw new Error(
      `Expected ${type}${value ? ` '${value}'` : ''}, got ${token.type} '${token.value}' at line ${token.line}, column ${token.column}`
    );
  }

  private isKeyword(value: string): boolean {
    const keywords = [
      'SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'ORDER', 'BY', 'GROUP',
      'HAVING', 'LIMIT', 'OFFSET', 'JOIN', 'ON', 'AS', 'INNER', 'LEFT', 'RIGHT',
    ];
    return keywords.includes(value.toUpperCase());
  }

  private isJoinKeyword(): boolean {
    return (
      this.checkKeyword('INNER') ||
      this.checkKeyword('LEFT') ||
      this.checkKeyword('RIGHT') ||
      this.checkKeyword('OUTER') ||
      this.checkKeyword('JOIN')
    );
  }

  private isAggregateFunction(): boolean {
    const funcs = ['COUNT', 'SUM', 'AVG', 'MIN', 'MAX'];
    return this.check('KEYWORD') && funcs.includes(this.current().value);
  }
}

export function parse(sql: string): Statement {
  const lexer = new Lexer(sql);
  const tokens = lexer.tokenize();
  const parser = new Parser(tokens);
  return parser.parse();
}
