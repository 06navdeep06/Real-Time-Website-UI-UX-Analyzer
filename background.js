// Clicking the toolbar button runs the audit in the current tab. Nothing runs before that:
// "activeTab" gives access to this one page, for this one click.

chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['audit.js', 'panel.js'] });
  } catch (error) {
    // The browser's own pages and the extension store do not allow extensions.
    console.warn('Cannot check this page:', error.message);
    await chrome.action.setBadgeText({ tabId: tab.id, text: '×' });
    await chrome.action.setTitle({ tabId: tab.id, title: 'The browser does not allow extensions on this page' });
  }
});
