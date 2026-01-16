import { DataType } from './types';

export interface ASTNode { type: string; }

export interface ColumnRef extends ASTNode {
  type: 'ColumnRef';
  table?: string;
  column: string;
  alias?: string;
}

export interface Literal extends ASTNode {
  type: 'Literal';
  value: string | number | boolean | null;
  dataType: 'string' | 'number' | 'boolean' | 'null';
}

export interface BinaryExpression extends ASTNode {
  type: 'BinaryExpression';
  left: Expression;
  operator: string;
  right: Expression;
}

export interface LogicalExpression extends ASTNode {
  type: 'LogicalExpression';
  left: Expression;
  operator: 'AND' | 'OR';
  right: Expression;
}

export interface FunctionCall extends ASTNode {
  type: 'FunctionCall';
  name: string;
  args: Expression[];
  alias?: string;
}

export interface StarExpression extends ASTNode {
  type: 'Star';
  table?: string;
}

export type Expression = ColumnRef | Literal | BinaryExpression | LogicalExpression | FunctionCall | StarExpression;

export interface SelectStatement extends ASTNode {
  type: 'SelectStatement';
  columns: (ColumnRef | StarExpression | FunctionCall)[];
  from: TableRef;
  joins?: JoinNode[];
  where?: Expression;
  groupBy?: ColumnRef[];
  having?: Expression;
  orderBy?: OrderByNode[];
  limit?: number;
  offset?: number;
  distinct?: boolean;
}

export interface TableRef extends ASTNode {
  type: 'TableRef';
  table: string;
  alias?: string;
}

export interface JoinNode extends ASTNode {
  type: 'JoinNode';
  joinType: 'INNER' | 'LEFT' | 'RIGHT' | 'OUTER';
  table: TableRef;
  on: BinaryExpression;
}

export interface OrderByNode extends ASTNode {
  type: 'OrderByNode';
  column: ColumnRef;
  direction: 'ASC' | 'DESC';
}

export interface InsertStatement extends ASTNode {
  type: 'InsertStatement';
  table: string;
  columns: string[];
  values: Literal[][];
}

export interface UpdateStatement extends ASTNode {
  type: 'UpdateStatement';
  table: string;
  set: { column: string; value: Expression }[];
  where?: Expression;
}

export interface DeleteStatement extends ASTNode {
  type: 'DeleteStatement';
  table: string;
  where?: Expression;
}

export interface ColumnDefinition extends ASTNode {
  type: 'ColumnDefinition';
  name: string;
  dataType: DataType;
  constraints: ColumnConstraint[];
  maxLength?: number;
}

export interface ColumnConstraint extends ASTNode {
  type: 'ColumnConstraint';
  constraint: 'PRIMARY KEY' | 'UNIQUE' | 'NOT NULL' | 'DEFAULT';
  value?: unknown;
}

export interface CreateTableStatement extends ASTNode {
  type: 'CreateTableStatement';
  table: string;
  columns: ColumnDefinition[];
  ifNotExists?: boolean;
}

export interface DropTableStatement extends ASTNode {
  type: 'DropTableStatement';
  table: string;
  ifExists?: boolean;
}

export interface CreateIndexStatement extends ASTNode {
  type: 'CreateIndexStatement';
  indexName: string;
  table: string;
  columns: string[];
  unique?: boolean;
}

export type Statement = SelectStatement | InsertStatement | UpdateStatement | DeleteStatement | CreateTableStatement | DropTableStatement | CreateIndexStatement;
