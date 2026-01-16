// Token types for SQL lexer
export type TokenType =
  | 'KEYWORD'
  | 'IDENTIFIER'
  | 'NUMBER'
  | 'STRING'
  | 'OPERATOR'
  | 'PUNCTUATION'
  | 'WHITESPACE'
  | 'EOF';

export interface Token {
  type: TokenType;
  value: string;
  position: number;
  line: number;
  column: number;
}

// SQL Keywords
export const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES',
  'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE', 'DROP',
  'ALTER', 'ADD', 'INDEX', 'PRIMARY', 'KEY', 'FOREIGN',
  'REFERENCES', 'UNIQUE', 'NOT', 'NULL', 'DEFAULT',
  'AND', 'OR', 'IN', 'BETWEEN', 'LIKE', 'IS',
  'ORDER', 'BY', 'ASC', 'DESC', 'LIMIT', 'OFFSET',
  'JOIN', 'INNER', 'LEFT', 'RIGHT', 'OUTER', 'ON',
  'GROUP', 'HAVING', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX',
  'AS', 'DISTINCT', 'ALL', 'EXISTS', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
  'INT', 'INTEGER', 'VARCHAR', 'TEXT', 'BOOLEAN', 'FLOAT', 'DOUBLE', 'DATE', 'TIMESTAMP',
  'TRUE', 'FALSE'
]);

// Operators
export const OPERATORS = new Set([
  '=', '!=', '<>', '<', '>', '<=', '>=', '+', '-', '*', '/', '%'
]);

// Punctuation
export const PUNCTUATION = new Set([
  '(', ')', ',', ';', '.'
]);

// Column data types
export type DataType = 'INT' | 'VARCHAR' | 'TEXT' | 'BOOLEAN' | 'FLOAT' | 'DATE' | 'TIMESTAMP';

export interface Column {
  name: string;
  type: DataType;
  primaryKey?: boolean;
  unique?: boolean;
  notNull?: boolean;
  defaultValue?: unknown;
  maxLength?: number;
}

export interface Index {
  name: string;
  columns: string[];
  unique: boolean;
}

export interface Table {
  name: string;
  columns: Column[];
  indexes: Index[];
  primaryKey?: string[];
  rows: Row[];
}

export interface Row {
  [columnName: string]: unknown;
}

export interface Schema {
  tables: Map<string, Table>;
  version: number;
}

export interface WhereClause {
  column: string;
  operator: string;
  value: unknown;
  logic?: 'AND' | 'OR';
}

export interface JoinClause {
  type: 'INNER' | 'LEFT' | 'RIGHT' | 'OUTER';
  table: string;
  on: { left: string; right: string };
}

export interface OrderByClause {
  column: string;
  direction: 'ASC' | 'DESC';
}

export interface QueryResult {
  success: boolean;
  data?: Row[];
  rowsAffected?: number;
  error?: string;
  executionTime?: number;
}
