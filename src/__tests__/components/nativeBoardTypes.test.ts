import ts from 'typescript'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'

// Full type-checking runs once in src/__tests__/core/productionTypes.test.ts
// against tsconfig.json. This guard guarantees every embedded whiteboard SDK
// and P2P adapter module stays inside that strict project without paying a
// second ~19s cold TypeScript compilation.
it('keeps the embedded SDK and P2P adapters covered by the strict production typecheck', () => {
  const root = process.cwd()
  const config = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile)
  expect(config.error).toBeUndefined()
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root)
  expect(parsed.errors).toEqual([])
  expect(parsed.options.strict).toBe(true)

  const included = new Set(parsed.fileNames.map(file => path.resolve(file).replaceAll('\\', '/').toLowerCase()))
  const files = ['src/collaboration/whiteboard.ts', 'src/collaboration/boardScene.ts', 'src/collaboration/boardEditor.ts', 'src/collaboration/boardFile.ts',
    'src/components/collaboration/WhiteboardPanel.tsx', 'src/components/collaboration/ExcalidrawBoard.tsx', 'src/collaboration/boardPersistence.ts', 'src/collaboration/boardRestore.ts',
    'src/store/useWhiteboardStore.ts', 'src/services/whiteboardNetwork.ts', 'src/store/useBoardPointerStore.ts',
    'src/services/boardPointerNetwork.ts', 'src/components/collaboration/BoardPointerOverlay.tsx']
  for (const file of files) {
    const resolved = path.resolve(root, file)
    expect(existsSync(resolved), `Missing file: ${file}`).toBe(true)
    expect(included.has(resolved.replaceAll('\\', '/').toLowerCase()), `Excluded from tsconfig.json: ${file}`).toBe(true)
  }

  const productionTypeTest = readFileSync(path.join(root, 'src/__tests__/core/productionTypes.test.ts'), 'utf8')
  expect(productionTypeTest).toContain('checkTypeScriptProject')
  expect(productionTypeTest).toContain("'tsconfig.json'")
})
