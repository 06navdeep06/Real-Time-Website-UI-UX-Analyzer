# Real-Time Website UI/UX Analyzer

A Chrome extension that checks the page you are looking at for contrast, accessibility, tap target
and layout problems. Each problem comes with the measured value and a fix, and clicking it takes
you to the element and outlines it.

It works on local and signed-in pages, sends nothing anywhere, and only runs when you click it.

## Install

1. Download this repository (Code → Download ZIP) and unzip it, or clone it.
2. Open `chrome://extensions` and turn on Developer mode.
3. Choose **Load unpacked** and pick the folder.

It needs Chrome 116 or newer, or another browser built on it.

## Use

Click the toolbar button on any page; click it again to close the panel.

- Open a problem and choose an element to scroll to it.
- **Copy report** copies a Markdown checklist with a selector for every element, ready for an issue.
- **Check again** after you change something or resize the window. Layout, contrast and tap targets
  can differ by width, so check at phone width too.

## What it checks

| Check | Based on |
|---|---|
| Text contrast, with the nearest colour that passes | WCAG 1.4.3 AA |
| Buttons and links with no name | WCAG 4.1.2 A |
| Form fields with no label | WCAG 1.3.1, 4.1.2 A |
| Images with no `alt` (`alt=""` is correct for decoration) | WCAG 1.1.1 A |
| Zoom blocked on phones | WCAG 1.4.4 AA |
| Tap targets under 24×24 px and too close together | WCAG 2.5.8 AA |
| Sideways scrolling, and the element causing it | WCAG 1.4.10 AA |
| Missing title, language or viewport tag | WCAG 2.4.2, 3.1.1 A |
| Images that failed to load, links to a missing `#id` | broken |
| Links that go nowhere, heading order, forced tab order | good practice |
| Images far larger than shown | speed |

It also shows LCP, INP and CLS as measured in your own visit. INP stays empty until you interact
with the page.

## Limits

There is no overall score, because any single number would be invented. Automatic checks find only
some accessibility problems: passing them does not make a page accessible. Text over an image,
gradient or transparent layer is listed for you to check by eye rather than guessed at. Content
inside iframes is not checked.

## Tests

```bash
node test/run.mjs
```

This needs Node 22 or newer and a recent Chrome, and installs nothing. It loads the extension into
the browser, clicks its button, and compares what is flagged with the elements marked in
`test/fixture.html`. Flagging anything unmarked fails the test.
