// Run after npm run build. Only the production preview registers the worker.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

async function checkFavicons(page) {
  const sizes = await page.locator('link[rel="icon"]').evaluateAll(async (links) =>
    Promise.all(
      links.map(async (link) => {
        const image = new Image()
        image.src = link.href
        await image.decode()
        const n = image.naturalWidth
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = n
        const ctx = canvas.getContext('2d')
        ctx.drawImage(image, 0, 0)
        const alpha = (x, y) => ctx.getImageData(x, y, 1, 1).data[3]
        return {
          size: n,
          corners: [alpha(0, 0), alpha(n - 1, 0), alpha(0, n - 1), alpha(n - 1, n - 1)],
          center: alpha(n / 2, n / 2),
        }
      }),
    ),
  )
  assert.deepEqual(
    sizes.map((icon) => icon.size).sort((a, b) => a - b),
    [16, 32, 48],
  )
  for (const icon of sizes) {
    assert.deepEqual(icon.corners, [0, 0, 0, 0])
    assert.ok(icon.center >= 250, 'favicon center should be opaque after downsampling')
  }
}

async function isolateInstallPrompt(page) {
  // Register first on the recovered page. Chrome can deliver a trusted event
  // on window between a simulated request and its click, replacing the mock.
  await page.addInitScript(() => {
    window.addEventListener(
      'beforeinstallprompt',
      (event) => {
        if (event.isTrusted) {
          event.preventDefault()
          event.stopImmediatePropagation()
        }
      },
      { capture: true },
    )
  })
}

async function checkInstallFlow(page) {
  const button = page.getByRole('button', { name: '앱 설치', exact: true })
  for (const outcome of ['dismissed', 'accepted']) {
    await page.evaluate((outcome) => {
      const event = new Event('beforeinstallprompt', { cancelable: true })
      event.prompt = async () => {
        document.body.dataset.prompt = outcome
      }
      event.userChoice = Promise.resolve({ outcome })
      window.dispatchEvent(event)
    }, outcome)
    await button.click()
    assert.equal(await page.locator('body').getAttribute('data-prompt'), outcome)
    await button.waitFor({ state: outcome === 'accepted' ? 'hidden' : 'visible' })
  }
}

async function checkManifest(page, origin) {
  const href = await page.locator('link[rel="manifest"]').evaluate((link) => link.href)
  assert.equal(new URL(href).origin, origin)
  const manifest = await (await page.request.get(href)).json()
  assert.match(manifest.name, /Here UR/)
  assert.ok(manifest.short_name && manifest.theme_color && manifest.background_color)
  assert.equal(manifest.display, 'standalone')
  assert.equal(new URL(manifest.start_url, href).pathname, '/')
  assert.equal(new URL(manifest.scope || '/', href).href, origin + '/')
  const icons = manifest.icons.filter((icon) => icon.type === 'image/png')
  assert.ok(
    icons.some((icon) => icon.purpose?.split(/\s+/).includes('maskable')),
    'missing maskable PNG',
  )
  for (const size of ['192x192', '512x512']) {
    assert.ok(
      icons.some((icon) => icon.sizes === size),
      'missing PNG ' + size,
    )
  }
  for (const icon of icons) {
    const url = new URL(icon.src, href)
    assert.equal(url.origin, origin)
    const png = await (await page.request.get(url.href)).body()
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', icon.src)
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes, icon.src)
  }
}

async function main() {
  const { preview } = await import('vite')
  const server = await preview({ preview: { host: '127.0.0.1', port: 5186, strictPort: true } })
  const origin = 'http://127.0.0.1:5186'
  let ctx
  try {
    // Chrome disables PWA installation in incognito. Use an isolated temporary profile.
    ctx = await chromium.launchPersistentContext('', {
      channel: 'chrome',
      locale: 'ko-KR',
      viewport: { width: 390, height: 844 },
    })
    ctx.setDefaultTimeout(15000)
    const page = await ctx.newPage()
    const install = page.getByRole('button', { name: /앱 설치/ }).first()
    await page.goto(origin)
    await install.waitFor()
    await checkFavicons(page)
    await checkManifest(page, origin)
    await page.waitForFunction(async () => {
      const registration = await navigator.serviceWorker.getRegistration('/')
      return registration?.active?.state === 'activated'
    })
    const cdp = await ctx.newCDPSession(page)
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
    assert.deepEqual(installabilityErrors, [])

    // Exercise a local dummy path without invoking any authentication flow.
    const probe = await ctx.newPage()
    const auth = await probe.goto(origin + '/__/auth/pwa-test', { waitUntil: 'commit' })
    assert.equal(auth.fromServiceWorker(), false, 'worker intercepted Firebase Auth')
    await probe.close()

    await isolateInstallPrompt(page)
    await ctx.setOffline(true)
    const offline = await page.goto(origin + '/?offline-test')
    assert.ok(offline.fromServiceWorker())
    await page.getByText('인터넷 연결 필요', { exact: true }).waitFor()
    const retry = page.getByText('다시 시도', { exact: true })
    await retry.waitFor()
    await ctx.setOffline(false)
    await Promise.any([retry.click(), install.waitFor()])
    await install.waitFor()
    const cached = await page.evaluate(async () => {
      const urls = []
      for (const key of await caches.keys()) {
        for (const request of await (await caches.open(key)).keys()) urls.push(request.url)
      }
      return urls
    })
    assert.ok(cached.includes(origin + '/offline.html'))
    for (const url of cached) {
      assert.equal(new URL(url).origin, origin)
      assert.match(url.slice(origin.length), /^\/(offline\.html|gull-[\w-]+\.png)$/)
    }
    await checkInstallFlow(page)
    console.log('PWA manifest, installability, Auth bypass, offline recovery and public caches OK')
  } finally {
    await Promise.all([ctx?.close(), server.close()])
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
