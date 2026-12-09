import type { Plugin } from 'vite';
import type { FirebaseWebConfig } from './config.ts';
export interface FirebaseAppKitOptions {
    /**
     * File with the `const firebaseConfig = { ... }` block copied from the Firebase console,
     * relative to the app root. If it does not exist, the config comes only from the VITE_FIREBASE_* variables.
     */
    firebaseConfigFile?: string;
    /**
     * The same for the dev project with test data ("Pruebas"), e.g. 'firebaseConfig.dev'. Missing
     * fields come from the VITE_FIREBASE_DEV_* variables; without file or variables the app has no "Pruebas".
     */
    devFirebaseConfigFile?: string;
    /** Generates /sw.js at build time (the shared offline strategy). The app must not have public/sw.js. */
    serviceWorker?: ServiceWorkerOptions;
}
export interface ServiceWorkerOptions {
    /**
     * Cache Storage name, e.g. 'my-app-v1'. Every other cache of the origin is deleted when the
     * service worker activates, so changing it discards everything stored by older versions.
     */
    cacheName: string;
    /** Files outside /assets/ to keep offline, e.g. ['/manifest.webmanifest', '/icons/icon-192.png']. */
    staticFiles: string[];
}
/**
 * Source of /sw.js: the shared template with the app's cache name and static files, and the
 * /assets/ files of this build (`buildAssets`), so files loaded later with import() are kept offline.
 */
export declare function serviceWorkerSource({ cacheName, staticFiles }: ServiceWorkerOptions, buildAssets?: readonly string[]): string;
/**
 * The string properties of the `firebaseConfig` object literal (`const firebaseConfig = { ... }`,
 * with or without a type annotation), read without running or compiling the file. Other values
 * (numbers, variables, expressions) are ignored.
 */
export declare function parseFirebaseConfigSource(source: string): Record<string, string>;
/** Reads the firebaseConfig object from a file copied from the Firebase console. Returns {} if it does not exist. */
export declare function readFirebaseConfigFile(path: string): Promise<FirebaseWebConfig>;
/**
 * Defines the app's global constants at build time (their types are in firebase-app-kit/globals):
 * - __APP_VERSION__: version from package.json.
 * - __APP_COMMIT__: git commit, or '' if none.
 * - __BUILD_TIME__: build date in ISO format; '' in development.
 * - __FIREBASE_CONFIG__: config read from `firebaseConfigFile`, or {}.
 * - __FIREBASE_DEV_CONFIG__: config of the dev project read from `devFirebaseConfigFile`, or {}.
 * Every build also gets /version.json with the same version, commit and date (VERSION_FILE), so
 * an open app can tell that a newer one is published (UpdateButton). With `serviceWorker`, it
 * also emits /sw.js (see serviceWorkerSource).
 */
export declare function firebaseAppKit(options?: FirebaseAppKitOptions): Plugin;
