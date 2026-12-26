// Build data shown in "Acerca de" (About). Each app passes its own __APP_VERSION__, __APP_COMMIT__
// and __BUILD_TIME__ (defined by the firebaseAppKit() plugin): the kit does not read those
// constants itself, because Vite's define is not reliable inside pre-bundled dependencies.

export interface BuildInfo {
  /** Version from package.json. */
  version: string
  /** Git commit that was built, or '' without git. */
  commit: string
  /** Build date in ISO format; '' in development. */
  buildTime: string
}

const buildTimeFormatter = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' })

/** Build date for people (in the device's time zone), or "Versión de desarrollo" without one. */
export function formatBuildTime(buildTime: string): string {
  if (!buildTime) return 'Versión de desarrollo'
  const date = new Date(buildTime)
  return Number.isNaN(date.getTime()) ? buildTime : buildTimeFormatter.format(date)
}

/**
 * Path of the published build's BuildInfo (JSON), written by the firebaseAppKit() plugin in every
 * build, so an open app can tell that a newer version has been deployed.
 */
export const VERSION_FILE = '/version.json'

/**
 * Compares two "X.Y.Z" versions by their numbers: negative if `a` is older, 0 if equal, positive
 * if newer. Missing parts count as 0 and anything after a part's digits ("3-beta") is ignored.
 */
export function compareVersions(a: string, b: string): number {
  const numbers = (version: string) => version.split('.').map((part) => Number.parseInt(part, 10) || 0)
  const left = numbers(a)
  const right = numbers(b)
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0)
    if (difference !== 0) return difference
  }
  return 0
}

/**
 * The BuildInfo in a version file, or null if it is not one: a missing file is answered with
 * index.html by the SPA rewrite, and builds made before the file existed have none.
 */
export function parseBuildInfo(data: unknown): BuildInfo | null {
  if (typeof data !== 'object' || data === null) return null
  const { version, commit, buildTime } = data as Record<string, unknown>
  if (typeof version !== 'string' || !version || typeof commit !== 'string' || typeof buildTime !== 'string') return null
  return { version, commit, buildTime }
}

/**
 * Whether the published build should replace the running one: a higher version, or the same
 * version from another commit built later (published again without a new version). A rollback to
 * an older version does not count, and development builds (no buildTime) never ask to update.
 */
export function isNewerBuild(running: BuildInfo, published: BuildInfo): boolean {
  if (!running.buildTime) return false
  const order = compareVersions(published.version, running.version)
  if (order !== 0) return order > 0
  return published.commit !== running.commit && Date.parse(published.buildTime) > Date.parse(running.buildTime)
}

/**
 * The newest of the running version and the published one (null when it could not be read): the
 * version to suggest when a fix is marked as resolved, since an installed app may still be running
 * an older version than the one already deployed.
 */
export function latestVersion(running: string, published: BuildInfo | null): string {
  return published && compareVersions(published.version, running) > 0 ? published.version : running
}
