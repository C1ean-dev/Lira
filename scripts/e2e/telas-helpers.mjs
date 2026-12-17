import assert from 'node:assert/strict'
import { expect } from 'playwright/test'

// Helpers compartilhados das suítes system-telas-*.e2e.test.mjs (cobertura de
// telas a partir da exploração manual em docs/exploracao-e2e.md, branch
// docs/exploracao-e2e-completa). Seletores por role/aria-label/texto, esperas
// por estado — sem sleep fixo.

// Clica pelo nome acessível: tenta role=button, title, label e texto, nessa
// ordem (vários botões do Lira só têm title).
export async function clickName(page, name, { exact = true, timeout = 8000 } = {}) {
  const tries = [
    () => page.getByRole('button', { name, exact }),
    () => page.getByTitle(name, { exact }),
    () => page.getByLabel(name, { exact }),
    () => page.getByText(name, { exact }),
  ]
  let last
  for (const make of tries) {
    const locator = make().first()
    // count() é imediato: sem isso, cada estratégia que não casa espera o
    // timeout inteiro e um clique errado custa 4x o timeout.
    if (await locator.count().catch(() => 0) === 0) continue
    try { await locator.click({ timeout }); return } catch (error) { last = error }
  }
  throw last ?? new Error(`clickName: nenhum elemento visível chamado "${name}"`)
}

// O alerta de DM local indisponível (Linux sem armazenamento seguro) cobre
// cliques no lobby/chat; dispensa se estiver visível.
export async function dismissDmAlert(page) {
  const alert = page.getByRole('alert').filter({ hasText: 'Sincronização local de DMs indisponível' })
  if (await alert.isVisible().catch(() => false)) {
    await alert.getByRole('button', { name: 'Dispensar alerta', exact: true }).click().catch(() => {})
  }
}

export function chatPersonButton(page, name) {
  return page.getByRole('region', { name: /^(Amigos|No espaço|Conversas)$/ })
    .getByRole('button', { name }).first()
}

export async function leaveSpace(page) {
  await page.getByRole('button', { name: 'Sair / Desconectar deste espaço', exact: true }).click()
  await page.getByRole('button', { name: 'Sim, Desconectar', exact: true }).click()
  await page.getByRole('tab', { name: /Amigos.*Lira/, selected: true }).waitFor()
}

export async function createSpace(page, name) {
  await page.getByLabel('Nome do espaço', { exact: true }).fill(name)
  await page.getByRole('button', { name: 'Criar espaço', exact: true }).click()
  await page.getByRole('button', { name: 'Mapa 2D', exact: true }).waitFor({ timeout: 60000 })
}

function readRoom(page) {
  return page.evaluate(() => {
    const { roomId, connected, isHost, local, peers, connections } = window.liraE2E.snapshot()
    return { roomId, connected, isHost, id: local.id, name: local.name,
      peers: peers.map(peer => peer.id), connections: connections.map(({ id, open, state }) => ({ id, open, state })) }
  })
}

function seesPeer(self, other) {
  return self.connected && self.peers.length === 1 && self.peers[0] === other.id &&
    self.connections.some(conn => conn.id === other.id && conn.open && conn.state === 'open')
}

// Janelas ocultas podem ficar sem requestAnimationFrame. O Node lê os dois
// lados na mesma rodada, sem aceitar estados observados em momentos distintos.
export async function waitForRoomPair(hostPage, guestPage, timeout = 30000) {
  await expect.poll(async () => {
    const [host, guest] = await Promise.all([readRoom(hostPage), readRoom(guestPage)])
    const ready = host.roomId && host.roomId === guest.roomId && host.isHost && !guest.isHost &&
      host.id !== guest.id && seesPeer(host, guest) && seesPeer(guest, host)
    // Em caso de timeout, o diff do Playwright mostra os dois lados no log do CI.
    return ready ? null : { host, guest }
  }, { timeout, intervals: [100], message: 'Os dois participantes devem se reconhecer na mesma sala' }).toBeNull()
}

export async function joinByInvite(hostPage, guestPage, { menuOpen = false, mapTimeout = 60000 } = {}) {
  if (!menuOpen) await hostPage.getByRole('button', { name: 'Sala e convites', exact: true }).click()
  await hostPage.getByRole('button', { name: 'Link de convite completo', exact: true }).click()
  await hostPage.getByRole('button', { name: 'Link de convite completo copiado', exact: true }).waitFor()
  const link = await hostPage.evaluate(() => navigator.clipboard.readText())
  assert.match(link, /join/)
  await hostPage.keyboard.press('Escape')
  await guestPage.getByRole('tab', { name: 'Adicionar sala', exact: true }).click()
  await guestPage.getByLabel('Código da sala', { exact: true }).fill(link)
  // Uma única tentativa de entrada. Só a leitura do estado pode se repetir.
  await guestPage.getByRole('button', { name: 'Entrar na sala', exact: true }).click()
  await guestPage.getByRole('button', { name: 'Mapa 2D', exact: true }).waitFor({ timeout: mapTimeout })
  await waitForRoomPair(hostPage, guestPage)
}
