// Background service worker for UX Analyzer extension
// Handles extension activation with proper lifecycle management

let isExtensionActive = false;

// Handle extension icon clicks
chrome.action.onClicked.addListener(async (tab) => {
  console.log('Extension icon clicked for tab:', tab.id);
  
  try {
    // Check if content script is already injected
    const [injectionResult] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        return typeof window.uxAnalyzerInstance !== 'undefined';
      }
    });

    const isAlreadyInjected = injectionResult?.result;
    console.log('Content script already injected:', isAlreadyInjected);

    if (!isAlreadyInjected) {
      console.log('Injecting content script...');
      // Inject content script
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js']
      });
      console.log('Content script injected successfully');
    }

    // Toggle overlay
    console.log('Sending toggleOverlay message...');
    chrome.tabs.sendMessage(tab.id, { 
      action: 'toggleOverlay',
      isNewInjection: !isAlreadyInjected 
    });

  } catch (error) {
    console.error('Extension activation failed:', error);
  }
});

// Handle tab updates for SPA navigation detection
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    console.log('Tab updated:', tabId, tab.url);
    // Notify content script of navigation
    chrome.tabs.sendMessage(tabId, { 
      action: 'navigationComplete',
      url: tab.url 
    }).catch(() => {
      // Ignore errors for tabs without content script
    });
  }
});

// Handle messages from content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Received message:', message.action);
  if (message.action === 'getExtensionState') {
    sendResponse({ isActive: isExtensionActive });
  } else if (message.action === 'setExtensionState') {
    isExtensionActive = message.isActive;
  }
});

// Service worker cleanup on extension unload
chrome.runtime.onSuspend.addListener(() => {
  console.log('Service worker suspending...');
  isExtensionActive = false;
});

console.log('Background service worker loaded');
