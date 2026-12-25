// Makes the list of packages in the app (SBOM, CycloneDX 1.5). See .docs/adr/adr-006-security-checks-gate-releases.md.
//   node sbom.mjs <package-lock.json> <libraries.txt> <version>  prints the SBOM
// npm packages come straight from the lock file: "npm sbom --omit dev" of npm 11 leaves out expo and react-native.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Without these the list is certainly not complete, and a check of it would look too good. */
const REQUIRED = ['expo', 'react-native', '@maplibre/maplibre-react-native', 'com.facebook.react:react-android'];

/** Every npm package that is not only for development, also those used only while building. */
export function npmPackages(lock) {
  if (lock.lockfileVersion !== 3) throw new Error('Only version 3 of package-lock.json is supported.');
  return Object.entries(lock.packages)
    .filter(([path, entry]) => path !== '' && !entry.dev)
    .map(([path, entry]) => {
      const name = entry.name ?? path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
      if (!entry.version) throw new Error(`${path} has no version in package-lock.json.`);
      return { name, version: entry.version, purl: `pkg:npm/${name.replaceAll('@', '%40')}@${encodeURIComponent(entry.version)}` };
    });
}

export function mavenPackages(text) {
  return text.split(/\r?\n/).filter(Boolean).map((line) => {
    const [group, name, version, ...rest] = line.split(':');
    if (!group || !name || !version || rest.length > 0) throw new Error(`"${line}" is not group:name:version.`);
    return { group, name, version, purl: `pkg:maven/${group}/${name}@${encodeURIComponent(version)}` };
  });
}

export function sbom(packages, version, now = new Date()) {
  const components = [...new Map(packages.map((item) => [item.purl, item])).values()]
    .sort((a, b) => (a.purl < b.purl ? -1 : 1))
    .map((item) => ({ type: 'library', 'bom-ref': item.purl, ...item }));
  const names = new Set(components.map(({ group, name }) => (group ? `${group}:${name}` : name)));
  const missing = REQUIRED.filter((name) => !names.has(name));
  if (missing.length > 0) throw new Error(`The SBOM is not complete: ${missing.join(', ')} is missing.`);
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber: `urn:uuid:${randomUUID()}`, // GitHub's attest action refuses an SBOM without it.
    version: 1,
    metadata: {
      timestamp: now.toISOString(),
      component: { type: 'application', 'bom-ref': 'draf', name: 'Draf', version },
    },
    components,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [lock, libraries, version] = process.argv.slice(2);
  if (!version) throw new Error('Use: node sbom.mjs <package-lock.json> <libraries.txt> <version>');
  const packages = [
    ...npmPackages(JSON.parse(readFileSync(lock, 'utf8'))),
    ...mavenPackages(readFileSync(libraries, 'utf8')),
  ];
  console.log(JSON.stringify(sbom(packages, version), null, 2));
}
