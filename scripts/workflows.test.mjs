// Checks the names of the workflows, what looks them up by name, and that pull requests publish nothing.
// Run: node --test scripts/workflows.test.mjs. This runs in security-scan-packages.yml, for every pull request.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const files = readdirSync(new URL('.github/workflows/', root));
const readFile = (path) => readFileSync(new URL(path, root), 'utf8');
const read = (name) => readFile(`.github/workflows/${name}`);
/** The jobs of a workflow by their name. */
const jobs = (name) => Object.fromEntries(read(name).split(/^jobs:\n/m)[1].split(/^(?=  [\w-]+:\n)/m).map((text) => [/^\s*([\w-]+):/.exec(text)?.[1], text]));
/** The events that start a workflow. */
const events = (name) => [.../^on:\n([^]*?)^permissions:/m.exec(read(name))[1].matchAll(/^  (\w+):/gm)].map((match) => match[1]).sort();
/** The name of a workflow or job, as GitHub shows it. */
const shown = (text, indent = '') => new RegExp(`^${indent}name: (.+)$`, 'm').exec(text)?.[1];

const BUILD = ['build-android-app.yml', 'build-play-store-assets.yml', 'build-cloud-api.yml'];
const PUBLISH = ['publish-play-store-alpha.yml', 'publish-cloud-api.yml', 'publish-project-website.yml'];

test('there are exactly the workflows of intent-033, and the README has them all', () => {
  const names = Object.fromEntries(files.map((file) => [file, shown(read(file))]));
  assert.deepEqual(names, {
    'build-android-app.yml': 'Build Android App',
    'build-cloud-api.yml': 'Build Cloud API',
    'build-play-store-assets.yml': 'Build Play Store Assets',
    'integration-test-cloud-api.yml': 'Integration Test Cloud API',
    'publish-cloud-api.yml': 'Publish Cloud API',
    'publish-play-store-alpha.yml': 'Publish Play Store (alpha)',
    'publish-project-website.yml': 'Publish Project Website',
    'security-scan-code.yml': 'Security Scan Code',
    'security-scan-packages.yml': 'Security Scan Packages',
    'test-project-website.yml': 'Test Project Website',
  });
  const readme = readFile('README.md');
  for (const name of [...Object.values(names), 'Google Play Store', 'Project Website', 'Cloud API']) assert.ok(readme.includes(`| **${name}** |`), name);
  for (const [file, name] of Object.entries(names)) {
    assert.equal(file, `${name.replace(/[()]/g, '').replaceAll(' ', '-').toLowerCase()}.yml`);
    for (const [id, job] of Object.entries(jobs(file))) assert.match(shown(job, '    ') ?? '', /^[A-Z][a-z]+( \w+|$)/, `${file}: ${id}`);
  }
});

test('only existing workflows and actions are named', () => {
  const actions = readdirSync(new URL('.github/actions/', root)).map((name) => `.github/actions/${name}/action.yml`);
  const texts = [
    ...files.map((file) => `.github/workflows/${file}`), ...actions, 'README.md', 'AGENTS.md', 'docker/android-build/README.md', 'infra/README.md', 'src/functions/README.md',
    ...readdirSync(new URL('scripts/', root)).filter((name) => name.endsWith('.mjs')).map((name) => `scripts/${name}`),
  ];
  for (const text of texts) {
    const content = readFile(text);
    for (const [name] of content.matchAll(/\b(?:build|publish|test|integration-test|security-scan)-[\w-]+\.yml/g)) assert.ok(files.includes(name), `${text}: ${name}`);
    for (const [, name] of content.matchAll(/uses: \.\/(\.github\/actions\/[\w-]+)/g)) assert.ok(existsSync(new URL(`${name}/action.yml`, root)), `${text}: ${name}`);
    for (const [, name] of content.matchAll(/uses: \.\/\.github\/workflows\/(\S+)/g)) assert.ok(files.includes(name), `${text}: ${name}`);
  }
});

test('a pull request can publish nothing, and cannot reach the secrets of a deployment', () => {
  for (const file of files) {
    const text = read(file);
    assert.match(text, /^permissions: \{\}$/m, file);
    if (PUBLISH.includes(file)) {
      assert.deepEqual(events(file).filter((event) => event !== 'workflow_call'), ['push', 'workflow_dispatch'], file);
      assert.match(text, /^  push:\n    branches: \[main\]\n/m, file);
      // Started by hand it could be on another branch. All other jobs need this one.
      const [first, ...others] = Object.values(jobs(file)).filter((job) => job.trim());
      assert.match(first, /^    if: .*github\.ref == 'refs\/heads\/main'/m, file);
      for (const job of others) assert.match(job, /^    needs: /m, file);
    } else {
      assert.doesNotMatch(text, /environment:/, file);
      const secrets = [...text.matchAll(/secrets\.(\w+)|secrets: inherit/g)].map(([all, name]) => name ?? all);
      assert.deepEqual([...new Set(secrets)], file === 'integration-test-cloud-api.yml' ? ['AZURE_STATIC_WEB_APPS_TRIAL_TOKEN'] : [], file);
    }
    assert.doesNotMatch(text, /pull_request_target|secrets: inherit/, file);
  }
  const environments = files.flatMap((file) => [...read(file).matchAll(/^    environment:(?: (.+)|\n      name: (.+))$/gm)].map(([, short, long]) => short ?? long));
  assert.deepEqual([...new Set(environments)].sort(), ['Cloud API', 'Google Play Store', 'Project Website']);
});

test('no workflow, action or script can move a version to production', () => {
  const texts = ['.github', 'docker', 'scripts', 'src/store-images'].flatMap((folder) => readdirSync(new URL(`${folder}/`, root), { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile() && !/\.(md|test\.mjs)$/.test(item.name)).map((item) => join(item.parentPath, item.name)));
  for (const text of ['workflows/publish-play-store-alpha.yml', 'actions/merged-version/action.yml', 'android-build/sign.sh', 'scripts/google-play.mjs']) {
    assert.ok(texts.some((path) => path.endsWith(text)), text);
  }
  // Only comments may say who does it.
  for (const text of texts) assert.doesNotMatch(readFileSync(text, 'utf8').replace(/^\s*(#|\/\/|\/?\*).*$/gm, ''), /\bproduction\b|promote/i, text);
});

test('documentation and the website skip the same workflows, and never another file', () => {
  const ignored = (file) => /^    paths-ignore:.*\n((?:      - .+\n)+)/m.exec(read(file))?.[1];
  for (const file of [...BUILD, 'integration-test-cloud-api.yml']) assert.equal(ignored(file), ignored(BUILD[0]), file);
  assert.deepEqual(ignored(BUILD[0]).match(/- (.+)/g), ["- '**.md'", '- .docs/**', '- src/site/**', '- scripts/site.test.mjs', '- scripts/build-site.mjs', '- .github/ISSUE_TEMPLATE/**']);
  for (const file of BUILD) assert.match(read(file), /^  pull_request:\n    branches: \[main, 'v\*\/main'\]\n/m, file);
  // The other checks run for every pull request.
  for (const file of ['security-scan-code.yml', 'security-scan-packages.yml', 'test-project-website.yml']) assert.match(read(file), /^  pull_request:\n(?!    )/m, file);
  assert.match(read('integration-test-cloud-api.yml'), /^  pull_request:\n    branches: \[main\]\n/m);
});

test('the build number stays above the builds from before the workflows got their names', () => {
  // Android and Google Play refuse a lower number. The run number of a workflow starts again at 1 when its file is renamed.
  assert.match(jobs('build-android-app.yml').version, /echo "build=\$\(\(GITHUB_RUN_NUMBER \+ 2000\)\)"/);
});

test('a published app has no cache in it, and is signed without network by a job that runs no packages', () => {
  const { build } = jobs('build-android-app.yml');
  const steps = build.split(/^(?=      - )/m);
  assert.match(steps.find((step) => step.includes('uses: actions/cache@')), /^      - if: github\.event_name == 'pull_request'$/m);
  const { sign } = jobs('publish-play-store-alpha.yml');
  assert.doesNotMatch(sign, /npm |gradle|setup-node|actions\/cache/i);
  assert.match(sign, /without-network\.sh bash docker\/android-build\/sign\.sh/);
  assert.doesNotMatch(sign, /SIGN_AS/);
  // The script puts the environment in a file, so the key and its password must be out of it by then.
  assert.match(sign, /^          unset SIGNING_KEY SIGNING_PASSWORD$[^]*without-network\.sh/m);
  // A pull request signs in the same way, or a problem would only show after the merge.
  assert.match(stepWith(build, 'SIGN_AS: pr'), /^          bash docker\/android-build\/without-network\.sh bash docker\/android-build\/sign\.sh$/m);
  for (const [name, job] of Object.entries(jobs('publish-play-store-alpha.yml'))) if (name !== 'sign') assert.doesNotMatch(job, /ANDROID_SIGNING/, name);
});

test('a version is published only after the security checks, and only for a merged version', () => {
  const app = jobs('publish-play-store-alpha.yml');
  assert.match(app.sign, /^    needs: \[version, build, security\]$/m);
  assert.match(app.release, /^    needs: \[version, sign\]$/m);
  const cloud = jobs('publish-cloud-api.yml');
  assert.match(cloud.publish, /^    needs: \[version, security, build\]$/m);
  for (const job of [app.sign, app.release, cloud.publish]) assert.doesNotMatch(job, /^    if:/m);
  for (const { security, build } of [app, cloud]) {
    for (const job of [security, build]) assert.match(job, /^    if: needs\.version\.outputs\.version != ''$/m);
    assert.match(security, /uses: \.\/\.github\/actions\/wait-for-code-scan/);
  }
  for (const file of ['build-android-app.yml', 'build-cloud-api.yml']) assert.match(jobs(file).packages, /run: node scripts\/security\.mjs packages /);
  assert.ok(readFile('.github/actions/wait-for-code-scan/action.yml').includes('/actions/workflows/security-scan-code.yml/runs?'));
  // Without these two, the scan after a release never starts, or never sees that a package stopped one.
  const scan = read('security-scan-packages.yml');
  assert.equal(/^    workflows: \[(.+?)\]/m.exec(scan)[1], shown(read('publish-play-store-alpha.yml')));
  assert.equal(/endswith\("(.+?)"\)/.exec(scan)[1], shown(jobs('build-android-app.yml').packages, '    '));
});

/** The step of a job that has this text, as a whole. */
const stepWith = (job, text) => job.split(/^(?=      - )/m).find((step) => step.includes(text)) ?? assert.fail(`no step with ${text}`);

test('a pull request to main checks the version, the release notes, the store page and a backup', () => {
  const { version } = jobs('build-android-app.yml');
  assert.match(stepWith(version, 'version.mjs'), /^          if \[ -z "\$VERSION" \]; then VERSION=\$\(node scripts\/version\.mjs branch "\$BASE" "\$HEAD"\); fi$/m);
  assert.match(stepWith(version, 'check-release'), /^        if: github\.event_name == 'pull_request' && github\.base_ref == 'main'\n        run: node scripts\/store\.mjs check-release$/m);
  // Without the tags, every version would look new.
  assert.match(version, /^          fetch-depth: 0/m);
  assert.match(stepWith(jobs('build-play-store-assets.yml').images, 'store.mjs check '), /^      - run: node scripts\/store\.mjs check "\$RUNNER_TEMP\/store"$/m);
  const { backup, trial } = jobs('integration-test-cloud-api.yml');
  assert.match(stepWith(backup, 'check-cloud.mjs'), /^          node scripts\/check-cloud\.mjs http:\/\/127\.0\.0\.1:5174$/m);
  assert.match(stepWith(trial, 'check-cloud.mjs'), /if node scripts\/check-cloud\.mjs "\$SITE" trial; then exit 0; fi\n.*\n          done\n          exit 1$/m);
  for (const job of [version, backup, trial]) assert.doesNotMatch(job, /continue-on-error/);
});

test('a version is checked again before it is published', () => {
  const { version, images, release } = jobs('publish-play-store-alpha.yml');
  assert.match(stepWith(version, 'version.mjs release'), /^        run: node scripts\/version\.mjs release "\$VERSION"$/m);
  const publish = stepWith(release, 'gh release create');
  assert.match(publish, /^          node scripts\/version\.mjs release "\$VERSION"$/m);
  assert.ok(publish.indexOf('version.mjs release') < publish.indexOf('gh release create'));
  for (const job of [version, release]) assert.match(job, /^          fetch-depth: 0/m);
  assert.match(images, /^    if: needs\.version\.outputs\.version != ''$/m);
  // Only images from this repository and from the commit that was merged.
  assert.ok(images.includes('.workflow_run.head_sha == \\"$HEAD\\" and .workflow_run.head_repository_id == .workflow_run.repository_id'));
  // Only a successful code scan lets a version through.
  const scan = readFile('.github/actions/wait-for-code-scan/action.yml');
  assert.deepEqual(scan.match(/^ *[\w| ]+\) .*exit 0.*$/gm).map((line) => line.trim()), ['success) exit 0 ;;']);
  assert.match(scan, /exit 1\s*$/);
});

test('a merge of only documentation cannot replace a version that waits to be published', () => {
  // GitHub keeps one waiting run or job for each group, and a newer one replaces it. Jobs that are skipped do not count.
  for (const file of ['publish-play-store-alpha.yml', 'publish-cloud-api.yml']) assert.doesNotMatch(read(file), /^concurrency:/m, file);
  const { play, store } = jobs('publish-play-store-alpha.yml');
  assert.match(play, /^    concurrency: &google .*\n      group: google-play\n      cancel-in-progress: false$/m);
  assert.match(store, /^    concurrency: \*google$/m);
  const { publish } = jobs('publish-cloud-api.yml');
  assert.match(publish, /^    concurrency:\n      group: publish-cloud-api\n      cancel-in-progress: false$/m);
  // An older API never comes back. The whole step, before anything is published.
  const check = stepWith(publish, 'Check that no newer version was merged');
  assert.ok(check.includes(`
          newest=$(node scripts/version.mjs merged < "$RUNNER_TEMP/pulls.json" | sed -n 's/^version=//p')
          if [ "$newest" != "$VERSION" ]; then echo "::error::Version $newest was merged after $VERSION, so $VERSION is not published."; exit 1; fi
`));
  assert.doesNotMatch(check, /^        (if|continue-on-error):/m);
  assert.ok(publish.indexOf(check) < publish.indexOf(stepWith(publish, 'uses: ./.github/actions/publish-to-azure')));
});

test('every pull request runs the tests of all scripts', () => {
  assert.match(jobs('security-scan-packages.yml').changed, /run: node --test scripts\/\*\.test\.mjs$/m);
});

test('the store page fails without stopping the testers, and turns the workflow red', () => {
  const { play, store } = jobs('publish-play-store-alpha.yml');
  assert.match(play, /^    if: \$\{\{ !cancelled\(\) && needs\.release\.result == 'success' \}\}/m);
  assert.match(play, /^      store: \$\{\{ steps\.play\.outputs\.store \}\}$/m);
  assert.match(store, /^    if: \$\{\{ !cancelled\(\) && needs\.play\.outputs\.store == 'failed' \}\}$/m);
});

test('the badge gets the version after Google accepted it, and a refused version does not stop the website', () => {
  const { play, website } = jobs('publish-play-store-alpha.yml');
  // The deployment links to the release, only if the step wrote a version.
  assert.match(play, /^      url: \$\{\{ steps\.play\.outputs\.version && format\('https:\/\/github\.com\/\{0\}\/releases\/tag\/v\{1\}', github\.repository, steps\.play\.outputs\.version\) \}\}/m);
  assert.match(play, /^    outputs:\n      version: \$\{\{ steps\.play\.outputs\.version \}\}\n[^]*^        id: play$/m);
  assert.match(website, /^      closed-test: \$\{\{ needs\.play\.outputs\.version \}\}$/m);
  assert.match(website, /^    needs: \[release, play\]\n    if: \$\{\{ !cancelled\(\) && needs\.release\.result == 'success' \}\}/m);
  const { check, publish } = jobs('publish-project-website.yml');
  // Without all rights of the called jobs, GitHub refuses to start the whole workflow.
  for (const job of [check, publish]) {
    for (const [right] of /^    permissions:\n((?:      .+\n)+)/m.exec(job)[1].matchAll(/^      .+$/gm)) assert.ok(website.includes(`${right}\n`), right);
  }
  // Without these, GitHub skips the jobs when the upload to Google Play failed.
  assert.match(check, /^    if: \$\{\{ !cancelled\(\) && github\.ref == 'refs\/heads\/main' \}\}$/m);
  assert.match(publish, /^    if: \$\{\{ !cancelled\(\) && needs\.check\.result == 'success' && needs\.check\.outputs\.ready == 'true' \}\}$/m);
  // The merge of a version waits for its release.
  assert.match(check, /id: merged\n        if: github\.event_name == 'push' && !inputs\.is-release\n/);
  assert.match(check, /id: release\n        if: steps\.merged\.outputs\.version == ''\n/);
  assert.match(website, /^      is-release: true$/m);
  // The whole step, so that nothing is swapped or lets an error pass.
  assert.ok(check.includes(`
      - if: steps.release.outputs.ready == 'true'
        env:
          GH_TOKEN: \${{ github.token }}
          CLOSED_TEST: \${{ inputs.closed-test }}
        run: node scripts/badges.mjs "$RUNNER_TEMP/site"
      - if: steps.release.outputs.ready == 'true'
        uses: actions/upload-pages-artifact@`));
  assert.match(read('publish-project-website.yml'), /^      - scripts\/badges\.mjs$/m);
  for (const job of ['sign', 'store']) assert.doesNotMatch(jobs('publish-play-store-alpha.yml')[job], /url:/);
});

test('actions from others have a fixed commit', () => {
  const actions = readdirSync(new URL('.github/actions/', root)).map((name) => `.github/actions/${name}/action.yml`);
  for (const text of [...files.map((file) => `.github/workflows/${file}`), ...actions]) {
    for (const [, name] of readFile(text).matchAll(/uses: (?!\.\/)(.+)$/gm)) assert.match(name, /^[\w./-]+@[0-9a-f]{40} # v\d/, `${text}: ${name}`);
  }
});
