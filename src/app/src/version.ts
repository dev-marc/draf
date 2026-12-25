/**
 * The values of a build on your own computer. For a release or a pull request,
 * docker/android-build/build.sh replaces this file in its copy of the app.
 */
export const VERSION: string = 'local';
/** Android's versionCode. Android refuses to go back to a lower one. */
export const BUILD: number = 3;
/** Only set in a test build of a pull request. */
export const PULL_REQUEST: number | null = null;
