#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$APP_DIR"

echo "Generating Chrome Web Store screenshots and promo assets..."
npm run capture:screenshots
npm run marketing:bundle

echo ""
echo "Bundle ready:"
echo "  $APP_DIR/output/marketing/latest"
