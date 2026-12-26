export interface BuildInfo {
    /** Version from package.json. */
    version: string;
    /** Git commit that was built, or '' without git. */
    commit: string;
    /** Build date in ISO format; '' in development. */
    buildTime: string;
}
/** Build date for people (in the device's time zone), or "Versión de desarrollo" without one. */
export declare function formatBuildTime(buildTime: string): string;
/**
 * Path of the published build's BuildInfo (JSON), written by the firebaseAppKit() plugin in every
 * build, so an open app can tell that a newer version has been deployed.
 */
export declare const VERSION_FILE = "/version.json";
/**
 * Compares two "X.Y.Z" versions by their numbers: negative if `a` is older, 0 if equal, positive
 * if newer. Missing parts count as 0 and anything after a part's digits ("3-beta") is ignored.
 */
export declare function compareVersions(a: string, b: string): number;
/**
 * The BuildInfo in a version file, or null if it is not one: a missing file is answered with
 * index.html by the SPA rewrite, and builds made before the file existed have none.
 */
export declare function parseBuildInfo(data: unknown): BuildInfo | null;
/**
 * Whether the published build should replace the running one: a higher version, or the same
 * version from another commit built later (published again without a new version). A rollback to
 * an older version does not count, and development builds (no buildTime) never ask to update.
 */
export declare function isNewerBuild(running: BuildInfo, published: BuildInfo): boolean;
/**
 * The newest of the running version and the published one (null when it could not be read): the
 * version to suggest when a fix is marked as resolved, since an installed app may still be running
 * an older version than the one already deployed.
 */
export declare function latestVersion(running: string, published: BuildInfo | null): string;
