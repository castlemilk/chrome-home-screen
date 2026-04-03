import { constants as fsConstants } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { chromium } from '@playwright/test'

export type ResolvedChromiumBinary = {
  label: string
  executablePath: string
}

type ResolveChromiumBinaryOptions = {
  envVarNames?: string[]
}

async function canExecute(binaryPath: string): Promise<boolean> {
  try {
    await fs.access(binaryPath, fsConstants.X_OK)
    return true
  } catch {
    return false
  }
}

export async function resolvePreferredChromiumBinary(
  options: ResolveChromiumBinaryOptions = {},
): Promise<ResolvedChromiumBinary> {
  const envVarNames = options.envVarNames ?? [
    'EXTENSION_E2E_BROWSER_BINARY',
    'BROWSER_BINARY',
    'PW_BROWSER_PATH',
  ]

  for (const envVarName of envVarNames) {
    const candidate = process.env[envVarName]?.trim()
    if (!candidate) {
      continue
    }

    const resolvedPath = path.resolve(candidate)
    if (await canExecute(resolvedPath)) {
      return {
        executablePath: resolvedPath,
        label: resolvedPath,
      }
    }
  }

  const bundledExecutablePath = chromium.executablePath()
  if (await canExecute(bundledExecutablePath)) {
    return {
      executablePath: bundledExecutablePath,
      label: bundledExecutablePath,
    }
  }

  throw new Error('Unable to locate a runnable Chromium binary. Install one with: npx playwright install chromium')
}
