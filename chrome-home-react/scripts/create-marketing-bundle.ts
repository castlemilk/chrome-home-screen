import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const extensionRoot = path.resolve(__dirname, '..')
const publicDir = path.join(extensionRoot, 'public')
const distDir = path.join(extensionRoot, 'dist')
const marketingRoot = path.join(extensionRoot, 'output', 'marketing')
const screenshotDir = path.join(extensionRoot, 'output', 'playwright', 'screenshots')

const logoPath = path.join(publicDir, 'logo.png')
const marketingImagePath = path.join(publicDir, 'marketing-image.png')

const storeScreenshotFiles = [
  ['store-01-hero-dashboard.png', 'screenshots/01-hero-dashboard.png'],
  ['store-02-widget-showcase.png', 'screenshots/02-widget-showcase.png'],
  ['store-03-edit-mode.png', 'screenshots/03-edit-mode.png'],
  ['store-04-background-gallery.png', 'screenshots/04-background-gallery.png'],
  ['store-05-chat-workspace.png', 'screenshots/05-chat-workspace.png'],
] as const

function centerSquarePipeline(inputPath: string) {
  return sharp(inputPath)
    .rotate()
    .metadata()
    .then((metadata) => {
      const width = metadata.width ?? 0
      const height = metadata.height ?? 0

      if (!width || !height) {
        throw new Error(`Unable to read image dimensions from ${inputPath}`)
      }

      const side = Math.min(width, height)
      const left = Math.max(0, Math.floor((width - side) / 2))
      const top = Math.max(0, Math.floor((height - side) / 2))

      return sharp(inputPath).rotate().extract({ left, top, width: side, height: side })
    })
}

async function ensureFileExists(filePath: string) {
  await stat(filePath)
}

async function readVersion(): Promise<string> {
  const manifestPath = await stat(path.join(distDir, 'manifest.json'))
    .then(() => path.join(distDir, 'manifest.json'))
    .catch(() => path.join(publicDir, 'manifest.json'))
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as { version?: string }
  return String(manifest.version ?? '0.0.0')
}

async function createSmallPromo(outputPath: string) {
  const background = await sharp(marketingImagePath)
    .resize(440, 280, { fit: 'cover', position: 'centre' })
    .modulate({ brightness: 0.62, saturation: 1.06 })
    .blur(2.4)
    .png()
    .toBuffer()

  const logo = await (await centerSquarePipeline(logoPath))
    .resize(168, 168, { fit: 'cover', position: 'centre' })
    .png()
    .toBuffer()

  const overlay = Buffer.from(
    `
      <svg width="440" height="280" viewBox="0 0 440 280" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="fade" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="rgba(8, 12, 28, 0.12)"/>
            <stop offset="100%" stop-color="rgba(8, 12, 28, 0.72)"/>
          </linearGradient>
        </defs>
        <rect width="440" height="280" rx="28" fill="url(#fade)"/>
        <text x="220" y="232" text-anchor="middle" fill="#ffffff" font-size="34" font-family="Avenir Next, SF Pro Display, Inter, Arial, sans-serif" font-weight="700">
          Beautiful Home Screen
        </text>
      </svg>
    `,
    'utf8'
  )

  await sharp(background)
    .composite([
      { input: logo, left: 136, top: 34 },
      { input: overlay },
    ])
    .png()
    .toFile(outputPath)
}

async function createMarketingPromo(
  outputPath: string,
  width: number,
  height: number
) {
  await sharp(marketingImagePath)
    .resize(width, height, { fit: 'cover', position: 'centre' })
    .png()
    .toFile(outputPath)
}

async function writeMetadata(bundleDir: string, version: string) {
  const files = [
    'logo.png',
    'marketing-image.png',
    'icon-128.png',
    'promo-small-440x280.png',
    'promo-large-920x680.png',
    'promo-marquee-1400x560.png',
    ...storeScreenshotFiles.map(([, output]) => output),
  ]

  const metadata = []
  for (const relativePath of files) {
    const absolutePath = path.join(bundleDir, relativePath)
    const info = await sharp(absolutePath).metadata()
    metadata.push({
      path: relativePath,
      width: info.width ?? null,
      height: info.height ?? null,
      format: info.format ?? null,
    })
  }

  await writeFile(
    path.join(bundleDir, 'bundle.json'),
    JSON.stringify(
      {
        version,
        generatedAt: new Date().toISOString(),
        sourceAssets: {
          logo: path.relative(extensionRoot, logoPath),
          marketingImage: path.relative(extensionRoot, marketingImagePath),
        },
        screenshots: storeScreenshotFiles.map(([input, output]) => ({
          source: path.relative(extensionRoot, path.join(screenshotDir, input)),
          bundledAs: output,
        })),
        files: metadata,
      },
      null,
      2
    ) + '\n',
    'utf8'
  )
}

async function createBundle(targetDir: string, version: string) {
  await rm(targetDir, { recursive: true, force: true })
  await mkdir(path.join(targetDir, 'screenshots'), { recursive: true })

  await cp(logoPath, path.join(targetDir, 'logo.png'))
  await cp(marketingImagePath, path.join(targetDir, 'marketing-image.png'))

  await (await centerSquarePipeline(logoPath))
    .resize(128, 128, { fit: 'cover', position: 'centre' })
    .png()
    .toFile(path.join(targetDir, 'icon-128.png'))

  await createSmallPromo(path.join(targetDir, 'promo-small-440x280.png'))
  await createMarketingPromo(path.join(targetDir, 'promo-large-920x680.png'), 920, 680)
  await createMarketingPromo(path.join(targetDir, 'promo-marquee-1400x560.png'), 1400, 560)

  for (const [input, output] of storeScreenshotFiles) {
    await cp(path.join(screenshotDir, input), path.join(targetDir, output))
  }

  await writeMetadata(targetDir, version)
}

async function main() {
  await ensureFileExists(logoPath)
  await ensureFileExists(marketingImagePath)
  await Promise.all(
    storeScreenshotFiles.map(([input]) => ensureFileExists(path.join(screenshotDir, input)))
  )

  const version = await readVersion()
  const versionDir = path.join(marketingRoot, `beautiful-home-screen-v${version}`)
  const latestDir = path.join(marketingRoot, 'latest')

  await createBundle(versionDir, version)
  await createBundle(latestDir, version)

  console.log('[marketing] bundle ready')
  console.log(`version: ${version}`)
  console.log(`version bundle: ${versionDir}`)
  console.log(`latest bundle: ${latestDir}`)
}

void main().catch((error) => {
  console.error('[marketing] failed:', error)
  process.exit(1)
})
