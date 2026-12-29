// Makes the list of packages (SBOM, CycloneDX 1.5) of the shared page and its API, for the check in publish-web-api.yml.
//   node scripts/share-sbom.mjs <package-lock.json> <packages.lock.json>
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { npmPackages } from '../docker/android-build/sbom.mjs';

/** Without these the list is certainly not complete, and a check of it would look too good. */
const REQUIRED = ['react-dom', 'maplibre-gl', 'Azure.Storage.Blobs', 'Microsoft.Azure.Functions.Worker'];

export function nugetPackages(lock) {
  return Object.values(lock.dependencies).flatMap((packages) =>
    Object.entries(packages)
      .filter(([, entry]) => entry.type !== 'Project')
      .map(([name, { resolved }]) => ({ name, version: resolved, purl: `pkg:nuget/${name}@${resolved}` })));
}

export function shareSbom(npmLock, nugetLock) {
  const packages = new Map([...npmPackages(npmLock), ...nugetPackages(nugetLock)].map((item) => [item.purl, item]));
  const names = new Set([...packages.values()].map(({ name }) => name));
  const missing = REQUIRED.filter((name) => !names.has(name));
  if (missing.length > 0) throw new Error(`The SBOM is not complete: ${missing.join(', ')} is missing.`);
  return {
    bomFormat: 'CycloneDX', specVersion: '1.5', version: 1,
    metadata: { component: { type: 'application', name: 'draf-share', version: '1' } },
    components: [...packages.values()].map((item) => ({ type: 'library', 'bom-ref': item.purl, ...item })),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [npm, nuget] = process.argv.slice(2).map((file) => JSON.parse(readFileSync(file, 'utf8')));
  console.log(JSON.stringify(shareSbom(npm, nuget), null, 2));
}
