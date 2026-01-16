import * as fs from 'fs';
import * as path from 'path';
import { Database, Table, Row, Column, Index } from '../types';

export class Storage {
  private dataDir: string;
  private database: Database;

  constructor(dataDir: string = './data') {
    this.dataDir = dataDir;
    this.ensureDataDir();
    this.database = this.loadDatabase();
  }

  private ensureDataDir(): void {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
  }

  private getDbPath(): string {
    return path.join(this.dataDir, 'database.json');
  }

  private loadDatabase(): Database {
    const dbPath = this.getDbPath();

    if (fs.existsSync(dbPath)) {
      try {
        const data = fs.readFileSync(dbPath, 'utf-8');
        return JSON.parse(data);
      } catch (error) {
        console.error('Error loading database:', error);
      }
    }

    return {
      name: 'default',
      tables: {},
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  save(): void {
    this.database.updatedAt = new Date().toISOString();
    const dbPath = this.getDbPath();
    fs.writeFileSync(dbPath, JSON.stringify(this.database, null, 2), 'utf-8');
  }

  // Table operations
  createTable(name: string, columns: Column[], ifNotExists: boolean = false): void {
    if (this.database.tables[name]) {
      if (ifNotExists) return;
      throw new Error(`Table '${name}' already exists`);
    }

    const table: Table = {
      name,
      columns,
      indexes: [],
      rows: [],
      autoIncrement: {},
    };

    // Initialize auto-increment for primary keys
    columns.forEach((col) => {
      if (col.primaryKey && col.type === 'INT') {
        table.autoIncrement[col.name] = 1;
      }
    });

    this.database.tables[name] = table;
    this.save();
  }

  dropTable(name: string, ifExists: boolean = false): void {
    if (!this.database.tables[name]) {
      if (ifExists) return;
      throw new Error(`Table '${name}' does not exist`);
    }

    delete this.database.tables[name];
    this.save();
  }

  getTable(name: string): Table {
    const table = this.database.tables[name];
    if (!table) {
      throw new Error(`Table '${name}' does not exist`);
    }
    return table;
  }

  tableExists(name: string): boolean {
    return !!this.database.tables[name];
  }

  listTables(): string[] {
    return Object.keys(this.database.tables);
  }

  // Row operations
  insertRow(tableName: string, row: Row): Row {
    const table = this.getTable(tableName);
    const newRow: Row = {};

    // Process each column
    for (const column of table.columns) {
      let value = row[column.name];

      // Handle auto-increment
      if (column.primaryKey && column.type === 'INT' && value === undefined) {
        value = table.autoIncrement[column.name] || 1;
        table.autoIncrement[column.name] = (value as number) + 1;
      }

      // Handle default values
      if (value === undefined && column.defaultValue !== undefined) {
        value = column.defaultValue;
      }

      // Validate NOT NULL
      if (column.notNull && (value === null || value === undefined)) {
        throw new Error(`Column '${column.name}' cannot be NULL`);
      }

      // Validate UNIQUE
      if (column.unique || column.primaryKey) {
        const exists = table.rows.some((r) => r[column.name] === value);
        if (exists) {
          throw new Error(`Duplicate value for unique column '${column.name}'`);
        }
      }

      // Validate VARCHAR length
      if (column.type === 'VARCHAR' && column.maxLength && typeof value === 'string') {
        if (value.length > column.maxLength) {
          throw new Error(`Value exceeds max length of ${column.maxLength} for column '${column.name}'`);
        }
      }

      newRow[column.name] = value ?? null;
    }

    table.rows.push(newRow);
    this.save();
    return newRow;
  }

  updateRows(tableName: string, updates: { column: string; value: unknown }[], filter: (row: Row) => boolean): number {
    const table = this.getTable(tableName);
    let count = 0;

    for (const row of table.rows) {
      if (filter(row)) {
        for (const { column, value } of updates) {
          const colDef = table.columns.find((c) => c.name === column);
          if (!colDef) {
            throw new Error(`Column '${column}' does not exist in table '${tableName}'`);
          }

          // Validate UNIQUE on update
          if (colDef.unique || colDef.primaryKey) {
            const exists = table.rows.some((r) => r !== row && r[column] === value);
            if (exists) {
              throw new Error(`Duplicate value for unique column '${column}'`);
            }
          }

          row[column] = value;
        }
        count++;
      }
    }

    if (count > 0) this.save();
    return count;
  }

  deleteRows(tableName: string, filter: (row: Row) => boolean): number {
    const table = this.getTable(tableName);
    const initialLength = table.rows.length;

    table.rows = table.rows.filter((row) => !filter(row));

    const count = initialLength - table.rows.length;
    if (count > 0) this.save();
    return count;
  }

  selectRows(tableName: string, filter?: (row: Row) => boolean): Row[] {
    const table = this.getTable(tableName);
    return filter ? table.rows.filter(filter) : [...table.rows];
  }

  // Index operations
  createIndex(tableName: string, indexName: string, columns: string[], unique: boolean = false): void {
    const table = this.getTable(tableName);

    // Validate columns exist
    for (const col of columns) {
      if (!table.columns.find((c) => c.name === col)) {
        throw new Error(`Column '${col}' does not exist in table '${tableName}'`);
      }
    }

    // Check if index already exists
    if (table.indexes.find((i) => i.name === indexName)) {
      throw new Error(`Index '${indexName}' already exists`);
    }

    const index: Index = { name: indexName, columns, unique };
    table.indexes.push(index);
    this.save();
  }

  getDatabase(): Database {
    return this.database;
  }
}
