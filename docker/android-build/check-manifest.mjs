// Checks the manifest of the built app against .docs/designs/android-app-v1.md (sections 2, 8 and 9).
// Usage: node check-manifest.mjs <aapt2> <apk> <package>. Permissions are checked in sign.sh.
import { execFileSync } from 'node:child_process';

const [aapt2, apk, app] = process.argv.slice(2);
const ANDROID = 'http://schemas.android.com/apk/res/android:';
const COMPONENTS = ['activity', 'activity-alias', 'service', 'receiver', 'provider'];
const LOCATION_SERVICE = 'expo.modules.location.next.locationForegroundService.LocationForegroundService';
// ProfileInstallReceiver comes from androidx and only accepts callers with the system permission DUMP.
const MAY_BE_EXPORTED = [
  `activity ${app}.MainActivity`,
  'receiver androidx.profileinstaller.ProfileInstallReceiver',
];
const DOMAINS = [
  'root', 'file', 'database', 'sharedpref', 'external',
  'device_root', 'device_file', 'device_database', 'device_sharedpref',
];
const SECTIONS = ['cloud-backup', 'device-transfer'];

const errors = [];
const check = (ok, message) => { if (!ok) errors.push(message); };
const dump = (...args) =>
  execFileSync(aapt2, ['dump', ...args, apk], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

/** Turns the indented output of "aapt2 dump xmltree" into elements. Returns the root element. */
function parseXml(text) {
  const document = { children: [] };
  const open = [{ indent: -1, element: document }];
  for (const line of text.split('\n')) {
    const element = /^( *)E: (\S+) \(line=\d+\)$/.exec(line);
    if (element) {
      const indent = element[1].length;
      while (open.at(-1).indent >= indent) open.pop();
      const node = { name: element[2], attributes: {}, children: [] };
      open.at(-1).element.children.push(node);
      open.push({ indent, element: node });
      continue;
    }
    const attribute = /^ *A: (.+?)(?:\(0x[0-9a-f]{8}\))?=(.*)$/.exec(line);
    if (attribute) {
      const name = attribute[1].replace(ANDROID, 'android:');
      const text = /^"(.*)" \(Raw: ".*"\)$/.exec(attribute[2]);
      open.at(-1).element.attributes[name] = text ? text[1] : attribute[2];
    }
  }
  if (document.children.length !== 1) throw new Error('Could not read the output of aapt2 dump xmltree.');
  return document.children[0];
}

/** Resource names are shortened in the APK (res/4j.xml), so the files are looked up by resource id. */
function resourceFiles(id) {
  const lines = dump('resources').split('\n');
  const start = lines.findIndex((line) => line.trim().startsWith(`resource ${id} `));
  const files = [];
  for (let i = start + 1; start >= 0 && i < lines.length && !/^ *(resource|type) /.test(lines[i]); i++) {
    if (!lines[i].trim()) continue;
    const file = /^ *\([^)]*\) \(file\) (\S+) type=XML$/.exec(lines[i]);
    if (!file) return [];
    files.push(file[1]);
  }
  return files;
}

function checkBackupRules(reference) {
  const id = /^@(0x[0-9a-f]{8})$/.exec(reference ?? '')?.[1];
  if (!id) return check(false, 'android:dataExtractionRules is missing, so runs could be copied to another phone.');
  const files = resourceFiles(id);
  check(files.length > 0, `No XML file found for android:dataExtractionRules (${id}).`);
  // There can be more than one file, for example for a specific Android version. All must be right.
  for (const file of files) {
    const rules = parseXml(dump('xmltree', '--file', file));
    check(rules.name === 'data-extraction-rules', `${file}: the root element is ${rules.name}.`);
    for (const { name } of rules.children) check(SECTIONS.includes(name), `${file}: unexpected section ${name}.`);
    for (const name of SECTIONS) {
      const found = rules.children.filter((section) => section.name === name);
      check(found.length === 1, `${file}: expected one ${name} section, found ${found.length}.`);
      const rulesInSection = found.flatMap((section) => section.children);
      check(rulesInSection.every((rule) => rule.name === 'exclude'), `${file}: ${name} may only contain exclude.`);
      const excluded = rulesInSection
        .filter((rule) => rule.name === 'exclude' && rule.attributes.path === '.')
        .map((rule) => rule.attributes.domain);
      const missing = DOMAINS.filter((domain) => !excluded.includes(domain));
      check(missing.length === 0, `${file}: ${name} does not exclude: ${missing.join(', ')}.`);
    }
  }
}

const manifest = parseXml(dump('xmltree', '--file', 'AndroidManifest.xml'));
const applications = manifest.children.filter((element) => element.name === 'application');
if (applications.length !== 1) throw new Error('Expected one application element in the manifest.');
const [application] = applications;

check(application.attributes['android:allowBackup'] === 'false', 'android:allowBackup is not false.');
checkBackupRules(application.attributes['android:dataExtractionRules']);
check(!('android:usesCleartextTraffic' in application.attributes), 'android:usesCleartextTraffic is set.');

const components = application.children.filter((element) => COMPONENTS.includes(element.name));
for (const component of components) {
  const exported = component.attributes['android:exported'];
  // Without the attribute, an intent filter makes a component exported.
  const isClosed = exported === 'false'
    || (exported === undefined && !component.children.some((child) => child.name === 'intent-filter'));
  const label = `${component.name} ${component.attributes['android:name']}`;
  check(isClosed || MAY_BE_EXPORTED.includes(label), `Exported to other apps, but not allowed: ${label}.`);
}

const services = components.filter((component) =>
  component.name === 'service' && component.attributes['android:name'] === LOCATION_SERVICE);
// 0x8 is the location type.
check(services.length === 1 && services[0].attributes['android:foregroundServiceType'] === '0x00000008',
  `${LOCATION_SERVICE} is missing or is not a foreground service of type location only.`);

if (errors.length > 0) {
  for (const error of errors) console.error(`ERROR: ${error}`);
  process.exit(1);
}
