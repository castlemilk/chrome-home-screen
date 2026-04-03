# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-04-03

### Added
- First-run onboarding walkthrough that points new users to layout mode, widget setup, and background controls
- Fresh-install random NASA Webb space background selection so new tabs start with a space scene instead of the default gradient

### Fixed
- Responsive widget layouts now preserve the saved layout for each breakpoint when the window is resized away and back again

### Tested
- Added onboarding first-run extension e2e coverage for walkthrough visibility, actions, and dismissal persistence
- Added layout regression coverage for restoring the desktop breakpoint layout after a resize round-trip

## [1.0.5] - 2026-03-07

### Changed
- Switched the weather backend hostname to `https://beautiful-home-screen.web.app`
- Added Firebase Hosting as a stable front door in front of the Cloud Run weather service
- Updated weather-related smoke tests and extension e2e stubs to use the stable Hosting URL

## [1.0.0] - 2024-01-07

### Added
- Initial release of Chrome Home Extension
- Beautiful background options (NASA Webb images, Unsplash photos, gradients)
- Customizable widget system with drag-and-drop layout
- Available widgets:
  - Weather (current conditions and forecast)
  - Stock tracker with charts
  - World clock with multiple timezones
  - Todo list with persistent storage
  - Calendar view
  - News feed
  - Search history
- Smart search bar with multiple search engines
- AI chat mode integration
- Settings panel for customization
- Responsive design for all screen sizes
- Edit mode for arranging widgets
- Chrome storage API integration for persistence
- Modern React-based architecture
- Comprehensive testing setup
- CI/CD pipelines with GitHub Actions

### Technical Features
- Built with React 19 and Vite
- Chrome Manifest V3 compliant
- ESLint and Prettier for code quality
- Vitest for testing
- Automated release process
- Optimized bundle size
- Security-focused with local storage only

### Known Issues
- Stock API may have rate limits
- Weather requires location permission for automatic detection

## [1.0.3] - 2026-03-07

### Changed
- Switched release icon generation to the new `public/logo.png` source asset
- Added a versioned marketing bundle workflow based on `public/logo.png` and `public/marketing-image.png`
- Expanded the Playwright screenshot pass to capture Chrome Web Store-sized populated dashboard, widget, edit-mode, background, and chat workspace screenshots

## [Unreleased]

### Planned
- More widget types (notes, bookmarks, crypto tracker)
- Widget size presets
- Export/import settings
- Dark/light theme toggle
- Keyboard shortcuts
- Multi-language support
- Chrome sync support for settings
