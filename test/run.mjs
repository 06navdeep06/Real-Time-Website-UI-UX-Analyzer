// Loads the real extension into a real browser, clicks its toolbar button, and compares what
// it flags with the data-expect marks in the fixtures. No dependencies: node test/run.mjs
// Set CHROME to use a particular browser. Pass --shots <dir> to keep screenshots.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const here = import.meta.dirname;
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const browser = [process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
if (!browser) throw new Error('No Chrome found. Set CHROME to its path.');

const server = createServer(async (req, res) => {
  const name = req.url.split(/[?#]/)[0].slice(1);
  if (!['fixture.html', 'bare.html', 'csp.html'].includes(name)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': 'text/html' }).end(await readFile(join(here, name)));
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;

const profile = mkdtempSync(join(tmpdir(), 'ux-audit-'));
const chrome = spawn(browser, ['--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging',
  `--user-data-dir=${profile}`, '--no-first-run', '--window-size=1200,900', 'about:blank',
  ...(process.env.CI ? ['--no-sandbox'] : [])], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

let nextId = 0;
let buffer = '';
const waiting = new Map();
const events = [];
chrome.stdio[4].setEncoding('utf8').on('data', (chunk) => {
  buffer += chunk;
  const messages = buffer.split('\0');
  buffer = messages.pop();
  for (const message of messages.map((m) => JSON.parse(m))) {
    if (message.id) {
      const { done, fail } = waiting.get(message.id);
      waiting.delete(message.id);
      message.error ? fail(new Error(message.error.message)) : done(message.result);
    } else events.push(message);
  }
});
const send = (method, params = {}, sessionId) => new Promise((done, fail) => {
  const id = ++nextId;
  const timer = setTimeout(() => fail(new Error(`${method} timed out`)), 15_000);
  waiting.set(id, { done: (r) => { clearTimeout(timer); done(r); }, fail: (e) => { clearTimeout(timer); fail(e); } });
  chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
});
const until = async (what, probe) => {
  for (let i = 0; i < 100; i++) {
    const value = await probe();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
};

async function open(extension, path, width = 1200) {
  // The toolbar belongs to the tab, which DevTools treats as separate from the page inside it.
  const tabs = async () => (await send('Target.getTargets', { filter: [{ type: 'tab' }] })).targetInfos.map((t) => t.targetId);
  const existing = await tabs();
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const tabId = (await tabs()).find((id) => !existing.includes(id));
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const tab = {
    call: (method, params) => send(method, params, sessionId),
    async eval(expression, contextId) {
      const { result, exceptionDetails } = await this.call('Runtime.evaluate', { expression, contextId, returnByValue: true, awaitPromise: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    },
    click: () => send('Extensions.triggerAction', { id: extension, targetId: tabId }),
    panel: () => tab.eval('!!document.getElementById("ux-analyzer-root")'),
    // The extension's own world, where UXAudit lives; the page cannot see it.
    world: () => until('the content script', () => events.findLast((e) => e.sessionId === sessionId &&
      e.method === 'Runtime.executionContextCreated' && e.params.context.origin === `chrome-extension://${extension}`)?.params.context.id),
    async shot(name) {
      if (!shots) return;
      const { data } = await tab.call('Page.captureScreenshot');
      writeFileSync(join(shots, name + '.png'), Buffer.from(data, 'base64'));
    }
  };
  await tab.call('Runtime.enable');
  await tab.call('Page.enable');
  await tab.call('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
  await tab.call('Page.navigate', { url: `${origin}/${path}` });
  await until('the page', () => tab.eval(`location.pathname === '/${path}' && document.readyState === 'complete'`));
  return tab;
}

const PANEL = 'document.getElementById("ux-analyzer-root").shadowRoot';
const ready = (tab) => until('results', () => tab.eval(`!!document.getElementById('ux-analyzer-root')?.shadowRoot.querySelector('.status').textContent`));

/** [rule, element] pairs that were expected and not found, or found and not expected. */
const COMPARE = `(() => {
  const all = (root) => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot && el.id !== 'ux-analyzer-root' ? all(el.shadowRoot) : [])]);
  const describe = (rule, el) => rule + ': ' + el.outerHTML.slice(0, 90);
  const report = UXAudit.run();
  const found = report.findings.flatMap((f) => f.items.filter((i) => i.el).map((i) => describe(f.id, i.el)));
  const wanted = all(document).filter((el) => el.dataset?.expect).map((el) => describe(el.dataset.expect, el));
  return {
    missed: wanted.filter((x) => !found.includes(x)), wrong: found.filter((x) => !wanted.includes(x)), count: found.length,
    page: report.findings.flatMap((f) => f.items.filter((i) => !i.el).map((i) => f.id + ': ' + i.detail.split(':')[0])),
    badSelectors: report.findings.flatMap((f) => f.items).filter((i) => i.el && i.el.getRootNode().querySelector(i.selector) !== i.el).map((i) => i.selector),
    notes: report.notes, markdown: UXAudit.toMarkdown(report)
  };
})()`;

const TESTS = {
  async 'flags every marked element and nothing else'(ext) {
    const tab = await open(ext, 'fixture.html');
    await tab.click();
    await ready(tab);
    const result = await tab.eval(COMPARE, await tab.world());
    assert.deepEqual({ missed: result.missed, wrong: result.wrong, page: result.page }, { missed: [], wrong: [], page: [] });
    assert.ok(result.count > 10);
    assert.deepEqual(result.badSelectors, []);
    assert.match(result.notes.join(), /^1 text element over/);
    assert.match(result.markdown, /#999999 on #ffffff is 2\.84:1, needs 4\.5:1\. Try #7/);
    assert.match(result.markdown, /#f4f4f5 on #0084d1 is 3\.65:1, needs 4\.5:1\. Try a #\w{6} background/);
    await until('LCP in the panel', () => tab.eval(`${PANEL}.querySelector('dd small').textContent === 'good'`));
    await tab.shot('panel');
  },
  async 'reports missing basics, blocked zoom and sideways scrolling'(ext) {
    const tab = await open(ext, 'bare.html');
    await tab.click();
    await ready(tab);
    const result = await tab.eval(COMPARE, await tab.world());
    assert.deepEqual({ missed: result.missed, wrong: result.wrong }, { missed: [], wrong: [] });
    assert.deepEqual(result.page.sort(), ['document: No <title>', 'document: No lang on <html>', 'headings: No h1 on the page',
      'zoom: width=device-width, user-scalable=no']);
  },
  async 'opens under a strict content security policy'(ext) {
    const tab = await open(ext, 'csp.html');
    await tab.click();
    await ready(tab);
    assert.equal(await tab.eval(`${PANEL}.querySelector('.status').textContent`), 'No problems found');
    assert.equal(await tab.eval(`getComputedStyle(${PANEL}.querySelector('.panel')).position`), 'fixed');
  },
  async 'the button toggles, and leaves the page as it was'(ext) {
    const tab = await open(ext, 'fixture.html');
    const before = await tab.eval('document.documentElement.outerHTML');
    for (const expected of [true, false, true, false]) {
      await tab.click();
      await until(expected ? 'open' : 'closed', async () => (await tab.panel()) === expected);
    }
    assert.equal(await tab.eval('document.documentElement.outerHTML'), before);
  },
  async 'choosing a problem outlines that element, clear of the panel'(ext) {
    const tab = await open(ext, 'fixture.html', 800);
    await tab.click();
    await ready(tab);
    await tab.eval(`(() => { const d = [...${PANEL}.querySelectorAll('details')].find((d) => d.textContent.includes('hard to tap')); d.open = true; d.querySelector('.item').click(); })()`);
    const seen = await until('the outline', () => tab.eval(`(() => {
      const box = ${PANEL}.querySelector('.box'), b = box.getBoundingClientRect();
      const t = document.querySelector('[data-expect="target-size"]').getBoundingClientRect(), p = ${PANEL}.querySelector('.panel').getBoundingClientRect();
      return box.hidden ? null : { around: b.left < t.left && b.right > t.right && b.top < t.top && b.bottom > t.bottom, onScreen: t.top > 0 && t.bottom < innerHeight, clear: t.right < p.left || t.left > p.right };
    })()`));
    assert.deepEqual(seen, { around: true, onScreen: true, clear: true });
    await tab.shot('selected');
  },
  async 'says when the results are out of date'(ext) {
    const tab = await open(ext, 'fixture.html');
    await tab.click();
    await ready(tab);
    await new Promise((r) => setTimeout(r, 200));
    await tab.eval('document.body.append(document.createElement("p"))');
    await until('the notice', () => tab.eval(`${PANEL}.querySelector('.status').textContent.includes('has changed')`));
  }
};

let failed = 0;
try {
  const { id } = await send('Extensions.loadUnpacked', { path: resolve(here, '..') });
  for (const [name, test] of Object.entries(TESTS)) {
    try {
      await test(id);
      console.log('ok   ' + name);
    } catch (error) {
      failed++;
      console.log(`FAIL ${name}\n     ${error.message.replace(/\n/g, '\n     ')}`);
    }
  }
} finally {
  const closed = new Promise((done) => chrome.once('exit', done));
  await send('Browser.close').catch(() => chrome.kill());
  await closed;
  server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
process.exitCode = failed ? 1 : 0;
