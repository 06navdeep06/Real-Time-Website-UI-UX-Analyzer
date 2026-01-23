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
    // Wait for DOM to be ready
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => this.setupUI());
    } else {
      this.setupUI();
    }
  }

  setupUI() {
    this.setupDragFunctionality();
    this.setupEventListeners();
    this.startMetricsUpdate();
    this.showOverlay();
  }

  showOverlay() {
    const overlay = document.getElementById('ux-overlay');
    if (overlay) {
      // Trigger entrance animation
      setTimeout(() => {
        overlay.classList.add('visible');
        this.isVisible = true;
      }, 100);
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
    }
  }

  setupDragFunctionality() {
    const overlay = document.getElementById('ux-overlay');
    const header = document.querySelector('.ux-header');

    if (!header || !overlay) return;

    header.addEventListener('mousedown', (e) => {
      if (e.target.classList.contains('ux-close')) return;
      
      this.initialX = e.clientX - this.xOffset;
      this.initialY = e.clientY - this.yOffset;
      
      if (e.target === header || header.contains(e.target)) {
        this.isDragging = true;
        overlay.style.cursor = 'grabbing';
        header.style.cursor = 'grabbing';
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (this.isDragging) {
        e.preventDefault();
        this.currentX = e.clientX - this.initialX;
        this.currentY = e.clientY - this.initialY;
        this.xOffset = this.currentX;
        this.yOffset = this.currentY;

        overlay.style.transform = `translate(${this.currentX}px, ${this.currentY}px)`;
      }
    });

    document.addEventListener('mouseup', () => {
      if (this.isDragging) {
        this.initialX = this.currentX;
        this.initialY = this.currentY;
        this.isDragging = false;
        overlay.style.cursor = '';
        header.style.cursor = 'move';
      }
    });
  }

  setupEventListeners() {
    // Close button
    const closeBtn = document.getElementById('ux-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        this.hideOverlay();
      });
    }

    // Refresh button
    const refreshBtn = document.getElementById('refresh-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        this.refreshAnalysis();
        this.addButtonClickAnimation(refreshBtn);
      });
    }

    // Toggle highlights button
    const toggleBtn = document.getElementById('toggle-highlights');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        this.toggleHighlights();
        this.addButtonClickAnimation(toggleBtn);
      });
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

  refreshAnalysis() {
    // Show loading state
    const brokenList = document.getElementById('broken-list');
    if (brokenList) {
      brokenList.innerHTML = '<div class="broken-item">Analyzing page...</div>';
    }

    // Send message to content script to refresh analysis
    window.parent.postMessage({ action: 'refreshAnalysis' }, '*');
  }

  toggleHighlights() {
    // Send message to content script to toggle highlights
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
    // Update performance metrics with animations
    this.animateValue('page-load-time', metrics.pageLoadTime, 'ms');
    this.animateValue('lcp', metrics.lcp, 'ms');
    this.animateValue('cls', metrics.cls.toFixed(3), '');
    
    // Update UX score with animation
    this.updateScore(metrics.uxScore);

    // Update broken elements count
    const brokenCountElement = document.getElementById('broken-count');
    if (brokenCountElement) {
      this.animateValue('broken-count', metrics.brokenElements.length, '');
    }

    // Update broken elements list
    this.updateBrokenElementsList(metrics.brokenElements);
  }

  animateValue(elementId, value, suffix) {
    const element = document.getElementById(elementId);
    if (!element) return;

    const currentValue = element.textContent;
    const targetValue = `${value}${suffix}`;
    
    if (currentValue !== targetValue) {
      element.style.transform = 'scale(1.1)';
      element.style.color = '#667eea';
      
      setTimeout(() => {
        element.textContent = targetValue;
        element.style.transform = 'scale(1)';
        element.style.color = '';
      }, 150);
    }
  }

  updateScore(score) {
    const scoreElement = document.getElementById('ux-score');
    const statusElement = document.getElementById('score-status');
    
    if (scoreElement) {
      // Remove existing score classes
      scoreElement.className = 'score-number';
      
      // Add appropriate score class
      let category = 'poor';
      let status = 'Poor';
      
      if (score >= 90) {
        category = 'excellent';
        status = 'Excellent';
      } else if (score >= 75) {
        category = 'good';
        status = 'Good';
      } else if (score >= 60) {
        category = 'needs-improvement';
        status = 'Needs Improvement';
      }
      
      scoreElement.classList.add(`score-${category}`);
      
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
    // Listen for metrics updates from content script
    window.addEventListener('message', (event) => {
      if (event.data.action === 'updateMetrics') {
        this.updateMetrics(event.data.metrics);
      } else if (event.data.action === 'highlightsToggled') {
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

    // Request initial metrics
    window.parent.postMessage({ action: 'getMetrics' }, '*');
  }
}

// Initialize overlay UI when DOM is ready
const overlayUI = new OverlayUI();
