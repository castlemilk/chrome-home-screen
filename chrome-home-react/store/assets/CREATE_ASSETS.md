# Chrome Web Store Asset Requirements

## Source Files

- Brand icon source: `public/logo.png`
- Large splash / promo source: `public/marketing-image.png`

## One Command

```bash
npm run marketing:bundle
```

For a full publish-ready pass, including validation, screenshots, release zip, and marketing assets:

```bash
npm run publish:prep
```

## Output Bundle

Generated assets are written to:

- `output/marketing/latest/`
- `output/marketing/beautiful-home-screen-v{version}/`

The bundle contains:

- `icon-128.png`
- `promo-small-440x280.png`
- `promo-large-920x680.png`
- `promo-marquee-1400x560.png`
- `screenshots/01-hero-dashboard.png`
- `screenshots/02-widget-showcase.png`
- `screenshots/03-edit-mode.png`
- `screenshots/04-background-gallery.png`
- `screenshots/05-chat-workspace.png`
- `bundle.json`

## Notes

- The icon set is derived from a centered square crop of `public/logo.png`.
- The large and marquee promos are derived from `public/marketing-image.png`.
- Store screenshots are captured at Chrome Web Store dimensions through Playwright, not manual resizing.
