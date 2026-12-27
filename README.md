# firebase-app-kit

Shared building blocks for the Vite + React + Firebase apps in `labs/`
(CommunityAssistant, TripPlanner, Labia and Supermerk2). It contains infrastructure and the few
UI pieces every app repeats (login form, "Acerca de" (About), sync status, AI settings, feedback);
no screens or app-specific data.

| Import | What it does |
|--------|--------------|
| `firebase-app-kit` | `initFirebase(config)`: starts Auth and Firestore with a persistent cache. `firebaseConfigFromEnv(env, fallback)`, `isFirebaseConfigured(config)`. Chunked files in Firestore: `stageChunkedFile`, `stageChunkedFileDelete`, `readChunkedFile`, `joinChunks`. Feedback in Firestore: `submitFeedback`, `watchFeedback`, `editFeedback`, `manageFeedback`, `deleteFeedback`... (see [Feedback](#feedback)) |
| `firebase-app-kit/react` | Hooks: `useAuthUser(auth)` (session), `useEmailLogin(auth)` (login form), `usePopover()` (panel that closes on an outside tap or Escape), `useOnline()`, `useFeedbackAdmin`, `useFeedbackBadge`, `useFeedbackList` |
| `firebase-app-kit/ai` | No dependencies (works in Node tests): AI with the user's own key, from the browser (Google Gemini, OpenAI, Anthropic Claude). `askAi`, `listModels`, `parseJsonObject`, `AI_PROVIDERS`, `providerName`, `suggestModel`, `AiError`; settings shape `AiSettings`, `DEFAULT_AI_SETTINGS`, `parseAiSettings`, `activeAi` (see [AI](#ai)) |
| `firebase-app-kit/ui` | React components: `LoginForm`, `AboutButton`, `SyncStatus`, `AiSettingsPanel`, `FeedbackButton`. Styles in `firebase-app-kit/ui.css`, themed with `--kit-*` CSS variables (see [UI components](#ui-components)) |
| `firebase-app-kit/utils` | No dependencies (works in Node tests): `authErrorMessage`, `EMAIL_DOMAINS`, `hasEmailDomain`, `canCompleteEmailDomain`, `completeEmailDomain`, `SyncState`, `SYNC_LABELS`, `SYNC_DETAILS`, `syncDetail`, `BuildInfo`, `formatBuildTime`, `todayIso`, `formatDate`, `fileTimestamp`, `fileTypeOf`, `readFileBytes`, `downloadBlob`, `CHUNK_BYTES`, `chunkCountOf`. Generated files: `shareOrDownload`, `openFile`, `needsNewTap`, `isTouchDevice` (browser only when called). PDF reports: `PdfDocument`, `wrapPdfText`, `pdfTextWidth`, `jpegInfo`. Images: `imageToJpeg`, `imageToJpegBase64`, `fitWithin` (browser only when called). Feedback: kinds, statuses, `similarFeedback`, `feedbackToMarkdown`, `githubIssueUrl`, `collectFeedbackContext`; error log: `installErrorLog`, `recentErrors` |
| `firebase-app-kit/vite` | `firebaseAppKit()` plugin: defines `__APP_VERSION__`, `__APP_COMMIT__`, `__BUILD_TIME__` and `__FIREBASE_CONFIG__`, and can generate the offline service worker (`/sw.js`) |
| `firebase-app-kit/deploy` | `deploy({ appName, projectId, changelog? })`: the `npm run deploy` flow, optionally updating a changelog. It also checks the kit's Firestore rules blocks (see [Feedback](#feedback)) |
| `firebase-app-kit/rules-testing` | `feedbackRulesTests(...)`: the kit's Firestore rules tests, run by each app against its own `firestore.rules` |
| `npx firebase-app-kit rules` | Adds or updates the kit's blocks in the app's `firestore.rules` |
| `firebase-app-kit/globals` | Types for the constants above |
| `firebase-app-kit/config/*` | Base `tsconfig` and `oxlint` configs |

## Install in an app

```bash
npm install github:luiz1919/firebase-app-kit#v0.13.0
```

It is installed from GitHub, not from npm. `dist/` is committed so installing
does not need to compile anything. If the repo is private, `npm install` and
`npm ci` need GitHub access through your git credentials (and the app's CI
needs a token with read access to this repo).

The app provides `react`, `firebase`, `vite` and `typescript`: the kit does not
install its own copy (two copies of Firebase do not share the session or the cache).

User-facing text (login form and errors, sync labels, About, dates) is in Spanish, like the
apps' UI.

## Usage

`vite.config.ts`:

```ts
import react from '@vitejs/plugin-react'
import { firebaseAppKit } from 'firebase-app-kit/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  // firebaseConfigFile is optional: the firebaseConfig block copied from the console,
  // used for any field missing from .env.local.
  plugins: [react(), firebaseAppKit({ firebaseConfigFile: 'firebaseConfig' })],
})
```

`src/firebase.ts`:

```ts
import { firebaseConfigFromEnv, initFirebase } from 'firebase-app-kit'

export const { auth, db } = initFirebase(firebaseConfigFromEnv(import.meta.env, __FIREBASE_CONFIG__))
```

`scripts/deploy.mjs`:

```js
import { deploy } from 'firebase-app-kit/deploy'

await deploy({ appName: 'My App', projectId: 'my-project', root: new URL('..', import.meta.url) })
```

`tsconfig.app.json` (relative paths stay in the app):

```json
{
  "extends": "firebase-app-kit/config/tsconfig.app.json",
  "compilerOptions": { "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo" },
  "include": ["src"]
}
```

`tsconfig.node.json` works the same way, with `config/tsconfig.node.json` and `"include": ["vite.config.ts"]`.

`.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "extends": ["./node_modules/firebase-app-kit/config/oxlintrc.json"]
}
```

## UI components

`firebase-app-kit/ui` has the pieces that were repeated in every app. They only need React (no
icon library: the icons are inlined from Lucide). Import the styles once, **before** the app's own
CSS so the app can still override any rule:

```tsx
// main.tsx
import 'firebase-app-kit/ui.css'
import './index.css'
```

```tsx
import { AboutButton, AboutPage, LoginForm, SearchField, SyncStatus, UpdateButton } from 'firebase-app-kit/ui'

// The app passes its build constants: Vite's define is not reliable inside pre-bundled dependencies.
const build = { version: __APP_VERSION__, commit: __APP_COMMIT__, buildTime: __BUILD_TIME__ }

// "Acerca de": one AboutInfo object per app (e.g. src/about.ts), used by both components.
const about = {
  appName: 'Labia', build, icon: '/icons/labia.svg', tagline: 'Tu diccionario de bolsillo',
  description: '...', technology: ['React y TypeScript', '...'], privacy: ['...'],
  privacyNote: 'Borrador provisional...', links: [{ label: 'Soporte', url: '' }], disclaimer: '...',
  // optional: developer (default luiz1919 en GitHub), environment, canSwitchEnvironment, testData
}
<AboutPage {...about} back={{ label: 'Ajustes', href: '#/ajustes' }} />  // a screen inside "Ajustes"
<AboutButton {...about} />                                               // info icon + dialog (sign-in screen)

<LoginForm auth={auth} sessionError={sessionError} />
// The form only: email with the domain chips, password with show/hide, errors, "Entrar".
// The app owns the page layout and heading around it. With auth null it says Firebase is not configured.

<SearchField value={search} onChange={setSearch} placeholder="Buscar producto" />
// A search box for filtering what is on screen: magnifier, and an × that clears it (also Escape).

<SyncStatus state={syncState} error={error} details={{ offline: 'Text for this app' }} onDismissError={clearError} />
// details: the app's explanation per state (missing ones use SYNC_DETAILS). In the error state the
// dialog shows `error`, or else details.error. onDismissError (optional) adds an "Entendido" button.

<UpdateButton build={build} />
// In the header, next to SyncStatus: nothing until a newer version is published, then "Actualizar".
```

- `AboutPage`: "Acerca de" as a screen, reached from the app's "Ajustes" (Settings): back link or
  button (`back`), the app's icon, name (`<h1 class="kit-about-title" tabIndex={-1}>`, so the app
  can focus it after navigating) and tagline, the description, then cards: "Versión" (version,
  commit, build date or "Versión de desarrollo", developer), "Entorno" (with `environment`, see
  [Pruebas](#pruebas-dev-project)), "Tecnología", "Privacidad" (with an optional notice) and
  "Enlaces" (a link with an empty `url` shows "Próximamente"). Cards without content are left out.
- `AboutButton`: 40 px info icon (`kit-icon-button`) that opens the same content in a modal
  `<dialog>`, for screens without "Ajustes" such as the sign-in screen. Escape, the close button or
  a tap on the backdrop close it.
- `SearchField`: the search box every app uses to filter a list: a magnifier, and an × that appears
  as soon as there is text, clears it and leaves the cursor in the field; Escape clears it too (only
  with text, so it still closes a dialog around an empty field). The browsers' own × is hidden, so
  it looks the same everywhere. Props: `value`, `onChange`, `placeholder` (default "Buscar"),
  `label` (accessible name; the placeholder if omitted), `id`, `className` (of the wrapper),
  `inputRef` (the `<input>`, to focus it), and any other `<input>` attribute (`lang`, `maxLength`,
  `spellCheck`, `autoCapitalize`, `name`, `required`, `autoFocus`, `onKeyDown`...), which goes to
  the input. Inside a `<form>`, Enter submits it as with any field. It is a `kit-input` (46 px,
  `--kit-radius`): an app that wants other measures overrides `.kit-search input.kit-input`.
- `SyncStatus`: cloud icon button (coloured by state) that opens a centred modal `<dialog>`, like
  "Acerca de": the state with its icon as the title, the explanation, a close button and, in the
  error state with `onDismissError`, "Entendido". It fits phones (at most 420 px wide, 16 px from
  the edges) and follows the state while open. Escape, the close button or a tap on the backdrop
  close it; a tap inside the dialog never does. Both dialogs share the `kit-dialog` classes.
- `UpdateButton`: "Actualizar" (Update) pill (accent colour, refresh icon) for the header, shown
  only while the published build is newer than the running one; its tooltip says which version.
  On screens up to 480 px wide it is a 40 px round icon like the header's other buttons (the text
  stays as its accessible name), so it fits a header that already has three icons; a header laid
  out as a grid with a fixed number of columns needs room for one more.
  Tapping it reloads the page, which runs the new version (the [service worker](#service-worker)
  asks the network for pages first), so the button is gone after the reload. Text typed in a form
  and not saved yet is lost; Firestore keeps its pending writes. Every build has a `/version.json`
  (written by the Vite plugin, see [New version](#new-version)) and the button reads it when the
  app starts, comes back to the screen or goes online, every 30 minutes while on screen, and when
  a lazily loaded file of the old build is gone (`vite:preloadError`). Development builds never
  show it. Options: `intervalMs`, `url`. The logic alone is `useNewVersion(build)` in
  `firebase-app-kit/react` (the newer `BuildInfo`, or null).
- `AiSettingsPanel`: `<AiSettingsPanel settings={aiSettings} actions={aiActions} />`, one card per
  AI provider: save, change or delete the key, "Probar conexión" (Test connection: lists the models
  without spending quota and suggests one), the model, and Claude's fallback checkbox. The app owns
  the page heading and its privacy notes, and stores the settings through `actions` (see [AI](#ai)).

All classes start with `kit-`. Theme them with these optional variables (fallbacks: TripPlanner's colors):

| Variable | Used for |
|----------|----------|
| `--kit-accent` | Links, chips, primary and update buttons, focus ring |
| `--kit-accent-hover` | Primary button on hover |
| `--kit-accent-contrast` | Text on the primary button |
| `--kit-accent-soft` | Hover background of chips and icon buttons |
| `--kit-text` | Text of the dialogs ("Acerca de" and the sync status; default: inherited) |
| `--kit-muted` | Secondary text, icon buttons |
| `--kit-border`, `--kit-input-border` | Borders; text field borders |
| `--kit-surface` | Background of fields, chips and dialogs |
| `--kit-danger`, `--kit-danger-soft` | Error text/border and background |
| `--kit-success`, `--kit-success-soft` | "Ok" notices and the free-tier badge of the AI panel |
| `--kit-warning`, `--kit-warning-soft` | Warning notices of the AI panel |
| `--kit-radius` | Corner radius of fields, buttons and panels |
| `--kit-card-radius`, `--kit-card-shadow` | Cards of "Acerca de" (default: `--kit-radius` + 6 px, no shadow), to match the app's own cards |
| `--kit-sync-synced`, `--kit-sync-syncing`, `--kit-sync-offline`, `--kit-sync-error` | Sync icon color per state |
| `--kit-badge`, `--kit-badge-contrast` | Count on the feedback icon and "Respuesta nueva" (default: `--kit-danger` / white) |

For example `:root { --kit-accent: var(--accent); --kit-surface: var(--surface); }`: variables
pointing at the app's own ones follow its dark mode too.

The hooks below remain available for apps that need a different markup.

Login (the hooks only hold the logic; each app owns its HTML and styles):

```tsx
import { useEmailLogin } from 'firebase-app-kit/react'
import { EMAIL_DOMAINS } from 'firebase-app-kit/utils'

const { email, setEmail, error, submitting, emailRef, hasDomain, canCompleteDomain, completeDomain, submit } = useEmailLogin(auth)
// <form onSubmit={submit}>, <input ref={emailRef} value={email} ...>,
// chips {!hasDomain && EMAIL_DOMAINS.map(...)} with onClick={() => completeDomain(domain)}
// and disabled={!canCompleteDomain}: a domain cannot be picked until there is a valid username.
```

Dropdown panel:

```tsx
const { open, toggle, buttonRef, panelRef, panelId } = usePopover()
// <button ref={buttonRef} aria-expanded={open} aria-controls={panelId} onClick={toggle}>
// {open && <div ref={panelRef} id={panelId}>...</div>}
```

File attachments in Firestore (no Firebase Storage). The metadata goes in a
document chosen by the app, and the bytes in its `chunks/0000`, `chunks/0001`...
subcollection, shaped `{ index, data: Bytes }`, in chunks of `CHUNK_BYTES`
(750 KiB). **Do not change this format**: files already stored and the apps'
Firestore rules depend on it.

```ts
import { readChunkedFile, stageChunkedFile, stageChunkedFileDelete } from 'firebase-app-kit'
import { chunkCountOf, fileTypeOf, readFileBytes } from 'firebase-app-kit/utils'

const bytes = await readFileBytes(file)                 // with a time limit (iOS)
const type = fileTypeOf(bytes)                          // by content: PDF, JPEG or PNG
const batch = writeBatch(db)
stageChunkedFile(batch, ref, bytes, { name: file.name, type, size: bytes.length, chunkCount: chunkCountOf(bytes.length) })
await batch.commit()                                    // metadata and chunks: all or nothing
const back = await readChunkedFile(ref, { size, chunkCount })   // null if any chunk is missing
```

Handing a generated file to the user (a report, a backup). On iOS, Safari only opens the
Share sheet right after a tap: if there was an `await` before (reading chunks...), it throws
`NotAllowedError` and the app shows a button so the user can tap again:

```ts
import { fileTimestamp, needsNewTap, openFile } from 'firebase-app-kit/utils'

const file = new File([bytes], `informe-${fileTimestamp()}.pdf`, { type: 'application/pdf' }) // informe-2026-11-06_1030.pdf
try {
  await openFile(file)          // mobile: Share sheet with preview; desktop: new tab (download if blocked)
} catch (error) {
  if (needsNewTap(error)) setReadyFile(file)   // <button onClick={() => openFile(readyFile)}>Ver el archivo</button>
}
// shareOrDownload(file): mobile Share sheet (Save to Files); desktop download.
```

PDF reports (A4, standard Helvetica, WinAnsi: accents, ñ and €; no dependencies, no embedded
fonts) with optional JPEG pictures, embedded as they are. A cursor moves down the page; pages
break on their own:

```ts
import { PdfDocument, wrapPdfText } from 'firebase-app-kit/utils'

const pdf = new PdfDocument()                         // margin 50, footerSpace 40 (points)
pdf.line('Informe 2026', 20, 20, { bold: true })      // text, size, gap above, style
pdf.right('120,00 €', pdf.rightEdge, 10)              // right-aligned, on the last line's height
pdf.rule(8)                                           // light gray line across the page
for (const text of wrapPdfText(longText, 10, pdf.contentWidth)) pdf.line(text, 10, 14)
pdf.ensure(blockHeight)                               // new page if the block does not fit
pdf.image(jpeg, pdf.margin, pdf.y - 36, 36, 36)       // JPEG bytes in a box (x, y bottom-left, w, h); false if unreadable
pdf.box(pdf.margin, pdf.y - 36, 36, 36)               // light gray box, e.g. where a picture is missing
pdf.footer('Mi App · Informe 2026')                   // on every page, with "Página N de M"
const bytes = pdf.toBytes({ title: 'Informe 2026', producer: 'Mi App' })
```

## Feedback

Every app has a "Comentarios" (feedback) icon next to the sync status: users report what does not
work ("Algo no funciona"), suggest improvements ("Propuesta de mejora") or anything else ("Otro"),
with up to 3 screenshots and, if they agree, technical details. Each one has a short title (what
the list shows, so reviewing them is quick) and an optional description, shown with the title when
the item is opened. Everything lives in the app's own Firestore (no Cloud Functions, works
offline):

| Path | Who reads it | Contents |
|------|--------------|----------|
| `feedback/{id}` | every signed-in user (so nobody repeats a suggestion) | kind, title (1 to 120 characters), text (the description, up to 4000, may be empty), status, author uid/email, dates, app version, admin's reply, version that solved it |
| `feedback/{id}/screenshots/{0-2}` + `chunks/0000` | the author and admins | JPEG, one chunk each (kit chunk format) |
| `feedback/{id}/private/diagnostics` | the author and admins | app version/commit, screen (`#/route`), browser, language, viewport, online, installed PWA, last 20 errors |
| `admins/{uid}` | its own user | marks the app's admins; created by hand in the Firebase console |

Only the author edits the kind, the title and the description, and adds screenshots up to 3 in
all (those already sent cannot be removed or replaced); admins set the status (Nuevo, En curso,
Resuelto, Descartado), reply (the author gets a "new reply" count on the icon) and the version
that solved it, and delete. Technical details can only be sent together with new feedback.
Feedback sent with v0.12.0 has no title: the app shows its first line as the title and the rest as
the description, and its author's next edit saves them that way.

### Adding it to an app

```tsx
// main.tsx: record recent errors from the start, so bug reports can include them.
import { installErrorLog } from 'firebase-app-kit/utils'
installErrorLog()

// Header, right before <SyncStatus />:
import { FeedbackButton } from 'firebase-app-kit/ui'
<FeedbackButton db={db} user={user} appName="Labia" build={BUILD_INFO} githubRepo="luiz1919/labia-app" />
```

- `db` null (Firebase not configured) renders nothing. `user` is `{ uid, email }` (a Firebase `User`).
- `githubRepo` (optional) gives admins a "Crear issue en GitHub" link that opens a new issue with
  the title, the text, the facts and a label already filled in (no token: they submit it on GitHub).
  Admins also have "Copiar como Markdown". Both are hidden on resolved items, and saving an item
  as "Resuelto" takes the admin back to the list.
- The icon is a 40 px `kit-icon-button` with a count badge: give it a column in the header layout.

Firestore rules cannot import files, so the kit's block goes into the app's `firestore.rules`
between two marker comments. Add it once, then keep it current after each kit upgrade:

```bash
npx firebase-app-kit rules feedback   # adds the block before the final match /{document=**}
npx firebase-app-kit rules            # updates every kit block to the installed version
```

`deploy` (and `deploy --check`) fails while a block differs from the installed kit. Test it in the
app's rules tests, against its own rules file:

```js
// tests/firestore.rules.test.mjs
import { feedbackRulesTests } from 'firebase-app-kit/rules-testing'
feedbackRulesTests({ environment: () => environment, assertSucceeds, assertFails, rules: readFileSync(rulesUrl, 'utf8') })
```

Then publish the rules (`firebase deploy --only firestore:rules`) before deploying the app, and
create `admins/{your uid}` in the Firebase console (Firestore > Start collection `admins` >
document id = the uid from Authentication > Users; any field).

## AI

`firebase-app-kit/ai` calls the AI providers straight from the browser with the user's own key
(no SDK and no server): Google Gemini (free tier with limits), OpenAI and Anthropic (Claude). The
key belongs to the user and lives in their account, never in the code or the bundle.

```ts
import { activeAi, AiError, askAi, parseAiSettings, parseJsonObject } from 'firebase-app-kit/ai'

const settings = parseAiSettings(snapshot.data())   // users/{uid}/settings/ai, or wherever the app keeps it
const ai = activeAi(settings)                       // last provider used if ready, else the first ready one; null if none
if (ai) {
  try {
    const { text, model, note } = await askAi(ai.provider, { system, question, images, schema }, {
      apiKey: ai.apiKey, model: ai.model,
      fallback: settings.anthropicFallback,           // Claude: retry with another Anthropic model if it refuses
      effort: 'low',                                  // Claude only (output_config.effort)
      maxTokens: 2000,                                // Claude: 16000 by default; others only when given
    })
    const answer = schema ? parseJsonObject(text) : text
  } catch (error) {
    if (error instanceof AiError) show(error.message)   // Spanish; error.kind: auth, quota, network, timeout, refusal, other
  }
}
```

- `images`: `[{ mediaType: 'image/jpeg', data: base64 }]` (no `data:` prefix), sent before the question.
- `documents`: PDFs, `[{ mediaType: 'application/pdf', data: base64, name? }]`, sent before the
  images and read by the model as they are (text and pages): Claude gets a `document` block,
  Gemini an `inline_data` part, OpenAI a `file` part (named `name`, or `documento.pdf`). Every
  current Claude and Gemini model reads them; on OpenAI, a vision-capable model. Keep them small:
  the whole request travels in one call (Gemini accepts up to 20 MB of inline data).
- `schema` (a JSON Schema object) asks for one JSON object. **Claude** gets it as a structured
  output (`output_config.format`, so objects need `additionalProperties: false` and `required`).
  **Gemini** and **OpenAI** only get their JSON mode (`responseMimeType: application/json`,
  `response_format: json_object`), so the prompt must also say "JSON" and describe the shape.
  Read the answer with `parseJsonObject(text)`, which also tolerates Markdown fences and text around
  the object.
- A refused question throws `AiError` with kind `refusal`; an answer cut by the token limit throws
  kind `other` ("La respuesta de la IA se ha cortado...").
- `listModels(provider, apiKey)` checks a key without spending quota; `suggestModel` picks a
  sensible default from that list (Claude: `DEFAULT_ANTHROPIC_MODEL`).

Settings shape, stored per user (suggested document: `users/{uid}/settings/ai`, readable and
writable only by its owner in the Firestore rules):

```ts
interface AiSettings {
  providers: Partial<Record<'anthropic' | 'gemini' | 'openai', { apiKey: string; model: string; models?: string[] }>>
  lastProvider: 'anthropic' | 'gemini' | 'openai' | null
  anthropicFallback: boolean   // true by default
}
```

`parseAiSettings` ignores unknown providers, entries without a key and malformed fields. The
`AiSettingsPanel` component (in `firebase-app-kit/ui`) edits them through `AiSettingsActions`
(`saveProvider(id, partialValues)`, `removeProvider(id)`, `setLastProvider(id)`,
`setAnthropicFallback(enabled)`); with Firestore, `setDoc(ref, { providers: { [id]: values } }, { merge: true })`
saves only the given fields and `deleteField()` removes a provider.

## Service worker

With the `serviceWorker` option, the plugin emits `/sw.js` in the build from
[`sw/service-worker.js`](sw/service-worker.js), with the app's cache name and static files:

```ts
firebaseAppKit({
  serviceWorker: {
    cacheName: 'my-app-v1',                                     // change it to discard old caches
    staticFiles: ['/manifest.webmanifest', '/icons/icon-192.png'], // files outside /assets/
  },
})
```

- Install: stores the static files, the main page and every `/assets/` file it references.
- Navigation: network first; each fresh page refreshes the stored copy (new assets added, old
  ones deleted). Offline: the last stored page.
- `/assets/` and `/icons/`: cache first. Lookups ignore `Vary` (some servers send `Vary: Origin`).
- Files of the build loaded later with `import()` (a PDF viewer, for example) are not in the page:
  they are stored the first time they are used and kept until a new build replaces them (the
  plugin writes the build's `/assets/` list into `sw.js`).
- Other origins (Firebase, Google) are not touched. Activating deletes every other cache of the origin.

The app registers it itself (only in production, e.g. in `main.tsx`) and must not have a
`public/sw.js`: the build stops if it finds one.

## New version

Every build also gets `/version.json` (with or without `serviceWorker`), the same values as the
build constants:

```json
{"version":"1.6.0","commit":"3be4b6f","buildTime":"2026-12-09T18:20:00.000Z"}
```

An open app compares it with its own build to show `UpdateButton` (see [UI components](#ui-components)).
It counts as newer with a higher version (by numbers: 1.10.0 > 1.9.0), or the same version from
another commit built later; a rollback to an older version does not. The file is requested with
`cache: 'no-store'` and the service worker leaves it alone, so the answer is always the published one.

## Deploy

`npm run deploy [-- --check|--patch|--minor|--major]` releases and publishes the app in one
go: the version in Firebase, in `package.json` and the git tag always match. Commit your own
changes first; the script only makes the release commits. It stops at the first step that fails:

1. Checks the Firebase CLI and git: on the release branch (`main`, or `releaseBranch`), nothing
   uncommitted, and not behind the remote (it fetches branches and tags, which also checks access).
2. Asks for the change type (or uses the one given; without an interactive terminal it must be
   passed) and checks that the new `vX.Y.Z` tag does not exist yet. With the `changelog` option,
   it shows the entries the new version will get (see below).
3. `npm ci`, checks that the Firebase config about to be compiled is complete and belongs to the
   given `projectId` (and the dev one to `devProjectId`, see [Pruebas](#pruebas-dev-project)),
   `npm run lint` and, if the app has a `test` script, `npm test`.
4. Locally: with the `changelog` option, adds the version to the changelog and commits it as
   `docs(changelog): vX.Y.Z`; then writes the version to `package.json` and `package-lock.json`,
   commits them as `chore(release): vX.Y.Z` and creates the annotated tag `vX.Y.Z`. This happens
   before building, so "Acerca de" (About) shows the published version and commit.
5. `npm run build` and publishes Hosting to the given project. Before it, `firestore.rules` goes
   to the dev project with `devProjectId` (so Pruebas behaves like production) and to the
   production project with `publishFirestoreRules: true`; without that option the production
   rules are published by hand. If any of them fails, the rest is not published and the
   commits, the tag, the version and the changelog are undone; rules already published stay
   (the message says where). `--check` prints the list of what a deploy would publish.
6. Pushes the commits and the tag together (`git push --atomic`). If the push fails, the
   app is already published: the script prints the command to push it later.

So a `vX.Y.Z` tag on GitHub always means "this version is published". `--check` runs step 3 and
the build only (and shows the changelog entries it would add), without touching git, the version
or Firebase.

### Changelog

`deploy({ ..., changelog: 'Changelog.md' })` keeps a "Keep a Changelog" style file, newest first:

- The new version (`## [vX.Y.Z] - YYYY-MM-DD`) lists the entries written by hand under
  `## Unreleased`, if there are any. Otherwise it lists the subjects of the commits since the
  previous tag, without the release commits and conventional prefixes (`feat(ui): add x` -> `Add x`).
  Descriptive commit messages make a useful changelog; "more fixes" ends up as it is.
- `## Unreleased` is left empty (`_Nothing yet._`) for the next version. Without that section, the
  version goes before the first `## ` heading; a missing file is created.
- With a GitHub remote, the heading links to the changes since the previous tag
  (`[vX.Y.Z]: https://github.com/owner/repo/compare/...`, added to the links at the end).

## Pruebas (dev project)

Each app can have a second Firebase project with test data ("Pruebas"), to try things with lots
of data without touching the real ones. The published app carries both configs; each device
chooses one in "Acerca de" and the app reloads with it. Each project has its own session and
offline cache, so nothing mixes.

1. Create the dev project in the Firebase console (free plan): Firestore in the same region,
   Email/Password sign-in with your user, and a web app. Copy its `firebaseConfig` block to
   `firebaseConfig.dev` (git-ignored, like `firebaseConfig`) or to `VITE_FIREBASE_DEV_*` variables.
2. `vite.config.ts`: `firebaseAppKit({ firebaseConfigFile: 'firebaseConfig', devFirebaseConfigFile: 'firebaseConfig.dev' })`.
3. `src/firebase.ts`:

   ```ts
   export const { auth, db, environment } = initFirebase(firebaseConfigFromEnv(import.meta.env, __FIREBASE_CONFIG__), {
     dev: firebaseConfigFromEnv(import.meta.env, __FIREBASE_DEV_CONFIG__, 'dev'),
   })
   ```

   The dev config is only used if it is complete and of another project; otherwise the app stays in production.
4. UI: `<EnvBanner environment={environment} />` first in the page (an orange "PRUEBAS · estos
   datos no son reales" band; sticky headers can use `top: var(--kit-env-banner-height, 0)`), and
   `environment={environment} canSwitchEnvironment={isAdmin} testData={testData}` on `AboutPage`
   (and `environment` on the sign-in screen's `AboutButton`), with `isAdmin = useFeedbackAdmin(db, user.uid)`.
   "Acerca de" then shows "Entorno": "Cambiar a Pruebas" for admins and, in Pruebas, "Volver a
   Real" for everyone (also on the sign-in screen, where there is no user yet). Pass `environment` to `FeedbackButton` too: in Pruebas it says
   the feedback stays in the dev project.
5. Test data (optional): `testData: TestDataActions` = `{ sizes, generate(sizeId, onProgress),
   clear(onProgress) }`, the app's own generator, shown in "Acerca de" only in Pruebas. Build the
   writes as `BatchWrite`s (`batch => batch.set(ref, data)`) and send them with
   `commitInBatches(db, writes, onProgress)` (batches of 400, waiting for the server); call
   `assertDevEnvironment(environment)` first.
6. `scripts/deploy.mjs`: `deploy({ ..., devProjectId: 'my-app-dev' })`. The deploy checks the dev
   config belongs to it and publishes the Firestore rules there on each release. A build with a
   dev config but no `devProjectId` is refused. Add `publishFirestoreRules: true` to publish them
   to production in the same deploy too.

## Developing the kit

```bash
npm install
npm run check       # lint, types, tests and build to dist/
npm run test:rules  # the feedback rules in the Firestore emulator (port 8089; needs Java)
```

To release a version:

1. Run the release; the work does not need to be committed, it goes into the release commit:

   ```bash
   npm run release -- --minor
   ```

   The script checks git (on `main`, up to date with GitHub, the tag is free), shows a summary
   (version, CHANGELOG entries, commit message, files that go in) and asks once. Then it writes
   the version to `package.json` and `package-lock.json`, adds the version to
   [CHANGELOG.md](CHANGELOG.md) (with its compare link), runs `npm run check` (which rebuilds
   `dist/`) and, if rules files changed since the last tag, `npm run test:rules`. If a check
   fails, the version and CHANGELOG go back. Last, it commits everything (`dist/` included) as
   `vX.Y.Z`, creates the annotated tag and pushes both together. If only the push fails, it
   prints the command to push them.

   The CHANGELOG gets the entries under "## Unreleased", written along with each change (what
   the apps notice, plus an "### Upgrade" section if they must change something). With nothing
   there, it lists the commit subjects since the last tag and the changed files instead: check
   them in the summary and answer "n" to write proper entries first.

   Options: `--patch`, `--minor` or `--major` (asked if missing); `-m "summary"` for a commit
   subject `vX.Y.Z: summary` instead of `vX.Y.Z`, and more `-m` add paragraphs at the end of the
   commit; `--yes` skips the question; `--check` only shows the summary and runs the checks.
2. In each app: `npm install github:luiz1919/firebase-app-kit#v0.5.0`.
   The tag must be in the command: editing it by hand in `package.json` and
   running `npm install` is not enough, because npm does not re-resolve a git
   dependency that is already in `package-lock.json` (it says "up to date" and
   keeps the previous version).

CI checks that `dist/` matches the code in `src/`.
