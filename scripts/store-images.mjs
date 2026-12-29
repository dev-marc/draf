// Draws the phone screens of the store page with the browser of this computer, and puts them with src/store/ in a new folder.
//   node scripts/store-images.mjs <new folder>
// CHROME is the browser, if it is not Google Chrome. The pages are in src/store-images/. Needs no packages.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LANGUAGES, pageOf, SCREENS } from '../src/store-images/screens.mjs';

const STORE = fileURLToPath(new URL('../src/store/', import.meta.url));
const CSS = new URL('../src/store-images/style.css', import.meta.url).href;
const SIZE = { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false };

/** Starts the browser and returns `send`, for its DevTools commands. */
async function openBrowser(profile) {
  const chrome = spawn(process.env.CHROME ?? 'google-chrome', ['--headless=new', '--no-first-run', '--disable-background-networking', '--disable-component-update', '--disable-gpu', '--hide-scrollbars',
    '--force-color-profile=srgb', '--font-render-hinting=none', '--allow-file-access-from-files', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    // Only pages of this repository are opened. Root, for example in a container, has no sandbox.
    ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const closed = new Promise((done) => { chrome.once('close', done); });
  const address = await new Promise((done, fail) => {
    let text = '';
    chrome.stderr.on('data', (data) => {
      text += data;
      const found = /DevTools listening on (ws:\S+)/.exec(text)?.[1];
      if (found) done(found);
    });
    chrome.once('error', fail);
    chrome.once('close', () => fail(new Error(`The browser stopped: ${text.trim().slice(-500)}`)));
  });
  const socket = new WebSocket(address);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error('No connection with the browser.')); });
  const waiting = new Map();
  let count = 0;
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    const answer = waiting.get(id);
    waiting.delete(id);
    if (error) answer?.fail(new Error(error.message));
    else answer?.done(result);
  };
  const send = (method, params = {}, sessionId) => new Promise((done, fail) => {
    count += 1;
    waiting.set(count, { done, fail });
    socket.send(JSON.stringify({ id: count, method, params, sessionId }));
  });
  return { send, async close() { socket.close(); chrome.kill(); await closed; } };
}

/** Waits for the fonts, and refuses a page that misses one or does not fit in its width. */
const READY = `(async () => {
  if (document.readyState !== 'complete') await new Promise((done) => addEventListener('load', done));
  await document.fonts.ready;
  const missing = ['400 16px Anton', '400 16px Archivo', '800 16px Archivo'].filter((font) => !document.fonts.check(font));
  const right = innerWidth - 20;
  const wide = [...document.querySelectorAll('h1, .sub')].filter((text) => text.getBoundingClientRect().right > right);
  const screen = document.querySelector('.screen');
  if (document.fonts.size === 0 || missing.length) return 'a font is missing';
  if (wide.length) return 'too wide: ' + wide[0].textContent;
  return screen.scrollWidth > screen.clientWidth ? 'the screen of the app is too wide' : '';
})()`;

export async function drawStore(output) {
  if (existsSync(output)) throw new Error(`${output} already exists.`);
  const work = mkdtempSync(join(tmpdir(), 'draf-images-'));
  let browser;
  try {
    browser = await openBrowser(join(work, 'profile'));
    const { send } = browser;
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Emulation.setDeviceMetricsOverride', SIZE, sessionId);
    const images = [];
    for (const language of LANGUAGES) {
      for (const screen of SCREENS) {
        const page = join(work, `${language}-${screen}.html`);
        writeFileSync(page, pageOf(screen, language, CSS));
        await send('Page.navigate', { url: pathToFileURL(page).href }, sessionId);
        const { result } = await send('Runtime.evaluate', { expression: READY, awaitPromise: true, returnByValue: true }, sessionId);
        if (result.value !== '') throw new Error(`${language}/${screen}: ${result.value ?? result.description}.`);
        const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
        images.push([join(language, 'phone', `${screen}.png`), Buffer.from(data, 'base64')]);
      }
    }
    // Only when all are right.
    cpSync(STORE, output, { recursive: true });
    for (const language of LANGUAGES) mkdirSync(join(output, language, 'phone'), { recursive: true });
    for (const [path, bytes] of images) writeFileSync(join(output, path), bytes);
    return images.length;
  } finally {
    await browser?.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 5 });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Use: node scripts/store-images.mjs <new folder>.');
    console.log(`${await drawStore(resolve(process.argv[2]))} images are drawn.`);
  } catch (error) {
    console.error(`ERROR: ${error.message}`);
    process.exitCode = 1;
  }
}
