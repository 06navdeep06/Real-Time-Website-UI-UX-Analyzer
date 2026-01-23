# Real-Time Website UX Analyzer

A premium Brave browser extension that provides real-time UX analysis with performance metrics, Lighthouse-style scoring, and broken element detection.

## Installation

1. Open Brave browser
2. Navigate to `brave://extensions`
3. Enable "Developer mode" (toggle in top-right)
4. Click "Load unpacked"
5. Select the extension directory

## Usage

1. Navigate to any website
2. Click the extension icon in the toolbar
3. The UX analyzer overlay appears with smooth animations
4. Drag the overlay by its gradient header to reposition
5. View real-time performance metrics and UX score
6. Toggle visual highlighting of broken interactive elements

## Features

### Performance Monitoring
- **Page Load Time**: Total time to load the page
- **Largest Contentful Paint (LCP)**: Core Web Vitals metric
- **Cumulative Layout Shift (CLS)**: Visual stability metric
- **Real-time Updates**: Live performance tracking via PerformanceObserver

### Lighthouse-Style UX Score
- **0-100 scoring** based on performance thresholds
- **Color-coded categories**: Excellent (90+), Good (75+), Needs Improvement (60+), Poor (<60)
- **Animated score updates** with smooth transitions

### Broken Element Detection
- **Smart filtering**: Excludes hidden, disabled, and decorative elements
- **False positive prevention**: Accounts for event delegation and submit/reset buttons
- **Visual highlighting**: Red outlines with animated warning indicators
- **Detailed reporting**: Element type, text content, and failure reason

### Modern UI/UX
- **Shadow DOM isolation**: Prevents CSS conflicts with host page
- **Smooth animations**: Entrance/exit transitions and micro-interactions
- **Responsive design**: Adapts to different screen sizes
- **Keyboard shortcuts**: ESC to close overlay
- **Draggable interface**: Grab-and-move positioning

### SPA Navigation Support
- **Route change detection**: Monitors pushState, replaceState, and popstate
- **Automatic re-analysis**: Refreshes metrics on navigation
- **Duplicate prevention**: Safe re-injection and cleanup

## Technical Improvements

### Manifest V3 Compliance
- Service worker with proper lifecycle management
- Minimal permissions (activeTab, scripting)
- Content Security Policy for security
- Brave-optimized configuration

### Robust Architecture
- **Duplicate prevention**: Singleton pattern with cleanup
- **Memory management**: Proper observer disconnection
- **Error handling**: Defensive try/catch blocks
- **Performance optimization**: Efficient DOM queries

### Enhanced Detection Logic
- **Element exclusion**: Hidden elements, aria-hidden, zero dimensions
- **Smart click detection**: Accounts for event delegation
- **Button type awareness**: Submit/reset button handling
- **Link validation**: Proper href and click handler checking

## Files

- `manifest.json`: MV3 configuration with Brave optimizations
- `background.js`: Service worker with lifecycle management
- `content.js`: Core analysis engine with SPA support
- `overlay.html`: Modern UI structure with score display
- `overlay.css`: Premium styling with animations
- `overlay.js`: Interactive UI with smooth transitions

## Scoring Algorithm

The UX score (0-100) is calculated based on:
- **LCP thresholds**: <1800ms (excellent) to >4000ms (poor)
- **CLS thresholds**: <0.05 (excellent) to >0.25 (poor)  
- **Page load time**: <1500ms (excellent) to >5000ms (poor)
- **Broken elements**: 0 (excellent) to >10 (poor)

## Permissions

- `activeTab`: Access current tab content only
- `scripting`: Inject content scripts safely
- No external requests or analytics
- Full privacy compliance

## Browser Compatibility

- **Brave**: Full support with privacy shield compatibility
- **Chrome**: Complete Manifest V3 support
- **Edge**: Chromium-based compatibility
- **Opera**: Chromium-based compatibility

## Contributing

Contributions are welcome! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

This project is licensed under the MIT License - see [LICENSE](LICENSE) for details.
