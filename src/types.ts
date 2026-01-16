// ============================================
// COLUMN DATA TYPES
// ============================================
export type DataType = 'INTEGER' | 'VARCHAR' | 'BOOLEAN' | 'DATE' | 'FLOAT';

export interface ColumnDefinition {
  name: string;
  type: DataType;
  length?: number;           // For VARCHAR(n)
  nullable: boolean;
  primaryKey: boolean;
  unique: boolean;
  autoIncrement: boolean;
  defaultValue?: ColumnValue;
}

// ============================================
// VALUE TYPES
// ============================================
export type ColumnValue = string | number | boolean | Date | null;

export interface Row {
  [columnName: string]: ColumnValue;
}

// ============================================
// TABLE SCHEMA
// ============================================
export interface TableSchema {
  name: string;
  columns: ColumnDefinition[];
  primaryKey: string | null;
  uniqueConstraints: string[];
  indexes: IndexDefinition[];
  createdAt: Date;
}

export interface Table {
  schema: TableSchema;
  rows: Row[];
  autoIncrementCounters: { [columnName: string]: number };
}

// ============================================
// INDEXING
// ============================================
export interface IndexDefinition {
  name: string;
  tableName: string;
  columnName: string;
  unique: boolean;
}

export interface IndexEntry {
  value: ColumnValue;
  rowIndices: number[];  // Positions in the table's row array
}

export interface Index {
  definition: IndexDefinition;
  entries: Map<string, number[]>;  // Serialized value -> row indices
}

// ============================================
// DATABASE
// ============================================
export interface Database {
  name: string;
  tables: Map<string, Table>;
  indexes: Map<string, Index>;
  createdAt: Date;
}

// ============================================
// QUERY PARSING (AST)
// ============================================
export type StatementType = 
  | 'CREATE_TABLE' 
  | 'DROP_TABLE' 
  | 'INSERT' 
  | 'SELECT' 
  | 'UPDATE' 
  | 'DELETE'
  | 'CREATE_INDEX'
  | 'DROP_INDEX';

export interface CreateTableStatement {
  type: 'CREATE_TABLE';
  tableName: string;
  columns: ColumnDefinition[];
}

export interface DropTableStatement {
  type: 'DROP_TABLE';
  tableName: string;
}

export interface InsertStatement {
  type: 'INSERT';
  tableName: string;
  columns?: string[];
  values: ColumnValue[];
}

export interface SelectStatement {
  type: 'SELECT';
  columns: string[] | '*';
  tableName: string;
  joins?: JoinClause[];
  where?: WhereClause;
  orderBy?: OrderByClause;
  limit?: number;
}

export interface UpdateStatement {
  type: 'UPDATE';
  tableName: string;
  set: { column: string; value: ColumnValue }[];
  where?: WhereClause;
}

export interface DeleteStatement {
  type: 'DELETE';
  tableName: string;
  where?: WhereClause;
}

export interface CreateIndexStatement {
  type: 'CREATE_INDEX';
  indexName: string;
  tableName: string;
  columnName: string;
  unique: boolean;
}

export interface DropIndexStatement {
  type: 'DROP_INDEX';
  indexName: string;
}

export type Statement =
  | CreateTableStatement
  | DropTableStatement
  | InsertStatement
  | SelectStatement
  | UpdateStatement
  | DeleteStatement
  | CreateIndexStatement
  | DropIndexStatement;

// ============================================
// WHERE CLAUSE
// ============================================
export type ComparisonOperator = '=' | '!=' | '<' | '>' | '<=' | '>=' | 'LIKE';
export type LogicalOperator = 'AND' | 'OR';

export interface Condition {
  column: string;
  operator: ComparisonOperator;
  value: ColumnValue;
}

export interface WhereClause {
  conditions: Condition[];
  logicalOperators: LogicalOperator[];
}

// ============================================
// JOIN CLAUSE
// ============================================
export type JoinType = 'INNER' | 'LEFT' | 'RIGHT';

export interface JoinClause {
  type: JoinType;
  tableName: string;
  alias?: string;
  on: {
    leftColumn: string;
    rightColumn: string;
  };
}

// ============================================
// ORDER BY
// ============================================
export interface OrderByClause {
  column: string;
  direction: 'ASC' | 'DESC';
}

// ============================================
// QUERY RESULTS
// ============================================
export interface QueryResult {
  success: boolean;
  message: string;
  rows?: Row[];
  rowCount?: number;
  columns?: string[];
}

// ============================================
// TOKENS (for Lexer)
// ============================================
export type TokenType =
  | 'KEYWORD'
  | 'IDENTIFIER'
  | 'NUMBER'
  | 'STRING'
  | 'OPERATOR'
  | 'PUNCTUATION'
  | 'EOF';

export interface Token {
  type: TokenType;
  value: string;
  position: number;
}
