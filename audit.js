// The audit engine. Reads the page, changes nothing, and returns findings that
// each point at real elements with a measured value. There is no overall score:
// a single number would have to be made up.
//
// Runs in the page as a content script. Everything hangs off globalThis.UXAudit.

(() => {
  if (globalThis.UXAudit) return;

  const HOST_ID = 'ux-analyzer-root';

  // --- reading the page -----------------------------------------------------

  /** Every element, including those inside open shadow roots, except our own panel. */
  function collect(root, out = []) {
    for (const el of root.querySelectorAll('*')) {
      if (el.id === HOST_ID) continue;
      out.push(el);
      if (el.shadowRoot) collect(el.shadowRoot, out);
    }
    return out;
  }

  /** The parent as rendered: crosses from a shadow root to its host. */
  const parentOf = (el) => el.assignedSlot || el.parentElement || el.getRootNode().host || null;

  function isVisible(el) {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1; // 1px boxes are the usual "screen reader only" trick
  }

  const isHiddenFromAT = (el) => !!el.closest('[aria-hidden="true"], [inert]');
  const isDisabled = (el) => el.matches(':disabled') || !!el.closest('[aria-disabled="true"]');

  function label(el) {
    const text = (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
    return text.length > 60 ? text.slice(0, 57) + '…' : text;
  }

  /** A selector that matches exactly this element within its own root. */
  function selector(el) {
    const root = el.getRootNode();
    const unique = (s) => root.querySelectorAll(s).length === 1;
    if (el.id && unique('#' + CSS.escape(el.id))) return '#' + CSS.escape(el.id);
    const parts = [];
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      if (node !== el && node.id && unique('#' + CSS.escape(node.id))) {
        parts.unshift('#' + CSS.escape(node.id));
        break;
      }
      let part = CSS.escape(node.localName);
      const twins = node.parentElement ? [...node.parentElement.children].filter((c) => c.localName === node.localName) : [];
      if (twins.length > 1) part += `:nth-of-type(${twins.indexOf(node) + 1})`;
      parts.unshift(part);
      if (unique(parts.join(' > '))) break;
    }
    return parts.join(' > ');
  }

  /** An approximation of the accessible name: enough to tell "has one" from "has none". */
  function accessibleName(el) {
    const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
    const referenced = ids.map((id) => el.getRootNode().getElementById(id)?.textContent || '').join(' ').trim();
    if (referenced) return referenced;
    if (el.getAttribute('aria-label')?.trim()) return el.getAttribute('aria-label').trim();
    if (el.labels?.length) {
      const text = [...el.labels].map((l) => l.textContent).join(' ').trim();
      if (text) return text;
    }
    if (el.localName === 'input') {
      if (el.type === 'submit' || el.type === 'reset') return el.value || el.type; // browsers supply a default
      if (el.type === 'button') return el.value.trim();
      if (el.type === 'image') return el.alt.trim();
    } else if (el.localName !== 'select' && el.localName !== 'textarea') {
      const text = contentName(el);
      if (text) return text;
    }
    return (el.getAttribute('title') || '').trim();
  }

  function contentName(el) {
    let text = '';
    for (const node of (el.shadowRoot || el).childNodes) {
      if (node.nodeType === 3) text += node.data;
      if (node.nodeType !== 1 || node.getAttribute('aria-hidden') === 'true') continue;
      if (node.localName === 'slot') text += node.assignedNodes().map((n) => n.textContent).join(' ');
      else if (node.localName === 'img') text += node.alt;
      else text += node.getAttribute('aria-label') || contentName(node) || node.getAttribute('title') || '';
    }
    return text.trim();
  }

  // --- colour ---------------------------------------------------------------

  const pixel = Object.assign(document.createElement('canvas'), { width: 1, height: 1 })
    .getContext('2d', { willReadFrequently: true });
  const parsed = new Map();

  /** Any CSS colour (rgb, oklch, color-mix…) as [r, g, b, a]: the browser does the parsing. */
  function rgba(color) {
    if (!parsed.has(color)) {
      const m = color.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/);
      if (m) {
        parsed.set(color, [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]]);
      } else {
        pixel.clearRect(0, 0, 1, 1);
        pixel.fillStyle = '#000';
        pixel.fillStyle = color;
        pixel.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
        parsed.set(color, [r, g, b, a / 255]);
      }
    }
    return parsed.get(color);
  }

  const over = (top, under, alpha = top[3]) => [0, 1, 2].map((i) => top[i] * alpha + under[i] * (1 - alpha)).concat(1);

  function luminance([r, g, b]) {
    const [R, G, B] = [r, g, b].map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * R + 0.7152 * G + 0.0722 * B;
  }

  function contrast(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }

  /**
   * The text colour and background as painted, or null when a picture, gradient
   * or effect is behind the text and the answer cannot be worked out from CSS.
   */
  function paintedColors(el) {
    const layers = [];
    let opacity = 1;
    for (let node = el; node; node = parentOf(node)) {
      const s = getComputedStyle(node);
      if (s.backgroundImage !== 'none' || s.mixBlendMode !== 'normal' || s.filter !== 'none' ||
          s.backgroundClip === 'text' || (s.backdropFilter && s.backdropFilter !== 'none')) return null;
      opacity *= +s.opacity;
      const bg = rgba(s.backgroundColor);
      if (bg[3] > 0) layers.push(bg);
      if (bg[3] === 1) break;
      // Out-of-flow boxes can sit on top of something that is not an ancestor.
      if (s.position === 'fixed' || s.position === 'absolute') return null;
    }
    if (opacity < 1) return null;
    // Nothing opaque behind the text: it sits on the browser's own page colour.
    const scheme = getComputedStyle(document.documentElement).colorScheme;
    const dark = scheme.includes('dark') && (!scheme.includes('light') || matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark && layers.at(-1)?.[3] !== 1) return null; // that dark shade differs between browsers
    const bg = layers.reduceRight((under, layer) => over(layer, under), [255, 255, 255, 1]);
    const fg = rgba(getComputedStyle(el).color);
    return { fg: over(fg, bg), bg };
  }

  const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

  /** The first step from a colour toward black or white that passes against the other one. */
  function nudge(color, end, other, needed) {
    for (let step = 1; step <= 50; step++) {
      const candidate = color.slice(0, 3).map((v) => Math.round(v + (end - v) * (step / 50)));
      if (contrast(candidate, other) >= needed) return hex(candidate);
    }
    return null;
  }

  /** Keeps light text light and dark text dark; if that is not enough, moves the background. */
  function suggestion(fg, bg, needed) {
    const lightText = luminance(fg) > luminance(bg);
    const text = nudge(fg, lightText ? 255 : 0, bg, needed);
    if (text) return `Try ${text}`;
    const background = nudge(bg, lightText ? 0 : 255, fg, needed);
    return background ? `Try a ${background} background` : 'Change both colours';
  }

  // --- rules ----------------------------------------------------------------
  // Each returns a list of { el, detail }. `el` may be null for page-wide facts.

  const RULES = [
    {
      id: 'contrast', level: 'serious', ref: 'WCAG 1.4.3 AA',
      title: 'Text is too faint to read comfortably',
      fix: 'Use the suggested colour, or go further in the same direction.',
      run({ all, notes }) {
        const hits = [];
        let unknown = 0;
        for (const el of all) {
          const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
          if (!ownText || /^(script|style|noscript|option|title)$/.test(el.localName) || el.closest('svg')) continue;
          if (!isVisible(el) || isDisabled(el)) continue;
          const colors = paintedColors(el);
          if (!colors) { unknown++; continue; }
          const s = getComputedStyle(el);
          const size = parseFloat(s.fontSize);
          const large = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700);
          const needed = large ? 3 : 4.5;
          const ratio = contrast(colors.fg, colors.bg);
          if (ratio >= needed) continue;
          // Rounded down, so a failing 4.499 is never shown as a passing 4.5.
          hits.push({
            el,
            detail: `${hex(colors.fg)} on ${hex(colors.bg)} is ${(Math.floor(ratio * 100) / 100).toFixed(2)}:1, needs ${needed}:1. ${suggestion(colors.fg, colors.bg, needed)}`
          });
        }
        if (unknown) notes.push(`${unknown} text element${unknown === 1 ? '' : 's'} over an image, gradient, overlay or transparency: check the contrast by eye.`);
        return hits;
      }
    },
    {
      id: 'control-name', level: 'serious', ref: 'WCAG 4.1.2 A',
      title: 'Buttons and links with no name',
      fix: 'Add visible text, or an aria-label that says what it does.',
      run: ({ all }) => all
        .filter((el) => el.matches('button, a[href], [role="button"], [role="link"], input[type="button"], input[type="image"]'))
        .filter((el) => isVisible(el) && !isHiddenFromAT(el) && !accessibleName(el))
        .map((el) => ({ el, detail: 'A screen reader announces only "' + (el.matches('a, [role="link"]') ? 'link' : 'button') + '"' }))
    },
    {
      id: 'field-label', level: 'serious', ref: 'WCAG 1.3.1, 4.1.2 A',
      title: 'Form fields with no label',
      fix: 'Add a <label for="…">, or wrap the field in a <label>.',
      run: ({ all }) => all
        .filter((el) => el.matches('input:not([type="hidden"], [type="submit"], [type="reset"], [type="button"], [type="image"]), select, textarea'))
        .filter((el) => isVisible(el) && !isHiddenFromAT(el) && !accessibleName(el))
        .map((el) => ({ el, detail: el.placeholder ? `Only a placeholder ("${el.placeholder}"), which disappears while typing` : 'Nothing says what to enter' }))
    },
    {
      id: 'image-alt', level: 'serious', ref: 'WCAG 1.1.1 A',
      title: 'Images with no alt attribute',
      fix: 'Describe the image in alt. If it is only decoration, write alt="".',
      run: ({ all }) => all
        .filter((el) => el.localName === 'img' && !el.hasAttribute('alt'))
        .filter((el) => isVisible(el) && !isHiddenFromAT(el) && !accessibleName(el) && !el.matches('[role="none"], [role="presentation"]'))
        .map((el) => ({ el, detail: 'Screen readers fall back to the file name' }))
    },
    {
      id: 'broken-image', level: 'serious', ref: 'Broken',
      title: 'Images that did not load',
      fix: 'Check the address in src.',
      run: ({ all }) => all
        .filter((el) => el.localName === 'img' && el.currentSrc && el.complete && el.naturalWidth === 0 && !/\.svg(?:[?#]|$)|^data:image\/svg/.test(el.currentSrc))
        .map((el) => ({ el, detail: el.currentSrc.slice(0, 120) }))
    },
    {
      id: 'broken-anchor', level: 'moderate', ref: 'Broken',
      title: 'Links to a place on this page that does not exist',
      fix: 'Point the link at an existing id, or add the id.',
      run: ({ all }) => all
        .filter((el) => {
          const href = el.localName === 'a' ? el.getAttribute('href') : null;
          // "#top" is built in, and "#/path" or "#!path" belong to a client-side router.
          if (!href || !/^#[^/!]/.test(href) || href.toLowerCase() === '#top') return false;
          let id = href.slice(1);
          try { id = decodeURIComponent(id); } catch { /* keep it as written */ }
          return !id.startsWith(':~:') && !document.getElementById(id) && !document.getElementsByName(id).length;
        })
        .map((el) => ({ el, detail: `${el.getAttribute('href')} matches nothing` }))
    },
    {
      id: 'empty-link', level: 'moderate', ref: 'Good practice',
      title: 'Links that go nowhere',
      fix: 'If it does something on the page, make it a <button>. If not, give it a real address.',
      run: ({ all }) => all
        .filter((el) => el.localName === 'a' && el.hasAttribute('href') && isVisible(el) &&
          /^(?:#?|javascript:.*)$/i.test(el.getAttribute('href').trim()) && el.getAttribute('role') !== 'button' &&
          !/\btop\b/i.test(accessibleName(el))) // "#" on its own does lead to the top of the page
        .map((el) => ({ el, detail: `href="${el.getAttribute('href')}"` }))
    },
    {
      id: 'target-size', level: 'moderate', ref: 'WCAG 2.5.8 AA',
      title: 'Buttons and links that are hard to tap',
      fix: 'Make them at least 24×24 px, or leave more space around them. 44×44 is comfortable on a phone.',
      run({ all }) {
        const targets = all
          .filter((el) => el.matches('a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="link"]'))
          .filter((el) => isVisible(el) && !isDisabled(el))
          .map((el) => {
            const r = el.getBoundingClientRect();
            return { el, r, x: r.x + r.width / 2, y: r.y + r.height / 2, small: r.width < 23.99 || r.height < 23.99 };
          });
        return targets.filter((t) => {
          if (!t.small || inSentence(t.el)) return false;
          // The spacing exception: a 24px circle on its centre must touch no other target,
          // nor the same circle around another undersized one.
          return targets.some((o) => {
            if (o === t || o.el.contains(t.el) || t.el.contains(o.el)) return false;
            if (o.small && Math.hypot(o.x - t.x, o.y - t.y) < 24) return true;
            const dx = Math.max(o.r.left - t.x, 0, t.x - o.r.right);
            const dy = Math.max(o.r.top - t.y, 0, t.y - o.r.bottom);
            return Math.hypot(dx, dy) < 12;
          });
        }).map((t) => ({ el: t.el, detail: `${Math.round(t.r.width)}×${Math.round(t.r.height)} px, with another target close by` }));
      }
    },
    {
      id: 'overflow', level: 'moderate', ref: 'WCAG 1.4.10 AA',
      title: 'The page scrolls sideways',
      fix: 'Let these elements shrink or wrap: max-width: 100%, flex-wrap, or minmax(0, 1fr) in a grid.',
      run({ all }) {
        const page = document.scrollingElement;
        const width = page.clientWidth;
        const clips = (el) => /hidden|clip/.test(getComputedStyle(el).overflowX);
        if (page.scrollWidth <= width + 1 || clips(document.documentElement) || (document.body && clips(document.body))) return [];
        const sticksOut = (el) => el.getBoundingClientRect().right + scrollX > width + 1;
        const culprits = all.filter((el) => {
          if (!isVisible(el) || !sticksOut(el)) return false;
          for (let p = parentOf(el); p && p !== document.body && p !== document.documentElement; p = parentOf(p)) {
            if (getComputedStyle(p).overflowX !== 'visible') return false; // scrolls or clips in its own box
          }
          return ![...el.children].some((c) => isVisible(c) && sticksOut(c)); // the innermost cause
        });
        const extra = `${page.scrollWidth - width} px wider than the window`;
        return culprits.length ? culprits.map((el) => ({ el, detail: `Page is ${extra}` })) : [{ el: null, detail: extra }];
      }
    },
    {
      id: 'zoom', level: 'serious', ref: 'WCAG 1.4.4 AA',
      title: 'Zooming is blocked on phones',
      fix: 'Remove user-scalable=no and maximum-scale from the viewport tag.',
      run() {
        const el = document.querySelector('meta[name="viewport" i]');
        const content = el?.content.toLowerCase() || '';
        const max = content.match(/maximum-scale\s*=\s*([\d.]+)/);
        return /user-scalable\s*=\s*(?:no|0)\b/.test(content) || (max && +max[1] < 2) ? [{ el: null, detail: el.content }] : [];
      }
    },
    {
      id: 'document', level: 'moderate', ref: 'WCAG 2.4.2, 3.1.1 A',
      title: 'Missing page basics',
      fix: 'Add the missing tag or attribute.',
      run() {
        const hits = [];
        if (!document.title.trim()) hits.push({ el: null, detail: 'No <title>: browser tabs and search results have nothing to show' });
        if (!document.documentElement.lang.trim()) hits.push({ el: null, detail: 'No lang on <html>: screen readers guess the language' });
        if (!document.querySelector('meta[name="viewport" i]')) hits.push({ el: null, detail: 'No viewport tag: phones show a shrunken desktop page' });
        return hits;
      }
    },
    {
      id: 'headings', level: 'minor', ref: 'Good practice',
      title: 'Headings are out of order',
      fix: 'Go down one level at a time. Choose the level for structure and set the size in CSS.',
      run({ all }) {
        const headings = all.filter((el) => /^h[1-6]$/.test(el.localName) && el.checkVisibility() && !isHiddenFromAT(el));
        const hits = headings.length && !headings.some((h) => h.localName === 'h1') ? [{ el: null, detail: 'No h1 on the page' }] : [];
        headings.forEach((el, i) => {
          const before = i ? +headings[i - 1].localName[1] : null;
          if (before && +el.localName[1] > before + 1) hits.push({ el, detail: `h${before} is followed by ${el.localName}` });
        });
        return hits;
      }
    },
    {
      id: 'tab-order', level: 'minor', ref: 'Good practice',
      title: 'Forced tab order',
      fix: 'Use tabindex="0" or none, and put the elements in the right order in the HTML.',
      run: ({ all }) => all.filter((el) => el.tabIndex > 0 && isVisible(el))
        .map((el) => ({ el, detail: `tabindex="${el.tabIndex}" jumps ahead of everything else` }))
    },
    {
      id: 'heavy-image', level: 'minor', ref: 'Speed',
      title: 'Images much larger than they are shown',
      fix: 'Export at about twice the shown size, or use srcset.',
      run: ({ all }) => all.filter((el) => el.localName === 'img' && el.naturalWidth && isVisible(el)).flatMap((el) => {
        // Cross-origin images usually report 0 here; then there is no size to complain about.
        const bytes = performance.getEntriesByName(el.currentSrc)[0]?.encodedBodySize || 0;
        const shown = el.getBoundingClientRect();
        const spare = (el.naturalWidth * el.naturalHeight) / (shown.width * shown.height);
        const allowed = Math.max(2, devicePixelRatio) ** 2;
        if (bytes < 100_000 || spare <= allowed * 1.5) return [];
        return [{ el, detail: `${Math.round(bytes / 1024)} KB, ${el.naturalWidth}×${el.naturalHeight} shown at ${Math.round(shown.width)}×${Math.round(shown.height)}` }];
      })
    }
  ];

  /** Links inside a line of text are exempt from the size rule: the line sets their height. */
  function inSentence(el) {
    if (getComputedStyle(el).display !== 'inline') return false;
    const block = el.closest('p, li, td, dd, blockquote, figcaption, div, section') || el.parentElement;
    return !!block && block.textContent.trim().length > el.textContent.trim().length + 10;
  }

  // --- speed ----------------------------------------------------------------

  const speed = { lcp: null, cls: null, inp: null };

  function observe(type, onEntries, options) {
    if (!globalThis.PerformanceObserver?.supportedEntryTypes?.includes(type)) return;
    new PerformanceObserver((list) => onEntries(list.getEntries())).observe({ type, buffered: true, ...options });
  }

  observe('largest-contentful-paint', (entries) => { speed.lcp = entries.at(-1).startTime; });

  // CLS is the worst burst of shifts: gaps under 1s, 5s at most. Not the sum of all of them.
  if (globalThis.PerformanceObserver?.supportedEntryTypes?.includes('layout-shift')) speed.cls = 0;
  let burst = { value: 0, start: 0, end: 0 };
  observe('layout-shift', (entries) => {
    for (const e of entries) {
      if (e.hadRecentInput) continue;
      const joins = burst.value && e.startTime - burst.end < 1000 && e.startTime - burst.start < 5000;
      burst = joins ? { ...burst, value: burst.value + e.value, end: e.startTime } : { value: e.value, start: e.startTime, end: e.startTime };
      speed.cls = Math.max(speed.cls, burst.value);
    }
  });

  // The slowest interaction so far, which is what INP is on all but very busy pages.
  observe('event', (entries) => {
    for (const e of entries) if (e.interactionId) speed.inp = Math.max(speed.inp || 0, e.duration);
  }, { durationThreshold: 16 });

  function vitals() {
    const rate = (value, good, poor) => (value === null ? 'unmeasured' : value <= good ? 'good' : value <= poor ? 'needs work' : 'poor');
    const ms = (v) => (v === null ? '–' : v >= 1000 ? (v / 1000).toFixed(1) + ' s' : Math.round(v) + ' ms');
    return [
      { id: 'LCP', name: 'Main content shown', value: ms(speed.lcp), rating: rate(speed.lcp, 2500, 4000) },
      { id: 'INP', name: 'Slowest response', value: ms(speed.inp), rating: rate(speed.inp, 200, 500) },
      { id: 'CLS', name: 'Layout jumping', value: speed.cls === null ? '–' : speed.cls.toFixed(2), rating: rate(speed.cls, 0.1, 0.25) }
    ];
  }

  // --- running it -------------------------------------------------------------

  const LEVELS = ['serious', 'moderate', 'minor'];

  function run() {
    const started = performance.now();
    const context = { all: collect(document), notes: [] };
    const findings = [];
    for (const rule of RULES) {
      try {
        const items = rule.run(context).map(({ el, detail }) => ({
          el, detail, selector: el ? selector(el) : 'page', text: el ? label(el) : ''
        }));
        if (items.length) findings.push({ id: rule.id, level: rule.level, ref: rule.ref, title: rule.title, fix: rule.fix, items });
      } catch (error) {
        // A rule that crashed is not a rule that passed.
        context.notes.push(`The "${rule.id}" check failed to run: ${error.message}`);
      }
    }
    findings.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
    return {
      url: location.href, title: document.title, width: innerWidth, elements: context.all.length,
      took: Math.round(performance.now() - started), findings, notes: context.notes, vitals: vitals()
    };
  }

  function toMarkdown(report) {
    const code = (s) => '`' + String(s).replace(/`/g, "'") + '`';
    const lines = [`# UI audit: ${report.title || report.url}`, '', `${report.url} at ${report.width} px wide`, '',
      report.vitals.map((v) => `${v.id} ${v.value} (${v.rating})`).join(' · ')];
    for (const f of report.findings) {
      lines.push('', `## ${f.title} (${f.items.length})`, '', `${f.level} · ${f.ref}. ${f.fix}`, '');
      for (const item of f.items) lines.push(`- [ ] ${code(item.selector)} ${item.detail}`);
    }
    if (!report.findings.length) lines.push('', 'No problems found by the automatic checks.');
    if (report.notes.length) lines.push('', '## Check by hand', '', ...report.notes.map((n) => `- ${n}`));
    return lines.join('\n') + '\n';
  }

  globalThis.UXAudit = { HOST_ID, run, vitals, toMarkdown };
})();
