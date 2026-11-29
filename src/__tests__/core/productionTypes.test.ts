import { expect, it } from 'vitest'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { checkTypeScriptProject } from '../../../scripts/checkTypeScriptProject'

it('type-checks the renderer and Electron bridge with the production configuration', () => {
  const root = process.cwd()
  const cacheDir = path.join(root, '.scratch', 'build-cache')
  mkdirSync(cacheDir, { recursive: true })
  const diagnostics = checkTypeScriptProject(
    path.join(root, 'tsconfig.json'),
    path.join(cacheDir, 'production-types.tsbuildinfo'),
  )
  expect(diagnostics).toEqual([])
}, 120000)
