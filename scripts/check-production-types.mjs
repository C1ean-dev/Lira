// Standalone production type-check gate.
//
// This is the same check src/__tests__/core/productionTypes.test.ts runs
// inside Vitest in CI. Locally, test:all runs it as its own suite instead of
// occupying a Vitest worker for the whole project check, so it can run in
// parallel with the unit suite. The incremental cache is shared with the
// Vitest version (.scratch/build-cache), so repeat runs stay cheap.
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkTypeScriptProject } from './checkTypeScriptProject.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cacheDir = path.join(root, '.scratch', 'build-cache')
mkdirSync(cacheDir, { recursive: true })
const diagnostics = checkTypeScriptProject(
  path.join(root, 'tsconfig.json'),
  path.join(cacheDir, 'production-types.tsbuildinfo'),
)
if (diagnostics.length) {
  console.error(diagnostics.join('\n'))
  process.exitCode = 1
}
