// Checks the names of the workflows, and what looks them up by name. Run: node --test scripts/workflows.test.mjs
// This runs in security-scan-packages.yml, for a pull request that changes any workflow.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (name) => readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), 'utf8');
/** The jobs of a workflow by their name. */
const jobs = (name) => Object.fromEntries(read(name).split(/^jobs:\n/m)[1].split(/^(?=  [\w-]+:\n)/m).map((text) => [/^\s*([\w-]+):/.exec(text)?.[1], text]));

/** The name of a workflow or job, as GitHub shows it. */
const shown = (text, indent = '') => new RegExp(`^${indent}name: (.+)$`, 'm').exec(text)?.[1];

test('workflows and jobs have the names from intent-029, and what looks them up by name finds them', () => {
  const folder = new URL('../.github/workflows/', import.meta.url);
  assert.deepEqual(Object.fromEntries(readdirSync(folder).map((file) => [file, shown(read(file))])), {
    'publish-android-app.yml': 'Publish Android App to Project Website/Google Play Store (closed test)',
    'publish-google-play-production.yml': 'Publish Google Play Production',
    'publish-google-play-store-listing.yml': 'Publish Google Play Store Listing',
    'security-scan-packages.yml': 'Security Scan Packages',
    'security-scan-code.yml': 'Security Scan Code',
    'publish-web-api.yml': 'Publish Web & API',
    'publish-project-website.yml': 'Publish Project Website',
  });
  for (const file of readdirSync(folder)) {
    for (const [id, job] of Object.entries(jobs(file))) assert.match(shown(job, '    ') ?? '', /^[A-Z][a-z]+ \w+/, `${file}: ${id}`);
  }
  // Without these two, the scan after a release never starts, or never sees that a package stopped one.
  const scan = read('security-scan-packages.yml');
  assert.equal(/^    workflows: \[(.+?)\]/m.exec(scan)[1], shown(read('publish-android-app.yml')));
  assert.equal(/select\(\.name == "(.+?)"\)/.exec(scan)[1], shown(jobs('publish-android-app.yml').packages, '    '));
});

test('the build number stays above the builds from before the workflow got its file name', () => {
  // Android and Google Play refuse a lower number. The run number of a workflow starts again at 1 when its file is renamed.
  const step = jobs('publish-android-app.yml').test + jobs('publish-android-app.yml').build;
  const [, added] = /echo "build=\$\(\(GITHUB_RUN_NUMBER \+ (\d+)\)\)"/.exec(step);
  assert.equal(added, '1000');
});

test('a workflow file has the name that GitHub shows, and only existing files are named', () => {
  const root = new URL('../', import.meta.url);
  const files = readdirSync(new URL('.github/workflows/', root));
  // The name of the app workflow also says where the app goes; its file name does not.
  for (const file of files) assert.equal(file, `${shown(read(file)).replace(/ to .*/, '').replace(' & ', ' ').replaceAll(' ', '-').toLowerCase()}.yml`);
  const texts = [
    ...files.map((file) => `.github/workflows/${file}`), 'README.md', 'docker/android-build/README.md', 'infra/README.md',
    ...readdirSync(new URL('scripts/', root)).filter((name) => name.endsWith('.mjs')).map((name) => `scripts/${name}`),
  ];
  for (const text of texts) {
    for (const [, name] of readFileSync(new URL(text, root), 'utf8').matchAll(/workflows\/([\w-]+\.yml)/g)) assert.ok(files.includes(name), `${text}: ${name}`);
  }
});

test('a pull request that changes any workflow runs these tests', () => {
  const scan = read('security-scan-packages.yml');
  assert.match(scan, /^  pull_request:\n    paths:.*\n      - \.github\/\*\*$/m);
  assert.match(jobs('security-scan-packages.yml').test, /run: node --test .*scripts\/workflows\.test\.mjs/);
});

test('the badges get the version after Google accepted it, and a refused version does not stop the website', () => {
  const site = read('publish-project-website.yml');
  for (const [file, job, input] of [['publish-android-app.yml', 'google-play-test', 'closed-test'], ['publish-google-play-production.yml', 'production', 'production']]) {
    const { [job]: send, website } = jobs(file);
    // The deployment links to the release, only if the step wrote a version.
    assert.match(send, /^      url: \$\{\{ steps\.play\.outputs\.version && format\('https:\/\/github\.com\/\{0\}\/releases\/tag\/v\{1\}', github\.repository, steps\.play\.outputs\.version\) \}\}/m);
    assert.match(send, /^    outputs:\n      version: \$\{\{ steps\.play\.outputs\.version \}\}\n[^]*^(?:        |      - )id: play$/m);
    assert.match(website, new RegExp(`^      ${input}: \\$\\{\\{ needs\\.${job}\\.outputs\\.version \\}\\}$`, 'm'));
    // Without this right, GitHub refuses to start the whole workflow.
    assert.match(website, /^      deployments: read$/m);
    assert.match(site, new RegExp(`^      ${input}:\n        type: string$`, 'm'));
  }
  assert.match(jobs('publish-android-app.yml').website, /^    needs: \[release, google-play-test\]\n    if: \$\{\{ !cancelled\(\) && needs\.release\.result == 'success' \}\}/m);
  assert.doesNotMatch(jobs('publish-google-play-production.yml').website, /^    if:/m);
  const { check, publish } = jobs('publish-project-website.yml');
  // Without these, GitHub skips the jobs when the upload to Google Play failed.
  assert.match(check, /^    if: \$\{\{ !cancelled\(\) && github\.ref == 'refs\/heads\/main' \}\}$/m);
  assert.match(publish, /^    if: \$\{\{ !cancelled\(\) && needs\.check\.result == 'success' && needs\.check\.outputs\.ready == 'true' \}\}$/m);
  assert.match(check, /^      deployments: read$/m);
  // The whole step, so that nothing is swapped or lets an error pass.
  assert.ok(check.includes(`
      - if: steps.release.outputs.ready == 'true'
        env:
          GH_TOKEN: \${{ github.token }}
          CLOSED_TEST: \${{ inputs.closed-test }}
          PRODUCTION: \${{ inputs.production }}
        run: node scripts/badges.mjs "$RUNNER_TEMP/site"
      - if: steps.release.outputs.ready == 'true'
        uses: actions/upload-pages-artifact@`));
  for (const file of ['publish-project-website.yml', 'security-scan-packages.yml']) assert.match(read(file), /run: node --test .*scripts\/badges\.test\.mjs/);
  assert.match(site, /^      - scripts\/badges\.mjs$/m);
  assert.doesNotMatch(jobs('publish-google-play-store-listing.yml').store, /url:/);
});
