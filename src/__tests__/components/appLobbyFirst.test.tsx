import { describe, it, expect } from 'vitest'
import React from 'react'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { renderToStaticMarkup } from 'react-dom/server'
import { App } from '../../App'

const read = (relative: string) => fs.readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf-8')
const appSource = read('../../App.tsx')

describe('the first screen', () => {
  const html = renderToStaticMarkup(React.createElement(App))

  it('is the menu', () => {
    expect(html).toContain('Adicionar sala')
    expect(html).toContain('Mensagens diretas')
    expect(html).toContain('Adicionar amigo')
    expect(html).toContain('Salas Salvas')
  })
  it('provides access to saved meeting summaries without entering another space', () => {
    expect(html).toContain('Abrir transcrições e resumo')
  })

  it('has nothing of the space behind it: no world canvas, no space area', () => {
    expect(html).not.toContain('<canvas')
    expect(html).not.toContain('<main')
  })
})

describe('what App does not load up front', () => {
  const onDemand = ['SpaceShell', 'AvatarCustomizerModal', 'AudioSettingsModal']

  it.each(onDemand)('does not import %s statically', (name) => {
    expect(appSource).not.toMatch(new RegExp(`from '\\./components/${name}'`))
  })

  it.each(onDemand)('loads %s with a dynamic import', (name) => {
    expect(appSource).toContain(`import('./components/${name}')`)
  })

  it('does not import the pieces of the space statically either', () => {
    const pieces = [
      ['components', 'TopNavBar'],
      ['components', 'MapViewport'],
      ['components', 'ChatDrawer'],
      ['components', 'MiniCallOverlay'],
      ['components', 'FullScreenGrid'],
      ['components', 'OnlineUsersMenu'],
      ['components', 'DoorKnockNotification'],
      ['components', 'DoorKnockPrompt'],
      ['editor', 'AssetPalette'],
      ['editor', 'CustomElementModal'],
    ]
    for (const [folder, name] of pieces) {
      expect(appSource, name).not.toMatch(new RegExp(`from '\\./${folder}/${name}'`))
    }
  })

  it('can display home over a mounted space', () => {
    expect(appSource).toMatch(/\{!inLobby && \(\s*<Suspense fallback=\{null\}>\s*<SpaceShell\b/)
    expect(appSource).toMatch(/\{\(inLobby \|\| browsingHome \|\| roomChat\) && \(\s*<LobbyModal\b/)
  })

  it('mounts each modal only after its first opening', () => {
    expect(appSource).toMatch(/useMountOnFirstOpen\(isSettingsModalOpen\)/)
    expect(appSource).toMatch(/useMountOnFirstOpen\(isAvatarModalOpen\)/)
    expect(appSource).toMatch(/\{mountAudioSettings && <AudioSettingsModal \/>\}/)
    expect(appSource).toMatch(/\{mountAvatarModal && \(\s*<AvatarCustomizerModal\b/)
  })

  it('warms the lazy parts up once the menu is there', () => {
    expect(appSource).toMatch(/requestIdleCallback/)
    for (const load of ['loadSpaceShell', 'loadAvatarCustomizerModal', 'loadAudioSettingsModal']) {
      expect(appSource, load).toMatch(new RegExp(`\\[[^\\]]*\\b${load}\\b[^\\]]*\\]`))
    }
  })
})

describe('SpaceShell', () => {
  const shell = read('../../components/SpaceShell.tsx')

  it.each([
    'TopNavBar',
    'MapViewport',
    'AssetPalette',
    'ChatDrawer',
    'MiniCallOverlay',
    'FullScreenGrid',
    'OnlineUsersMenu',
    'DoorKnockNotification',
    'DoorKnockPrompt',
    'CustomElementModal',
  ])('still renders %s', (name) => {
    expect(shell).toMatch(new RegExp(`<${name}\\b`))
  })

  it('is exported by name, as App loads it', () => {
    expect(shell).toMatch(/export const SpaceShell\b/)
  })
})
