// Checks the rules for stopping a release. Run: node --test scripts/security.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mavenPackages, npmPackages, sbom } from '../docker/android-build/sbom.mjs';
import { findings, issue, judge, ownCode, report } from './security.mjs';

const now = new Date('2027-01-11T12:00:00Z');
const list = { metadata: { component: { version: '0.4' } }, components: [{ name: 'example-zip', version: '3.2.0' }] };
const scan = (max_severity, label) => ({
  results: [{
    packages: [{
      package: { name: 'example-zip', version: '3.2.0' },
      groups: [{ ids: ['GHSA-aaaa'], aliases: ['CVE-1', 'GHSA-aaaa'], max_severity }],
      vulnerabilities: [{ id: 'GHSA-aaaa', database_specific: label && { severity: label } }],
    }],
  }],
});
const severity = (...args) => findings(scan(...args), list)[0].severity;
const exception = { id: 'GHSA-aaaa', package: 'example-zip', reason: 'Only used while building.', until: '2027-03-01' };
const stops = (...exceptions) => judge(findings(scan('7.5', 'HIGH'), list), exceptions, now).blocking.length === 1;

test('high and critical vulnerabilities stop a release, others are only reported', () => {
  for (const [score, label, expected] of [
    ['9.0', undefined, 'critical'], ['7.0', undefined, 'high'], ['6.9', undefined, 'moderate'], ['3.9', undefined, 'low'],
    ['', 'HIGH', 'high'], ['5.3', 'CRITICAL', 'critical'], ['7.5', 'MODERATE', 'high'], ['5.3', 'MODERATE', 'moderate'],
  ]) assert.equal(severity(score, label), expected, `${score} ${label}`);
  assert.ok(stops());
  const { blocking, minor } = judge(findings(scan('6.9'), list), [], now);
  assert.deepEqual([blocking.length, minor.length], [0, 1]);
});

test('a vulnerability without a severity counts as high', () => {
  for (const args of [[''], [undefined], ['', 'UNKNOWN'], ['0']]) assert.equal(severity(...args), 'high');
});

test('a valid exception lets a release through', () => {
  assert.ok(!stops(exception));
  assert.ok(!stops({ ...exception, id: 'CVE-1' }), 'other name of the same vulnerability');
  assert.ok(!stops({ ...exception, until: '2027-01-11' }), 'the last day counts');
  assert.ok(!stops({ ...exception, until: '2027-04-11' }), '90 days');
});

test('an exception that is not valid does not', () => {
  for (const change of [
    { until: '2027-01-10' }, { until: '2027-04-12' }, { until: undefined }, { until: '1 March 2027' }, { until: '2027-02-31' },
    { reason: '' }, { reason: '  ' }, { reason: undefined }, { id: 'GHSA-bbbb' }, { package: 'example-svg' },
  ]) assert.ok(stops({ ...exception, ...change }), JSON.stringify(change));
});

test('a scan that skipped packages gives no result', () => {
  assert.throws(() => findings({ results: [] }, list), /did not check 1 of 1/);
  assert.throws(() => findings({ results: [] }, { components: [] }), /did not check/);
});

const alert = (change = {}) => ({
  state: 'open',
  rule: { id: 'js/secret-rule', security_severity_level: 'high' },
  most_recent_instance: { location: { path: 'src/app/src/core/secret.ts' } },
  ...change,
});
const dismissed = (dismissed_comment, dismissed_reason = "won't fix") =>
  alert({ state: 'dismissed', dismissed_at: '2027-01-01T10:00:00Z', dismissed_comment, dismissed_reason });
const at = (path) => alert({ most_recent_instance: { location: { path } } });
const level = (security_severity_level) => alert({ rule: { security_severity_level } });

test('counts serious findings in own code, but not in tests or parts that are not in the app', () => {
  const count = (...alerts) => ownCode(alerts, now).blocking;
  assert.equal(count(alert(), level('critical'), level(null), at('src/app/plugins/x.ts'), at('src/app/app.config.ts')), 5);
  assert.equal(count(level('medium'), level('low'), alert({ state: 'fixed' })), 0);
  assert.equal(count(at('src/app/tests/ui/x.tsx'), at('src/app/src/x.test.ts'), at('src/web/src/x.ts'), at('scripts/x.mjs')), 0);
});

test('an exception for own code needs a reason and an end date at most 90 days after it was made', () => {
  const both = (one) => { const { open, blocking } = ownCode([one], now); return [open, blocking]; };
  assert.deepEqual(both(dismissed('Not reachable, until 2027-03-01')), [1, 0], 'still counted as open');
  assert.deepEqual(both(dismissed('Not reachable, until 2027-04-01')), [1, 0], '90 days');
  for (const comment of [null, '', 'Not reachable', 'until 2027-03-01', 'Old, until 2027-01-10', 'Long, until 2027-04-02', 'Not reachable, until March']) {
    assert.deepEqual(both(dismissed(comment)), [1, 1], String(comment));
  }
  assert.deepEqual(both(dismissed('Not reachable', 'used in tests')), [1, 1]);
  assert.deepEqual(both(dismissed(null, 'false positive')), [0, 0]);
});

const analysis = (created_at, category = '/language:javascript-typescript', error = '') => ({ created_at, category, error });
const full = (alerts = [], analyses = [analysis('2027-01-11T04:00:00Z')]) =>
  report(scan('9.8'), list, alerts, analyses, [], now);

test('the report has the date of the oldest check and no details of own code', () => {
  assert.equal(full().date, '2027-01-11T04:00:00.000Z');
  assert.equal(full([], [analysis('2026-12-01T04:00:00Z'), analysis('2027-01-04T04:00:00Z'), analysis('2027-01-11T04:00:00Z', '/language:csharp'),
    analysis('2027-01-11T04:00:00Z', undefined, 'failed')]).date, '2027-01-04T04:00:00.000Z');
  assert.throws(() => full([], []), /has not checked/);
  const text = JSON.stringify([full([alert()]), issue(full([alert()]), [])]);
  assert.doesNotMatch(text, /secret/);
  assert.deepEqual(full([alert()]).ownCode, { open: 1, blocking: 1 });
});

test('opens one issue for a new finding, and none for what was reported before', () => {
  const first = issue(full(), []);
  assert.match(first.body, /GHSA-aaaa in example-zip 3\.2\.0, critical/);
  const issues = (state) => [{ ...first, state }];
  assert.equal(issue(full(), issues('OPEN')), null);
  assert.equal(issue(full(), issues('CLOSED')), null);
  assert.ok(issue(full(), [{ ...first, title: 'By someone else' }]));
  const own = issue(full([alert()]), issues('OPEN'));
  assert.doesNotMatch(own.body, /GHSA/);
  assert.equal(issue(full([alert()]), [...issues('OPEN'), { ...own, state: 'OPEN' }]), null);
  assert.equal(issue({ version: '0.4', blocking: [], ownCode: { open: 1, blocking: 0 } }, []), null);
});

const lock = {
  lockfileVersion: 3,
  packages: {
    '': { name: 'draf-mobile' },
    'node_modules/expo': { version: '58.1.5' },
    'node_modules/react-native': { version: '0.88.2' },
    'node_modules/@maplibre/maplibre-react-native': { version: '11.5.2' },
    'node_modules/expo/node_modules/ms': { version: '2.0.0' },
    'node_modules/ms': { version: '2.1.3', optional: true },
    'node_modules/both': { version: '1.0.0', devOptional: true },
    'node_modules/jest': { version: '30.5.2', dev: true },
  },
};
const android = 'com.facebook.react:react-android:0.88.2\norg.example:map:1.0\n';

test('the SBOM has npm packages and Android libraries, but no development packages', () => {
  const { components } = sbom([...npmPackages(lock), ...mavenPackages(android)], '0.4', now);
  assert.deepEqual(components.map(({ purl }) => purl), [
    'pkg:maven/com.facebook.react/react-android@0.88.2', 'pkg:maven/org.example/map@1.0',
    'pkg:npm/%40maplibre/maplibre-react-native@11.5.2', 'pkg:npm/both@1.0.0', 'pkg:npm/expo@58.1.5',
    'pkg:npm/ms@2.0.0', 'pkg:npm/ms@2.1.3', 'pkg:npm/react-native@0.88.2',
  ]);
});

test('refuses an SBOM that is not complete', () => {
  assert.throws(() => sbom(npmPackages(lock), '0.4'), /react-android is missing/);
  assert.throws(() => sbom(mavenPackages(android), '0.4'), /expo, react-native/);
  assert.throws(() => mavenPackages('org.example:map'), /not group:name:version/);
  assert.throws(() => npmPackages({ lockfileVersion: 2 }), /version 3/);
});
