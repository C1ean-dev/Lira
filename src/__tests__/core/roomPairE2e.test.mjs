import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import { joinByInvite, waitForRoomPair } from '../../../scripts/e2e/telas-helpers.mjs'

function participant(id, otherId) {
  return {
    roomId: 'ROOM', connected: true, isHost: id === 'ana',
    local: { id, name: id }, peers: [{ id: otherId }],
    connections: [{ id: otherId, open: true, state: 'open' }],
  }
}

// Executa a função de page.evaluate em uma janela sem quadros de animação.
function page(...states) {
  const snapshot = vi.fn(() => states.length > 1 ? states.shift() : states[0])
  const window = { liraE2E: { snapshot } }
  return {
    evaluate: fn => runInNewContext(`(${fn})()`, { window, navigator: { clipboard: { readText: () => 'lira://join' } } }),
    snapshot,
  }
}

describe('entrada de dois participantes no E2E', () => {
  const ana = participant('ana', 'bruno')
  const bruno = participant('bruno', 'ana')

  it('aguarda reconhecimento simultâneo mesmo se o mapa abrir primeiro, sem repetir o clique', async () => {
    const host = page(ana, { ...ana, peers: [] }, ana)
    const guest = page({ ...bruno, peers: [] }, bruno, bruno)
    const enter = vi.fn()
    const getByRole = (_, { name }) => ({ click: name === 'Entrar na sala' ? enter : vi.fn(), waitFor: vi.fn() })
    await joinByInvite({ ...host, getByRole, keyboard: { press: vi.fn() } },
      { ...guest, getByRole, getByLabel: () => ({ fill: vi.fn() }) })
    expect(enter).toHaveBeenCalledTimes(1)
    expect(host.snapshot).toHaveBeenCalledTimes(3)
    expect(guest.snapshot).toHaveBeenCalledTimes(3)
  })

  it.each([
    ['outra sala', { roomId: 'OUTRA' }],
    ['peer antigo', { peers: [{ id: 'antigo' }] }],
    ['canal fechado', { connections: [{ id: 'ana', open: true, state: 'closed' }] }],
    ['convidado desconectado', { connected: false }],
    ['dois anfitriões', { isHost: true }],
    ['participante extra', { peers: [{ id: 'ana' }, { id: 'extra' }] }],
  ])('não avança com %s', async (_, invalid) => {
    const guest = page({ ...bruno, ...invalid }, bruno)
    await waitForRoomPair(page(ana), guest, 2000)
    expect(guest.snapshot).toHaveBeenCalledTimes(2)
  })

  it('mostra os dois participantes no erro quando só um reconhece o outro', async () => {
    const result = waitForRoomPair(page(ana), page({ ...bruno, peers: [] }), 300)
    await expect(result).rejects.toThrow(/guest.*bruno.*host.*ana/s)
  })
})
