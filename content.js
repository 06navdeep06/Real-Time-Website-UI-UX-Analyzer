// Content script for UX Analyzer
console.log('UX Analyzer content script loaded');

// Real performance metrics
let realMetrics = {
  pageLoadTime: 0,
  lcp: 0,
  cls: 0,
  brokenElements: [],
  uxScore: 100,
  // NEW USEFUL METRICS
  totalElements: 0,
  imagesWithoutAlt: 0,
  missingLabels: 0,
  slowImages: 0,
  largeImages: 0,
  memoryUsage: 0,
  domSize: 0,
  renderTime: 0,
  firstContentfulPaint: 0,
  timeToInteractive: 0,
  networkRequests: 0,
  totalSize: 0,
  accessibilityScore: 100,
  seoScore: 100
};

// Performance Observer for real metrics
let performanceObserver = null;
let mutationObserver = null;
let resizeObserver = null;

// Simple message listener
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Content script received message:', message);
  
  if (message.action === 'toggleOverlay') {
    console.log('Creating overlay with real metrics...');
    createRealOverlay();
  }
  
  sendResponse({ success: true });
});

// Start comprehensive real-time monitoring
function startRealPerformanceMonitoring() {
  console.log('Starting comprehensive real-time monitoring...');
  
  // Basic performance timing
  if (performance.timing) {
    const navigationStart = performance.timing.navigationStart;
    const loadComplete = performance.timing.loadEventEnd || performance.now();
    realMetrics.pageLoadTime = Math.round(loadComplete - navigationStart);
    realMetrics.domSize = document.querySelectorAll('*').length;
    console.log('Real page load time:', realMetrics.pageLoadTime, 'ms');
    console.log('DOM size:', realMetrics.domSize, 'elements');
  }

  // Monitor real LCP, CLS, FCP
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
        } else if (entry.entryType === 'first-contentful-paint') {
          realMetrics.firstContentfulPaint = Math.round(entry.startTime);
          console.log('Real FCP:', realMetrics.firstContentfulPaint, 'ms');
        }
      }
      calculateRealUXScore();
      updateOverlayInRealTime();
    });

    performanceObserver.observe({ 
      entryTypes: ['largest-contentful-paint', 'layout-shift', 'first-contentful-paint'],
      buffered: true 
    });
    console.log('Performance observer started');
  } catch (error) {
    console.warn('PerformanceObserver setup failed:', error);
  }

  // Real-time DOM monitoring
  startRealTimeDOMMonitoring();
  
  // Network monitoring
  startNetworkMonitoring();
  
  // Image analysis
  analyzeImages();
  
  // Accessibility analysis
  analyzeAccessibility();
  
  // Memory monitoring
  startMemoryMonitoring();
}

// Real-time DOM monitoring
function startRealTimeDOMMonitoring() {
  mutationObserver = new MutationObserver((mutations) => {
    realMetrics.domSize = document.querySelectorAll('*').length;
    // Re-analyze when DOM changes
    setTimeout(() => {
      analyzeImages();
      analyzeAccessibility();
      calculateRealUXScore();
      updateOverlayInRealTime();
    }, 100);
  });

  mutationObserver.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true
  });
}

// Network monitoring
function startNetworkMonitoring() {
  try {
    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      realMetrics.networkRequests = entries.length;
      realMetrics.totalSize = entries.reduce((total, entry) => {
        return total + (entry.transferSize || 0);
      }, 0);
    });
    observer.observe({ entryTypes: ['resource'] });
  } catch (error) {
    console.warn('Network monitoring failed:', error);
  }
}

// Analyze images for real issues
function analyzeImages() {
  const images = document.querySelectorAll('img');
  realMetrics.slowImages = 0;
  realMetrics.largeImages = 0;
  realMetrics.imagesWithoutAlt = 0;

  images.forEach(img => {
    // Check for missing alt text
    if (!img.alt || img.alt.trim() === '') {
      realMetrics.imagesWithoutAlt++;
    }
    
    // Check image size (if loaded)
    if (img.naturalWidth > 0) {
      const sizeKB = (img.naturalWidth * img.naturalHeight * 3) / 1024; // Rough estimate
      if (sizeKB > 500) { // > 500KB
        realMetrics.largeImages++;
      }
    }
  });

  console.log('Image analysis:', {
    total: images.length,
    withoutAlt: realMetrics.imagesWithoutAlt,
    large: realMetrics.largeImages
  });
}

// Analyze accessibility issues
function analyzeAccessibility() {
  realMetrics.missingLabels = 0;
  
  // Check form inputs without labels
  const inputs = document.querySelectorAll('input, textarea, select');
  inputs.forEach(input => {
    const hasLabel = document.querySelector(`label[for="${input.id}"]`) || 
                     input.getAttribute('aria-label') ||
                     input.getAttribute('title') ||
                     input.closest('label');
    
    if (!hasLabel && input.type !== 'hidden') {
      realMetrics.missingLabels++;
    }
  });

  // Calculate accessibility score
  let accessibilityIssues = realMetrics.imagesWithoutAlt + realMetrics.missingLabels;
  realMetrics.accessibilityScore = Math.max(0, 100 - (accessibilityIssues * 5));
  
  console.log('Accessibility analysis:', {
    missingLabels: realMetrics.missingLabels,
    imagesWithoutAlt: realMetrics.imagesWithoutAlt,
    score: realMetrics.accessibilityScore
  });
}

// Memory monitoring
function startMemoryMonitoring() {
  if (performance.memory) {
    setInterval(() => {
      realMetrics.memoryUsage = Math.round(performance.memory.usedJSHeapSize / 1048576); // MB
    }, 2000);
  }
}

// Calculate comprehensive real UX score
function calculateRealUXScore() {
  let score = 100;
  
  // Performance scoring (60 points)
  if (realMetrics.lcp > 4000) score -= 25;
  else if (realMetrics.lcp > 2500) score -= 15;
  else if (realMetrics.lcp > 1800) score -= 5;
  
  if (realMetrics.cls > 0.25) score -= 20;
  else if (realMetrics.cls > 0.1) score -= 10;
  else if (realMetrics.cls > 0.05) score -= 3;
  
  if (realMetrics.pageLoadTime > 5000) score -= 15;
  else if (realMetrics.pageLoadTime > 3000) score -= 8;
  else if (realMetrics.pageLoadTime > 1500) score -= 3;
  
  // Accessibility scoring (20 points)
  if (realMetrics.accessibilityScore < 80) score -= 15;
  else if (realMetrics.accessibilityScore < 90) score -= 8;
  else if (realMetrics.accessibilityScore < 95) score -= 3;
  
  // Technical issues (20 points)
  const technicalIssues = realMetrics.brokenElements.length + 
                          realMetrics.imagesWithoutAlt + 
                          realMetrics.missingLabels;
  
  if (technicalIssues > 10) score -= 20;
  else if (technicalIssues > 5) score -= 10;
  else if (technicalIssues > 2) score -= 5;
  
  realMetrics.uxScore = Math.max(0, Math.round(score));
  console.log('Comprehensive UX Score:', realMetrics.uxScore);
}

// Detect real broken elements
function detectRealBrokenElements() {
  console.log('Detecting real broken elements...');
  const brokenElements = [];
  
  const elements = document.querySelectorAll('button, a, [role="button"]');
  console.log('Found', elements.length, 'interactive elements');
  
  elements.forEach(element => {
    const style = window.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return;
    }
    
    let isBroken = false;
    let reason = '';

    if (element.tagName === 'A') {
      const href = element.getAttribute('href');
      const hasClickHandler = element.onclick || element.addEventListener;
      
      if (!href || href === '#' || href === 'javascript:void(0)' || href === '') {
        if (!hasClickHandler) {
          isBroken = true;
          reason = 'Link without valid href or click handler';
        }
      }
    } else if (element.tagName === 'BUTTON' || element.getAttribute('role') === 'button') {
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
  return brokenElements;
}

// Update overlay in real-time
function updateOverlayInRealTime() {
  const overlay = document.getElementById('ux-analyzer-overlay');
  if (overlay && overlay.parentElement) {
    // Update the overlay with new data without recreating it
    updateExistingOverlay(overlay);
  }
}

// Update existing overlay with new data
function updateExistingOverlay(overlay) {
  const scoreElement = overlay.querySelector('#ux-score-value');
  
  if (scoreElement) {
    scoreElement.textContent = realMetrics.uxScore;
    // Update color based on score
    let scoreColor = '#10b981';
    if (realMetrics.uxScore < 60) {
      scoreColor = '#ef4444';
    } else if (realMetrics.uxScore < 75) {
      scoreColor = '#f59e0b';
    } else if (realMetrics.uxScore < 90) {
      scoreColor = '#3b82f6';
    }
    scoreElement.style.color = scoreColor;
  }
  
  // Update other metrics
  const metrics = {
    'page-load-value': realMetrics.pageLoadTime + 'ms',
    'lcp-value': realMetrics.lcp + 'ms',
    'cls-value': realMetrics.cls.toFixed(3),
    'broken-value': realMetrics.brokenElements.length,
    'images-value': realMetrics.imagesWithoutAlt,
    'labels-value': realMetrics.missingLabels,
    'dom-value': realMetrics.domSize,
    'memory-value': realMetrics.memoryUsage + 'MB'
  };
  
  Object.entries(metrics).forEach(([id, value]) => {
    const element = overlay.querySelector('#' + id);
    if (element) {
      element.textContent = value;
    }
  });
}

// Create comprehensive overlay with real data
function createRealOverlay() {
  console.log('Creating overlay with COMPREHENSIVE real metrics');
  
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
  
  // Create comprehensive overlay
  const overlay = document.createElement('div');
  overlay.id = 'ux-analyzer-overlay';
  overlay.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    width: 380px;
    max-height: 80vh;
    background: white;
    border: 2px solid #667eea;
    border-radius: 12px;
    padding: 20px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.15);
    z-index: 10000;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    overflow-y: auto;
  `;
  
  overlay.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
      <h3 style="margin: 0; color: #667eea; font-size: 18px; font-weight: 600;">UX Analyzer</h3>
      <button onclick="this.parentElement.parentElement.remove()" style="background: none; border: none; font-size: 20px; cursor: pointer; color: #666;">×</button>
    </div>
    
    <!-- Score Section -->
    <div style="margin-bottom: 20px; text-align: center; padding: 15px; background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%); border-radius: 8px;">
      <div style="font-size: 12px; color: #64748b; margin-bottom: 5px; text-transform: uppercase; letter-spacing: 0.5px;">Overall Score</div>
      <div id="ux-score-value" style="color: ${scoreColor}; font-size: 42px; font-weight: 700; line-height: 1;">${realMetrics.uxScore}</div>
      <div style="font-size: 14px; color: #475569; font-weight: 500;">${scoreCategory}</div>
    </div>
    
    <!-- Performance Metrics -->
    <div style="margin-bottom: 20px;">
      <h4 style="margin: 0 0 12px 0; color: #374151; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">Performance</h4>
      <div style="display: grid; gap: 8px;">
        <div style="display: flex; justify-content: space-between; padding: 8px 12px; background: #f9fafb; border-radius: 6px;">
          <span style="font-size: 13px; color: #6b7280;">Page Load</span>
          <span id="page-load-value" style="font-size: 13px; font-weight: 600; color: #111827;">${realMetrics.pageLoadTime}ms</span>
        </div>
        <div style="display: flex; justify-content: space-between; padding: 8px 12px; background: #f9fafb; border-radius: 6px;">
          <span style="font-size: 13px; color: #6b7280;">LCP</span>
          <span id="lcp-value" style="font-size: 13px; font-weight: 600; color: #111827;">${realMetrics.lcp}ms</span>
        </div>
        <div style="display: flex; justify-content: space-between; padding: 8px 12px; background: #f9fafb; border-radius: 6px;">
          <span style="font-size: 13px; color: #6b7280;">CLS</span>
          <span id="cls-value" style="font-size: 13px; font-weight: 600; color: #111827;">${realMetrics.cls.toFixed(3)}</span>
        </div>
      </div>
    </div>
    
    <!-- Issues Found -->
    <div style="margin-bottom: 20px;">
      <h4 style="margin: 0 0 12px 0; color: #374151; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">Issues Found</h4>
      <div style="display: grid; gap: 8px;">
        <div style="display: flex; justify-content: space-between; padding: 8px 12px; background: #fef2f2; border-radius: 6px; border-left: 3px solid #ef4444;">
          <span style="font-size: 13px; color: #6b7280;">Broken Elements</span>
          <span id="broken-value" style="font-size: 13px; font-weight: 600; color: #dc2626;">${realMetrics.brokenElements.length}</span>
        </div>
        <div style="display: flex; justify-content: space-between; padding: 8px 12px; background: #fefce8; border-radius: 6px; border-left: 3px solid #f59e0b;">
          <span style="font-size: 13px; color: #6b7280;">Images Missing Alt</span>
          <span id="images-value" style="font-size: 13px; font-weight: 600; color: #d97706;">${realMetrics.imagesWithoutAlt}</span>
        </div>
        <div style="display: flex; justify-content: space-between; padding: 8px 12px; background: #fefce8; border-radius: 6px; border-left: 3px solid #f59e0b;">
          <span style="font-size: 13px; color: #6b7280;">Missing Labels</span>
          <span id="labels-value" style="font-size: 13px; font-weight: 600; color: #d97706;">${realMetrics.missingLabels}</span>
        </div>
      </div>
    </div>
    
    <!-- Technical Info -->
    <div style="margin-bottom: 20px;">
      <h4 style="margin: 0 0 12px 0; color: #374151; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">Technical</h4>
      <div style="display: grid; gap: 8px;">
        <div style="display: flex; justify-content: space-between; padding: 8px 12px; background: #f3f4f6; border-radius: 6px;">
          <span style="font-size: 13px; color: #6b7280;">DOM Elements</span>
          <span id="dom-value" style="font-size: 13px; font-weight: 600; color: #111827;">${realMetrics.domSize}</span>
        </div>
        <div style="display: flex; justify-content: space-between; padding: 8px 12px; background: #f3f4f6; border-radius: 6px;">
          <span style="font-size: 13px; color: #6b7280;">Memory Usage</span>
          <span id="memory-value" style="font-size: 13px; font-weight: 600; color: #111827;">${realMetrics.memoryUsage}MB</span>
        </div>
      </div>
    </div>
    
    <div style="font-size: 11px; color: #6b7280; text-align: center; padding: 10px; background: #f8fafc; border-radius: 6px; margin-top: 15px;">
      🔄 Real-time monitoring active
    </div>
  `;
  
  document.body.appendChild(overlay);
  console.log('Comprehensive real overlay added to page');
}

// Start monitoring when script loads
startRealPerformanceMonitoring();

console.log('Comprehensive Real UX Analyzer setup complete');
