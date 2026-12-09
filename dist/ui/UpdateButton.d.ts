import type { NewVersionOptions } from '../react/newVersion.ts';
import type { BuildInfo } from '../utils/build.ts';
export interface UpdateButtonProps extends NewVersionOptions {
    /** The running build: the app's { version: __APP_VERSION__, commit: __APP_COMMIT__, buildTime: __BUILD_TIME__ }. */
    build: BuildInfo;
}
/**
 * "Actualizar" (Update) button for the app's header. It renders nothing until a newer version is
 * published (see useNewVersion). Tapping it reloads the page: the service worker asks the network
 * for pages first, so the reload runs the new version and the button is gone. Changes not saved
 * yet in a form are lost, but Firestore keeps pending writes across the reload.
 */
export declare function UpdateButton({ build, ...options }: UpdateButtonProps): import("react").JSX.Element | null;
