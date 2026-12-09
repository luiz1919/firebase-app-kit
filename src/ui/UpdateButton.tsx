import { useState } from 'react'
import { useNewVersion } from '../react/newVersion.ts'
import type { NewVersionOptions } from '../react/newVersion.ts'
import type { BuildInfo } from '../utils/build.ts'
import { RefreshIcon } from './icons.tsx'

export interface UpdateButtonProps extends NewVersionOptions {
  /** The running build: the app's { version: __APP_VERSION__, commit: __APP_COMMIT__, buildTime: __BUILD_TIME__ }. */
  build: BuildInfo
}

/**
 * "Actualizar" (Update) button for the app's header. It renders nothing until a newer version is
 * published (see useNewVersion). Tapping it reloads the page: the service worker asks the network
 * for pages first, so the reload runs the new version and the button is gone. Changes not saved
 * yet in a form are lost, but Firestore keeps pending writes across the reload.
 */
export function UpdateButton({ build, ...options }: UpdateButtonProps) {
  const published = useNewVersion(build, options)
  const [reloading, setReloading] = useState(false)
  if (!published) return null

  const label = `Hay una versión nueva (${published.version}): pulsa para actualizar la aplicación`
  return (
    <button
      className="kit-update-button"
      type="button"
      title={label}
      aria-label={label}
      disabled={reloading}
      onClick={() => {
        setReloading(true)
        window.location.reload()
      }}
    >
      <RefreshIcon />
      <span>{reloading ? 'Actualizando…' : 'Actualizar'}</span>
    </button>
  )
}
