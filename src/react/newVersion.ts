import { useEffect, useState } from 'react'
import { VERSION_FILE, isNewerBuild, parseBuildInfo } from '../utils/build.ts'
import type { BuildInfo } from '../utils/build.ts'

export interface NewVersionOptions {
  /** Where the published build's info is. Default VERSION_FILE (/version.json). */
  url?: string
  /** How often to look while the app is on screen, in milliseconds. Default 30 minutes. */
  intervalMs?: number
}

/**
 * The published build's info (VERSION_FILE by default), or null when it cannot be read: offline,
 * or a build made before the file existed (the SPA rewrite answers with index.html).
 */
export async function fetchPublishedBuild(url: string = VERSION_FILE): Promise<BuildInfo | null> {
  try {
    // no-store: the browser must not answer with a copy of the file it already has.
    const response = await fetch(url, { cache: 'no-store' })
    return response.ok ? parseBuildInfo(await response.json()) : null
  } catch {
    return null
  }
}

// Coming back to the app several times in a row looks only once a minute.
const MIN_GAP_MS = 60_000

/**
 * The published build when it is newer than the running one (`build`, see isNewerBuild), else
 * null. An app installed on a phone stays open for days and only resumes, so it looks when it
 * starts, when it comes back to the screen or online, every `intervalMs` while on screen, and
 * right away when a file of this build loaded later with import() is gone (Vite's
 * vite:preloadError, the usual sign that a newer version replaced it). Development builds never look.
 */
export function useNewVersion(build: BuildInfo, { url = VERSION_FILE, intervalMs = 30 * 60_000 }: NewVersionOptions = {}): BuildInfo | null {
  const [published, setPublished] = useState<BuildInfo | null>(null)
  const { version, commit, buildTime } = build

  useEffect(() => {
    if (!buildTime) return
    const running = { version, commit, buildTime }
    let active = true
    const last = { check: 0 }

    const check = async (now = false) => {
      if (!now && Date.now() - last.check < MIN_GAP_MS) return
      last.check = Date.now()
      const found = await fetchPublishedBuild(url)
      // Offline, or the answer is not JSON: the next event looks again.
      if (!found) last.check = 0
      else if (active && isNewerBuild(running, found)) setPublished(found)
    }
    const onScreen = () => {
      if (document.visibilityState === 'visible') void check()
    }
    const onOnline = () => void check()
    const onPreloadError = () => void check(true)

    void check(true)
    const timer = setInterval(onScreen, intervalMs)
    document.addEventListener('visibilitychange', onScreen)
    window.addEventListener('online', onOnline)
    window.addEventListener('vite:preloadError', onPreloadError)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onScreen)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('vite:preloadError', onPreloadError)
    }
  }, [version, commit, buildTime, url, intervalMs])

  return published
}
