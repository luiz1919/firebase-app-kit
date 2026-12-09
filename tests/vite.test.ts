import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { firebaseAppKit, parseFirebaseConfigSource, readFirebaseConfigFile, serviceWorkerSource } from '../src/vite.ts'

const dir = mkdtempSync(join(tmpdir(), 'firebase-app-kit-'))
after(() => rmSync(dir, { recursive: true, force: true }))

// This is how the Firebase console copies it.
const CONSOLE_SNIPPET = `// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "key",
  authDomain: "demo.firebaseapp.com",
  "projectId": "demo",
  storageBucket: "demo.firebasestorage.app",
  messagingSenderId: "123",
  appId: "1:123:web:abc",
  other: "ignored"
};
const app = initializeApp(firebaseConfig);
`

test('reads the firebaseConfig object without running the file', async () => {
  const file = join(dir, 'firebaseConfig')
  writeFileSync(file, CONSOLE_SNIPPET)
  assert.deepEqual(await readFirebaseConfigFile(file), {
    apiKey: 'key',
    authDomain: 'demo.firebaseapp.com',
    projectId: 'demo',
    storageBucket: 'demo.firebasestorage.app',
    messagingSenderId: '123',
    appId: '1:123:web:abc',
  })
})

test('the config is read without TypeScript: comments, quotes, types and other values', () => {
  const source = `/* config */ import type { FirebaseOptions } from 'firebase/app'
const other = { apiKey: "not this one" }
export const firebaseConfig: FirebaseOptions = {
  // apiKey: "commented out",
  apiKey: 'single-quoted',
  'authDomain': \`demo.firebaseapp.com\`,
  projectId: "de\\"mo",
  storageBucket: "a" + "b",
  messagingSenderId: 123,
  appId: \`\${prefix}-app\`,
  nested: { apiKey: "inner" },
  list: ["x", "y"],
  measurementId: "G-1" /* trailing */
}`
  assert.deepEqual(parseFirebaseConfigSource(source), {
    apiKey: 'single-quoted',
    authDomain: 'demo.firebaseapp.com',
    projectId: 'de"mo',
    measurementId: 'G-1',
  })
  assert.deepEqual(parseFirebaseConfigSource('const config = { apiKey: "x" }'), {})
  assert.deepEqual(parseFirebaseConfigSource('firebaseConfig = { apiKey: "x" }'), {}, 'only declarations')
  assert.deepEqual(parseFirebaseConfigSource(''), {})
})

test('returns {} without a file', async () => {
  assert.deepEqual(await readFirebaseConfigFile(join(dir, 'missing')), {})
})

test('an incomplete file is an error', async () => {
  const file = join(dir, 'incomplete')
  writeFileSync(file, 'const firebaseConfig = { apiKey: "key" }')
  await assert.rejects(readFirebaseConfigFile(file), /apiKey, projectId and appId/)
})

type ConfigHook = (config: { root?: string }, env: { command: 'build' | 'serve'; mode: string }) => Promise<{ define: Record<string, string> }>

test('the plugin defines version, commit, date and config', async () => {
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '1.2.3' }))
  const plugin = firebaseAppKit({ firebaseConfigFile: 'firebaseConfig' })
  const config = plugin.config as unknown as ConfigHook

  const build = await config({ root: dir }, { command: 'build', mode: 'production' })
  assert.equal(JSON.parse(build.define.__APP_VERSION__), '1.2.3')
  assert.equal(typeof JSON.parse(build.define.__APP_COMMIT__), 'string')
  assert.ok(!Number.isNaN(Date.parse(JSON.parse(build.define.__BUILD_TIME__))))
  assert.equal(JSON.parse(build.define.__FIREBASE_CONFIG__).projectId, 'demo')

  const dev = await config({ root: dir }, { command: 'serve', mode: 'development' })
  assert.equal(JSON.parse(dev.define.__BUILD_TIME__), '')
})

test('without firebaseConfigFile the config is {}', async () => {
  const config = firebaseAppKit().config as unknown as ConfigHook
  const result = await config({ root: dir }, { command: 'build', mode: 'production' })
  assert.deepEqual(JSON.parse(result.define.__FIREBASE_CONFIG__), {})
  assert.deepEqual(JSON.parse(result.define.__FIREBASE_DEV_CONFIG__), {})
})

test('devFirebaseConfigFile defines the dev project config', async () => {
  writeFileSync(join(dir, 'firebaseConfig.dev'), 'const firebaseConfig = { apiKey: "dev-key", projectId: "demo-dev", appId: "dev-app" }')
  const config = firebaseAppKit({ firebaseConfigFile: 'firebaseConfig', devFirebaseConfigFile: 'firebaseConfig.dev' }).config as unknown as ConfigHook
  const result = await config({ root: dir }, { command: 'build', mode: 'production' })
  assert.equal(JSON.parse(result.define.__FIREBASE_CONFIG__).projectId, 'demo')
  assert.equal(JSON.parse(result.define.__FIREBASE_DEV_CONFIG__).projectId, 'demo-dev')
})

type PluginHooks = {
  configResolved: (config: { publicDir: string }) => void
  generateBundle: (
    this: { emitFile: (file: { type: string; fileName: string; source: string }) => void },
    output: unknown,
    bundle: Record<string, unknown>,
  ) => void
}
const swOptions = { cacheName: 'test-app-v1', staticFiles: ['/manifest.webmanifest', '/icons/icon-192.png'] }

test('serviceWorkerSource fills the shared template with the app values', () => {
  const source = serviceWorkerSource(swOptions)
  assert.match(source, /^\/\/ Generated by firebase-app-kit/)
  assert.match(source, /const CACHE = "test-app-v1"/)
  assert.match(source, /const STATIC_FILES = \["\/manifest\.webmanifest","\/icons\/icon-192\.png"\]/)
  assert.match(source, /const BUILD_ASSETS = \[\]/)
  assert.match(serviceWorkerSource(swOptions, ['/assets/pdf-1.js']), /const BUILD_ASSETS = \["\/assets\/pdf-1\.js"\]/)
  assert.match(source, /async function storeShell/)
  assert.doesNotThrow(() => new Function(source))
  assert.throws(() => serviceWorkerSource({ ...swOptions, cacheName: 'bad name' }), /cacheName/)
  assert.throws(() => serviceWorkerSource({ ...swOptions, staticFiles: ['icon.png'] }), /staticFiles/)
})

test('with serviceWorker the plugin emits sw.js, and refuses a public/sw.js', () => {
  const publicDir = mkdtempSync(join(tmpdir(), 'firebase-app-kit-public-'))
  try {
    const hooks = firebaseAppKit({ serviceWorker: swOptions }) as unknown as PluginHooks
    hooks.configResolved({ publicDir })
    const emitted: { fileName: string; source: string }[] = []
    const bundle = { 'index.html': {}, 'assets/index-a.js': {}, 'assets/pdf-b.js': {}, 'assets/index-c.css': {}, 'icons/x.png': {} }
    hooks.generateBundle.call({ emitFile: (file) => emitted.push(file) }, {}, bundle)
    assert.deepEqual(emitted.map((file) => file.fileName), ['sw.js'])
    assert.equal(emitted[0].source, serviceWorkerSource(swOptions, ['/assets/index-a.js', '/assets/index-c.css', '/assets/pdf-b.js']))
    writeFileSync(join(publicDir, 'sw.js'), '// old')
    assert.throws(() => hooks.configResolved({ publicDir }), /public\/sw\.js exists/)
  } finally {
    rmSync(publicDir, { recursive: true, force: true })
  }
})

test('without serviceWorker the plugin emits no sw.js', () => {
  const hooks = firebaseAppKit() as unknown as PluginHooks
  const emitted: unknown[] = []
  hooks.generateBundle.call({ emitFile: (file) => emitted.push(file) }, {}, { 'assets/index-a.js': {} })
  assert.equal(emitted.length, 0)
})

test('a build emits version.json with the same version, commit and date as the constants', async () => {
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '1.2.3' }))
  const plugin = firebaseAppKit()
  const hooks = plugin as unknown as PluginHooks
  const emitted: { fileName: string; source: string }[] = []
  const build = await (plugin.config as unknown as ConfigHook)({ root: dir }, { command: 'build', mode: 'production' })
  hooks.generateBundle.call({ emitFile: (file) => emitted.push(file) }, {}, { 'assets/index-a.js': {} })
  assert.deepEqual(emitted.map((file) => file.fileName), ['version.json'])
  assert.deepEqual(JSON.parse(emitted[0].source), {
    version: JSON.parse(build.define.__APP_VERSION__),
    commit: JSON.parse(build.define.__APP_COMMIT__),
    buildTime: JSON.parse(build.define.__BUILD_TIME__),
  })
  assert.equal(JSON.parse(emitted[0].source).version, '1.2.3')
})

test('the service worker keeps the files of its build loaded later and deletes older ones', async () => {
  // A fake Cache Storage with one cache, keyed by URL.
  const store = new Map<string, Response>()
  const cache = {
    match: async (request: string | Request) => store.get(new URL(typeof request === 'string' ? request : request.url, 'https://app.test').href),
    put: async (request: string | Request, response: Response) => {
      store.set(new URL(typeof request === 'string' ? request : request.url, 'https://app.test').href, response)
    },
    addAll: async (requests: string[]) => {
      for (const request of requests) store.set(new URL(request, 'https://app.test').href, new Response(request))
    },
    keys: async () => [...store.keys()].map((url) => new Request(url)),
    delete: async (request: Request) => store.delete(request.url),
  }
  const caches = { open: async () => cache }
  const self = { addEventListener: () => {}, location: { origin: 'https://app.test' } }
  const source = serviceWorkerSource(swOptions, ['/assets/index-new.js', '/assets/pdf-new.js'])
  const storeShell = new Function('self', 'caches', `${source}\nreturn storeShell`)(self, caches) as (response: Response) => Promise<void>

  for (const name of ['/assets/index-old.js', '/assets/pdf-old.js', '/assets/pdf-new.js']) await cache.put(name, new Response(name))
  await storeShell(new Response('<script type="module" src="/assets/index-new.js"></script>'))

  assert.deepEqual([...store.keys()].map((url) => new URL(url).pathname).sort(), ['/', '/assets/index-new.js', '/assets/pdf-new.js'])
})
