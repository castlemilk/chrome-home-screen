#!/usr/bin/env node
import { spawn } from 'node:child_process'

const command = process.platform === 'win32' ? 'npx.cmd' : 'npx'
const args = [
  'playwright',
  'test',
  '--config',
  'playwright.config.ts',
  'test/e2e/extension/screenshots.spec.ts',
  '--update-snapshots',
]

const child = spawn(command, args, {
  stdio: 'inherit',
  shell: false,
  env: {
    ...process.env,
    EXTENSION_E2E_HEADLESS: process.env.EXTENSION_E2E_HEADLESS ?? '1',
    PW_VISUAL_REGRESSION: process.env.PW_VISUAL_REGRESSION ?? '1',
  },
})

child.on('exit', (code) => {
  process.exit(code ?? 1)
})
