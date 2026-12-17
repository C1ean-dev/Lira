import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { localSystem } from './e2e/local-system.mjs'

// Fluxos de um único usuário que o system.e2e.test.mjs (dois usuários com
// mídia P2P) não exercita: perfil/avatar, configurações do sistema e o jogo
// de Digimon (parceiro inicial, loja, mochila e persistência). Nenhum passo
// depende de conexão P2P com outro usuário, então a suíte também roda em
// ambientes sem UDP/WebRTC.
test('um usuário usa perfil, configurações e Digimons pela interface', {
  skip: process.env.LIRA_RUN_SYSTEM_E2E !== '1', timeout: 600000,
}, async t => {
  const system = await localSystem({ suite: 'single' })
  const ana = system.users[0].page
  const settingsPath = path.join(system.users[0].native.userData, 'app-system-settings.json')
  const steps = []
  let failed = true
  async function step(name, run) {
    const started = performance.now()
    let failure
    await t.test(name, async () => {
      try { await run() } catch (error) { failure = error; throw error }
    })
    steps.push({ name, passed: !failure, durationMs: Math.round(performance.now() - started), error: failure?.message })
    if (failure) throw failure
  }
  try {
    await step('perfil salva a bio e o editor de avatar abre e fecha', async () => {
      await ana.getByRole('button', { name: /^Editar perfil/ }).click()
      await ana.getByText('Clique para adicionar uma bio...', { exact: true }).click()
      await ana.getByPlaceholder('Escreva algo sobre você...').fill('Bio de teste E2E.')
      await ana.getByRole('button', { name: 'Salvar bio', exact: true }).click()
      await ana.getByText('Bio de teste E2E.', { exact: true }).waitFor()
      await ana.getByLabel('Fechar perfil', { exact: true }).click()
      await ana.getByRole('button', { name: /^Editar perfil/ }).click()
      await ana.getByText('Bio de teste E2E.', { exact: true }).waitFor()
      await ana.getByLabel('Fechar perfil', { exact: true }).click()
      await ana.getByRole('button', { name: 'Avatar', exact: true }).click()
      await ana.getByRole('dialog', { name: 'Editar Avatar' }).waitFor()
      await ana.getByRole('button', { name: 'Feito', exact: true }).click()
      await ana.getByRole('dialog', { name: 'Editar Avatar' }).waitFor({ state: 'hidden' })
    })
    await step('configurações do sistema alternam fechar para a bandeja e persistem no Electron', async () => {
      const before = await ana.evaluate(() => window.electronAPI.getAppSettings())
      await ana.getByRole('button', { name: 'Configurações', exact: true }).click()
      await ana.getByRole('dialog', { name: 'Configurações do Espaço' }).waitFor()
      await ana.getByRole('tab', { name: 'Sistema & Inicialização', exact: true }).click()
      await ana.getByRole('switch', { name: 'Manter rodando nos ícones ocultos ao fechar (X)', exact: true }).click()
      await ana.waitForFunction(async expected => (await window.electronAPI.getAppSettings()).closeToTray === expected, !before.closeToTray)
      const persisted = JSON.parse(await readFile(settingsPath, 'utf8'))
      assert.equal(persisted.closeToTray, !before.closeToTray)
      await ana.getByLabel('Fechar configurações', { exact: true }).click()
      await ana.getByRole('dialog', { name: 'Configurações do Espaço' }).waitFor({ state: 'hidden' })
    })
    await step('Digimons: escolher parceiro inicial, comprar na loja e guardar na mochila', async () => {
      await ana.getByRole('button', { name: 'Meus Digimons', exact: true }).click()
      const dialog = ana.getByRole('dialog', { name: 'Meus Digimons' })
      await dialog.waitFor()
      await dialog.getByText('Escolha seu Parceiro Inicial').waitFor()
      await dialog.getByRole('button', { name: 'Escolher Agumon', exact: true }).click()
      await dialog.getByRole('heading', { name: 'Agumon', exact: true }).waitFor()
      await dialog.getByText('100 Bits', { exact: true }).first().waitFor()
      await dialog.getByRole('tab', { name: /Loja/ }).click()
      const shop = dialog.getByRole('region', { name: 'Loja Digital' })
      await shop.getByRole('tab', { name: 'Comidas', exact: true }).click()
      await shop.getByRole('button', { name: 'Comprar Fruta Solar', exact: true }).click()
      await dialog.getByText('70 Bits', { exact: true }).first().waitFor()
      const bag = dialog.getByText('Mochila', { exact: true }).locator('..').locator('..')
      await bag.getByText('Fruta Solar x1', { exact: true }).scrollIntoViewIfNeeded()
      await bag.getByText('Fruta Solar x1', { exact: true }).waitFor()
      await dialog.getByLabel('Comando do DigiBot', { exact: true }).fill('/help')
      await dialog.getByLabel('Comando do DigiBot', { exact: true }).press('Enter')
      await dialog.getByText(/DigiBot no Lira — Comandos/).waitFor()
      await dialog.getByLabel('Fechar', { exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
    })
    await step('criar espaço sozinho, mandar mensagem no chat e sair', async () => {
      await ana.getByLabel('Nome do espaço', { exact: true }).fill('Espaço Solo E2E')
      await ana.getByRole('button', { name: 'Criar espaço', exact: true }).click()
      await ana.getByRole('button', { name: 'Mapa 2D', exact: true }).waitFor({ timeout: 60000 })
      await ana.getByRole('button', { name: 'Abrir Chat e Canais', exact: true }).click()
      await ana.getByPlaceholder('Mensagem em #general...').fill('Mensagem solo E2E.')
      await ana.getByPlaceholder('Mensagem em #general...').press('Enter')
      await ana.getByText('Mensagem solo E2E.', { exact: true }).waitFor()
      await ana.getByTitle('Fechar chat', { exact: true }).click()
      await ana.getByRole('button', { name: 'Sair / Desconectar deste espaço', exact: true }).click()
      await ana.getByRole('button', { name: 'Sim, Desconectar', exact: true }).click()
      await ana.getByRole('tab', { name: /Amigos.*Lira/ }).waitFor()
    })
    await step('espaço salvo, Digimon, mochila e configuração sobrevivem ao recarregar', async () => {
      const settingsBefore = await ana.evaluate(() => window.electronAPI.getAppSettings())
      await ana.reload({ waitUntil: 'domcontentloaded' })
      await ana.getByRole('tab', { name: /Amigos.*Lira/ }).waitFor()
      assert.equal((await ana.evaluate(() => window.electronAPI.getAppSettings())).closeToTray, settingsBefore.closeToTray)
      assert.equal(JSON.parse(await readFile(settingsPath, 'utf8')).closeToTray, settingsBefore.closeToTray)
      await ana.getByRole('tab', { name: /^Salas Salvas/ }).click()
      await ana.getByText('Espaço Solo E2E', { exact: true }).waitFor()
      await ana.getByRole('tab', { name: 'Adicionar sala', exact: true }).click()
      await ana.getByRole('button', { name: 'Meus Digimons', exact: true }).click()
      const dialog = ana.getByRole('dialog', { name: 'Meus Digimons' })
      await dialog.getByRole('heading', { name: 'Agumon', exact: true }).waitFor()
      await dialog.getByText('70 Bits', { exact: true }).first().waitFor()
      await dialog.getByRole('tab', { name: /Loja/ }).click()
      const bag = dialog.getByText('Mochila', { exact: true }).locator('..').locator('..')
      await bag.getByText('Fruta Solar x1', { exact: true }).scrollIntoViewIfNeeded()
      await bag.getByText('Fruta Solar x1', { exact: true }).waitFor()
      await dialog.getByLabel('Fechar', { exact: true }).click()
    })
    assert.deepEqual(system.users.flatMap(user => user.errors), [])
    assert.deepEqual(system.users.flatMap(user => user.logs.filter(line => /handler failed for|Invalid network message/.test(line))), [])
    failed = false
  } finally {
    await writeFile(`${system.output}/report.json`, JSON.stringify({ passed: !failed, runtime: system.engine,
      instances: system.users.map(user => user.native), steps }, null, 2))
    t.diagnostic(`Relatório e traces: ${system.output}`)
    await system.close(failed)
  }
})
