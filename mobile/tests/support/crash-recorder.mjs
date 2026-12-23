// Child process of data/crash.test.ts: records through the real controller and store until it is killed.
// Prints "segment:time" after the callback for a fix returned, so only fixes that must be on disk.
import { writeSync } from 'node:fs';
import { registerHooks } from 'node:module';

// The sources use bundler-style imports without an extension; Node strips the types itself.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith('.')) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const { createController } = await import('../../src/core/controller');
const { createSqlRunStore } = await import('../../src/data/sqlRunStore');
const { FakeSource } = await import('./fakes');
const { fixAt, newRun, T0 } = await import('./fixtures');
const { openDb } = await import('./nodeSqlite');

let now = T0;
const source = new FakeSource();
const controller = createController({
  store: createSqlRunStore(openDb(process.argv[2])), source, now: () => now, newRun: () => newRun(),
});

await controller.start();
for (let n = 1; n < 1_000_000; n++) {
  now = T0 + n * 1000;
  if (n === 100) {
    await controller.pause();
    await controller.resume();
  }
  source.emit(fixAt(n * 1000, n * 3));
  writeSync(1, `${n < 100 ? 0 : 1}:${now}\n`);
}
