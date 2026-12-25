// Applies the rules of .docs/adr/adr-006-security-checks-gate-releases.md to the results of the security checks.
//   node scripts/security.mjs packages <osv.json> <sbom.json>    fails if a package stops a release
//   node scripts/security.mjs own-code <alerts.json>             fails if Draf's own code stops a release
//   node scripts/security.mjs report <osv.json> <sbom.json> <alerts.json> <analyses.json> <commit.json>
//                                                                prints the results for the website and the issue
//   node scripts/security.mjs issue <report.json> <issues.json>  prints the issue to open, or nothing
// osv.json comes from OSV-Scanner with --all-packages, the alerts and analyses from GitHub's code scanning API,
// and commit.json is GitHub's answer about the commit of the release.
// This script never prints details of findings in Draf's own code: anyone can read the logs.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MAX_DAYS = 90;
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
/** CodeQL runs every week. An older result means that it stopped working. */
const MAX_AGE = 8 * DAY;
const LEVELS = ['low', 'moderate', 'high', 'critical'];
const exceptionsFile = new URL('../.github/security-exceptions.json', import.meta.url);

const isSerious = (severity) => severity === 'high' || severity === 'critical';
const dayOf = (date) => date.toISOString().slice(0, 10);

/** True from today up to and including the end date, if that is at most 90 days after the start. */
function isCurrent(until, start, now) {
  const end = Date.parse(`${until}T00:00:00Z`);
  // Date.parse turns 31 February into a date in March.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || Number.isNaN(end) || dayOf(new Date(end)) !== until) return false;
  return until >= dayOf(now) && end - Date.parse(dayOf(start)) <= MAX_DAYS * DAY;
}

/** The highest of the score and the label. Without either, a finding counts as high. */
function severityOf(group, vulnerabilities) {
  const score = Number.parseFloat(group.max_severity);
  const levels = vulnerabilities.map((item) => LEVELS.indexOf(String(item.database_specific?.severity).toLowerCase()));
  if (score > 0) levels.push(score >= 9 ? 3 : score >= 7 ? 2 : score >= 4 ? 1 : 0);
  const level = Math.max(-1, ...levels);
  return level < 0 ? 'high' : LEVELS[level];
}

/** All known vulnerabilities in the packages of the SBOM. Throws if the scanner did not check every package. */
export function findings(osv, sbom) {
  const packages = osv.results.flatMap((result) => result.packages);
  const checked = new Set(packages.map((item) => `${item.package.name}@${item.package.version}`));
  const missed = sbom.components
    .map(({ group, name, version }) => `${group ? `${group}:` : ''}${name}@${version}`)
    .filter((name) => !checked.has(name));
  if (sbom.components.length === 0 || missed.length > 0) {
    throw new Error(`OSV-Scanner did not check ${missed.length} of ${sbom.components.length} packages, such as ${missed[0]}.`);
  }
  return packages.flatMap(({ package: { name, version }, groups = [], vulnerabilities = [] }) =>
    groups.map((group) => ({
      package: name,
      version,
      id: group.ids.find((id) => id.startsWith('GHSA-')) ?? group.ids[0],
      ids: [...new Set([...group.ids, ...(group.aliases ?? [])])],
      severity: severityOf(group, vulnerabilities.filter(({ id }) => group.ids.includes(id))),
    })));
}

/** Splits findings into those that stop a release, those with a valid exception, and less serious ones. */
export function judge(found, exceptions, now) {
  const result = { blocking: [], excepted: [], minor: [] };
  for (const { ids, ...finding } of found) {
    const exception = exceptions.find((item) =>
      item.package === finding.package && ids.includes(item.id)
      && typeof item.reason === 'string' && item.reason.trim() !== '' && isCurrent(item.until, now, now));
    if (!isSerious(finding.severity)) result.minor.push(finding);
    else if (exception) result.excepted.push({ ...finding, reason: exception.reason.trim(), until: exception.until });
    else result.blocking.push(finding);
  }
  return result;
}

/** The app's own source, without tests. The API, the test page, scripts and workflows are not on the phone. */
const isShipped = (path) =>
  path.startsWith('src/app/') && !path.startsWith('src/app/tests/') && !/\.test\.[a-z]+$/.test(path);

/**
 * Counts high and critical CodeQL alerts in shipped code. An exception is an alert dismissed on GitHub with
 * a reason and "until YYYY-MM-DD" in the comment. An alert that was fixed after the check of the released commit
 * is still open for the people who have that release, but no longer stops a new one.
 */
export function ownCode(alerts, now, releaseChecked = Infinity) {
  const isFixed = (alert) => alert.state === 'fixed' || alert.most_recent_instance.state === 'fixed';
  const open = alerts.filter((alert) =>
    !(isFixed(alert) && !(Date.parse(alert.fixed_at) > releaseChecked + MINUTE))
    && isShipped(alert.most_recent_instance.location.path)
    && isSerious(alert.rule.security_severity_level ?? 'high'));
  const blocking = open.filter((alert) => {
    if (isFixed(alert)) return false;
    const [, reason, until] = /^(.*?)\buntil (\S+)$/s.exec(alert.dismissed_comment?.trim() ?? '') ?? [];
    return !(alert.state === 'dismissed' && reason?.trim() && isCurrent(until, new Date(alert.dismissed_at), now));
  });
  return { open: open.length, blocking: blocking.length };
}

/** What the website shows. The date is that of the oldest check. */
export function report(osv, sbom, alerts, analyses, commit, exceptions, now = new Date()) {
  const checks = analyses
    .filter(({ category, error }) => category === '/language:javascript-typescript' && !error)
    .map(({ created_at, commit_sha }) => ({ time: Date.parse(created_at), commit: commit_sha }))
    .sort((a, b) => a.time - b.time);
  const last = checks.at(-1)?.time;
  if (!last || now - last > MAX_AGE) throw new Error('CodeQL has not checked the app in the last 8 days. Run the workflow Own code.');
  const released = checks.find((check) => check.commit === commit.sha);
  if (!released) throw new Error('CodeQL has not checked the commit of this release.');
  return {
    version: sbom.metadata.component.version,
    date: new Date(Math.min(last, now.getTime())).toISOString(),
    packages: sbom.components.length,
    ...judge(findings(osv, sbom), exceptions, now),
    ownCode: ownCode(alerts, now, released.time),
  };
}

const OWN_CODE = 'A check of Draf\'s own code';
const TITLE = 'Security check: serious finding';

/** One issue for everything that has not been reported before. Returns null if there is nothing new. */
export function issue({ version, blocking, ownCode: own }, issues) {
  const reported = issues.filter(({ title }) => title === TITLE);
  const fresh = blocking.filter(({ id, package: name }) =>
    !reported.some(({ body }) => body.includes(`${id} in ${name} `)));
  const lines = fresh.map(({ id, package: name, version: number, severity }) => `- ${id} in ${name} ${number}, ${severity}`);
  if (own.blocking > 0 && !reported.some(({ state, body }) => state === 'OPEN' && body.includes(OWN_CODE))) {
    lines.push(`- ${OWN_CODE} needs attention. The owner can see it under Security, Code scanning.`);
  }
  if (lines.length === 0) return null;
  return {
    title: TITLE,
    body: `Found in Draf ${version}, the version that people can download now:\n\n${lines.join('\n')}\n\n`
      + 'New releases wait until this is fixed or has an exception. See docker/android-build/README.md, "Security checks".\n',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...files] = process.argv.slice(2);
  try {
    const input = files.map((file) => JSON.parse(readFileSync(file, 'utf8')));
    const exceptions = JSON.parse(readFileSync(exceptionsFile, 'utf8'));
    const now = new Date();
    if (command === 'packages' && input.length === 2) {
      const { blocking, excepted, minor } = judge(findings(...input), exceptions, now);
      const print = (label, list) => {
        for (const item of list) console.log(`${label}: ${item.id} in ${item.package} ${item.version}, ${item.severity}`);
      };
      print('Reported only', minor);
      print('Exception', excepted);
      print('STOPS A RELEASE', blocking);
      console.log(`${input[1].components.length} packages checked: ${blocking.length} stop a release, ${excepted.length} exceptions, ${minor.length} less serious.`);
      if (blocking.length > 0) process.exitCode = 1;
    } else if (command === 'own-code' && input.length === 1) {
      const { open, blocking } = ownCode(input[0].flat(), now);
      console.log(`High or critical findings in shipped code: ${open} open, of which ${blocking} stop a release.`);
      if (blocking > 0) {
        console.log('The owner can see them on GitHub under Security, Code scanning.');
        process.exitCode = 1;
      }
    } else if (command === 'report' && input.length === 5) {
      const [osv, sbom, alerts, analyses, commit] = input;
      console.log(JSON.stringify(report(osv, sbom, alerts.flat(), analyses.flat(), commit, exceptions, now), null, 2));
    } else if (command === 'issue' && input.length === 2) {
      const found = issue(...input);
      if (found) console.log(JSON.stringify(found));
    } else throw new Error('Use: packages, own-code, report or issue, with the files listed at the top of this script.');
  } catch (error) {
    console.error(`ERROR: ${error.message}`);
    process.exitCode = 2;
  }
}
