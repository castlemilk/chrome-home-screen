import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const publicDir = path.resolve(__dirname, '..', 'public')
const logoPath = path.join(publicDir, 'logo.png')
const iconsDir = path.join(publicDir, 'icons')
const sizes = [16, 48, 128]

async function createSquareLogo() {
  const pipeline = sharp(logoPath).rotate()
  const metadata = await pipeline.metadata()
  const width = metadata.width ?? 0
  const height = metadata.height ?? 0

  if (!width || !height) {
    throw new Error(`Unable to read logo dimensions from ${logoPath}`)
  }

  const side = Math.min(width, height)
  const left = Math.max(0, Math.floor((width - side) / 2))
  const top = Math.max(0, Math.floor((height - side) / 2))

  return pipeline.extract({ left, top, width: side, height: side })
}

async function main() {
  console.log('[icons] generating PNG icons from public/logo.png')
  await mkdir(iconsDir, { recursive: true })

  const squareLogo = await createSquareLogo()

  for (const size of sizes) {
    const outputPath = path.join(iconsDir, `icon${size}.png`)

    await squareLogo
      .clone()
      .resize(size, size, {
        fit: 'cover',
        position: 'centre',
      })
      .png()
      .toFile(outputPath)

    console.log(`[icons] wrote ${path.relative(publicDir, outputPath)}`)
  }

  console.log('[icons] complete')
}

void main().catch((error) => {
  console.error('[icons] failed:', error)
  process.exit(1)
})
