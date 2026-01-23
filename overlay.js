// Overlay UI logic for UX Analyzer
// Handles user interactions, real-time updates, and smooth animations

class OverlayUI {
  constructor() {
    this.isDragging = false;
    this.currentX = 0;
    this.currentY = 0;
    this.initialX = 0;
    this.initialY = 0;
    this.xOffset = 0;
    this.yOffset = 0;
    this.highlightsVisible = true;
    this.isVisible = false;
    
    this.init();
  }

  init() {
    console.log('Initializing overlay UI');
    
    // Wait for DOM to be ready
    if (document.readyState === 'loading') {
      console.log('DOM still loading, waiting for DOMContentLoaded');
      document.addEventListener('DOMContentLoaded', () => {
        console.log('DOM loaded, setting up UI');
        this.setupUI();
      });
    } else {
      console.log('DOM already loaded, setting up UI immediately');
      this.setupUI();
    }
  }

  setupUI() {
    console.log('Setting up overlay UI');
    
    // Check if overlay element exists
    const overlay = document.getElementById('ux-overlay');
    if (!overlay) {
      console.error('Overlay element not found!');
      return;
    }
    
    this.setupDragFunctionality();
    this.setupEventListeners();
    this.startMetricsUpdate();
    this.showOverlay();
  }

  showOverlay() {
    const overlay = document.getElementById('ux-overlay');
    if (overlay) {
      // Reset position and transform before showing
      this.xOffset = 0;
      this.yOffset = 0;
      this.currentX = 0;
      this.currentY = 0;
      this.initialX = 0;
      this.initialY = 0;
      
      // Trigger entrance animation
      setTimeout(() => {
        overlay.classList.add('visible');
        this.isVisible = true;
      }, 100);
    } else {
      console.warn('Overlay element not found for showOverlay');
    }
  }

  hideOverlay() {
    const overlay = document.getElementById('ux-overlay');
    if (overlay) {
      overlay.classList.remove('visible');
      this.isVisible = false;
      
      // Wait for animation to complete before closing
      setTimeout(() => {
        this.closeOverlay();
      }, 300);
    } else {
      console.warn('Overlay element not found for hideOverlay');
    }
  }

  setupDragFunctionality() {
    const header = document.querySelector('.ux-header');

    if (!header) {
      console.warn('Drag functionality: Required elements not found');
      return;
    }

    header.addEventListener('mousedown', (e) => {
      if (e.target.classList.contains('ux-close')) return;
      
      if (e.target === header || header.contains(e.target)) {
        this.isDragging = true;
        header.style.cursor = 'grabbing';
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (this.isDragging) {
        e.preventDefault();
        
        // Send delta movement to parent to move the iframe itself
        window.parent.postMessage({
          action: 'moveOverlay',
          deltaX: e.movementX,
          deltaY: e.movementY
        }, '*');
      }
    });

    document.addEventListener('mouseup', () => {
      if (this.isDragging) {
        this.isDragging = false;
        header.style.cursor = 'move';
      }
    });
  }

  setupEventListeners() {
    console.log('Setting up event listeners in overlay');
    
    // Close button
    const closeBtn = document.getElementById('ux-close');
    if (closeBtn) {
      console.log('Close button found');
      closeBtn.onclick = (e) => {
        e.preventDefault();
        console.log('Close button clicked');
        this.hideOverlay();
      };
    }

    // Refresh button
    const refreshBtn = document.getElementById('refresh-btn');
    if (refreshBtn) {
      console.log('Refresh button found');
      refreshBtn.onclick = (e) => {
        e.preventDefault();
        console.log('Refresh button clicked');
        this.refreshAnalysis();
        this.addButtonClickAnimation(refreshBtn);
      };
    }

    // Toggle highlights button
    const toggleBtn = document.getElementById('toggle-highlights');
    if (toggleBtn) {
      console.log('Toggle highlights button found');
      toggleBtn.onclick = (e) => {
        e.preventDefault();
        console.log('Toggle highlights button clicked');
        this.toggleHighlights();
        this.addButtonClickAnimation(toggleBtn);
      };
    }

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isVisible) {
        this.hideOverlay();
      }
    });
  }

  addButtonClickAnimation(button) {
    button.style.transform = 'scale(0.95)';
    setTimeout(() => {
      button.style.transform = '';
    }, 150);
  }

  closeOverlay() {
    // Send message to content script to remove overlay
    window.parent.postMessage({ action: 'closeOverlay' }, '*');
  }

  removeOverlay() {
    // Remove the overlay from DOM
    const overlay = document.getElementById('ux-overlay');
    if (overlay) {
      overlay.remove();
    }
  }

  refreshAnalysis() {
    console.log('Refresh button clicked in overlay');
    
    // Show loading state
    const brokenList = document.getElementById('broken-list');
    if (brokenList) {
      brokenList.innerHTML = '<div class="broken-item">Analyzing page...</div>';
    }

    // Send message to content script to refresh analysis
    console.log('Sending refreshAnalysis message to parent');
    window.parent.postMessage({ action: 'refreshAnalysis' }, '*');
    
    // Add timeout fallback in case content script doesn't respond
    setTimeout(() => {
      if (brokenList && brokenList.innerHTML.includes('Analyzing page...')) {
        console.log('Analysis timeout - showing fallback message');
        brokenList.innerHTML = '<div class="broken-item">⚠️ Analysis timeout. Try refreshing the page.</div>';
      }
    }, 5000); // 5 second timeout
  }

  toggleHighlights() {
    console.log('Toggle highlights button clicked in overlay');
    // Send message to content script to toggle highlights
    console.log('Sending toggleHighlights message to parent');
    window.parent.postMessage({ action: 'toggleHighlights' }, '*');
    
    // Update button state locally for immediate feedback
    const toggleBtn = document.getElementById('toggle-highlights');
    if (toggleBtn) {
      this.highlightsVisible = !this.highlightsVisible;
      const icon = toggleBtn.querySelector('.button-icon');
      if (icon) {
        icon.textContent = this.highlightsVisible ? '👁' : '🚫';
      }
    }
  }

  updateMetrics(metrics) {
    if (!metrics) {
      return;
    }
    const safeNumber = (value, fallback = 0) => {
      const num = Number(value);
      return Number.isFinite(num) ? num : fallback;
    };
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

    // Update performance metrics with animations
    const pageLoadTime = clamp(safeNumber(metrics.pageLoadTime), 0, 60000);
    const lcp = clamp(safeNumber(metrics.lcp), 0, 30000);
    const inp = clamp(safeNumber(metrics.inp), 0, 30000);
    const cls = clamp(safeNumber(metrics.cls), 0, 10);

    this.animateValue('page-load-time', pageLoadTime, 'ms');
    this.animateValue('lcp', lcp, 'ms');
    if (metrics.inp !== undefined) {
      this.animateValue('inp', inp, 'ms');
    }
    this.animateValue('cls', cls.toFixed(3), '');
    
    // Update UX score with animation
    const uxScore = clamp(safeNumber(metrics.uxScore), 0, 100);
    this.updateScore(uxScore);

    // Update UI metrics
    if (metrics.visualConsistency !== undefined) {
      this.animateValue('visual-consistency', metrics.visualConsistency, '');
    }
    if (metrics.readability !== undefined) {
      this.animateValue('readability', metrics.readability, '');
    }
    if (metrics.responsiveness !== undefined) {
      this.animateValue('responsiveness', metrics.responsiveness, '');
    }
    if (metrics.colorContrast !== undefined) {
      this.animateValue('color-contrast', metrics.colorContrast, '');
    }
    
    // Update UI score
    if (metrics.uiScore !== undefined) {
      const uiScore = clamp(safeNumber(metrics.uiScore), 0, 100);
      this.updateUIScore(uiScore);
    }

    // Update broken elements count
    const brokenCountElement = document.getElementById('broken-count');
    if (brokenCountElement) {
      const brokenCount = Array.isArray(metrics.brokenElements) ? metrics.brokenElements.length : 0;
      this.animateValue('broken-count', brokenCount, '');
    }

    // Update broken elements list
    this.updateBrokenElementsList(Array.isArray(metrics.brokenElements) ? metrics.brokenElements : []);
  }

  animateValue(elementId, value, suffix) {
    const element = document.getElementById(elementId);
    if (!element) return;

    const currentValue = element.textContent;
    const targetValue = `${value}${suffix}`;
    
    if (currentValue !== targetValue) {
      // Create a "pop" animation
      element.style.transition = 'all 0.4s cubic-bezier(0.16, 1, 0.3, 1)';
      element.style.transform = 'translateY(-5px) scale(1.1)';
      element.style.color = 'var(--accent)';
      element.style.opacity = '0.7';
      
      setTimeout(() => {
        element.textContent = targetValue;
        element.style.transform = 'translateY(0) scale(1)';
        element.style.color = '';
        element.style.opacity = '1';
      }, 150);
    }
  }

  updateUIScore(score) {
    const scoreElement = document.getElementById('ui-score');
    const statusElement = document.getElementById('ui-score-status');
    
    if (scoreElement) {
      // Remove existing score classes
      scoreElement.className = 'score-number ui-score-number';
      
      // Get colors from CSS variables if possible
      const style = getComputedStyle(document.documentElement);
      const successColor = style.getPropertyValue('--success').trim() || '#10b981';
      const warningColor = style.getPropertyValue('--warning').trim() || '#f59e0b';
      const dangerColor = style.getPropertyValue('--danger').trim() || '#ef4444';
      const infoColor = style.getPropertyValue('--info').trim() || '#3b82f6';

      let status = 'Poor';
      let color = dangerColor;
      
      if (score >= 90) {
        status = 'Excellent';
        color = successColor;
      } else if (score >= 75) {
        status = 'Good';
        color = infoColor;
      } else if (score >= 60) {
        status = 'Needs Improvement';
        color = warningColor;
      }
      
      // Update CSS variable for radial chart
      const display = scoreElement.closest('.score-display');
      if (display) {
        display.style.setProperty('--score', score);
        display.style.setProperty('--score-color', color);
      }
      
      // Animate score change
      const currentScore = parseInt(scoreElement.textContent) || 0;
      if (currentScore !== score) {
        this.animateNumber(scoreElement, currentScore, score);
      }
    }
    
    if (statusElement) {
      statusElement.textContent = status;
    }
  }

  updateScore(score) {
    const scoreElement = document.getElementById('ux-score');
    const statusElement = document.getElementById('score-status');
    
    if (scoreElement) {
      // Remove existing score classes
      scoreElement.className = 'score-number';
      
      // Get colors from CSS variables
      const style = getComputedStyle(document.documentElement);
      const successColor = style.getPropertyValue('--success').trim() || '#10b981';
      const warningColor = style.getPropertyValue('--warning').trim() || '#f59e0b';
      const dangerColor = style.getPropertyValue('--danger').trim() || '#ef4444';
      const infoColor = style.getPropertyValue('--info').trim() || '#3b82f6';

      let status = 'Poor';
      let color = dangerColor;
      
      if (score >= 90) {
        status = 'Excellent';
        color = successColor;
      } else if (score >= 75) {
        status = 'Good';
        color = infoColor;
      } else if (score >= 60) {
        status = 'Needs Improvement';
        color = warningColor;
      }
      
      // Update CSS variable for radial chart
      const display = scoreElement.closest('.score-display');
      if (display) {
        display.style.setProperty('--score', score);
        display.style.setProperty('--score-color', color);
      }
      
      // Animate score change
      const currentScore = parseInt(scoreElement.textContent) || 0;
      if (currentScore !== score) {
        this.animateNumber(scoreElement, currentScore, score);
      }
    }
    
    if (statusElement) {
      statusElement.textContent = status;
    }
  }

  animateNumber(element, start, end) {
    const duration = 500;
    const startTime = performance.now();
    
    const animate = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      // Easing function
      const easeOutQuart = 1 - Math.pow(1 - progress, 4);
      const current = Math.round(start + (end - start) * easeOutQuart);
      
      element.textContent = current;
      
      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };
    
    requestAnimationFrame(animate);
  }

  updateBrokenElementsList(brokenElements) {
    const brokenList = document.getElementById('broken-list');
    if (!brokenList) return;

    brokenList.innerHTML = '';

    if (brokenElements.length === 0) {
      brokenList.innerHTML = '<div class="broken-item">✅ No broken elements detected</div>';
    } else {
      brokenElements.forEach((item, index) => {
        const brokenItem = document.createElement('div');
        brokenItem.className = 'broken-item';
        brokenItem.style.opacity = '0';
        brokenItem.style.transform = 'translateY(10px)';
        
        brokenItem.innerHTML = `
          <div class="broken-text">
            <span class="broken-tag">${item.tagName}</span>
            ${item.text || '(empty)'}
          </div>
          <div class="broken-reason">${item.reason}</div>
        `;
        
        brokenList.appendChild(brokenItem);
        
        // Stagger animation
        setTimeout(() => {
          brokenItem.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
          brokenItem.style.opacity = '1';
          brokenItem.style.transform = 'translateY(0)';
        }, index * 50);
      });
    }
  }

  startMetricsUpdate() {
    console.log('Starting metrics update listener in overlay');
    
    // Listen for metrics updates from content script
    window.addEventListener('message', (event) => {
      console.log('Overlay received message:', event.data);
      
      if (event.data.action === 'updateMetrics') {
        console.log('Updating metrics with:', event.data.metrics);
        try {
          this.updateMetrics(event.data.metrics);
        } catch (error) {
          console.error('Error updating metrics:', error);
          const brokenList = document.getElementById('broken-list');
          if (brokenList) {
            brokenList.innerHTML = '<div class="broken-item">⚠️ Error updating metrics. Try refreshing.</div>';
          }
        }
      } else if (event.data.action === 'highlightsToggled') {
        console.log('Highlights toggled:', event.data.enabled);
        this.highlightsVisible = event.data.enabled;
        const toggleBtn = document.getElementById('toggle-highlights');
        if (toggleBtn) {
          const icon = toggleBtn.querySelector('.button-icon');
          if (icon) {
            icon.textContent = this.highlightsVisible ? '👁' : '🚫';
          }
        }
      }
    });

    // Request initial metrics with retry mechanism
    const requestMetrics = () => {
      console.log('Requesting initial metrics from parent');
      window.parent.postMessage({ action: 'getMetrics' }, '*');
    };
    
    // Initial request
    requestMetrics();
    
    // Retry after 1 second if no response
    setTimeout(() => {
      const brokenList = document.getElementById('broken-list');
      if (brokenList && brokenList.innerHTML.includes('Analyzing page...')) {
        console.log('Retrying metrics request');
        requestMetrics();
      }
    }, 1000);
    
    // Final timeout with error message
    setTimeout(() => {
      const brokenList = document.getElementById('broken-list');
      if (brokenList && brokenList.innerHTML.includes('Analyzing page...')) {
        console.log('Final timeout - showing error message');
        brokenList.innerHTML = '<div class="broken-item">⚠️ Communication error. Check browser console.</div>';
      }
    }, 3000); // 3 second timeout for initial load
  }
}

// Initialize overlay UI when DOM is ready
const overlayUI = new OverlayUI();
