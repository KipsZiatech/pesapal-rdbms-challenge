import * as readline from 'readline';
import { parse } from '../parser/parser';
import { Executor } from '../engine/executor';
import { Storage } from '../storage/storage';
import { QueryResult } from '../types';

export class REPL {
  private executor: Executor;
  private storage: Storage;
  private rl: readline.Interface;
  private multiLineBuffer: string = '';
  private inMultiLine: boolean = false;

  constructor(dataDir?: string) {
    this.storage = new Storage(dataDir);
    this.executor = new Executor(this.storage);

    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
  }

  start(): void {
    console.log('╔═══════════════════════════════════════════════════════════╗');
    console.log('║        Pesapal RDBMS Challenge - SQL Database             ║');
    console.log('║        Type SQL commands or special commands below        ║');
    console.log('╠═══════════════════════════════════════════════════════════╣');
    console.log('║  Commands:                                                ║');
    console.log('║    .help     - Show this help message                     ║');
    console.log('║    .tables   - List all tables                            ║');
    console.log('║    .schema   - Show table schema                          ║');
    console.log('║    .clear    - Clear screen                               ║');
    console.log('║    .exit     - Exit the REPL                              ║');
    console.log('╚═══════════════════════════════════════════════════════════╝');
    console.log('');

    this.prompt();
  }

  private prompt(): void {
    const promptText = this.inMultiLine ? '...> ' : 'sql> ';

    this.rl.question(promptText, (input) => {
      this.handleInput(input);
    });
  }

  private handleInput(input: string): void {
    const trimmed = input.trim();

    // Handle special commands
    if (trimmed.startsWith('.') && !this.inMultiLine) {
      this.handleSpecialCommand(trimmed);
      return;
    }

    // Handle empty input
    if (!trimmed && !this.inMultiLine) {
      this.prompt();
      return;
    }

    // Multi-line query handling
    if (this.inMultiLine) {
      this.multiLineBuffer += ' ' + input;
    } else {
      this.multiLineBuffer = input;
    }

    // Check if query is complete (ends with semicolon)
    if (this.multiLineBuffer.trim().endsWith(';')) {
      this.inMultiLine = false;
      const query = this.multiLineBuffer.trim().slice(0, -1); // Remove trailing semicolon
      this.executeQuery(query);
      this.multiLineBuffer = '';
    } else {
      this.inMultiLine = true;
      this.prompt();
    }
  }

  private handleSpecialCommand(command: string): void {
    const parts = command.split(/\s+/);
    const cmd = parts[0].toLowerCase();

    switch (cmd) {
      case '.help':
        this.showHelp();
        break;

      case '.tables':
        this.listTables();
        break;

      case '.schema':
        if (parts[1]) {
          this.showSchema(parts[1]);
        } else {
          console.log('Usage: .schema <table_name>');
        }
        break;

      case '.clear':
        console.clear();
        break;

      case '.exit':
      case '.quit':
        console.log('Goodbye!');
        this.rl.close();
        process.exit(0);

      default:
        console.log(`Unknown command: ${cmd}`);
        console.log('Type .help for available commands');
    }

    this.prompt();
  }

  private showHelp(): void {
    console.log(`
Available Commands:
  .help              Show this help message
  .tables            List all tables
  .schema <table>    Show schema for a table
  .clear             Clear the screen
  .exit              Exit the REPL

SQL Commands:
  CREATE TABLE name (column definitions...)
  DROP TABLE name
  INSERT INTO table (columns) VALUES (values)
  SELECT columns FROM table [WHERE conditions] [ORDER BY] [LIMIT]
  UPDATE table SET column = value [WHERE conditions]
  DELETE FROM table [WHERE conditions]
  CREATE INDEX name ON table (column)

Examples:
  CREATE TABLE users (id INT PRIMARY KEY, name VARCHAR(100) NOT NULL);
  INSERT INTO users (name) VALUES ('Alice'), ('Bob');
  SELECT * FROM users WHERE id > 1 ORDER BY name;
`);
  }

  private listTables(): void {
    const tables = this.storage.listTables();

    if (tables.length === 0) {
      console.log('No tables found.');
    } else {
      console.log('\nTables:');
      console.log('┌─────────────────────────────────┐');
      for (const table of tables) {
        console.log(`│ ${table.padEnd(31)} │`);
      }
      console.log('└─────────────────────────────────┘');
    }
  }

  private showSchema(tableName: string): void {
    try {
      const table = this.storage.getTable(tableName);

      console.log(`\nTable: ${table.name}`);
      console.log('┌────────────────┬────────────┬───────────────────────────┐');
      console.log('│ Column         │ Type       │ Constraints               │');
      console.log('├────────────────┼────────────┼───────────────────────────┤');

      for (const col of table.columns) {
        const constraints: string[] = [];
        if (col.primaryKey) constraints.push('PRIMARY KEY');
        if (col.unique) constraints.push('UNIQUE');
        if (col.notNull) constraints.push('NOT NULL');
        if (col.defaultValue !== undefined) constraints.push(`DEFAULT ${col.defaultValue}`);

        const typeStr = col.maxLength ? `${col.type}(${col.maxLength})` : col.type;

        console.log(
          `│ ${col.name.padEnd(14)} │ ${typeStr.padEnd(10)} │ ${constraints.join(', ').padEnd(25)} │`
        );
      }

      console.log('└────────────────┴────────────┴───────────────────────────┘');

      if (table.indexes.length > 0) {
        console.log('\nIndexes:');
        for (const idx of table.indexes) {
          console.log(`  - ${idx.name} (${idx.columns.join(', ')})${idx.unique ? ' UNIQUE' : ''}`);
        }
      }

      console.log(`\nRows: ${table.rows.length}`);
    } catch (error) {
      console.log(`Error: ${error instanceof Error ? error.message : error}`);
    }
  }

  private executeQuery(query: string): void {
    try {
      const statement = parse(query);
      const result = this.executor.execute(statement);
      this.displayResult(result);
    } catch (error) {
      console.log(`\n❌ Error: ${error instanceof Error ? error.message : error}\n`);
    }

    this.prompt();
  }

  private displayResult(result: QueryResult): void {
    console.log('');

    if (!result.success) {
      console.log(`❌ Error: ${result.error}`);
    } else if (result.data && result.data.length > 0) {
      this.displayTable(result.data);
      console.log(`\n${result.data.length} row(s) returned in ${result.executionTime}ms`);
    } else if (result.message) {
      console.log(`✓ ${result.message} (${result.executionTime}ms)`);
    } else {
      console.log(`✓ Query executed successfully (${result.executionTime}ms)`);
    }

    console.log('');
  }

  private displayTable(rows: Record<string, unknown>[]): void {
    if (rows.length === 0) return;

    const columns = Object.keys(rows[0]);
    const columnWidths: { [key: string]: number } = {};

    // Calculate column widths
    for (const col of columns) {
      columnWidths[col] = col.length;
      for (const row of rows) {
        const value = String(row[col] ?? 'NULL');
        columnWidths[col] = Math.max(columnWidths[col], value.length);
      }
      columnWidths[col] = Math.min(columnWidths[col], 30); // Max width
    }

    // Build separator
    const separator = '┼' + columns.map((col) => '─'.repeat(columnWidths[col] + 2)).join('┼') + '┼';
    const topBorder = '┌' + columns.map((col) => '─'.repeat(columnWidths[col] + 2)).join('┬') + '┐';
    const bottomBorder = '└' + columns.map((col) => '─'.repeat(columnWidths[col] + 2)).join('┴') + '┘';

    // Print header
    console.log(topBorder);
    console.log(
      '│' +
        columns.map((col) => ` ${col.padEnd(columnWidths[col])} `).join('│') +
        '│'
    );
    console.log('├' + separator.slice(1, -1) + '┤');

    // Print rows
    for (const row of rows) {
      console.log(
        '│' +
          columns
            .map((col) => {
              const value = String(row[col] ?? 'NULL').slice(0, 30);
              return ` ${value.padEnd(columnWidths[col])} `;
            })
            .join('│') +
          '│'
      );
    }

    console.log(bottomBorder);
  }
}

// Run REPL if this file is executed directly
if (require.main === module) {
  const repl = new REPL();
  repl.start();
}
