import {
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
  LogicalExpression,
  Row,
  Column,
  QueryResult,
  FunctionCall,
  StarExpression,
} from '../types';
import { Storage } from '../storage/storage';
import { IndexManager } from '../index/btree';

export class Executor {
  private storage: Storage;
  private indexManager: IndexManager;

  constructor(storage: Storage) {
    this.storage = storage;
    this.indexManager = new IndexManager();
  }

  execute(statement: Statement): QueryResult {
    const startTime = Date.now();

    try {
      let result: QueryResult;

      switch (statement.type) {
        case 'SelectStatement':
          result = this.executeSelect(statement as SelectStatement);
          break;
        case 'InsertStatement':
          result = this.executeInsert(statement as InsertStatement);
          break;
        case 'UpdateStatement':
          result = this.executeUpdate(statement as UpdateStatement);
          break;
        case 'DeleteStatement':
          result = this.executeDelete(statement as DeleteStatement);
          break;
        case 'CreateTableStatement':
          result = this.executeCreateTable(statement as CreateTableStatement);
          break;
        case 'DropTableStatement':
          result = this.executeDropTable(statement as DropTableStatement);
          break;
        case 'CreateIndexStatement':
          result = this.executeCreateIndex(statement as CreateIndexStatement);
          break;
        default:
          throw new Error(`Unknown statement type: ${(statement as Statement).type}`);
      }

      result.executionTime = Date.now() - startTime;
      return result;
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        executionTime: Date.now() - startTime,
      };
    }
  }

  private executeSelect(stmt: SelectStatement): QueryResult {
    const tableName = stmt.from.table;
    const tableAlias = stmt.from.alias || tableName;

    // Get base rows
    let rows = this.storage.selectRows(tableName);

    // Apply JOINs
    if (stmt.joins) {
      for (const join of stmt.joins) {
        rows = this.executeJoin(rows, tableAlias, join);
      }
    }

    // Apply WHERE filter
    if (stmt.where) {
      rows = rows.filter((row) => this.evaluateExpression(stmt.where!, row));
    }

    // Apply GROUP BY
    if (stmt.groupBy && stmt.groupBy.length > 0) {
      rows = this.executeGroupBy(rows, stmt.groupBy, stmt.columns);
    }

    // Apply HAVING
    if (stmt.having) {
      rows = rows.filter((row) => this.evaluateExpression(stmt.having!, row));
    }

    // Apply ORDER BY
    if (stmt.orderBy) {
      rows = this.executeOrderBy(rows, stmt.orderBy);
    }

    // Apply DISTINCT
    if (stmt.distinct) {
      rows = this.executeDistinct(rows);
    }

    // Apply OFFSET
    if (stmt.offset) {
      rows = rows.slice(stmt.offset);
    }

    // Apply LIMIT
    if (stmt.limit) {
      rows = rows.slice(0, stmt.limit);
    }

    // Project columns
    const projectedRows = this.projectColumns(rows, stmt.columns, tableName);

    return {
      success: true,
      data: projectedRows,
      rowsAffected: projectedRows.length,
    };
  }

  private executeJoin(
    leftRows: Row[],
    leftAlias: string,
    join: { joinType: string; table: { table: string; alias?: string }; on: BinaryExpression }
  ): Row[] {
    const rightTableName = join.table.table;
    const rightAlias = join.table.alias || rightTableName;
    const rightRows = this.storage.selectRows(rightTableName);
    const result: Row[] = [];

    for (const leftRow of leftRows) {
      let matched = false;

      for (const rightRow of rightRows) {
        // Create combined row with aliases
        const combinedRow: Row = {};

        for (const [key, value] of Object.entries(leftRow)) {
          combinedRow[key] = value;
          combinedRow[`${leftAlias}.${key}`] = value;
        }

        for (const [key, value] of Object.entries(rightRow)) {
          combinedRow[`${rightAlias}.${key}`] = value;
          if (!(key in combinedRow)) {
            combinedRow[key] = value;
          }
        }

        if (this.evaluateExpression(join.on, combinedRow)) {
          result.push(combinedRow);
          matched = true;
        }
      }

      // Handle LEFT JOIN - include unmatched left rows
      if (!matched && join.joinType === 'LEFT') {
        const combinedRow: Row = { ...leftRow };
        for (const [key] of Object.entries(leftRow)) {
          combinedRow[`${leftAlias}.${key}`] = leftRow[key];
        }
        result.push(combinedRow);
      }
    }

    return result;
  }

  private executeGroupBy(
    rows: Row[],
    groupBy: ColumnRef[],
    selectColumns: (ColumnRef | StarExpression | FunctionCall)[]
  ): Row[] {
    const groups = new Map<string, Row[]>();

    // Group rows by the groupBy columns
    for (const row of rows) {
      const key = groupBy.map((col) => String(row[col.column])).join('|');
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(row);
    }

    // Aggregate each group
    const result: Row[] = [];

    for (const [, groupRows] of groups) {
      const aggregatedRow: Row = {};

      for (const col of selectColumns) {
        if (col.type === 'ColumnRef') {
          aggregatedRow[col.alias || col.column] = groupRows[0][col.column];
        } else if (col.type === 'FunctionCall') {
          aggregatedRow[col.alias || `${col.name}(*)`] = this.executeAggregate(col, groupRows);
        }
      }

      result.push(aggregatedRow);
    }

    return result;
  }

  private executeAggregate(func: FunctionCall, rows: Row[]): unknown {
    const argColumn = func.args[0];

    switch (func.name) {
      case 'COUNT':
        if (argColumn.type === 'Star') {
          return rows.length;
        }
        return rows.filter((r) => r[(argColumn as ColumnRef).column] != null).length;

      case 'SUM': {
        let sum = 0;
        for (const row of rows) {
          const val = row[(argColumn as ColumnRef).column];
          if (typeof val === 'number') sum += val;
        }
        return sum;
      }

      case 'AVG': {
        let sum = 0;
        let count = 0;
        for (const row of rows) {
          const val = row[(argColumn as ColumnRef).column];
          if (typeof val === 'number') {
            sum += val;
            count++;
          }
        }
        return count > 0 ? sum / count : null;
      }

      case 'MIN': {
        let min: number | null = null;
        for (const row of rows) {
          const val = row[(argColumn as ColumnRef).column];
          if (typeof val === 'number' && (min === null || val < min)) {
            min = val;
          }
        }
        return min;
      }

      case 'MAX': {
        let max: number | null = null;
        for (const row of rows) {
          const val = row[(argColumn as ColumnRef).column];
          if (typeof val === 'number' && (max === null || val > max)) {
            max = val;
          }
        }
        return max;
      }

      default:
        throw new Error(`Unknown aggregate function: ${func.name}`);
    }
  }

  private executeOrderBy(rows: Row[], orderBy: { column: ColumnRef; direction: 'ASC' | 'DESC' }[]): Row[] {
    return [...rows].sort((a, b) => {
      for (const { column, direction } of orderBy) {
        const aVal = a[column.column];
        const bVal = b[column.column];

        let comparison = 0;
        if (aVal < bVal) comparison = -1;
        else if (aVal > bVal) comparison = 1;

        if (comparison !== 0) {
          return direction === 'DESC' ? -comparison : comparison;
        }
      }
      return 0;
    });
  }

  private executeDistinct(rows: Row[]): Row[] {
    const seen = new Set<string>();
    return rows.filter((row) => {
      const key = JSON.stringify(row);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  private projectColumns(
    rows: Row[],
    columns: (ColumnRef | StarExpression | FunctionCall)[],
    tableName: string
  ): Row[] {
    // Check for SELECT *
    const hasStar = columns.some((c) => c.type === 'Star');
    if (hasStar) {
      return rows;
    }

    return rows.map((row) => {
      const projected: Row = {};

      for (const col of columns) {
        if (col.type === 'ColumnRef') {
          const key = col.table ? `${col.table}.${col.column}` : col.column;
          const alias = col.alias || col.column;
          projected[alias] = row[key] ?? row[col.column];
        } else if (col.type === 'FunctionCall') {
          const alias = col.alias || `${col.name}(*)`;
          projected[alias] = row[alias];
        }
      }

      return projected;
    });
  }

  private evaluateExpression(expr: Expression, row: Row): boolean {
    switch (expr.type) {
      case 'BinaryExpression':
        return this.evaluateBinaryExpression(expr as BinaryExpression, row);
      case 'LogicalExpression':
        return this.evaluateLogicalExpression(expr as LogicalExpression, row);
      case 'Literal':
        return Boolean((expr as Literal).value);
      case 'ColumnRef':
        return Boolean(row[(expr as ColumnRef).column]);
      default:
        return true;
    }
  }

  private evaluateBinaryExpression(expr: BinaryExpression, row: Row): boolean {
    const left = this.getValue(expr.left, row);
    const right = this.getValue(expr.right, row);

    switch (expr.operator) {
      case '=':
        return left === right;
      case '!=':
      case '<>':
        return left !== right;
      case '<':
        return (left as number) < (right as number);
      case '>':
        return (left as number) > (right as number);
      case '<=':
        return (left as number) <= (right as number);
      case '>=':
        return (left as number) >= (right as number);
      case 'IS':
        return left === null;
      case 'IS NOT':
        return left !== null;
      case 'LIKE':
        return this.evaluateLike(String(left), String(right));
      default:
        throw new Error(`Unknown operator: ${expr.operator}`);
    }
  }

  private evaluateLike(value: string, pattern: string): boolean {
    // Convert SQL LIKE pattern to regex
    const regex = new RegExp(
      '^' + pattern.replace(/%/g, '.*').replace(/_/g, '.') + '$',
      'i'
    );
    return regex.test(value);
  }

  private evaluateLogicalExpression(expr: LogicalExpression, row: Row): boolean {
    const left = this.evaluateExpression(expr.left, row);
    const right = this.evaluateExpression(expr.right, row);

    switch (expr.operator) {
      case 'AND':
        return left && right;
      case 'OR':
        return left || right;
      default:
        throw new Error(`Unknown logical operator: ${expr.operator}`);
    }
  }

  private getValue(expr: Expression, row: Row): unknown {
    switch (expr.type) {
      case 'Literal':
        return (expr as Literal).value;
      case 'ColumnRef': {
        const col = expr as ColumnRef;
        const key = col.table ? `${col.table}.${col.column}` : col.column;
        return row[key] ?? row[col.column];
      }
      default:
        throw new Error(`Cannot get value from expression type: ${expr.type}`);
    }
  }

  private executeInsert(stmt: InsertStatement): QueryResult {
    let rowsInserted = 0;

    for (const valueRow of stmt.values) {
      const row: Row = {};

      if (stmt.columns.length > 0) {
        for (let i = 0; i < stmt.columns.length; i++) {
          row[stmt.columns[i]] = valueRow[i]?.value;
        }
      } else {
        // No columns specified - use table column order
        const table = this.storage.getTable(stmt.table);
        for (let i = 0; i < table.columns.length && i < valueRow.length; i++) {
          row[table.columns[i].name] = valueRow[i]?.value;
        }
      }

      this.storage.insertRow(stmt.table, row);
      rowsInserted++;
    }

    return {
      success: true,
      message: `Inserted ${rowsInserted} row(s)`,
      rowsAffected: rowsInserted,
    };
  }

  private executeUpdate(stmt: UpdateStatement): QueryResult {
    const updates = stmt.set.map(({ column, value }) => ({
      column,
      value: this.getValue(value, {}),
    }));

    const filter = stmt.where
      ? (row: Row) => this.evaluateExpression(stmt.where!, row)
      : () => true;

    const count = this.storage.updateRows(stmt.table, updates, filter);

    return {
      success: true,
      message: `Updated ${count} row(s)`,
      rowsAffected: count,
    };
  }

  private executeDelete(stmt: DeleteStatement): QueryResult {
    const filter = stmt.where
      ? (row: Row) => this.evaluateExpression(stmt.where!, row)
      : () => true;

    const count = this.storage.deleteRows(stmt.table, filter);

    return {
      success: true,
      message: `Deleted ${count} row(s)`,
      rowsAffected: count,
    };
  }

  private executeCreateTable(stmt: CreateTableStatement): QueryResult {
    const columns: Column[] = stmt.columns.map((colDef) => {
      const column: Column = {
        name: colDef.name,
        type: colDef.dataType,
        maxLength: colDef.maxLength,
      };

      for (const constraint of colDef.constraints) {
        switch (constraint.constraint) {
          case 'PRIMARY KEY':
            column.primaryKey = true;
            column.notNull = true;
            break;
          case 'UNIQUE':
            column.unique = true;
            break;
          case 'NOT NULL':
            column.notNull = true;
            break;
          case 'DEFAULT':
            column.defaultValue = constraint.value;
            break;
        }
      }

      return column;
    });

    this.storage.createTable(stmt.table, columns, stmt.ifNotExists);

    return {
      success: true,
      message: `Table '${stmt.table}' created`,
    };
  }

  private executeDropTable(stmt: DropTableStatement): QueryResult {
    this.storage.dropTable(stmt.table, stmt.ifExists);

    return {
      success: true,
      message: `Table '${stmt.table}' dropped`,
    };
  }

  private executeCreateIndex(stmt: CreateIndexStatement): QueryResult {
    this.storage.createIndex(stmt.table, stmt.indexName, stmt.columns, stmt.unique);

    // Build the index
    const btree = this.indexManager.createIndex(stmt.table, stmt.columns[0]);
    const rows = this.storage.selectRows(stmt.table);

    rows.forEach((row, index) => {
      const value = row[stmt.columns[0]];
      const existing = btree.search(value) || [];
      existing.push(index);
      btree.insert(value, existing);
    });

    return {
      success: true,
      message: `Index '${stmt.indexName}' created on ${stmt.table}(${stmt.columns.join(', ')})`,
    };
  }
}
