// Lists the packages in all lock files (SBOM, CycloneDX 1.5), for the check of pull requests in security-scan-packages.yml.
//   node scripts/lock-sbom.mjs
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { npmPackages } from '../docker/android-build/sbom.mjs';
import { cloudSbom } from './cloud-sbom.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

export function lockSbom() {
  const cloud = cloudSbom(read('src/functions/Draf.Api/packages.lock.json'));
  const npm = ['src/app', 'src/web'].flatMap((folder) => npmPackages(read(`${folder}/package-lock.json`)))
    .map((item) => ({ type: 'library', 'bom-ref': item.purl, ...item }));
  const components = [...new Map([...npm, ...cloud.components].map((item) => [item.purl, item])).values()];
  return { ...cloud, metadata: { component: { type: 'application', name: 'draf', version: '1' } }, components };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(lockSbom(), null, 2));
