// Makes the list of packages (SBOM, CycloneDX 1.5) of the Cloud API, for the check in build-cloud-api.yml.
//   node scripts/cloud-sbom.mjs <packages.lock.json>
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Without these the list is certainly not complete, and a check of it would look too good. */
const REQUIRED = ['Azure.Storage.Blobs', 'Microsoft.Azure.Functions.Worker'];

export function nugetPackages(lock) {
  return Object.values(lock.dependencies).flatMap((packages) =>
    Object.entries(packages)
      .filter(([, entry]) => entry.type !== 'Project')
      .map(([name, { resolved }]) => ({ name, version: resolved, purl: `pkg:nuget/${name}@${resolved}` })));
}

export function cloudSbom(lock) {
  const packages = new Map(nugetPackages(lock).map((item) => [item.purl, item]));
  const names = new Set([...packages.values()].map(({ name }) => name));
  const missing = REQUIRED.filter((name) => !names.has(name));
  if (missing.length > 0) throw new Error(`The SBOM is not complete: ${missing.join(', ')} is missing.`);
  return {
    bomFormat: 'CycloneDX', specVersion: '1.5', version: 1,
    metadata: { component: { type: 'application', name: 'draf-cloud-api', version: '1' } },
    components: [...packages.values()].map((item) => ({ type: 'library', 'bom-ref': item.purl, ...item })),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(cloudSbom(JSON.parse(readFileSync(process.argv[2], 'utf8'))), null, 2));
}
