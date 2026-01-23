// Content script for UX Analyzer
// Handles performance monitoring, broken element detection, and SPA navigation

console.log('UX Analyzer content script loaded');

class UXAnalyzer {
  constructor() {
    console.log('UXAnalyzer constructor called');
    this.overlay = null;
    this.performanceObserver = null;
    this.metrics = {
      pageLoadTime: 0,
      lcp: 0,
      cls: 0,
      brokenElements: [],
      uxScore: 0
    };
    this.isObserverActive = false;
    this.highlightsEnabled = true;
    this.currentUrl = window.location.href;
    this.init();
  }

  init() {
    console.log('UXAnalyzer init called');
    // Prevent duplicate instances
    if (window.uxAnalyzerInstance) {
      console.log('Cleaning up existing instance');
      window.uxAnalyzerInstance.cleanup();
    }
    window.uxAnalyzerInstance = this;

    // Listen for messages from background script
    chrome.runtime.onMessage.addListener(this.handleMessage.bind(this));
    
    // Listen for SPA navigation
    this.setupSPANavigationDetection();
    
    // Start performance monitoring
    this.startPerformanceMonitoring();
    
    // Notify background script of activation
    chrome.runtime.sendMessage({ action: 'setExtensionState', isActive: true });
  }

  setupSPANavigationDetection() {
    // Override pushState and replaceState
    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;
    
    history.pushState = (...args) => {
      originalPushState.apply(history, args);
      this.handleNavigation();
    };
    
    history.replaceState = (...args) => {
      originalReplaceState.apply(history, args);
      this.handleNavigation();
    };
    
    // Listen for popstate events
    window.addEventListener('popstate', () => {
      this.handleNavigation();
    });
  }

  handleNavigation() {
    if (window.location.href !== this.currentUrl) {
      this.currentUrl = window.location.href;
      this.resetMetrics();
      this.startPerformanceMonitoring();
      
      // Refresh broken elements analysis
      if (this.overlay) {
        this.detectBrokenElements();
        this.highlightBrokenElements();
        this.updateOverlayMetrics();
      }
    }
  }

  resetMetrics() {
    this.metrics = {
      pageLoadTime: 0,
      lcp: 0,
      cls: 0,
      brokenElements: [],
      uxScore: 0
    };
  }

  handleMessage(message, sender, sendResponse) {
    console.log('Content script received message:', message.action);
    switch (message.action) {
      case 'toggleOverlay':
        console.log('Toggling overlay');
        this.toggleOverlay();
        break;
      case 'navigationComplete':
        this.handleNavigation();
        break;
    }
  }

  startPerformanceMonitoring() {
    // Clean up existing observer
    if (this.performanceObserver) {
      this.performanceObserver.disconnect();
    }

    // Calculate page load time
    if (performance.timing) {
      const navigationStart = performance.timing.navigationStart;
      const loadComplete = performance.timing.loadEventEnd || performance.now();
      this.metrics.pageLoadTime = Math.round(loadComplete - navigationStart);
    }

    // Monitor LCP and CLS using PerformanceObserver
    this.performanceObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.entryType === 'largest-contentful-paint') {
          this.metrics.lcp = Math.round(entry.startTime);
        } else if (entry.entryType === 'layout-shift') {
          if (!entry.hadRecentInput) {
            this.metrics.cls += entry.value;
          }
        }
      }
      this.calculateUXScore();
      this.updateOverlayMetrics();
    });

    try {
      this.performanceObserver.observe({ 
        entryTypes: ['largest-contentful-paint', 'layout-shift'],
        buffered: true 
      });
      this.isObserverActive = true;
    } catch (error) {
      console.warn('PerformanceObserver setup failed:', error);
    }
  }

  calculateUXScore() {
    let score = 100;
    
    // LCP scoring (0-40 points)
    if (this.metrics.lcp > 4000) score -= 40;
    else if (this.metrics.lcp > 2500) score -= 25;
    else if (this.metrics.lcp > 1800) score -= 10;
    
    // CLS scoring (0-30 points)
    if (this.metrics.cls > 0.25) score -= 30;
    else if (this.metrics.cls > 0.1) score -= 15;
    else if (this.metrics.cls > 0.05) score -= 5;
    
    // Page load time scoring (0-20 points)
    if (this.metrics.pageLoadTime > 5000) score -= 20;
    else if (this.metrics.pageLoadTime > 3000) score -= 10;
    else if (this.metrics.pageLoadTime > 1500) score -= 5;
    
    // Broken elements scoring (0-10 points)
    const brokenCount = this.metrics.brokenElements.length;
    if (brokenCount > 10) score -= 10;
    else if (brokenCount > 5) score -= 5;
    else if (brokenCount > 2) score -= 2;
    
    this.metrics.uxScore = Math.max(0, Math.round(score));
  }

  detectBrokenElements() {
    const brokenElements = [];
    
    // Check buttons and links
    const elements = document.querySelectorAll('button, a, [role="button"]');
    
    elements.forEach(element => {
      // Skip hidden, disabled, or decorative elements
      if (this.isElementExcluded(element)) return;
      
      let isBroken = false;
      let reason = '';

      if (element.tagName === 'A') {
        // Check if link has valid href or click handler
        const href = element.getAttribute('href');
        const hasClickHandler = this.hasClickListener(element);
        
        if (!href || href === '#' || href === 'javascript:void(0)' || href === '') {
          if (!hasClickHandler) {
            isBroken = true;
            reason = 'Link without valid href or click handler';
          }
        }
      } else if (element.tagName === 'BUTTON' || element.getAttribute('role') === 'button') {
        // Check if button has click handler
        const hasClickHandler = this.hasClickListener(element);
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

    this.metrics.brokenElements = brokenElements;
    return brokenElements;
  }

  isElementExcluded(element) {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    
    // Skip hidden elements
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return true;
    }
    
    // Skip elements with zero dimensions
    if (rect.width === 0 || rect.height === 0) {
      return true;
    }
    
    // Skip elements with aria-hidden
    if (element.getAttribute('aria-hidden') === 'true') {
      return true;
    }
    
    // Skip elements inside hidden parents
    let parent = element.parentElement;
    while (parent) {
      const parentStyle = window.getComputedStyle(parent);
      if (parentStyle.display === 'none' || parentStyle.visibility === 'hidden') {
        return true;
      }
      parent = parent.parentElement;
    }
    
    return false;
  }

  hasClickListener(element) {
    // Check for onclick attribute
    if (element.onclick) return true;
    
    // Check for event listeners (approximation)
    const eventListeners = element.getEventListeners?.();
    if (eventListeners?.click?.length > 0) return true;
    
    // Check if element or parents have click handlers via delegation
    let current = element;
    while (current && current !== document.body) {
      if (current.onclick || current.addEventListener) {
        // This is a rough check - in practice, we'd need more sophisticated detection
        return true;
      }
      current = current.parentElement;
    }
    
    return false;
  }

  highlightBrokenElements() {
    // Remove existing highlights
    document.querySelectorAll('.ux-analyzer-broken').forEach(el => {
      el.classList.remove('ux-analyzer-broken');
    });

    // Add highlights if enabled
    if (this.highlightsEnabled) {
      this.metrics.brokenElements.forEach(item => {
        item.element.classList.add('ux-analyzer-broken');
      });
    }
  }

  createOverlay() {
    if (this.overlay) return;

    // Create shadow DOM container
    const container = document.createElement('div');
    container.id = 'ux-analyzer-overlay-container';
    
    const shadowRoot = container.attachShadow({ mode: 'closed' });

    // Load overlay HTML and CSS
    Promise.all([
      fetch(chrome.runtime.getURL('overlay.html')).then(r => r.text()),
      fetch(chrome.runtime.getURL('overlay.css')).then(r => r.text())
    ]).then(([html, css]) => {
      shadowRoot.innerHTML = `
        <style>${css}</style>
        ${html}
      `;

      // Load overlay script
      const script = document.createElement('script');
      script.src = chrome.runtime.getURL('overlay.js');
      script.onload = () => script.remove();
      shadowRoot.appendChild(script);

      // Store reference
      this.overlay = container;
      document.body.appendChild(container);

      // Initial data
      this.detectBrokenElements();
      this.highlightBrokenElements();
      this.calculateUXScore();
      this.updateOverlayMetrics();
    }).catch(error => {
      console.error('Failed to load overlay resources:', error);
    });
  }

  removeOverlay() {
    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
      
      // Remove highlights
      document.querySelectorAll('.ux-analyzer-broken').forEach(el => {
        el.classList.remove('ux-analyzer-broken');
      });
    }
  }

  toggleOverlay() {
    console.log('toggleOverlay called, overlay exists:', !!this.overlay);
    if (this.overlay) {
      console.log('Removing overlay');
      this.removeOverlay();
    } else {
      console.log('Creating overlay');
      this.createOverlay();
    }
  }

  updateOverlayMetrics() {
    if (this.overlay) {
      const shadowRoot = this.overlay.shadowRoot;
      if (shadowRoot) {
        // Update metrics display
        const pageLoadElement = shadowRoot.querySelector('#page-load-time');
        const lcpElement = shadowRoot.querySelector('#lcp');
        const clsElement = shadowRoot.querySelector('#cls');
        const scoreElement = shadowRoot.querySelector('#ux-score');
        const brokenCountElement = shadowRoot.querySelector('#broken-count');
        const brokenListElement = shadowRoot.querySelector('#broken-list');

        if (pageLoadElement) pageLoadElement.textContent = `${this.metrics.pageLoadTime}ms`;
        if (lcpElement) lcpElement.textContent = `${this.metrics.lcp}ms`;
        if (clsElement) clsElement.textContent = this.metrics.cls.toFixed(3);
        if (scoreElement) scoreElement.textContent = this.metrics.uxScore;
        if (brokenCountElement) brokenCountElement.textContent = this.metrics.brokenElements.length;

        if (brokenListElement) {
          brokenListElement.innerHTML = '';
          
          if (this.metrics.brokenElements.length === 0) {
            brokenListElement.innerHTML = '<div class="broken-item">No broken elements detected</div>';
          } else {
            this.metrics.brokenElements.forEach((item) => {
              const brokenItem = document.createElement('div');
              brokenItem.className = 'broken-item';
              brokenItem.innerHTML = `
                <div class="broken-text">
                  <span class="broken-tag">${item.tagName}</span>
                  ${item.text || '(empty)'}
                </div>
                <div class="broken-reason">${item.reason}</div>
              `;
              brokenListElement.appendChild(brokenItem);
            });
          }
        }

        // Update score color
        if (scoreElement) {
          scoreElement.className = 'score-number score-' + this.getScoreCategory(this.metrics.uxScore);
        }
      }
    }
  }

  getScoreCategory(score) {
    if (score >= 90) return 'excellent';
    if (score >= 75) return 'good';
    if (score >= 60) return 'needs-improvement';
    return 'poor';
  }

  toggleHighlights() {
    this.highlightsEnabled = !this.highlightsEnabled;
    this.highlightBrokenElements();
    return this.highlightsEnabled;
  }

  cleanup() {
    // Clean up observers
    if (this.performanceObserver) {
      this.performanceObserver.disconnect();
    }
    
    // Remove overlay
    this.removeOverlay();
    
    // Remove highlights
    document.querySelectorAll('.ux-analyzer-broken').forEach(el => {
      el.classList.remove('ux-analyzer-broken');
    });
    
    // Notify background script
    chrome.runtime.sendMessage({ action: 'setExtensionState', isActive: false });
  }
}

// Initialize analyzer
const uxAnalyzer = new UXAnalyzer();

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
  uxAnalyzer.cleanup();
});
