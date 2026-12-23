import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../src/', import.meta.url));

// Everything that is not a relative path is a package: no React Native, Expo or anything built on them.
it.each(['core', 'data'])('src/%s imports only itself and other platform-free code', (folder) => {
  const files = readdirSync(root + folder, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
  expect(files.length).toBeGreaterThan(0);
  const wrong = files.flatMap((file) => {
    const text = readFileSync(`${root}${folder}/${file}`, 'utf8');
    return [...text.matchAll(/(?:from|import|require)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]!)
      .filter((path) => !path.startsWith('.') || /(^|\/)(platform|ui)(\/|$)/.test(path))
      .map((path) => `${file}: ${path}`);
  });
  expect(wrong).toEqual([]);
});
