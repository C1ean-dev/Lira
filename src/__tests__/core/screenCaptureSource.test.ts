import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { isAppDocument } from '../../../electron/securityPolicy'

// Run the registered Electron handler with fake source enumeration, without opening Electron.
const source = ts.createSourceFile('main.ts', readFileSync('electron/main.ts', 'utf8'), ts.ScriptTarget.Latest, true)
let handlerSource = ''
function visit(node: ts.Node) {
  if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'setDisplayMediaRequestHandler') {
    handlerSource = node.arguments[0].getText(source)
  }
  ts.forEachChild(node, visit)
}
visit(source)
const javascript = ts.transpileModule(`const handler = ${handlerSource}; handler`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText

async function select(
  sources: Array<{ id: string; name: string }>,
  wantedId: string | null,
  userGesture = true,
  authorizedRecoverySource: { sourceId: string; expiresAt: number } | null = null,
) {
  const appDocumentUrl = 'file:///Lira/dist/index.html'
  const frame = { url: appDocumentUrl }
  const handler = vm.runInNewContext(javascript, {
    appDocumentUrl, isAppDocument, mainWindow: { webContents: { mainFrame: frame } },
    pendingScreenCapture: { sourceId: wantedId, withAudio: false },
    lastSelectedSourceId: null, lastSelectedSourceName: null, lastSelectedSourceTime: Date.now(),
    authorizedRecoverySource,
    desktopCapturer: { getSources: vi.fn(async () => sources) },
    console: { info: vi.fn(), warn: vi.fn() },
  })
  return new Promise<any>(resolve => handler({ audioRequested: false, frame, userGesture }, resolve))
}

describe('Electron desktop capture source selection', () => {
  const desktop = { id: 'screen:0:0', name: 'Desktop' }
  const selected = { id: 'window:selected', name: 'Google Chrome - Video' }
  it('captures the exact selected window even after its title changes', async () => {
    expect((await select([desktop, { ...selected, name: 'Different title' }], selected.id)).video.id).toBe(selected.id)
  })
  it.each([
    { sources: [desktop] },
    { sources: [desktop, { id: 'window:other', name: selected.name }] },
    { sources: [desktop, { id: 'window:other', name: 'Google Chrome - Other video' }] },
    { sources: [] },
  ])('refuses a missing explicit source instead of picking another window or screen (%j)', async ({ sources }) => {
    expect((await select(sources, selected.id)).video).toBeUndefined()
  })
  it('also refuses a missing selected monitor', async () => {
    expect((await select([desktop, selected], 'screen:missing')).video).toBeUndefined()
  })
  it('does not start capture without an explicit selection or user gesture', async () => {
    expect((await select([desktop], null)).video).toBeUndefined()
    expect((await select([desktop], desktop.id, false)).video).toBeUndefined()
  })
  it('allows background recovery without a user gesture only for the exact unexpired authorized source', async () => {
    const valid = { sourceId: selected.id, expiresAt: Date.now() + 10_000 }
    expect((await select([desktop, selected], selected.id, false, valid)).video.id).toBe(selected.id)
    expect((await select([desktop, selected], desktop.id, false, valid)).video).toBeUndefined()
    const expired = { sourceId: selected.id, expiresAt: Date.now() - 1 }
    expect((await select([desktop, selected], selected.id, false, expired)).video).toBeUndefined()
  })
})
