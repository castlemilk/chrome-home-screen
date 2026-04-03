# Screenshot Creation Guide

## Automated Capture

```bash
npm run capture:screenshots
```

This generates deterministic screenshots in:

- `output/playwright/screenshots/`

The Chrome Web Store set is:

- `store-01-hero-dashboard.png`
- `store-02-widget-showcase.png`
- `store-03-edit-mode.png`
- `store-04-background-gallery.png`
- `store-05-chat-workspace.png`

## What The Automation Seeds

- A populated Tarantula Nebula background
- Weather, stocks, world clock, todo, calendar, and search history widgets
- Realistic stubbed widget data
- Chrome Web Store viewport sizing at `1280x800`
- Chat workspace state for the final screenshot

## Bundling For Publishing

```bash
npm run marketing:bundle
```

This copies the store screenshots into `output/marketing/latest/screenshots/` and pairs them with the generated promo assets.
