import { REPL } from './repl/repl';
import { parse } from './parser/parser';
import { Executor } from './engine/executor';
import { Storage } from './storage/storage';
import { tokenize } from './parser/lexer';

// Export all modules for library usage
export { REPL } from './repl/repl';
export { parse, Parser } from './parser/parser';
export { tokenize, Lexer } from './parser/lexer';
export { Executor } from './engine/executor';
export { Storage } from './storage/storage';
export { BTree, IndexManager } from './index/btree';
export * from './types';

/**
 * Create a database instance
 */
export function createDatabase(dataDir: string = './data') {
  const storage = new Storage(dataDir);
  const executor = new Executor(storage);

  return {
    /**
     * Execute a SQL query
     */
    query(sql: string) {
      const statement = parse(sql);
      return executor.execute(statement);
    },

    /**
     * Get the underlying storage
     */
    getStorage() {
      return storage;
    },

    /**
     * List all tables
     */
    listTables() {
      return storage.listTables();
    },
  };
}

// CLI entry point
if (require.main === module) {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
Pesapal RDBMS Challenge

Usage:
  npx ts-node src/index.ts          Start REPL mode
  npx ts-node src/index.ts --help   Show this help

REPL Commands:
  .help     Show help
  .tables   List tables
  .schema   Show table schema
  .exit     Exit
`);
    process.exit(0);
  }

  // Start REPL
  const repl = new REPL();
  repl.start();
}
