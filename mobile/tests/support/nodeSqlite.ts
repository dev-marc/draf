import type { SqlDriver } from '../../src/data/sqlRunStore';

// Loaded at run time: bundlers may strip the "node:" prefix, and "sqlite" alone does not exist.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');

export type TestDb = SqlDriver & { close(): void };

/** node:sqlite behind the subset of the expo-sqlite API that the store uses. */
export function openDb(path: string): TestDb {
  const db = new DatabaseSync(path);
  return {
    execSync: (sql) => db.exec(sql),
    runSync: (sql, params) => { db.prepare(sql).run(...params); },
    getAllSync: <T>(sql: string, params: (string | number | null)[]) =>
      db.prepare(sql).all(...params).map((row) => ({ ...row })) as T[],
    // expo-sqlite: BEGIN, then COMMIT, or ROLLBACK and rethrow. It does not nest.
    withTransactionSync: (fn) => {
      db.exec('BEGIN');
      try {
        fn();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    close: () => db.close(),
  };
}
