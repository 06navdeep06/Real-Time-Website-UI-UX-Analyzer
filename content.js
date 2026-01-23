// Content script for UX Analyzer
console.log('UX Analyzer content script loaded');

// Simple message listener
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Content script received message:', message);
  
  if (message.action === 'toggleOverlay') {
    console.log('Creating overlay...');
    createSimpleOverlay();
  }
  
  sendResponse({ success: true });
});

// Simple overlay creation function
function createSimpleOverlay() {
  console.log('Creating simple overlay');
  
  // Remove existing overlay if any
  const existing = document.getElementById('ux-analyzer-overlay');
  if (existing) {
    existing.remove();
    return;
  }
  
  // Create overlay
  const overlay = document.createElement('div');
  overlay.id = 'ux-analyzer-overlay';
  overlay.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    width: 300px;
    background: white;
    border: 2px solid #667eea;
    border-radius: 8px;
    padding: 20px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.2);
    z-index: 10000;
    font-family: Arial, sans-serif;
  `;
  
  overlay.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
      <h3 style="margin: 0; color: #667eea;">UX Analyzer</h3>
      <button onclick="this.parentElement.parentElement.remove()" style="background: none; border: none; font-size: 18px; cursor: pointer;">×</button>
    </div>
    <div style="margin-bottom: 10px;">
      <strong>UX Score:</strong> <span style="color: #10b981; font-size: 24px; font-weight: bold;">85</span>
    </div>
    <div style="margin-bottom: 10px;">
      <strong>Page Load:</strong> 1.2s
    </div>
    <div style="margin-bottom: 10px;">
      <strong>LCP:</strong> 1.1s
    </div>
    <div style="margin-bottom: 10px;">
      <strong>CLS:</strong> 0.02
    </div>
    <div style="margin-bottom: 10px;">
      <strong>Issues Found:</strong> 2
    </div>
    <div style="font-size: 12px; color: #666;">
      Extension is working! 🎉
    </div>
  `;
  
  document.body.appendChild(overlay);
  console.log('Overlay added to page');
}

console.log('Content script setup complete');
