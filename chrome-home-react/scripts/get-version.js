#!/usr/bin/env node
import { execSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function parseVersion(version) {
  const match = version.trim().match(/^v?(\d+)\.(\d+)\.(\d+)$/)
  if (!match) {
    return null
  }

  return match.slice(1).map((segment) => Number.parseInt(segment, 10))
}

function compareVersions(left, right) {
  const leftParts = parseVersion(left)
  const rightParts = parseVersion(right)

  if (!leftParts && !rightParts) {
    return 0
  }

  if (!leftParts) {
    return -1
  }

  if (!rightParts) {
    return 1
  }

  for (let index = 0; index < 3; index += 1) {
    if (leftParts[index] !== rightParts[index]) {
      return leftParts[index] - rightParts[index]
    }
  }

  return 0
}

function getVersion() {
  const packagePath = path.join(__dirname, '../package.json')
  const packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'))
  const packageVersion = packageJson.version

  try {
    const gitTag = execSync('git describe --tags --abbrev=0', { encoding: 'utf8' }).trim()
    const gitVersion = gitTag.startsWith('v') ? gitTag.substring(1) : gitTag
    return compareVersions(gitVersion, packageVersion) >= 0 ? gitVersion : packageVersion
  } catch {
    return packageVersion
  }
}

// If called directly, output the version
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(getVersion())
}

export { getVersion }
