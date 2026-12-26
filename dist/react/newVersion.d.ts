import type { BuildInfo } from '../utils/build.ts';
export interface NewVersionOptions {
    /** Where the published build's info is. Default VERSION_FILE (/version.json). */
    url?: string;
    /** How often to look while the app is on screen, in milliseconds. Default 30 minutes. */
    intervalMs?: number;
}
/**
 * The published build's info (VERSION_FILE by default), or null when it cannot be read: offline,
 * or a build made before the file existed (the SPA rewrite answers with index.html).
 */
export declare function fetchPublishedBuild(url?: string): Promise<BuildInfo | null>;
/**
 * The published build when it is newer than the running one (`build`, see isNewerBuild), else
 * null. An app installed on a phone stays open for days and only resumes, so it looks when it
 * starts, when it comes back to the screen or online, every `intervalMs` while on screen, and
 * right away when a file of this build loaded later with import() is gone (Vite's
 * vite:preloadError, the usual sign that a newer version replaced it). Development builds never look.
 */
export declare function useNewVersion(build: BuildInfo, { url, intervalMs }?: NewVersionOptions): BuildInfo | null;
