import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { localSystem } from './e2e/local-system.mjs'
import { clickName, dismissDmAlert, leaveSpace } from './e2e/telas-helpers.mjs'

// DigiBot completo + editor de espaço, um usuário só (Ana no lobby).
// Complementa o system-single.e2e.test.mjs (que já cobre escolher Agumon,
// comprar Fruta Solar, mochila e /help): aqui o foco é o que ele não
// exercita — visualizações, cuidar/treinar, anomalia/batalha, micro-evento,
// categorias da loja, teia/grafos/catálogo, equipe, apelido, comandos e o
// editor inteiro (mobília, pisos, zonas, casas/interior, limpar, estúdio).
// Seletores reaproveitados dos roteiros de exploração provados clicando
// (block5-digimon/block4-editor/block6), com sleeps trocados por esperas de
// estado; os frágeis foram conferidos no código (cards do editor são
// div[title], não button — era por isso que a exploração não os achava).
//
// Plano de saldo/estresse/cooldown (a ordem dos passos importa):
// - Saldo inicial 100 Bits; Fruta Solar (30) + Suplemento de Treino (40)
//   deixam 30 Bits antes da batalha (vitória paga +25..+75 conforme raridade).
// - Alimentar consome a fruta da mochila e aciona o intervalo de 5 min
//   compartilhado com Carinho. Descansar continua disponível, mas usá-lo
//   colocaria o parceiro para dormir e impediria o treino na sequência.
// - Batalha antes de alimentar/treinar: vitória soma +50 de estresse,
//   alimentar tira 15 e treinar soma 30 (abaixo dos 70 de sobrecarga e dos
//   80 que bloqueiam batalha). Treino exige carga: o parceiro começa com 0,
//   por isso o Suplemento de Treino (+1 carga) é comprado e usado antes.
// - NÃO executados de propósito: /release (irreversível e sem confirmação
//   no comando — C4), /dedigivolve pelo comando (também executa direto, sem
//   confirmação; provado na exploração — aqui só pelo botão da UI, que pede
//   "Confirmar regressão", e cancelando), /capture (exige Rede de Captura,
//   150 Bits), /hatch (exige DigiTama, 120+ Bits), /buy de item caro e
//   /help (já coberto pelo system-single). Liberar parceiro na aba Equipe
//   só aparece com 2+ parceiros, então com um só assertamos a ausência.
test('um usuário usa o DigiBot completo e o editor de espaço', {
  skip: process.env.LIRA_RUN_SYSTEM_E2E !== '1', timeout: 900000,
}, async t => {
  const system = await localSystem({ suite: 'telas-digibot' })
  const ana = system.users[0].page
  const steps = []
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
    }
    if (failure && process.env.LIRA_E2E_CONTINUE !== '1') throw failure
  }

  const dialog = ana.getByRole('dialog', { name: 'Meus Digimons' })
  const chatLog = dialog.getByRole('log')
  const snapshot = () => ana.evaluate(() => window.liraE2E.snapshot())
  // Saldo do HUD é o primeiro "N Bits" do diálogo.
  async function bits() {
    const match = (await dialog.innerText()).match(/(\d+) Bits/)
    assert.ok(match, 'saldo em Bits visível no DigiBot')
    return Number(match[1])
  }
  async function gauge(label) {
    // Barra do herói: "ESTRESSE (0 ERROS) 50/100" (innerText respeita o
    // uppercase do CSS); os sublabels de cuidado também citam "Estresse".
    const pattern = label === 'Estresse'
      ? /Estresse \(\d+ erros\)\s*(\d+)\/100/i
      : new RegExp(`${label}[^0-9]*(\\d+)/100`, 'i')
    const match = (await dialog.innerText()).match(pattern)
    assert.ok(match, `medidor ${label} visível`)
    return Number(match[1])
  }
  // Comando pelo campo do DigiBot; espera o log crescer e conter a resposta.
  async function command(text, expected) {
    const beforeText = await chatLog.innerText()
    const before = beforeText.length
    // Conta ocorrências: a resposta precisa ser nova, não um texto igual que
    // já estava no log de um passo anterior (o eco do comando já faz o log
    // crescer sozinho).
    const beforeCount = (beforeText.match(new RegExp(expected.source, 'gi')) || []).length
    const input = dialog.getByLabel('Comando do DigiBot', { exact: true })
    await input.fill(text)
    await input.press('Enter')
    try {
      await ana.waitForFunction(({ length, pattern, count }) => {
        const log = document.querySelector('[role="dialog"] [role="log"]')
        return log && log.innerText.length > length
          && (log.innerText.match(new RegExp(pattern, 'gi')) || []).length > count
      }, { length: before, pattern: expected.source, count: beforeCount }, { timeout: 30000 })
    } catch (error) {
      const tail = (await chatLog.innerText().catch(() => '')).slice(-600)
      throw new Error(`comando ${text} sem resposta esperada (${expected}): ${error.message}\n--- fim do log ---\n${tail}`)
    }
  }
  async function openDigibot() {
    await clickName(ana, 'Meus Digimons')
    await dialog.waitFor()
  }
  async function setView(name) {
    const group = dialog.getByRole('group', { name: 'Visualização do DigiBot' })
    await group.getByRole('button', { name, exact: true }).click()
    await ana.waitForFunction(label => [...document.querySelectorAll('[aria-label="Visualização do DigiBot"] button')]
      .some(button => button.textContent.trim() === label && button.getAttribute('aria-pressed') === 'true'), name)
  }
  async function openTab(name) {
    await dialog.getByRole('tab', { name, exact: true }).click()
    await ana.waitForFunction(label => [...document.querySelectorAll('[role="dialog"] [role="tab"]')]
      .some(tab => tab.textContent.trim() === label && tab.getAttribute('aria-selected') === 'true'), name)
  }
  const bag = () => dialog.getByText('Mochila', { exact: true }).locator('..').locator('..')

  try {
    await step('DigiBot: prévias dos 4 iniciais visíveis, escolher Agumon e saldo de 100 Bits', async () => {
      await openDigibot()
      await dialog.getByText('Escolha seu Parceiro Inicial').waitFor()
      for (const name of ['Agumon', 'Gabumon', 'Patamon', 'Veemon']) {
        await dialog.getByRole('button', { name: `Escolher ${name}`, exact: true }).waitFor()
      }
      assert.equal(await dialog.getByRole('button', { name: 'Prévia', exact: true }).count(), 4)
      // Prévia do primeiro card (Agumon) responde no chat sem escolher ninguém.
      await dialog.getByRole('button', { name: 'Prévia', exact: true }).first().click()
      await dialog.getByText(/Prévia do Parceiro — Agumon/).first().waitFor({ timeout: 30000 })
      await dialog.getByRole('button', { name: 'Escolher Agumon', exact: true }).click()
      await dialog.getByRole('heading', { name: 'Agumon', exact: true }).waitFor()
      await dialog.getByText('100 Bits', { exact: true }).first().waitFor()
      assert.equal(await bits(), 100)
      // IV 0 é um sorteio válido: reproduzir exatamente o caso que bloqueou
      // o ATK no CI. Só os IVs iniciais são fixados; todas as ações abaixo
      // (compra, uso do suplemento e treino) continuam sendo feitas pela UI.
      await ana.evaluate(() => window.liraE2E.seedDigibotStarterIvs({
        hp: 16, atk: 0, def: 16, spa: 16, spd: 16, spe: 16,
      }))
    })

    await step('DigiBot: visualizações RPG+Chat, RPG, Chat e Grafos alternam', async () => {
      await setView('RPG')
      await dialog.getByLabel('Comando do DigiBot', { exact: true }).waitFor({ state: 'hidden' })
      await setView('Chat')
      await dialog.getByRole('region', { name: 'Chat do DigiBot' }).waitFor()
      await dialog.getByTestId('digibot-rpg-screen').waitFor({ state: 'hidden' })
      await setView('Grafos')
      await dialog.getByRole('region', { name: 'Grafos de Evolução do DigiBot' }).waitFor()
      await setView('RPG + Chat')
      await dialog.getByTestId('digibot-rpg-screen').waitFor()
      await dialog.getByLabel('Comando do DigiBot', { exact: true }).waitFor()
    })

    await step('DigiBot Ações: alimentar sem comida e treinar sem cargas desabilitados; de-digievoluir cancela na confirmação', async () => {
      await openTab('Ações')
      const feed = dialog.getByRole('button', { name: /Alimentar/ }).first()
      await feed.waitFor()
      assert.equal(await feed.isDisabled(), true, 'Alimentar desabilitado sem comida')
      await dialog.getByText('Compre comida na Loja (30 Bits)').waitFor()
      assert.equal(await dialog.getByRole('button', { name: /Carinho/ }).first().isDisabled(), false)
      assert.equal(await dialog.getByRole('button', { name: /Descansar/ }).first().isDisabled(), false)
      await dialog.getByText('Cargas: 0', { exact: true }).waitFor()
      const trainable = dialog.getByTitle(/^Treinar DEF \(\+3\)/)
      await trainable.waitFor()
      assert.equal(await trainable.isDisabled(), true, 'treino com ganho possível desabilitado sem cargas')
      // Pelo botão da UI a regressão pede confirmação; pelo comando, não
      // (por isso /dedigivolve digitado nunca é executado nesta suíte).
      const dedigivolve = dialog.getByRole('button', { name: /De-Digievoluir/ })
      if (await dedigivolve.isDisabled()) {
        await dialog.getByText('Sem estágio anterior').waitFor()
      } else {
        await dedigivolve.click()
        await dialog.getByRole('button', { name: 'Confirmar regressão', exact: true }).waitFor()
        await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click()
        await dedigivolve.waitFor()
        await dialog.getByRole('heading', { name: 'Agumon', exact: true }).waitFor()
      }
    })

    await step('DigiBot Loja: 4 categorias, comprar Fruta Solar e Suplemento de Treino (100 → 30 Bits)', async () => {
      await openTab('Loja')
      const shop = dialog.getByRole('region', { name: 'Loja Digital' })
      for (const category of ['DigiTama', 'Catalisadores', 'Comidas', 'Ferramentas']) {
        await shop.getByRole('tab', { name: category, exact: true }).click()
        await ana.waitForFunction(label => [...document.querySelectorAll('[aria-label="Categorias da loja"] [role="tab"]')]
          .some(tab => tab.textContent.trim() === label && tab.getAttribute('aria-selected') === 'true'), category)
      }
      await shop.getByRole('tab', { name: 'Comidas', exact: true }).click()
      await shop.getByRole('button', { name: 'Comprar Fruta Solar', exact: true }).click()
      await dialog.getByText('70 Bits', { exact: true }).first().waitFor()
      await shop.getByRole('tab', { name: 'Ferramentas', exact: true }).click()
      await shop.getByRole('button', { name: 'Comprar Suplemento de Treino', exact: true }).click()
      await dialog.getByText('30 Bits', { exact: true }).first().waitFor()
      assert.equal(await bits(), 30)
      await bag().getByText('Fruta Solar x1', { exact: true }).scrollIntoViewIfNeeded()
      await bag().getByText('Fruta Solar x1', { exact: true }).waitFor()
      await bag().getByText('Suplemento de Treino x1', { exact: true }).waitFor()
    })

    await step('DigiBot Mundo: micro-evento abre e a escolha resolve', async () => {
      await openTab('Ações')
      await dialog.getByRole('button', { name: /Micro-Evento/ }).click()
      const banner = dialog.getByTestId('digibot-event-banner')
      await banner.waitFor({ timeout: 30000 })
      await banner.getByText(/Micro-Evento:/).waitFor()
      await banner.getByRole('button', { name: /^1\./ }).click()
      await banner.waitFor({ state: 'hidden', timeout: 30000 })
    })

    await step('DigiBot mochila: Fruta Solar é consumida e bloqueia Carinho, com Descansar disponível', async () => {
      const stressBefore = await gauge('Estresse')
      await openTab('Loja')
      await bag().getByText('Fruta Solar x1', { exact: true }).scrollIntoViewIfNeeded()
      await bag().getByRole('button', { name: 'Alimentar', exact: true }).click()
      await bag().getByText('Fruta Solar x1', { exact: true }).waitFor({ state: 'hidden', timeout: 30000 })
      await openTab('Ações')
      const affection = dialog.getByRole('button', { name: /^Carinho/ })
      const rest = dialog.getByRole('button', { name: /^Descansar/ })
      await affection.getByText(/^\d+:\d{2}$/).waitFor()
      assert.equal(await affection.isDisabled(), true, 'alimentar inicia o cooldown de Carinho')
      assert.equal(await rest.isEnabled(), true, 'o cooldown de Carinho permite Descansar')
      assert.ok(await gauge('Estresse') <= stressBefore, 'alimentar não aumenta o estresse')
    })

    await step('DigiBot treino: suplemento libera DEF, mantém ATK no teto e treino consome a carga', async () => {
      await openTab('Loja')
      await bag().getByText('Suplemento de Treino x1', { exact: true }).scrollIntoViewIfNeeded()
      await bag().getByRole('button', { name: 'Usar', exact: true }).click()
      await bag().getByText('Suplemento de Treino x1', { exact: true }).waitFor({ state: 'hidden', timeout: 30000 })
      await openTab('Ações')
      await dialog.getByText('Cargas: 1', { exact: true }).waitFor({ timeout: 30000 })
      const cappedAtk = dialog.getByTitle(/^Treinar ATK \(\+0\)/)
      await cappedAtk.waitFor()
      assert.equal(await cappedAtk.isDisabled(), true, 'ATK com IV 0 permanece no teto mesmo com carga')
      const trainDef = dialog.getByTitle(/^Treinar DEF \(\+3\)/)
      await trainDef.waitFor()
      assert.equal(await trainDef.isEnabled(), true, 'DEF com margem deve estar habilitada após o suplemento')
      const stressBefore = await gauge('Estresse')
      await trainDef.click()
      await dialog.getByText('Cargas: 0', { exact: true }).waitFor({ timeout: 30000 })
      await trainDef.getByText('DEF 3/16', { exact: true }).waitFor()
      assert.equal(await trainDef.isDisabled(), true, 'carga consumida bloqueia um novo treino')
      assert.equal(await gauge('Estresse'), Math.min(100, stressBefore + 30), 'treino aumenta o estresse em 30')
    })

    await step('DigiBot Mundo: detectar anomalia e batalhar até resolver (atacar/especial/defender)', async () => {
      await openTab('Ações')
      await dialog.getByRole('button', { name: /Detectar Anomalia/ }).click()
      await dialog.getByText(/Anomalia Digital:/).first().waitFor({ timeout: 30000 })
      const before = await bits()
      await dialog.getByRole('button', { name: 'Batalhar com meu time', exact: true }).click()
      const arena = dialog.getByTestId('digibot-battle-arena')
      await arena.waitFor({ timeout: 30000 })
      // Turnos até a arena fechar: defender quando o inimigo carrega o
      // ataque pesado, especial quando disponível, senão atacar. O desfecho
      // é aleatório (inimigo/dano/crítico): no CI o parceiro já caiu em 4
      // turnos e a derrota trava TODAS as interações por 5 min de
      // recuperação (inclusive "Editar apelido", passo seguinte). Por isso
      // a fuga é por HP, não por contagem de turnos: com o parceiro a
      // <=65% do HP, fugir antes do próximo golpe inimigo — vitória só é
      // perseguida enquanto há margem segura. Teto de 8 turnos como
      // segunda trava de exposição.
      const hpFraction = async label => {
        const bar = arena.getByRole('progressbar', { name: label, exact: true })
        const now = Number(await bar.getAttribute('aria-valuenow'))
        const max = Number(await bar.getAttribute('aria-valuemax'))
        return max > 0 ? now / max : 1
      }
      for (let turn = 0; turn < 8 && await arena.isVisible().catch(() => false); turn++) {
        if (await hpFraction('HP Parceiro') <= 0.65) break
        const charging = await arena.getByText(/Carregando ataque pesado/).isVisible().catch(() => false)
        const special = arena.getByRole('button', { name: /^Especial/ })
        const action = charging
          ? arena.getByRole('button', { name: 'Defender', exact: true })
          : (await special.isEnabled().catch(() => false))
            ? special
            : arena.getByRole('button', { name: 'Atacar', exact: true })
        const arenaText = await arena.innerText()
        await action.click()
        await ana.waitForFunction(previous => {
          const current = document.querySelector('[data-testid="digibot-battle-arena"]')
          return !current || current.innerText !== previous
        }, arenaText, { timeout: 30000 })
      }
      if (await arena.isVisible().catch(() => false)) {
        await arena.getByRole('button', { name: 'Fugir', exact: true }).click()
        await arena.waitFor({ state: 'hidden', timeout: 30000 })
      }
      await dialog.getByText(/Anomalia Derrotada|recuou da batalha/).first().waitFor({ timeout: 30000 })
      // Derrota não é desfecho aceito aqui: ela travaria o parceiro por
      // 5 min e derrubaria os passos seguintes (apelido/comandos).
      assert.doesNotMatch(await dialog.innerText(), /foi derrotado|em recuperação por 5:00/,
        'batalha não termina em derrota (fuga por HP antes do golpe letal)')
      assert.ok(await bits() >= before, 'saldo não diminui com a batalha (vitória paga Bits)')
    })

    await step('DigiBot Teia: rotas visíveis, Enviar /tree responde e Abrir Grafo troca a visualização', async () => {
      await openTab('Teia')
      await dialog.getByText(/Teia Evolutiva — Agumon/).waitFor()
      await dialog.getByText('Tendência', { exact: true }).first().waitFor()
      const before = (await chatLog.innerText()).length
      await dialog.getByRole('button', { name: 'Enviar /tree', exact: true }).click()
      await ana.waitForFunction(length => {
        const log = document.querySelector('[role="dialog"] [role="log"]')
        return log && log.innerText.length > length
      }, before, { timeout: 30000 })
      await dialog.getByRole('button', { name: 'Abrir Grafo', exact: true }).click()
      await dialog.getByRole('region', { name: 'Grafos de Evolução do DigiBot' }).waitFor()
    })

    await step('DigiBot Grafos: grafo visível, busca no catálogo filtra e limpar filtros restaura', async () => {
      const graphs = dialog.getByRole('region', { name: 'Grafos de Evolução do DigiBot' })
      await graphs.getByRole('tab', { name: 'Grafos de Evolução', exact: true }).waitFor()
      await graphs.getByLabel('Aumentar zoom do grafo', { exact: true }).waitFor()
      await graphs.getByRole('tab', { name: /^Todos os Digimons/ }).click()
      const count = async () => {
        const match = (await graphs.innerText()).match(/Mostrando\s+(\d+)\s+de\s+(\d+)/)
        assert.ok(match, 'contagem do catálogo visível')
        return { shown: Number(match[1]), total: Number(match[2]) }
      }
      await ana.waitForFunction(() => /Mostrando\s+\d+\s+de\s+\d+/.test(
        document.querySelector('[aria-label="Grafos de Evolução do DigiBot"]')?.innerText || ''))
      const full = await count()
      assert.equal(full.shown, full.total)
      await graphs.getByLabel('Buscar Digimon', { exact: true }).fill('Agumon')
      await ana.waitForFunction(total => {
        const match = document.querySelector('[aria-label="Grafos de Evolução do DigiBot"]')
          ?.innerText.match(/Mostrando\s+(\d+)\s+de\s+(\d+)/)
        return match && Number(match[1]) < total
      }, full.total, { timeout: 30000 })
      await graphs.getByText('Agumon', { exact: true }).first().waitFor()
      await graphs.getByRole('button', { name: 'Limpar filtros', exact: true }).click()
      await ana.waitForFunction(() => document.querySelector('[aria-label="Buscar Digimon"]')?.value === '')
      const restored = await count()
      assert.equal(restored.shown, restored.total)
      await setView('RPG + Chat')
    })

    await step('DigiBot Equipe: parceiro listado, Info responde, catálogo abre e liberar não aparece com 1 parceiro', async () => {
      await openTab('Equipe')
      await dialog.getByText(/Equipe \(1\/\d+\)/).waitFor()
      await dialog.getByText(/#1 Agumon/).first().waitFor()
      // Liberar (confirmação inline "Confirmar") só existe com 2+ parceiros;
      // com um só o botão nem é renderizado — nada a confirmar aqui.
      assert.equal(await ana.getByTitle('Liberar Digimon (+15 Bits)', { exact: true }).count(), 0)
      const before = (await chatLog.innerText()).length
      await dialog.getByRole('button', { name: 'Info', exact: true }).click()
      await ana.waitForFunction(length => {
        const log = document.querySelector('[role="dialog"] [role="log"]')
        return log && log.innerText.length > length
      }, before, { timeout: 30000 })
      await dialog.getByRole('button', { name: 'Explorar Catálogo', exact: true }).click()
      const graphs = dialog.getByRole('region', { name: 'Grafos de Evolução do DigiBot' })
      await graphs.waitFor()
      await graphs.getByLabel('Buscar Digimon', { exact: true }).waitFor()
      await setView('RPG + Chat')
    })

    await step('DigiBot apelido: editar, salvar, aparece, reset limpa e salvar de novo', async () => {
      await setView('RPG + Chat')
      await ana.getByTitle('Editar apelido', { exact: true }).click()
      await dialog.getByPlaceholder('Novo apelido...', { exact: true }).fill('Explorador E2E')
      await dialog.getByRole('button', { name: 'Salvar', exact: true }).click()
      await dialog.getByText(/“Explorador E2E”/).first().waitFor({ timeout: 30000 })
      await ana.getByTitle('Editar apelido', { exact: true }).click()
      await dialog.getByRole('button', { name: 'Reset', exact: true }).click()
      await ana.waitForFunction(() => !document.querySelector('[role="dialog"]')?.innerText.includes('“Explorador E2E”'),
        null, { timeout: 30000 })
      await ana.getByTitle('Editar apelido', { exact: true }).click()
      await dialog.getByPlaceholder('Novo apelido...', { exact: true }).fill('Explorador E2E')
      await dialog.getByRole('button', { name: 'Salvar', exact: true }).click()
      await dialog.getByText(/“Explorador E2E”/).first().waitFor({ timeout: 30000 })
    })

    await step('DigiBot comandos seguros respondem no chat', async () => {
      // /help já é coberto pelo system-single; os destrutivos/sem recurso
      // estão listados no cabeçalho do arquivo e não são digitados.
      await setView('RPG + Chat')
      await command('/info', /CUIDADO & PERSONALIDADE|Estágio: Rookie/)
      await command('/digimon', /Digivice de Ana E2E/)
      await command('/shop', /Loja Digital — Saldo:/)
      await command('/care', /Cuidado — Agumon/)
      await command('/ranking', /Meu progresso no DigiBot/)
      // /hint depende do spawn: vitória limpa a anomalia ("Não há nenhuma
      // Anomalia..."), fuga mantém o spawn ativo e a resposta é a dica
      // tática contra ele.
      await command('/hint', /Anomalia|Dica tática/)
      await command('/preview gabumon', /Prévia do Parceiro — Gabumon/)
      await command('/digidex', /Página 1\//)
      // /train e /anomaly dependem do estado deixado pelos passos anteriores
      // (batalha pode subir de nível e dar +1 carga; estresse/trava mudam a
      // resposta; spawn manual tem cooldown de 8s) — todas são respostas
      // legítimas do comando, não ausência de resposta.
      await command('/train atk', /não possui cargas de treino|treinou|teto de treinamento|Estresse máximo|interações com ele ficam travadas/)
      await command('/event', /Micro-Evento|Aguarde|cooldown/i)
      await command('/anomaly', /Anomalia Digital detectada|Anomalia Digital ativa|Aguarde \d+s antes de detectar outra Anomalia/)
    })

    await step('DigiBot: fechar e reabrir mantém parceiro, apelido e saldo', async () => {
      const before = await bits()
      await dialog.getByLabel('Fechar', { exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
      await openDigibot()
      await dialog.getByRole('heading', { name: 'Agumon', exact: true }).waitFor()
      await dialog.getByText(/“Explorador E2E”/).first().waitFor()
      assert.equal(await bits(), before)
      await dialog.getByLabel('Fechar', { exact: true }).click()
      await dialog.waitFor({ state: 'hidden' })
    })

    // ---- Editor de espaço (mesma usuária, espaço solo novo) ----
    const canvasPoint = async (fx, fy) => {
      const box = await ana.locator('main canvas').first().boundingBox()
      assert.ok(box, 'canvas do mapa visível')
      return { x: box.x + box.width * fx, y: box.y + box.height * fy }
    }
    const editorTab = name => ana.getByRole('tab', { name, exact: true })
    const undoButton = () => ana.getByRole('button', { name: 'Desfazer', exact: true })
    const redoButton = () => ana.getByRole('button', { name: 'Refazer', exact: true })

    await step('editor: criar espaço solo, abrir Editar Espaço e as 4 abas têm conteúdo', async () => {
      await ana.getByLabel('Nome do espaço', { exact: true }).fill('Editor Telas E2E')
      await clickName(ana, 'Criar espaço')
      await ana.getByRole('button', { name: 'Mapa 2D', exact: true }).waitFor({ timeout: 60000 })
      await dismissDmAlert(ana)
      await clickName(ana, 'Editar Espaço')
      await ana.getByText('Editor de Espaço', { exact: true }).waitFor()
      assert.equal(await undoButton().isDisabled(), true, 'histórico começa vazio')
      const contents = {
        'Mobília': () => ana.getByRole('button', { name: /Criar elemento/ }).first().waitFor(),
        'Pisos': () => ana.getByRole('button', { name: /Criar elemento/ }).first().waitFor(),
        'Zonas': () => ana.getByText('Demarcar Nova Sala / Zona', { exact: true }).waitFor(),
        'Casas': () => ana.getByText(/Modelos de Casa \(\d+\)/).waitFor(),
      }
      for (const [tab, check] of Object.entries(contents)) {
        await editorTab(tab).click()
        await ana.waitForFunction(label => [...document.querySelectorAll('[role="tab"]')]
          .some(item => item.textContent.trim() === label && item.getAttribute('aria-selected') === 'true'), tab)
        await check()
      }
      await editorTab('Mobília').click()
    })

    await step('editor mobília: selecionar, girar com R, colocar, menu, desfazer/refazer e apagar', async () => {
      // Cards do catálogo são div[title="Nome (WxH tiles • ...)"].
      const card = ana.locator('div[title*="tiles"]').first()
      await card.scrollIntoViewIfNeeded()
      // Tenta pontos livres do canvas: se o clique cair num móvel já
      // existente ele só seleciona (histórico continua vazio) e tentamos o
      // próximo ponto, reselecionando o card.
      let placedAt = null
      for (const [fx, fy] of [[0.30, 0.55], [0.24, 0.42], [0.38, 0.62], [0.18, 0.62]]) {
        await card.click()
        await ana.getByText(/Frente|Esquerda|Costas|Direita/).first().waitFor()
        if (!placedAt) {
          const direction = await ana.getByText(/⬇️ Frente|⬅️ Esquerda|⬆️ Costas|➡️ Direita/).first().innerText()
          await ana.keyboard.press('r')
          await ana.waitForFunction(previous => {
            const badge = [...document.querySelectorAll('span')]
              .find(item => /Frente|Esquerda|Costas|Direita/.test(item.textContent) && item.textContent.length < 20)
            return badge && badge.textContent.trim() !== previous.trim()
          }, direction)
        }
        const point = await canvasPoint(fx, fy)
        await ana.mouse.click(point.x, point.y)
        const placed = await ana.waitForFunction(() => {
          const undo = document.querySelector('button[aria-label="Desfazer"]')
          return undo && !undo.disabled
        }, null, { timeout: 5000 }).then(() => true).catch(() => false)
        if (placed) { placedAt = point; break }
        await ana.keyboard.press('Escape')
      }
      assert.ok(placedAt, 'móvel colocado no canvas (histórico registrou)')
      // O menu do móvel pode já abrir ao colocar; senão, clicar nele abre.
      // Ao selecionar clicando, o botão vira 'Arraste no mapa' (modo mover).
      const moveButton = ana.getByRole('button', { name: /^(Mover|Arraste no mapa)$/ })
      if (!await moveButton.isVisible().catch(() => false)) {
        await ana.mouse.click(placedAt.x, placedAt.y)
      }
      await moveButton.waitFor()
      await ana.getByRole('button', { name: /Girar/ }).first().click()
      await ana.keyboard.press('Escape')
      await ana.getByRole('button', { name: /^(Mover|Arraste no mapa)$/ }).waitFor({ state: 'hidden' })
      // Desfazer (Ctrl+Z) e refazer (Ctrl+Y) pelo histórico do editor.
      await ana.keyboard.press('Control+z')
      await ana.waitForFunction(() => !document.querySelector('button[aria-label="Refazer"]')?.disabled)
      await ana.keyboard.press('Control+y')
      await ana.waitForFunction(() => document.querySelector('button[aria-label="Refazer"]')?.disabled
        && !document.querySelector('button[aria-label="Desfazer"]')?.disabled)
      // Apagar pelo menu do móvel pede confirmação (C4): cancelar mantém
      // o móvel selecionado; confirmar apaga e o histórico registra.
      if (!await ana.getByRole('button', { name: 'Apagar', exact: true }).isVisible().catch(() => false)) {
        await ana.mouse.click(placedAt.x, placedAt.y)
      }
      await ana.getByRole('button', { name: 'Apagar', exact: true }).click()
      await ana.getByText(/Apagar ".*" do mapa\?/).waitFor()
      await clickName(ana, 'Cancelar')
      await ana.getByText(/Apagar ".*" do mapa\?/).waitFor({ state: 'hidden' })
      await ana.getByRole('button', { name: /^(Mover|Arraste no mapa)$/ }).waitFor()
      await ana.getByRole('button', { name: 'Apagar', exact: true }).click()
      await ana.getByText(/Apagar ".*" do mapa\?/).waitFor()
      await clickName(ana, 'Apagar móvel')
      await ana.getByRole('button', { name: /^(Mover|Arraste no mapa)$/ }).waitFor({ state: 'hidden' })
      await ana.keyboard.press('Control+z')
      await ana.waitForFunction(() => !document.querySelector('button[aria-label="Refazer"]')?.disabled)
    })

    await step('editor pisos: selecionar piso, pintar arrastando e apagar com a borracha', async () => {
      await editorTab('Pisos').click()
      const floorCard = ana.locator('div[title].cursor-pointer').nth(1)
      const floorName = await floorCard.getAttribute('title')
      await floorCard.click()
      await ana.getByText(/Clique e arraste para pintar o piso/).waitFor()
      if (floorName) await ana.getByText(floorName, { exact: true }).first().waitFor()
      const from = await canvasPoint(0.28, 0.72)
      const to = await canvasPoint(0.46, 0.72)
      await ana.mouse.move(from.x, from.y)
      await ana.mouse.down()
      await ana.mouse.move(to.x, to.y, { steps: 10 })
      await ana.mouse.up()
      await ana.waitForFunction(() => !document.querySelector('button[aria-label="Desfazer"]')?.disabled)
      await ana.getByRole('button', { name: /Apagar Piso/ }).click()
      await ana.getByRole('button', { name: /Borracha: Piso/ }).waitFor()
      const middle = await canvasPoint(0.37, 0.72)
      await ana.mouse.click(middle.x, middle.y)
      // Desliga a borracha para não vazar para a aba Zonas.
      await ana.getByRole('button', { name: /Borracha: Piso/ }).click()
      await ana.getByRole('button', { name: /Apagar Piso/ }).waitFor()
    })

    await step('editor zonas: criar zona nomeada (snapshot) e excluir pela aba', async () => {
      await editorTab('Zonas').click()
      await ana.getByPlaceholder(/Ex: Sala de Reunião/).fill('Zona Telas E2E')
      const walls = ana.getByRole('checkbox', { name: /Construir Paredes/ })
      if (await walls.isChecked().catch(() => false)) await walls.uncheck()
      const from = await canvasPoint(0.42, 0.24)
      const to = await canvasPoint(0.58, 0.42)
      await ana.mouse.move(from.x, from.y)
      await ana.mouse.down()
      await ana.mouse.move(to.x, to.y, { steps: 10 })
      await ana.mouse.up()
      await ana.waitForFunction(() => window.liraE2E.snapshot().zones
        .some(zone => zone.name === 'Zona Telas E2E'), null, { timeout: 30000 })
      await ana.getByText('Zona Telas E2E', { exact: true }).first().waitFor()
      // Excluir zona pede confirmação (C4): cancelar mantém a zona;
      // confirmar exclui.
      await ana.getByTitle('Excluir Zona', { exact: true }).first().click()
      await ana.getByText('Excluir a zona "Zona Telas E2E"?', { exact: true }).waitFor()
      await clickName(ana, 'Cancelar')
      await ana.getByText('Excluir a zona "Zona Telas E2E"?', { exact: true }).waitFor({ state: 'hidden' })
      assert.ok((await snapshot()).zones.some(zone => zone.name === 'Zona Telas E2E'),
        'cancelar a confirmação mantém a zona')
      await ana.getByTitle('Excluir Zona', { exact: true }).first().click()
      await ana.getByText('Excluir a zona "Zona Telas E2E"?', { exact: true }).waitFor()
      await clickName(ana, 'Excluir zona')
      await ana.waitForFunction(() => !window.liraE2E.snapshot().zones
        .some(zone => zone.name === 'Zona Telas E2E'), null, { timeout: 30000 })
      assert.ok(!(await snapshot()).zones.some(zone => zone.name === 'Zona Telas E2E'))
    })

    await step('editor casas: colocar modelo no mapa, entrar no interior e voltar', async () => {
      await ana.keyboard.press('Escape')
      await editorTab('Casas').click()
      await ana.getByText(/Casas no Mapa \(\d+\)/).waitFor()
      const housesCount = async () => {
        const match = (await ana.locator('body').textContent()).match(/Casas no Mapa \((\d+)\)/)
        assert.ok(match, 'contagem de casas no mapa visível')
        return Number(match[1])
      }
      const before = await housesCount()
      const model = ana.locator('div[title*="Interior padrão"]').first()
      await model.scrollIntoViewIfNeeded()
      let placed = false
      for (const [fx, fy] of [[0.20, 0.30], [0.30, 0.22], [0.16, 0.48], [0.40, 0.30]]) {
        await model.click()
        const point = await canvasPoint(fx, fy)
        await ana.mouse.click(point.x, point.y)
        placed = await ana.waitForFunction(expected => {
          const match = document.body.textContent.match(/Casas no Mapa \((\d+)\)/)
          return match && Number(match[1]) === expected
        }, before + 1, { timeout: 5000 }).then(() => true).catch(() => false)
        if (placed) break
        await ana.keyboard.press('Escape')
      }
      assert.ok(placed, 'casa colocada no mapa')
      assert.equal(await housesCount(), before + 1)
      await ana.getByTitle('Entrar no interior desta casa', { exact: true }).last().click()
      await ana.getByText('Editor de Casa', { exact: true }).waitFor({ timeout: 30000 })
      await ana.getByRole('button', { name: /Voltar ao Mapa/ }).first().click()
      await ana.getByText('Editor de Espaço', { exact: true }).waitFor({ timeout: 30000 })
      // Remover casa posicionada pede confirmação (C4): cancelar mantém a
      // contagem; confirmar remove a casa colocada neste passo.
      await editorTab('Casas').click()
      await ana.getByTitle('Remover esta casa do mapa', { exact: true }).last().click()
      await ana.getByText(/Remover a casa ".*" do mapa\?/).waitFor()
      await clickName(ana, 'Cancelar')
      await ana.getByText(/Remover a casa ".*" do mapa\?/).waitFor({ state: 'hidden' })
      assert.equal(await housesCount(), before + 1,
        'cancelar a confirmação mantém a casa no mapa')
      await ana.getByTitle('Remover esta casa do mapa', { exact: true }).last().click()
      await ana.getByText(/Remover a casa ".*" do mapa\?/).waitFor()
      await clickName(ana, 'Remover casa')
      await ana.waitForFunction(expected => {
        const match = document.body.textContent.match(/Casas no Mapa \((\d+)\)/)
        return match && Number(match[1]) === expected
      }, before, { timeout: 30000 })
    })

    await step('editor: Limpar Espaço pede confirmação e cancelar mantém o mapa', async () => {
      const housesBefore = (await ana.locator('body').innerText()).match(/Casas no Mapa \((\d+)\)/)?.[1]
      await ana.getByRole('button', { name: /Limpar Espaço/ }).click()
      await ana.getByText('Limpar Espaço de Trabalho', { exact: true }).waitFor()
      await ana.getByRole('button', { name: 'Limpar Tudo', exact: true }).waitFor()
      await clickName(ana, 'Cancelar')
      await ana.getByText('Limpar Espaço de Trabalho', { exact: true }).waitFor({ state: 'hidden' })
      if (housesBefore) {
        await editorTab('Casas').click()
        await ana.getByText(`Casas no Mapa (${housesBefore})`, { exact: true }).waitFor()
      }
    })

    await step('editor estúdio: Criar elemento abre o Estúdio de Elementos, abas alternam e fechar sem salvar', async () => {
      await editorTab('Mobília').click()
      await ana.getByRole('button', { name: /Criar elemento/ }).first().click()
      const studio = ana.getByRole('dialog', { name: 'Estúdio de Elementos' })
      await studio.waitFor({ timeout: 30000 })
      for (const tab of ['Importar e recortar', 'Montagem e colisão', 'Desenhar']) {
        await studio.getByRole('tab', { name: tab, exact: true }).click()
        await ana.waitForFunction(label => [...document.querySelectorAll('[aria-label="Ferramentas do estúdio"] [role="tab"]')]
          .some(item => item.textContent.trim() === label && item.getAttribute('aria-selected') === 'true'), tab)
      }
      await studio.getByRole('button', { name: 'Cancelar', exact: true }).click()
      await studio.waitFor({ state: 'hidden', timeout: 30000 })
    })

    await step('editor: fechar o editor e sair do espaço com confirmação', async () => {
      await ana.getByTitle('Fechar editor', { exact: true }).click()
      await editorTab('Mobília').waitFor({ state: 'hidden' })
      const editButton = ana.getByRole('button', { name: 'Editar Espaço', exact: true })
      await editButton.waitFor()
      assert.equal(await editButton.getAttribute('aria-pressed'), 'false')
      // Aviso "Espaço Salvo!" é sr-only/temporário: registra se aparecer,
      // sem falhar a suíte se o autosave já tiver expirado.
      const saved = await ana.getByRole('status').filter({ hasText: 'Espaço Salvo!' })
        .waitFor({ timeout: 5000 }).then(() => true).catch(() => false)
      t.diagnostic(`aviso Espaço Salvo visível ao fechar: ${saved}`)
      await leaveSpace(ana)
    })

    assert.deepEqual(system.users.flatMap(user => user.errors), [])
    assert.deepEqual(system.users.flatMap(user => user.logs.filter(line => /handler failed for|Invalid network message/.test(line))), [])
    failed = steps.some(step => !step.passed)
  } finally {
    await writeFile(`${system.output}/report.json`, JSON.stringify({ passed: !failed, runtime: system.engine,
      instances: system.users.map(user => user.native), steps }, null, 2))
    t.diagnostic(`Relatório e traces: ${system.output}`)
    await system.close(failed)
  }
})
