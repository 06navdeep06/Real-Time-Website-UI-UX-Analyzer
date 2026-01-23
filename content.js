// Content script for UX Analyzer
console.log('UX Analyzer content script loaded');

// Real performance metrics
let realMetrics = {
  pageLoadTime: 0,
  lcp: 0,
  cls: 0,
  brokenElements: [],
  uxScore: 100
};

// Performance Observer for real metrics
let performanceObserver = null;

// Simple message listener
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Content script received message:', message);
  
  if (message.action === 'toggleOverlay') {
    console.log('Creating overlay with real metrics...');
    createRealOverlay();
  }
  
  sendResponse({ success: true });
});

// Start real performance monitoring
function startRealPerformanceMonitoring() {
  console.log('Starting real performance monitoring...');
  
  // Calculate real page load time
  if (performance.timing) {
    const navigationStart = performance.timing.navigationStart;
    const loadComplete = performance.timing.loadEventEnd || performance.now();
    realMetrics.pageLoadTime = Math.round(loadComplete - navigationStart);
    console.log('Real page load time:', realMetrics.pageLoadTime, 'ms');
  }

  // Monitor real LCP and CLS
  try {
    performanceObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.entryType === 'largest-contentful-paint') {
          realMetrics.lcp = Math.round(entry.startTime);
          console.log('Real LCP:', realMetrics.lcp, 'ms');
        } else if (entry.entryType === 'layout-shift') {
          if (!entry.hadRecentInput) {
            realMetrics.cls += entry.value;
            console.log('Real CLS:', realMetrics.cls.toFixed(3));
          }
        }
      }
      calculateRealUXScore();
    });

    performanceObserver.observe({ 
      entryTypes: ['largest-contentful-paint', 'layout-shift'],
      buffered: true 
    });
    console.log('Performance observer started');
  } catch (error) {
    console.warn('PerformanceObserver setup failed:', error);
  }
}

// Calculate real UX score
function calculateRealUXScore() {
  let score = 100;
  
  // Real LCP scoring (0-40 points)
  if (realMetrics.lcp > 4000) score -= 40;
  else if (realMetrics.lcp > 2500) score -= 25;
  else if (realMetrics.lcp > 1800) score -= 10;
  
  // Real CLS scoring (0-30 points)
  if (realMetrics.cls > 0.25) score -= 30;
  else if (realMetrics.cls > 0.1) score -= 15;
  else if (realMetrics.cls > 0.05) score -= 5;
  
  // Real page load time scoring (0-20 points)
  if (realMetrics.pageLoadTime > 5000) score -= 20;
  else if (realMetrics.pageLoadTime > 3000) score -= 10;
  else if (realMetrics.pageLoadTime > 1500) score -= 5;
  
  // Real broken elements scoring (0-10 points)
  const brokenCount = realMetrics.brokenElements.length;
  if (brokenCount > 10) score -= 10;
  else if (brokenCount > 5) score -= 5;
  else if (brokenCount > 2) score -= 2;
  
  realMetrics.uxScore = Math.max(0, Math.round(score));
  console.log('Real UX Score:', realMetrics.uxScore);
}

// Detect real broken elements
function detectRealBrokenElements() {
  console.log('Detecting real broken elements...');
  const brokenElements = [];
  
  // Check real buttons and links
  const elements = document.querySelectorAll('button, a, [role="button"]');
  console.log('Found', elements.length, 'interactive elements');
  
  elements.forEach(element => {
    // Skip hidden elements
    const style = window.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return;
    }
    
    let isBroken = false;
    let reason = '';

    if (element.tagName === 'A') {
      // Check real link functionality
      const href = element.getAttribute('href');
      const hasClickHandler = element.onclick || element.addEventListener;
      
      if (!href || href === '#' || href === 'javascript:void(0)' || href === '') {
        if (!hasClickHandler) {
          isBroken = true;
          reason = 'Link without valid href or click handler';
        }
      }
    } else if (element.tagName === 'BUTTON' || element.getAttribute('role') === 'button') {
      // Check real button functionality
      const hasClickHandler = element.onclick || element.addEventListener;
      const isDisabled = element.disabled;
      const type = element.getAttribute('type');
      
      if (!hasClickHandler && !isDisabled && type !== 'submit' && type !== 'reset') {
        isBroken = true;
        reason = 'Button without click handler';
      }
    }

    if (isBroken) {
      brokenElements.push({
        element,
        reason,
        tagName: element.tagName,
        text: element.textContent.trim().substring(0, 50)
      });
    }
  });

  realMetrics.brokenElements = brokenElements;
  console.log('Found', brokenElements.length, 'real broken elements');
  return brokenElements;
}

// Create overlay with real data
function createRealOverlay() {
  console.log('Creating overlay with REAL metrics');
  
  // Detect real broken elements
  detectRealBrokenElements();
  
  // Remove existing overlay if any
  const existing = document.getElementById('ux-analyzer-overlay');
  if (existing) {
    existing.remove();
    return;
  }
  
  // Get score color
  let scoreColor = '#10b981'; // green
  let scoreCategory = 'Excellent';
  if (realMetrics.uxScore < 60) {
    scoreColor = '#ef4444';
    scoreCategory = 'Poor';
  } else if (realMetrics.uxScore < 75) {
    scoreColor = '#f59e0b';
    scoreCategory = 'Needs Improvement';
  } else if (realMetrics.uxScore < 90) {
    scoreColor = '#3b82f6';
    scoreCategory = 'Good';
  }
  
  // Create overlay with real data
  const overlay = document.createElement('div');
  overlay.id = 'ux-analyzer-overlay';
  overlay.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    width: 320px;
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
    <div style="margin-bottom: 15px; text-align: center;">
      <div style="font-size: 12px; color: #666; margin-bottom: 5px;">UX Score</div>
      <div style="color: ${scoreColor}; font-size: 36px; font-weight: bold;">${realMetrics.uxScore}</div>
      <div style="font-size: 12px; color: #666;">${scoreCategory}</div>
    </div>
    <div style="margin-bottom: 10px;">
      <strong>Page Load:</strong> ${realMetrics.pageLoadTime}ms
    </div>
    <div style="margin-bottom: 10px;">
      <strong>LCP:</strong> ${realMetrics.lcp}ms
    </div>
    <div style="margin-bottom: 10px;">
      <strong>CLS:</strong> ${realMetrics.cls.toFixed(3)}
    </div>
    <div style="margin-bottom: 10px;">
      <strong>Issues Found:</strong> ${realMetrics.brokenElements.length}
    </div>
    <div style="font-size: 12px; color: #666; margin-top: 15px; padding: 10px; background: #f0f9ff; border-radius: 4px;">
      📊 Real metrics from this page
    </div>
  `;
  
  document.body.appendChild(overlay);
  console.log('Real overlay added to page');
}

// Start monitoring when script loads
startRealPerformanceMonitoring();

console.log('Real UX Analyzer content script setup complete');
