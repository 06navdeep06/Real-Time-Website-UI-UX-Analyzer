// The panel. Lives in its own shadow root so page styles cannot reach it, and is built
// with DOM calls rather than innerHTML, which many sites forbid (Trusted Types).
// Injecting this file again closes it: that is how the toolbar button toggles.

(() => {
  const { HOST_ID, run, vitals, toMarkdown } = globalThis.UXAudit;
  if (globalThis.UXPanel) {
    globalThis.UXPanel.close();
    return;
  }

  const CSS_TEXT = `
    :host { all: initial; color-scheme: light dark; }
    * { box-sizing: border-box; }
    .panel {
      --bg: #fff; --fg: #16181d; --dim: #5b616e; --line: #dfe2e8; --tint: #f3f4f7;
      --serious: #b3261e; --moderate: #8a5300; --minor: #5b616e; --good: #1b6e3c; --mark: #0b57d0;
      position: fixed; z-index: 2147483647; top: 12px; right: 12px; bottom: 12px;
      width: min(380px, calc(100vw - 24px)); display: flex; flex-direction: column;
      background: var(--bg); color: var(--fg); border: 1px solid var(--line); border-radius: 8px;
      box-shadow: 0 8px 30px rgb(0 0 0 / .22); font: 13px/1.45 system-ui, sans-serif; overflow: hidden;
    }
    .panel.left { right: auto; left: 12px; }
    @media (prefers-color-scheme: dark) {
      .panel { --bg: #17191e; --fg: #eceef2; --dim: #a3a9b6; --line: #33373f; --tint: #22252c;
        --serious: #ff9a91; --moderate: #f2b661; --minor: #a3a9b6; --good: #7fd6a0; --mark: #8ab4f8; }
    }
    header, footer { display: flex; gap: 6px; align-items: center; padding: 8px 12px; }
    header { border-bottom: 1px solid var(--line); }
    footer { border-top: 1px solid var(--line); }
    h2 { font-size: 14px; font-weight: 600; margin: 0; flex: 1; }
    button { font: inherit; color: inherit; background: none; border: 1px solid var(--line); border-radius: 5px;
      min-height: 30px; padding: 3px 10px; cursor: pointer; }
    button:hover { background: var(--tint); }
    :focus-visible { outline: 2px solid var(--mark); outline-offset: -2px; }
    .status { flex: 1; color: var(--dim); font-size: 12px; }
    .scroll { overflow-y: auto; flex: 1; overscroll-behavior: contain; }
    dl { display: grid; grid-template-columns: repeat(3, 1fr); margin: 0; border-bottom: 1px solid var(--line); }
    dl div { padding: 9px 12px; }
    dt { color: var(--dim); font-size: 12px; }
    dd { margin: 0; font-size: 17px; font-variant-numeric: tabular-nums; }
    dd small { display: block; font-size: 12px; color: var(--dim); }
    dd small.good { color: var(--good); }
    dd small.poor { color: var(--serious); }
    dd small.needs-work { color: var(--moderate); }
    details { border-bottom: 1px solid var(--line); }
    summary { display: flex; gap: 10px; padding: 9px 12px; cursor: pointer; list-style: none; }
    summary::-webkit-details-marker { display: none; }
    summary:hover { background: var(--tint); }
    .title { flex: 1; font-weight: 500; }
    .title small { display: block; font-weight: 400; font-size: 12px; color: var(--dim); }
    .serious b { color: var(--serious); } .moderate b { color: var(--moderate); } .minor b { color: var(--minor); }
    summary > b { font-variant-numeric: tabular-nums; }
    .fix { margin: 0; padding: 0 12px 8px; color: var(--dim); }
    ul { list-style: none; margin: 0; padding: 0 0 6px; }
    .item { display: block; width: 100%; text-align: left; border: 0; border-radius: 0; padding: 6px 12px; overflow-wrap: anywhere; }
    .item[aria-current="true"] { background: var(--tint); box-shadow: inset 3px 0 var(--mark); }
    .item code { display: block; font: 12px/1.4 ui-monospace, Consolas, monospace; color: var(--dim); }
    .plain { padding: 10px 12px; margin: 0; color: var(--dim); }
    .box { position: fixed; z-index: 2147483646; pointer-events: none; border: 2px solid #0b57d0;
      outline: 2px solid #fff; border-radius: 2px; }
    [hidden] { display: none !important; }
  `;

  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
      else if (key in el) el[key] = value;
      else el.setAttribute(key, value);
    }
    el.append(...children);
    return el;
  }

  const host = h('div', { id: HOST_ID });
  const root = host.attachShadow({ mode: 'open' });
  const sheet = new CSSStyleSheet(); // allowed under any content security policy
  sheet.replaceSync(CSS_TEXT);
  root.adoptedStyleSheets = [sheet];

  const status = h('span', { className: 'status', role: 'status' });
  const speed = h('dl');
  const list = h('div');
  const box = h('div', { className: 'box', hidden: true });
  const copy = h('button', { type: 'button', textContent: 'Copy report', onclick: copyReport });
  const panel = h('section', { className: 'panel', 'aria-label': 'UI audit' },
    h('header', {},
      h('h2', { textContent: 'UI audit' }),
      h('button', { type: 'button', textContent: 'Move', title: 'Move to the other side', onclick: () => panel.classList.toggle('left') }),
      h('button', { type: 'button', textContent: 'Close', onclick: close })),
    h('div', { className: 'scroll' }, speed, list),
    h('footer', {}, status, h('button', { type: 'button', textContent: 'Check again', onclick: check }), copy));
  root.append(box, panel);

  let report = null;
  let selected = null;

  function drawSpeed() {
    speed.replaceChildren(...vitals().map((v) => h('div', { title: v.name },
      h('dt', { textContent: v.id }),
      h('dd', {}, v.value, h('small', { className: v.rating.replace(' ', '-'), textContent: v.rating })))));
  }

  function check() {
    select(null);
    report = run();
    const total = report.findings.reduce((sum, f) => sum + f.items.length, 0);
    status.textContent = total ? `${total} problem${total === 1 ? '' : 's'} at ${report.width} px wide` : 'No problems found';
    list.replaceChildren(
      ...report.findings.map((f) => h('details', { className: f.level },
        h('summary', {},
          h('span', { className: 'title' }, f.title, h('small', { textContent: `${f.level} · ${f.ref}` })),
          h('b', { textContent: f.items.length })),
        h('p', { className: 'fix', textContent: f.fix }),
        h('ul', {}, ...f.items.map((item) => h('li', {}, item.el
          ? h('button', { type: 'button', className: 'item', onclick: (e) => select(item.el, e.currentTarget) },
            item.text || item.el.localName, h('code', { textContent: item.detail }))
          : h('p', { className: 'plain', textContent: item.detail })))))),
      ...(report.findings.length ? [] : [h('p', { className: 'plain', textContent: 'The automatic checks found nothing wrong. They cannot judge everything: try the page with a keyboard, and at phone width.' })]),
      ...report.notes.map((note) => h('p', { className: 'plain', textContent: note })));
    drawSpeed();
  }

  function select(el, row) {
    root.querySelector('[aria-current]')?.removeAttribute('aria-current');
    selected = el;
    if (row) row.setAttribute('aria-current', 'true');
    if (!el) { box.hidden = true; return; }
    if (!el.isConnected) {
      box.hidden = true;
      status.textContent = 'That element is gone. Check again.';
      return;
    }
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    // Keep the panel off the element it is pointing at.
    const target = el.getBoundingClientRect();
    const own = panel.getBoundingClientRect();
    if (target.right > own.left && target.left < own.right && target.width < innerWidth - own.width) panel.classList.toggle('left');
    follow();
  }

  /** Keeps the outline on its element while the page scrolls or moves. */
  function follow() {
    if (!selected?.isConnected || !host.isConnected) { box.hidden = true; return; }
    const r = selected.getBoundingClientRect();
    Object.assign(box.style, { left: `${r.x - 4}px`, top: `${r.y - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px` });
    box.hidden = false;
    requestAnimationFrame(follow);
  }

  async function copyReport() {
    const text = toMarkdown(report);
    let copied = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch { // plain http pages have no clipboard API
      const area = h('textarea', { value: text });
      root.append(area);
      area.select();
      copied = document.execCommand('copy');
      area.remove();
    }
    copy.textContent = copied ? 'Copied' : 'Could not copy';
    setTimeout(() => { copy.textContent = 'Copy report'; }, 1500);
  }

  // Say when the results are out of date instead of re-running on every change.
  const watcher = new MutationObserver(() => { status.textContent = 'The page has changed. Check again.'; });
  const timer = setInterval(drawSpeed, 1000);
  const onKey = (event) => { if (event.key === 'Escape' && event.composedPath().includes(host)) close(); };

  function close() {
    watcher.disconnect();
    clearInterval(timer);
    document.removeEventListener('keydown', onKey, true);
    host.remove();
    delete globalThis.UXPanel;
  }

  globalThis.UXPanel = { close };
  document.addEventListener('keydown', onKey, true);
  document.documentElement.append(host);
  // Performance entries that were buffered before we arrived are delivered in the next task.
  setTimeout(() => {
    if (!host.isConnected) return;
    check();
    watcher.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'src', 'href'] });
  }, 50);
})();
