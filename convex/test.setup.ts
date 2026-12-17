/// <reference types="vite/client" />
// All Convex modules, for convex-test. Excludes *.test.ts and this file.
export const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts", "!./test.setup.ts"]);
