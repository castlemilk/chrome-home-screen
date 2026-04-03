.PHONY: help install clean build test lint typecheck e2e screenshots marketing rollout artifact verify release ci browser manual-browser manual-browser-stop manual-browser-reset reload-extension store-update store-publish

BROWSER_PROFILE_DIR ?= $(HOME)/Library/Caches/chrome-home-extension/manual-browser-profile
BROWSER_LOG_FILE ?= $(CURDIR)/output/manual-browser.log
MANUAL_BROWSER_URL ?= chrome-extension://__EXTENSION_ID__/index.html

help: ## Show available targets
	@echo 'Usage: make [target]'
	@echo ''
	@echo 'Targets:'
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-12s %s\n", $$1, $$2}'

install: ## Install dependencies
	npm install

clean: ## Remove build and release outputs
	npm run clean

build: ## Build extension bundle
	npm run build

lint: ## Lint configured source files
	npm run lint

typecheck: ## Run TypeScript typecheck
	npm run typecheck

test: ## Run unit tests
	npm run test

e2e: ## Run extension e2e suite
	npm run test:e2e

browser: manual-browser ## Alias for manual-browser

manual-browser: build ## Build and launch a dedicated Chromium browser with the extension installed
	@set -eu; \
		EXT_DIR="$(CURDIR)/dist"; \
		PROFILE_DIR="$(BROWSER_PROFILE_DIR)"; \
		LOG_FILE="$(BROWSER_LOG_FILE)"; \
		SCRIPT_PATH="$(CURDIR)/scripts/manual-browser.ts"; \
		mkdir -p "$$(dirname "$$LOG_FILE")" "$$PROFILE_DIR"; \
		RUNNING_PIDS=$$(ps -axo pid=,command= | awk -v profile="$$PROFILE_DIR" 'index($$0, "--user-data-dir=" profile) && index($$0, "ps -axo") == 0 && index($$0, "awk -v profile") == 0 { print $$1 }'); \
		if [ -n "$$RUNNING_PIDS" ]; then \
			FIRST_PID=$$(printf '%s\n' "$$RUNNING_PIDS" | awk 'NF { print $$1; exit }'); \
			echo "Manual browser already running (PID $$FIRST_PID)."; \
			echo "Profile: $$PROFILE_DIR"; \
			echo "Close that browser window when you are done, or run make manual-browser-stop."; \
			exit 0; \
		fi; \
		: >"$$LOG_FILE"; \
		MANUAL_BROWSER_EXTENSION_DIR="$$EXT_DIR" \
		MANUAL_BROWSER_PROFILE_DIR="$$PROFILE_DIR" \
		MANUAL_BROWSER_URL="$(MANUAL_BROWSER_URL)" \
		BROWSER_BINARY="$${BROWSER_BINARY:-}" \
		node --disable-warning=ExperimentalWarning --experimental-strip-types "$$SCRIPT_PATH" >"$$LOG_FILE" 2>&1 || { \
			echo "Manual browser failed to start with the extension loaded."; \
			echo "Inspect $$LOG_FILE for details."; \
			if [ -s "$$LOG_FILE" ]; then \
				tail -n 40 "$$LOG_FILE"; \
			fi; \
			exit 1; \
		}; \
		EXTENSION_ID=$$(sed -n 's/^MANUAL_BROWSER_EXTENSION_ID=//p' "$$LOG_FILE" | tail -n 1); \
		EXTENSION_URL=$$(sed -n 's/^MANUAL_BROWSER_EXTENSION_URL=//p' "$$LOG_FILE" | tail -n 1); \
		PAGE_URL=$$(sed -n 's/^MANUAL_BROWSER_PAGE_URL=//p' "$$LOG_FILE" | tail -n 1); \
		BROWSER_LABEL=$$(sed -n 's/^MANUAL_BROWSER_BROWSER=//p' "$$LOG_FILE" | tail -n 1); \
		echo "Launched manual browser with extension $$EXTENSION_ID."; \
		echo "Browser: $$BROWSER_LABEL"; \
		echo "Profile: $$PROFILE_DIR"; \
		echo "Page: $$PAGE_URL"; \
		echo "Extension: $$EXTENSION_URL"; \
		echo "Log: $$LOG_FILE"; \
		echo "Close the test browser window manually when you are done."

manual-browser-stop: ## Stop the manual test browser launched by make manual-browser
	@set -eu; \
	PROFILE_DIR="$(BROWSER_PROFILE_DIR)"; \
	BROWSER_PIDS=$$(ps -axo pid=,command= | awk -v profile="$$PROFILE_DIR" 'index($$0, "--user-data-dir=" profile) && index($$0, "ps -axo") == 0 && index($$0, "awk -v profile") == 0 { print $$1 }'); \
	if [ -z "$$BROWSER_PIDS" ]; then \
		echo "Manual browser is not running."; \
		exit 0; \
	fi; \
	echo "$$BROWSER_PIDS" | xargs kill 2>/dev/null || true; \
	STILL_RUNNING="$$BROWSER_PIDS"; \
	for _ in 1 2 3 4 5; do \
		REMAINING=""; \
		for PID in $$STILL_RUNNING; do \
			if kill -0 "$$PID" 2>/dev/null; then \
				REMAINING="$$REMAINING $$PID"; \
			fi; \
		done; \
		if [ -z "$$REMAINING" ]; then \
			STILL_RUNNING=""; \
			break; \
		fi; \
		STILL_RUNNING="$$REMAINING"; \
		sleep 1; \
	done; \
	if [ -n "$$STILL_RUNNING" ]; then \
		echo "$$STILL_RUNNING" | xargs kill -9 2>/dev/null || true; \
	fi; \
	echo "Stopped manual browser for profile $$PROFILE_DIR."

manual-browser-reset: manual-browser-stop ## Remove the manual browser profile for a clean session
	@rm -rf "$(BROWSER_PROFILE_DIR)"
	@echo "Removed manual browser profile: $(BROWSER_PROFILE_DIR)"

reload-extension: manual-browser ## Backwards-compatible alias for manual-browser

screenshots: ## Capture deterministic screenshot set
	npm run capture:screenshots

marketing: ## Generate Chrome Web Store promo images + curated screenshots
	npm run marketing:bundle

rollout: ## Create rollout bundle with integrity metadata
	npm run rollout

artifact: ## Package signed-ready zip artifact + digest
	npm run release:artifact

verify: ## Verify packaged artifact checksum and structure
	npm run release:verify

ci: ## Run CI gate (lint, typecheck, unit, e2e)
	npm run pipeline:ci

release: ## Run the full publish-prep flow
	npm run release

store-update: ## Upload release artifact to Chrome Web Store (draft)
	npm run store:update

store-publish: ## Upload and publish release artifact to Chrome Web Store
	npm run store:publish

.DEFAULT_GOAL := help
