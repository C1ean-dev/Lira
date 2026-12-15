// Suíte E2E de telas com DOIS usuários (Ana host + Bruno convidado).
// Cobertura: mapa/atalhos, editor+zona, chat extra, amizade (C3), moderação
// (cargos, permissão, expulsar-cancelar, escudo C8 só-host, transferir host R2),
// knock (C2), voz por atalho, live + regressão C1 (M no fullscreen),
// segurança E2EE, animações, DJ (só tela de login) e sair/reentrar.
// Seletores reaproveitados da exploração manual (block2/block3/block6) e do
// system.e2e.test.mjs; sleeps viraram esperas por estado (snapshot/UI).
// Usuários e salas são só de teste local; rede externa segue bloqueada pelo
// harness (localSystem), mic/câmera/tela são falsos.
import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { localSystem } from './e2e/local-system.mjs'
import { chatPersonButton, clickName, dismissDmAlert, leaveSpace, createSpace, joinByInvite } from './e2e/telas-helpers.mjs'

test('dois usuários percorrem knock, moderação, amigos, mapa, atalhos, live e zona', {
  skip: process.env.LIRA_RUN_SYSTEM_E2E !== '1', timeout: 900000,
}, async t => {
  const system = await localSystem({ suite: 'telas-duo' })
  const [ana, bruno] = system.users.map(user => user.page)
  const steps = []
  const call = page => page.getByRole('region', { name: 'Chamada da sala', exact: true })
  const snap = page => page.evaluate(() => window.liraE2E.snapshot())
  let failed = true
  async function step(name, run) {
    const started = performance.now()
    let failure
    await t.test(name, async () => {
      try { await run() } catch (error) { failure = error; throw error }
    })
    steps.push({ name, passed: !failure, durationMs: Math.round(performance.now() - started), error: failure?.message })
    // LIRA_E2E_CONTINUE=1 (depuração local): segue p/ mapear as demais
    // falhas numa rodada só; padrão aborta no primeiro passo quebrado.
    if (failure) {
      // Fecha diálogos que o passo quebrado deixou abertos, p/ o próximo
      // passo (modo CONTINUE) não falhar em cascata por overlay.
      await ana.keyboard.press('Escape').catch(() => {})
      await bruno.keyboard.press('Escape').catch(() => {})
    }
    if (failure && process.env.LIRA_E2E_CONTINUE !== '1') throw failure
  }
  // Espera por estado do snapshot (sem sleep fixo): `check` roda na página.
  const waitSnap = (page, check, arg, timeout = 60000) =>
    page.waitForFunction(check, arg, { timeout })
  const waitPeers = (page, count) =>
    waitSnap(page, n => window.liraE2E.snapshot().peers.length === n, count)
  // Atalhos globais (C/E/M/V) são ignorados com foco em botão/input
  // (App.tsx handleGlobalShortcuts): focar o canvas antes de teclar.
  async function focusMap(page) {
    const box = await page.locator('main canvas').first().boundingBox()
    assert.ok(box, 'canvas do mapa visível para focar')
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.2)
  }
  try {
    await step('Ana cria o espaço e Bruno entra por convite (peers=1 nos dois)', async () => {
      await createSpace(ana, 'Telas Duo E2E')
      await joinByInvite(ana, bruno)
      await Promise.all([waitPeers(ana, 1), waitPeers(bruno, 1)])
      assert.equal((await snap(ana)).roomId, (await snap(bruno)).roomId)
    })

    await step('mapa: clique no canvas e WASD movem o personagem', async () => {
      const before = (await snap(ana)).local
      const box = await ana.locator('main canvas').first().boundingBox()
      assert.ok(box)
      await ana.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.55)
      await waitSnap(ana, pos => {
        const { x, y } = window.liraE2E.snapshot().local
        return x !== pos.x || y !== pos.y
      }, { x: before.x, y: before.y }, 30000)
      // WASD: segura a tecla até a posição mudar (pathfinding/teclado são
      // assíncronos; nada de sleep fixo chutando a distância).
      for (const key of ['d', 's']) {
        const start = (await snap(ana)).local
        await ana.keyboard.down(key)
        try {
          await waitSnap(ana, pos => {
            const { x, y } = window.liraE2E.snapshot().local
            return x !== pos.x || y !== pos.y
          }, { x: start.x, y: start.y }, 15000)
        } finally {
          await ana.keyboard.up(key)
        }
      }
    })

    await step('mapa: zoom +/-, enquadrar e iluminação cicla', async () => {
      // Zoom/enquadrar não expõem estado no snapshot; o assert honesto é o
      // widget seguir operável (botões visíveis) após cada clique.
      for (const title of ['Aumentar Zoom (+)', 'Aumentar Zoom (+)', 'Diminuir Zoom (-)', 'Enquadrar Mapa na Tela']) {
        await ana.getByTitle(title, { exact: true }).first().click()
        await ana.getByTitle(title, { exact: true }).first().waitFor()
      }
      const lighting = ana.getByTitle(/Iluminação 2D:/).first()
      const titles = new Set()
      for (let i = 0; i < 3; i++) {
        const current = await lighting.getAttribute('title')
        titles.add(current)
        await lighting.click()
        await ana.waitForFunction(previous => {
          const button = [...document.querySelectorAll('button')]
            .find(el => (el.title || '').startsWith('Iluminação 2D:'))
          return button && button.title !== previous
        }, current, { timeout: 15000 })
      }
      assert.ok(titles.size >= 2, `iluminação ciclou modos: ${[...titles].join(' → ')}`)
    })

    await step('mapa: alterna Simplificado e volta ao Imersivo', async () => {
      await ana.getByTitle('Alternar entre Modo Imersivo e Simplificado', { exact: true }).click()
      await ana.getByRole('button', { name: /Simplificado/ }).first().click()
      // No simplificado o canvas imersivo some e o widget oferece o retorno.
      await ana.getByTitle('Alternar entre Modo Imersivo e Simplificado', { exact: true }).click()
      await ana.getByRole('button', { name: /Imersivo/ }).first().click()
      await ana.locator('main canvas').first().waitFor()
    })

    await step('atalhos: C abre/fecha o chat e E abre/fecha o editor', async () => {
      await focusMap(ana)
      await ana.keyboard.press('c')
      await ana.getByPlaceholder(/Mensagem em #/).waitFor()
      await focusMap(ana) // tira o foco do input do chat
      await ana.keyboard.press('c')
      await ana.getByPlaceholder(/Mensagem em #/).waitFor({ state: 'hidden' })
      await ana.keyboard.press('e')
      await ana.getByRole('tab', { name: 'Zonas', exact: true }).waitFor()
      // Esc NÃO fecha o editor no código atual (MapViewport só desseleciona
      // móvel/arraste); o fechamento por atalho é o toggle E. Se o Clean
      // quiser Esc fechando, trocar o E abaixo por Escape.
      await ana.keyboard.press('Escape')
      await focusMap(ana)
      await ana.keyboard.press('e')
      await ana.getByRole('tab', { name: 'Zonas', exact: true }).waitFor({ state: 'hidden' })
    })

    await step('editor: Ana cria a zona Sala Telas sem paredes e os dois entram pelo simplificado', async () => {
      if (!await ana.getByRole('tab', { name: 'Zonas', exact: true }).isVisible().catch(() => false)) {
        await clickName(ana, 'Editar Espaço')
      }
      await ana.getByRole('tab', { name: 'Zonas', exact: true }).click()
      await ana.getByPlaceholder(/Ex: Sala de Reunião/).fill('Sala Telas')
      await ana.getByRole('checkbox', { name: /Construir Paredes/ }).uncheck()
      const box = await ana.locator('main canvas').first().boundingBox()
      assert.ok(box)
      await ana.mouse.move(box.x + box.width * 0.28, box.y + box.height * 0.28)
      await ana.mouse.down()
      await ana.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.58, { steps: 12 })
      await ana.mouse.up()
      for (const page of [ana, bruno]) {
        await waitSnap(page, () => window.liraE2E.snapshot().zones.some(zone => zone.name === 'Sala Telas'))
      }
      await ana.getByTitle('Fechar editor', { exact: true }).first().click()
      for (const page of [ana, bruno]) {
        await page.getByTitle('Alternar entre Modo Imersivo e Simplificado', { exact: true }).click()
        await page.getByRole('button', { name: /Simplificado/ }).first().click()
        await page.getByTitle('Sala Telas - Clique para entrar', { exact: true }).click()
      }
      await Promise.all([ana, bruno].map(page => waitSnap(page, () => {
        const snapshot = window.liraE2E.snapshot()
        return snapshot.local.currentZoneId &&
          snapshot.peers.every(peer => peer.currentZoneId === snapshot.local.currentZoneId)
      })))
    })

    await step('chat extra: menção @Bruno sugere o participante', async () => {
      await clickName(ana, 'Abrir Chat e Canais')
      const input = ana.getByPlaceholder(/Mensagem em #/)
      await input.fill('@Brun')
      // A sugestão de menção é um listbox próprio (não a lista de pessoas).
      const suggestions = ana.getByRole('listbox', { name: 'Pessoas e bots para mencionar' })
      await suggestions.getByRole('option', { name: /Bruno E2E/ }).first().click({ timeout: 15000 })
      await ana.waitForFunction(() => [...document.querySelectorAll('input, textarea')]
        .some(el => el.value.includes('@Bruno')))
      await input.fill('')
    })

    await step('chat extra: canal novo, silenciar e excluir com confirmação (cancelar mantém)', async () => {
      await ana.getByTitle('Novo canal', { exact: true }).click()
      await ana.getByRole('textbox', { name: 'Nome do novo canal' }).fill('telas-duo')
      await ana.keyboard.press('Enter')
      const channel = ana.getByRole('region', { name: 'Canais', exact: true })
        .getByRole('button', { name: 'telas-duo', exact: true })
      await channel.waitFor()
      await channel.click({ button: 'right' })
      await ana.getByRole('menuitem', { name: /Silenciar canal/ }).click()
      await channel.click({ button: 'right' })
      // Silenciado: o menu agora oferece reativar as notificações.
      await ana.getByRole('menuitem', { name: /Ativar notificações/ }).waitFor()
      await ana.getByRole('menuitem', { name: /Excluir canal/ }).click()
      await ana.getByText(/Excluir #telas-duo\?/).waitFor()
      await clickName(ana, 'Cancelar')
      await channel.waitFor() // cancelar mantém o canal
      await channel.click({ button: 'right' })
      await ana.getByRole('menuitem', { name: /Excluir canal/ }).click()
      await ana.getByText(/Excluir #telas-duo\?/).waitFor()
      await ana.getByRole('button', { name: /Excluir/, exact: false }).last().click()
      await channel.waitFor({ state: 'hidden' })
    })

    await step('chat extra: menu direito em pessoa copia o nome', async () => {
      const person = ana.getByRole('region', { name: /No espaço/ })
        .getByRole('button', { name: /Bruno E2E/ }).first()
      await person.click({ button: 'right' })
      await ana.getByRole('menuitem', { name: 'Copiar nome', exact: true }).click()
      await ana.waitForFunction(async () => (await navigator.clipboard.readText()).includes('Bruno'))
      await ana.getByTitle('Fechar chat', { exact: true }).click()
    })

    async function addFriendAndAccept() {
      await clickName(ana, 'Participantes Online')
      await ana.getByTitle('Ações e Permissões do Usuário', { exact: true }).first().click()
      await clickName(ana, 'Adicionar aos Amigos')
      await clickName(ana, 'Participantes Online')
      await ana.getByRole('heading', { name: /Pessoas no Espaço/ }).waitFor({ state: 'hidden' })
      const brunoChat = bruno.getByRole('region', { name: /No espaço/ })
      if (!await brunoChat.isVisible().catch(() => false)) {
        await clickName(bruno, 'Abrir Chat e Canais')
      }
      await chatPersonButton(bruno, /Ana E2E/).click()
      const accept = bruno.getByTitle('Aceitar amizade', { exact: true })
      if (!await accept.waitFor({ timeout: 10000 }).then(() => true).catch(() => false)) {
        // Re-add após remoção unilateral: Bruno pode já ter a Ana como amiga
        // e não há banner para aceitar; a confirmação é a lista da Ana.
        const confirmed = bruno.getByText('Amizade Confirmada', { exact: true })
        if (await confirmed.isVisible().catch(() => false)) return
        await ana.waitForFunction(() => /Amigos \(1\)/.test(document.body.innerText), null, { timeout: 30000 })
        return
      }
      await accept.click()
      await bruno.getByText('Amizade Confirmada', { exact: true }).waitFor()
    }

    await step('amizade: Ana adiciona, Bruno aceita e a DM chega', async () => {
      await addFriendAndAccept()
      await bruno.getByPlaceholder(/Mensagem para/).fill('DM das telas duo.')
      await bruno.getByPlaceholder(/Mensagem para/).press('Enter')
      // O chat da Ana já abre na DM ao enviar a solicitação; clicar de novo
      // fecharia a gaveta.
      const anaFriends = ana.getByRole('region', { name: 'Amigos', exact: true })
      if (!await anaFriends.isVisible().catch(() => false)) {
        await clickName(ana, 'Abrir Chat e Canais')
      }
      await anaFriends
        .getByRole('button', { name: /Bruno E2E/ }).first().click()
      await ana.getByText('DM das telas duo.', { exact: true }).waitFor()
      for (const page of [ana, bruno]) {
        await dismissDmAlert(page)
        await page.getByTitle('Fechar chat', { exact: true }).click()
      }
    })

    await step('C3: remover amigo pede confirmação; cancelar mantém e confirmar remove', async () => {
      await clickName(ana, 'Participantes Online')
      await ana.getByTitle('Remover dos amigos', { exact: true }).first().click()
      await ana.getByText(/Remover Bruno E2E dos amigos\?/).waitFor()
      await clickName(ana, 'Cancelar')
      await ana.getByText(/Remover Bruno E2E dos amigos\?/).waitFor({ state: 'hidden' })
      assert.match(await ana.locator('body').innerText(), /Amigos \(1\)/,
        'cancelar a confirmação mantém a amizade')
      await ana.getByTitle('Remover dos amigos', { exact: true }).first().click()
      await ana.getByText(/Remover Bruno E2E dos amigos\?/).waitFor()
      await clickName(ana, 'Sim, Remover')
      await ana.waitForFunction(() => !/Amigos \(1\)/.test(document.body.innerText))
      // Bruno também precisa processar a remoção antes do re-add.
      await bruno.waitForFunction(() => !/Amigos \(1\)/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {})
      await clickName(ana, 'Participantes Online')
      await ana.getByRole('heading', { name: /Pessoas no Espaço/ }).waitFor({ state: 'hidden' })
    })

    await step('amizade: re-adiciona e aceita de novo para os passos seguintes', async () => {
      await addFriendAndAccept()
      await dismissDmAlert(bruno)
      await bruno.getByTitle('Fechar chat', { exact: true }).click()
      // O chat da Ana já abre na DM ao enviar a solicitação; clicar de novo
      // fecharia a gaveta.
      const anaFriends = ana.getByRole('region', { name: 'Amigos', exact: true })
      if (!await anaFriends.isVisible().catch(() => false)) {
        await clickName(ana, 'Abrir Chat e Canais')
      }
      await chatPersonButton(ana, /Bruno E2E/).waitFor({ timeout: 30000 })
      await dismissDmAlert(ana)
      await ana.getByTitle('Fechar chat', { exact: true }).click()
    })

    // Abre o painel de ações do Bruno na tela da Ana (host) e devolve um
    // fechamento que recolhe o painel de participantes.
    async function openBrunoActions() {
      await clickName(ana, 'Participantes Online')
      await ana.getByTitle('Ações e Permissões do Usuário', { exact: true }).first().click()
      await ana.getByText('Gerenciar Participante (Host)').waitFor()
    }
    async function closeParticipants(page) {
      await clickName(page, 'Participantes Online')
      await page.getByRole('heading', { name: /Pessoas no Espaço/ }).waitFor({ state: 'hidden' })
    }

    await step('moderação: cargos Admin → Visitante → Membro refletem no peer', async () => {
      await openBrunoActions()
      for (const [label, role] of [['Admin', 'admin'], ['Visitante', 'guest'], ['Membro', 'member']]) {
        await ana.getByRole('button', { name: label, exact: true }).first().click()
        await waitSnap(ana, expected => window.liraE2E.snapshot().peers[0]?.role === expected, role)
      }
    })

    await step('moderação: permissão de mapa vai e volta', async () => {
      const before = (await snap(ana)).peers[0].permissions?.canEditMap === true
      const toggle = ana.getByRole('button', { name: /Pode Editar Mapa|Sem Permissão de Mapa/ }).first()
      await toggle.click()
      await waitSnap(ana, expected =>
        (window.liraE2E.snapshot().peers[0]?.permissions?.canEditMap === true) === expected, !before)
      await toggle.click()
      await waitSnap(ana, expected =>
        (window.liraE2E.snapshot().peers[0]?.permissions?.canEditMap === true) === expected, before)
    })

    await step('moderação: Expulsar abre confirmação e cancelar mantém o Bruno', async () => {
      await ana.getByRole('button', { name: 'Expulsar', exact: true }).first().click()
      await ana.getByText(/Expulsar Bruno/).waitFor()
      await clickName(ana, 'Cancelar')
      await waitPeers(ana, 1)
      await waitPeers(bruno, 1)
    })

    await step('C8: escudo de permissões da zona só aparece para o host', async () => {
      // Bruno (convidado) está na zona e a barra dele renderizou, mas o
      // escudo não existe para quem não pode salvar permissões.
      await bruno.getByTitle('Configurações de Áudio e Voz', { exact: true }).first()
        .waitFor({ timeout: 30000 })
      assert.equal(
        await bruno.getByTitle('Gerenciar Usuários com Permissão de Entrada', { exact: true }).count(),
        0, 'convidado não vê o escudo de permissões')
      assert.ok(
        await ana.getByTitle('Gerenciar Usuários com Permissão de Entrada', { exact: true }).count() >= 1,
        'host continua vendo o escudo de permissões')
    })

    // R2 investigado no código: "Tornar Host" fica desabilitado enquanto
    // hostTransferAvailable é falso (OnlineUsersMenu.tsx), e isso só vira
    // verdadeiro quando TODAS as conexões abertas já têm sessão segura de
    // room-control (PeerManager.canTransferHost: roomControlChannels com
    // session). Ou seja, a pré-condição é alcançável no teste: esperar o
    // handshake seguro concluir (botão habilita, title muda para
    // "Transfere o host...") em vez de clicar logo após o peers=1, como na
    // exploração. Se nunca habilitar, o wait abaixo falha e expõe o R2.
    async function waitTransferEnabled(page) {
      await page.waitForFunction(() => {
        const button = [...document.querySelectorAll('button')]
          .find(el => el.innerText.trim().startsWith('Tornar Host'))
        return button && !button.disabled &&
          (button.title || '').startsWith('Transfere o host')
      }, null, { timeout: 90000 })
    }

    await step('moderação: transferir host Ana → Bruno e Bruno devolve', async () => {
      // Painel de ações do Bruno já aberto na Ana (passos anteriores).
      await waitTransferEnabled(ana)
      await ana.getByRole('button', { name: /Tornar Host/ }).first().click()
      // Bruno vira host (snapshot) e o painel dele ganha a seção de
      // moderação; o da Ana perde.
      await waitSnap(bruno, () => window.liraE2E.snapshot().isHost === true, null, 60000)
      await waitSnap(ana, () => window.liraE2E.snapshot().isHost === false, null, 60000)
      if (!await bruno.getByRole('heading', { name: /Pessoas no Espaço/ }).isVisible().catch(() => false)) {
        await clickName(bruno, 'Participantes Online')
      }
      await bruno.getByTitle('Ações e Permissões do Usuário', { exact: true }).first().click()
      const brunoModeration = bruno.getByText('Gerenciar Participante (Host)')
      if (!await brunoModeration.waitFor({ timeout: 15000 }).then(() => true).catch(() => false)) {
        // Menu de ações pode ter aberto/fechado no clique; alterna de novo.
        await bruno.getByTitle('Ações e Permissões do Usuário', { exact: true }).first().click()
        await brunoModeration.waitFor({ timeout: 30000 })
      }
      await ana.getByText('Gerenciar Participante (Host)').waitFor({ state: 'hidden', timeout: 60000 })
      await waitPeers(ana, 1)
      await waitPeers(bruno, 1)
      // Bruno devolve o host para a Ana.
      await waitTransferEnabled(bruno)
      await bruno.getByRole('button', { name: /Tornar Host/ }).first().click()
      await waitSnap(ana, () => window.liraE2E.snapshot().isHost === true, null, 60000)
      await waitSnap(bruno, () => window.liraE2E.snapshot().isHost === false, null, 60000)
      // O painel da Ana pode ter fechado na transferência; reabre se preciso.
      const anaModeration = ana.getByText('Gerenciar Participante (Host)')
      const backAsHost = await anaModeration.waitFor({ timeout: 30000 })
        .then(() => true).catch(() => false)
      if (!backAsHost) {
        if (!await ana.getByRole('heading', { name: /Pessoas no Espaço/ }).isVisible().catch(() => false)) {
          await clickName(ana, 'Participantes Online')
        }
        await ana.getByTitle('Ações e Permissões do Usuário', { exact: true }).first().click()
        if (!await anaModeration.waitFor({ timeout: 15000 }).then(() => true).catch(() => false)) {
          await ana.getByTitle('Ações e Permissões do Usuário', { exact: true }).first().click()
          await anaModeration.waitFor({ timeout: 30000 })
        }
      }
      await bruno.getByText('Gerenciar Participante (Host)').waitFor({ state: 'hidden', timeout: 60000 })
      await closeParticipants(bruno)
      await closeParticipants(ana)
    })

    await step('knock: Ana restringe a zona (Restrita + salvar)', async () => {
      for (const page of [ana, bruno]) {
        if (await page.getByRole('heading', { name: /Pessoas no Espaço/ }).isVisible().catch(() => false)) {
          await closeParticipants(page)
        }
        const closeChat = page.getByTitle('Fechar chat', { exact: true })
        if (await closeChat.isVisible().catch(() => false)) await closeChat.click()
      }
      await ana.getByTitle('Gerenciar Usuários com Permissão de Entrada', { exact: true }).first().click()
      await ana.getByRole('tab', { name: /Permissões|Acesso/ }).first().click()
      await ana.getByRole('button', { name: /Restrita/ }).first().click()
      await clickName(ana, 'Salvar Configurações')
      for (const page of [ana, bruno]) {
        await waitSnap(page, () => window.liraE2E.snapshot().zones
          .some(zone => zone.name === 'Sala Telas' && zone.isLocked === true))
      }
    })

    async function brunoKnocks() {
      // Bruno já está no corredor: clica no card da zona trancada e bate.
      const knockButton = bruno.getByRole('button', { name: /Bater na Porta/ }).first()
      if (!await knockButton.isVisible().catch(() => false)) {
        await bruno.getByTitle(/Sala Telas/).first().click()
      }
      if (!await knockButton.waitFor({ timeout: 10000 }).then(() => true).catch(() => false)) {
        // No simplificado o card é um botão com o nome da zona.
        await bruno.getByRole('button', { name: /Sala Telas/ }).first().click()
        await knockButton.waitFor({ timeout: 15000 })
      }
      await knockButton.click()
      await ana.getByText(/Bateram na porta/).first().waitFor({ timeout: 30000 })
    }

    await step('knock: Bruno volta ao corredor e bate na porta', async () => {
      // "Voltar ao Mapa 2D" é da grade; no mini, sair é clicar longe no mapa
      // (caminho provado no block6).
      await bruno.getByRole('button', { name: 'Voltar ao Mapa 2D', exact: true })
        .click({ timeout: 5000 }).catch(() => {})
      const box = await bruno.locator('main').first().boundingBox()
      assert.ok(box)
      await bruno.mouse.click(box.x + box.width * 0.88, box.y + box.height * 0.88)
      await waitSnap(bruno, () => !window.liraE2E.snapshot().local.currentZoneId, null, 30000)
      await brunoKnocks()
    })

    await step('C2: X Ignorar só dispensa a notificação, sem negar o knock', async () => {
      // Regressão do C2 (exploração E2E): o X "Ignorar" negava o pedido.
      // Corrigido em DoorKnockNotification: Ignorar dispensa localmente e o
      // Bruno segue aguardando; quem nega é o botão "Recusar".
      await ana.getByTitle('Ignorar', { exact: true }).first().click()
      await ana.getByText(/Bateram na porta/).first().waitFor({ state: 'hidden' })
      await bruno.getByText('Batendo na porta... Aguardando autorização.', { exact: true }).waitFor()
      assert.equal(await bruno.getByRole('button', { name: /Tentar de novo/ }).count(), 0)
      assert.equal((await snap(bruno)).local.currentZoneId ?? null, null)
      // Bruno cancela e bate de novo p/ a notificação voltar p/ a Ana.
      await bruno.getByRole('button', { name: 'Cancelar', exact: true }).click()
      await brunoKnocks()
    })

    await step('knock: Ana recusa e Bruno vê a recusa', async () => {
      await clickName(ana, 'Recusar')
      await bruno.getByRole('button', { name: /Tentar de novo/ }).first().waitFor({ timeout: 30000 })
      assert.equal((await snap(bruno)).local.currentZoneId ?? null, null)
    })

    await step('knock: Bruno bate de novo, Ana permite e ele entra na zona', async () => {
      // "Tentar de novo" só reseta o prompt; bater é o clique seguinte.
      await bruno.getByRole('button', { name: /Tentar de novo/ }).first().click()
      await brunoKnocks()
      await clickName(ana, 'Permitir')
      // Liberado: pode exigir o clique final "Entrar" no prompt do Bruno.
      const enter = bruno.getByRole('button', { name: 'Entrar', exact: true }).first()
      if (await enter.isVisible().catch(() => false)) await enter.click()
      await waitSnap(bruno, () => {
        const snapshot = window.liraE2E.snapshot()
        const zone = snapshot.zones.find(item => item.name === 'Sala Telas')
        return zone && snapshot.local.currentZoneId === zone.id
      }, null, 30000)
      await waitSnap(ana, () => {
        const snapshot = window.liraE2E.snapshot()
        return snapshot.local.currentZoneId &&
          snapshot.peers.every(peer => peer.currentZoneId === snapshot.local.currentZoneId)
      })
    })

    await step('voz na zona: expandir grade, desmutar e M muta/desmuta', async () => {
      for (const page of [ana, bruno]) {
        await page.getByTitle('Expandir Chamada (Modo Grade)', { exact: true }).click()
        await call(page).waitFor()
        await page.getByTitle('Desmutar Microfone (M)', { exact: true }).click()
        await waitSnap(page, () => window.liraE2E.snapshot().media.muted === false)
      }
      await waitSnap(bruno, () => window.liraE2E.snapshot().peers[0]?.isMuted === false)
      // Atalho M (foco fora de botão/input): clique no corpo da grade antes.
      await ana.locator('body').click({ position: { x: 400, y: 200 } })
      await ana.keyboard.press('m')
      await waitSnap(bruno, () => window.liraE2E.snapshot().peers[0]?.isMuted === true)
      await ana.keyboard.press('m')
      await waitSnap(bruno, () => window.liraE2E.snapshot().peers[0]?.isMuted === false)
    })

    await step('voz na zona: V liga/desliga a câmera', async () => {
      await ana.locator('body').click({ position: { x: 400, y: 200 } })
      await ana.keyboard.press('v')
      await waitSnap(bruno, () => window.liraE2E.snapshot().peers[0]?.isCameraOff === false)
      await ana.keyboard.press('v')
      await waitSnap(bruno, () => window.liraE2E.snapshot().peers[0]?.isCameraOff === true)
    })

    await step('live: Ana compartilha tela (qualidade/fluidez no modal) e Bruno assiste', async () => {
      await ana.getByTitle('Compartilhar Tela / Janela', { exact: true }).click()
      await ana.getByRole('button', { name: /Priorizar Qualidade/ }).first().waitFor()
      await ana.getByRole('button', { name: /Priorizar Fluidez/ }).first().click()
      await clickName(ana, 'Iniciar Apresentação')
      await waitSnap(ana, () => window.liraE2E.snapshot().media.sharing === true)
      await bruno.getByRole('button', { name: /Assistir/ }).first().click({ timeout: 60000 })
      // ALM/dimensões exatas já são provados no system.e2e; aqui basta o
      // vídeo da live tocando para o espectador.
      await bruno.waitForFunction(() => window.liraE2E.playback()
        .some(video => video.width > 0 && video.frames > 5),
      null, { timeout: 60000 })
    })

    await step('live: estatísticas abrem e fecham para o espectador', async () => {
      await call(bruno).getByRole('button', { name: 'Informações da transmissão' }).first().click()
      const panel = bruno.getByRole('region', { name: 'Estatísticas da transmissão' })
      await panel.getByText('640 × 360', { exact: true }).waitFor()
      await panel.getByRole('button', { name: 'Fechar estatísticas' }).click()
      await panel.waitFor({ state: 'hidden' })
    })

    await step('C1: M no fullscreen da live não muta o mic do espectador', async () => {
      // Mesmo padrão condicional do system.e2e: o theater só abre com a
      // janela visível (headed). Sem theater, o passo não inventa assert.
      const theater = system.users[1].native.visible
        ? bruno.getByRole('dialog', { name: 'Transmissão em tela cheia' })
        : null
      if (!theater) {
        t.diagnostic('C1 não exercitado: janela oculta (headless), theater não abre.')
        return
      }
      await call(bruno).getByRole('button', { name: 'Tela Cheia', exact: true }).click()
      await theater.waitFor()
      await theater.hover()
      const mutedBefore = (await snap(bruno)).media.muted
      // Regressão C1 no caminho provado: o foco fica no botão "Tela Cheia"
      // e o atalho global ignora foco em botão (App.tsx), então o M só
      // alterna o volume da live. Se o foco sair do botão, reavaliar: o
      // handler do fullscreen não faz preventDefault no M.
      await bruno.keyboard.press('m')
      // Espera curta e comentada: é assert de ausência de efeito, não há
      // estado positivo para aguardar.
      await bruno.waitForTimeout(1000)
      assert.equal((await snap(bruno)).media.muted, mutedBefore)
      await bruno.keyboard.press('Escape')
      await theater.waitFor({ state: 'hidden' })
    })

    await step('live: parar de assistir e assistir de novo', async () => {
      await bruno.getByRole('button', { name: /Parar de assistir/ }).first().click()
      await bruno.getByRole('button', { name: /Assistir/ }).first().waitFor({ timeout: 30000 })
      await bruno.getByRole('button', { name: /Assistir/ }).first().click()
      await bruno.waitForFunction(() => window.liraE2E.playback()
        .some(video => video.width > 0 && video.frames > 5), null, { timeout: 60000 })
    })

    await step('C4: encerrar transmissão pede confirmação; cancelar mantém e confirmar encerra', async () => {
      await call(ana).getByTitle('Opções da Transmissão (Ao Vivo)', { exact: true }).click()
      await ana.getByRole('button', { name: 'Encerrar transmissão', exact: true }).click()
      await ana.getByText('Encerrar a transmissão?', { exact: true }).waitFor()
      await clickName(ana, 'Cancelar')
      await ana.getByText('Encerrar a transmissão?', { exact: true }).waitFor({ state: 'hidden' })
      assert.equal((await snap(ana)).media.sharing, true,
        'cancelar a confirmação mantém a transmissão')
      await call(ana).getByTitle('Opções da Transmissão (Ao Vivo)', { exact: true }).click()
      await ana.getByRole('button', { name: 'Encerrar transmissão', exact: true }).click()
      await ana.getByText('Encerrar a transmissão?', { exact: true }).waitFor()
      await clickName(ana, 'Encerrar agora')
      await waitSnap(ana, () => window.liraE2E.snapshot().media.sharing === false)
      await waitSnap(bruno, () => window.liraE2E.snapshot().peers[0]?.isScreenSharing === false)
    })

    await step('segurança E2EE: badge abre a verificação e fecha', async () => {
      await bruno.getByRole('button', { name: /E2EE|Verificado|integridade|criptografado/i }).first().click()
      await bruno.getByText(/Verificação de Segurança/).first().waitFor({ timeout: 30000 })
      await bruno.getByRole('button', { name: /Detalhes técnicos/ }).first().click()
      await clickName(bruno, 'Fechar')
      await bruno.getByText(/Verificação de Segurança/).first().waitFor({ state: 'hidden' })
    })

    await step('animações do personagem: abrir menu, Dormir e parar', async () => {
      await ana.getByRole('button', { name: 'Voltar ao Mapa 2D', exact: true }).click()
      await ana.getByTitle(/Animações do personagem/).first().click()
      const panel = ana.getByRole('dialog', { name: 'Escolher animação do personagem' })
      await panel.waitFor()
      const option = panel.locator('button[data-animation]').first()
      if (await option.isVisible().catch(() => false)) {
        await option.click()
        await ana.getByTitle(/Animações do personagem/).first().click()
        await panel.getByRole('button', { name: /Parar animação/ }).click()
      } else {
        // Avatar padrão sem animações: estado vazio + Parar desabilitado.
        await panel.getByText(/ainda não tem animações/).waitFor()
        assert.equal(await panel.getByRole('button', { name: /Parar animação/ }).isDisabled(), true)
        await panel.getByRole('button', { name: 'Fechar animações' }).click()
      }
      await panel.waitFor({ state: 'hidden' })
    })

    await step('DJ: abrir Jam/Spotify na zona mostra login e fecha sem login real', async () => {
      // Ana voltou ao mapa; reentra na zona pelo simplificado para o Jam.
      await ana.getByTitle('Alternar entre Modo Imersivo e Simplificado', { exact: true }).click()
      await ana.getByRole('button', { name: /Simplificado/ }).first().click()
      await ana.getByTitle(/Sala Telas/).first().click()
      await waitSnap(ana, () => !!window.liraE2E.snapshot().local.currentZoneId)
      await ana.getByTitle(/Iniciar Spotify Jam|Jam|DJ/).first().click()
      // Sem conta real e com rede externa bloqueada: só a tela de login.
      await ana.getByText(/Entrar pelo navegador|Concluir login|Spotify/).first()
        .waitFor({ timeout: 30000 })
      await ana.keyboard.press('Escape')
      await ana.getByText(/Entrar pelo navegador|Concluir login/).first()
        .waitFor({ state: 'hidden' }).catch(() => {})
    })

    await step('sair: Permanecer mantém, depois Bruno sai e Ana vê peers=0', async () => {
      await bruno.getByRole('button', { name: 'Voltar ao Mapa 2D', exact: true })
        .click({ timeout: 5000 }).catch(() => {})
      await clickName(bruno, 'Sair / Desconectar deste espaço')
      await clickName(bruno, 'Permanecer no Espaço')
      await waitPeers(ana, 1)
      await leaveSpace(bruno)
      await waitPeers(ana, 0)
    })

    await step('sair: Ana sai e os dois voltam ao lobby', async () => {
      await leaveSpace(ana)
      for (const page of [ana, bruno]) {
        assert.equal((await snap(page)).connected, false)
      }
    })

    await step('reentrar: Ana pelo espaço salvo e Bruno pelo card do Hub', async () => {
      await ana.getByRole('tab', { name: /^Salas Salvas/ }).click()
      await ana.getByText('Telas Duo E2E', { exact: true }).first().waitFor()
      const savedCard = ana.getByText('Telas Duo E2E', { exact: true }).first()
        .locator('xpath=ancestor::*[.//button[@title="Entrar neste Espaço"]][1]')
      await savedCard.getByRole('button', { name: 'Publicar', exact: true }).click()
      await savedCard.getByRole('button', { name: 'Despublicar', exact: true }).waitFor()
      await savedCard.getByTitle('Entrar neste Espaço', { exact: true }).click()
      await ana.getByRole('button', { name: 'Mapa 2D', exact: true }).waitFor({ timeout: 60000 })
      await bruno.getByRole('tab', { name: /Salas Disponíveis/ }).click()
      await bruno.getByText('Telas Duo E2E', { exact: true }).first().waitFor({ timeout: 60000 })
      await bruno.getByText('Telas Duo E2E', { exact: true }).first()
        .locator('xpath=ancestor::*[.//button[normalize-space()="Entrar"]][1]')
        .getByRole('button', { name: 'Entrar', exact: true }).click()
      await Promise.all([waitPeers(ana, 1), waitPeers(bruno, 1)])
    })

    await step('sair no fim: os dois desconectam', async () => {
      await leaveSpace(bruno)
      await waitPeers(ana, 0)
      await leaveSpace(ana)
      for (const page of [ana, bruno]) {
        const snapshot = await snap(page)
        assert.equal(snapshot.connected, false)
        assert.equal(snapshot.media.sharing, false)
      }
    })

    assert.deepEqual(system.users.flatMap(user => user.errors), [])
    assert.deepEqual(system.users.flatMap(user =>
      user.logs.filter(line => /handler failed for|Invalid network message/.test(line))), [])
    failed = steps.some(step => !step.passed)
  } finally {
    await writeFile(`${system.output}/report.json`, JSON.stringify({
      passed: !failed, runtime: system.engine,
      instances: system.users.map(user => user.native), syntheticCapture: true, steps,
    }, null, 2))
    t.diagnostic(`Relatório e traces: ${system.output}`)
    await system.close(failed)
  }
})
