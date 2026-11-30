import { expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import ts from 'typescript'
import path from 'node:path'

// Full type-checking runs once in src/__tests__/core/productionTypes.test.ts
// against tsconfig.json. This guard guarantees every autonomous transport,
// Electron bridge and connection UI module stays inside that strict project
// without paying a second ~19s cold TypeScript compilation.
it('keeps the autonomous transport, Electron bridge and connection UI covered by the strict production typecheck', () => {
  const root = process.cwd()
  const config = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile)
  expect(config.error).toBeUndefined()
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root)
  expect(parsed.errors).toEqual([])
  expect(parsed.options.strict).toBe(true)

  const included = new Set(parsed.fileNames.map(file => path.resolve(file).replaceAll('\\', '/').toLowerCase()))
  const files = [
    'src/p2p/directInvite.ts', 'src/p2p/directSignaling.ts', 'src/p2p/manualConnection.ts',
    'src/p2p/PeerManager.ts', 'src/components/lobby/DirectConnectionPanel.tsx', 'src/components/lobby/DirectConnectTab.tsx',
    'src/components/LobbyModal.tsx', 'src/components/TopNavBar.tsx', 'electron/lanSignaling.ts', 'electron/preload.ts', 'electron/main.ts',
  ]
  for (const file of files) {
    const resolved = path.resolve(root, file)
    expect(existsSync(resolved), `Missing file: ${file}`).toBe(true)
    expect(included.has(resolved.replaceAll('\\', '/').toLowerCase()), `Excluded from tsconfig.json: ${file}`).toBe(true)
  }

  const productionTypeTest = readFileSync(path.join(root, 'src/__tests__/core/productionTypes.test.ts'), 'utf8')
  expect(productionTypeTest).toContain('checkTypeScriptProject')
  expect(productionTypeTest).toContain("'tsconfig.json'")
})
