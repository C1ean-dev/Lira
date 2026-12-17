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

// Convidado entra colando o link do convite no Código da sala (clipboard
// falso do harness), como no system.e2e.test.mjs.
export async function joinByInvite(hostPage, guestPage) {
  await hostPage.getByRole('button', { name: 'Sala e convites', exact: true }).click()
  await hostPage.getByRole('button', { name: 'Link de convite completo' }).click()
  await hostPage.getByRole('button', { name: 'Link de convite completo copiado' }).waitFor()
  const link = await hostPage.evaluate(() => navigator.clipboard.readText())
  await hostPage.keyboard.press('Escape')
  await guestPage.getByRole('tab', { name: 'Adicionar sala', exact: true }).click()
  await guestPage.getByLabel('Código da sala', { exact: true }).fill(link)
  await guestPage.getByRole('button', { name: 'Entrar na sala', exact: true }).click()
  await guestPage.getByRole('button', { name: 'Mapa 2D', exact: true }).waitFor({ timeout: 90000 })
  await Promise.all([hostPage, guestPage].map(page =>
    page.waitForFunction(() => window.liraE2E.snapshot().peers.length === 1, null, { timeout: 90000 })))
}
