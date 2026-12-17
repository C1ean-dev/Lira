import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { localSystem } from './e2e/local-system.mjs'
import { clickName, dismissDmAlert, leaveSpace } from './e2e/telas-helpers.mjs'

// Telas de um único usuário (Ana): lobby (Adicionar sala/Hub/Salas Salvas/Amigos),
// perfil, avatar, configurações (5 abas, conta deslogado), transcrições e o
// ciclo criar espaço solo -> sair -> duplicar/renomear/exportar/excluir a
// cópia nas Salas Salvas. Seletores reaproveitados da exploração manual
// clicada (docs/exploracao-e2e.md, bloco 1) e conferidos nos componentes
// quando a exploração falhou (medalhas, Atlas, Criar Novo). Nenhum passo usa
// rede real, conta real ou compra: o harness bloqueia a rede externa, o
// clipboard é falso e a conta só exercita validações deslogado com e-mail
// example.invalid. Cada passo fecha os diálogos que abriu e volta ao lobby
// limpo, para poder falhar sem derrubar os seguintes por estado residual.
test('um usuário navega pelas telas do lobby, perfil, avatar e configurações', {
  skip: process.env.LIRA_RUN_SYSTEM_E2E !== '1', timeout: 900000,
}, async t => {
  const system = await localSystem({ suite: 'telas-single' })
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

  // ---- helpers locais (só estado visível; sem sleep fixo) ----
  const bodyHas = (pattern, timeout = 15000) => ana.waitForFunction(
    source => new RegExp(source, 'i').test(document.body.innerText),
    pattern.source, { timeout })
  const lobbyTab = name => ana.getByRole('tab', { name }).click()
  async function openProfile() {
    await ana.getByRole('button', { name: /^Editar perfil de / }).click()
    await ana.getByLabel('Fechar perfil', { exact: true }).waitFor()
  }
  async function closeProfile() {
    await ana.getByLabel('Fechar perfil', { exact: true }).click()
    await ana.getByLabel('Fechar perfil', { exact: true }).waitFor({ state: 'hidden' })
  }
  const avatarDialog = () => ana.getByRole('dialog', { name: 'Editar Avatar' })
  async function ensureAvatarOpen() {
    if (await avatarDialog().isVisible().catch(() => false)) return
    await ana.getByTitle('Personalizar Avatar Pixel Art').click()
    await avatarDialog().waitFor()
  }
  // Botões do avatar ficam dentro do diálogo com rolagem e há textos iguais
  // em painéis ocultos: clicar escopado no diálogo e rolar até o botão.
  async function clickAvatar(name) {
    const button = avatarDialog().getByRole('button', { name, exact: true }).filter({ visible: true }).first()
    await button.scrollIntoViewIfNeeded()
    await button.click()
  }
  async function closeAvatarCancelando() {
    await clickName(ana, 'Cancelar')
    await avatarDialog().waitFor({ state: 'hidden' })
  }
  const configDialog = () => ana.getByRole('dialog', { name: 'Configurações do Espaço' })
  async function ensureConfigOpen(tabName) {
    if (!await configDialog().isVisible().catch(() => false)) {
      await ana.getByLabel('Configurações', { exact: true }).click()
      await configDialog().waitFor()
    }
    if (tabName) await ana.getByRole('tab', { name: tabName, exact: true }).click()
  }
  // Alterna um switch e restaura, conferindo aria-checked nos dois sentidos.
  async function toggleSwitchRestore(name) {
    const sw = ana.getByRole('switch', { name, exact: true })
    await sw.scrollIntoViewIfNeeded()
    const before = await sw.getAttribute('aria-checked')
    await sw.click()
    await ana.waitForFunction(
      ([label, expected]) => document.querySelector(`[role="switch"][aria-label="${label}"]`)
        ?.getAttribute('aria-checked') === expected,
      [name, String(before !== 'true')], { timeout: 10000 })
    await sw.click()
    await ana.waitForFunction(
      ([label, expected]) => document.querySelector(`[role="switch"][aria-label="${label}"]`)
        ?.getAttribute('aria-checked') === expected,
      [name, before], { timeout: 10000 })
  }

  try {
    // ---------- 1. Lobby / Adicionar sala ----------
    await step('lobby conectar: nickname edita e preserva, código inválido mostra erro e fica no lobby, colar com clipboard vazio não quebra', async () => {
      const nick = ana.getByLabel('Seu Nickname')
      assert.equal(await nick.inputValue(), 'Ana E2E')
      await nick.fill('Ana Exploradora')
      assert.equal(await nick.inputValue(), 'Ana Exploradora')
      await nick.fill('Ana E2E')
      assert.equal(await nick.inputValue(), 'Ana E2E')

      await ana.getByLabel('Código da sala').fill('CODIGO-INVALIDO-123')
      await clickName(ana, 'Entrar na sala')
      // Erro de validação aparece (role=alert) e o lobby continua aberto.
      await ana.waitForFunction(() => [...document.querySelectorAll('[role="alert"]')]
        .some(el => /código|convite|inválid|não/i.test(el.textContent || '')), null, { timeout: 30000 })
      await nick.waitFor()
      assert.equal(await ana.getByRole('button', { name: 'Mapa 2D' }).count(), 0)

      // Clipboard falso do harness começa vazio: colar não altera o campo.
      await clickName(ana, 'Colar código')
      // Leitura do clipboard é assíncrona e, vazia, não muda estado algum
      // para esperar; aguardar um instante e confirmar o campo intacto.
      await ana.waitForTimeout(500)
      assert.equal(await ana.getByLabel('Código da sala').inputValue(), 'CODIGO-INVALIDO-123')
      await ana.getByLabel('Código da sala').fill('')
    })

    // ---------- 2. Hub ----------
    await step('hub: aba Salas Disponíveis, atualizar, busca sem resultado mostra vazio, limpar restaura e código inválido não sai do lobby', async () => {
      await lobbyTab(/Salas Disponíveis/)
      await ana.getByRole('heading', { name: /Hub de Salas Públicas/ }).waitFor()
      await bodyHas(/Nenhuma sala pública aberta no momento/)
      await clickName(ana, 'Atualizar')
      await bodyHas(/Nenhuma sala pública aberta no momento/)

      const search = ana.getByPlaceholder(/Buscar por nome da sala/)
      await search.fill('sala-que-nao-existe-xyz')
      await bodyHas(/Nenhuma sala encontrada com esses termos/)
      await ana.getByTitle('Limpar pesquisa').click()
      assert.equal(await search.inputValue(), '')
      await bodyHas(/Nenhuma sala pública aberta no momento/)

      await search.fill('XYZ123')
      await ana.getByRole('button', { name: 'Entrar', exact: true }).first().click()
      await ana.getByRole('alert').filter({ hasText: /Não encontramos esta sala pública/ }).waitFor()
      await ana.getByRole('heading', { name: /Hub de Salas Públicas/ }).waitFor()
      assert.equal(await ana.getByRole('tab', { name: /Salas Disponíveis/ }).getAttribute('aria-selected'), 'true')
      await search.fill('')
      await lobbyTab('Adicionar sala')
      await ana.getByLabel('Seu Nickname').waitFor()
    })

    // ---------- 3. Salas Salvas (inicial) ----------
    await step('salas salvas: estado inicial visível e importar abre o seletor de arquivo sem selecionar nada', async () => {
      await lobbyTab(/Salas Salvas/)
      await ana.getByText('Meus Espaços & Salas Salvas', { exact: true }).waitFor()
      // Perfil novo não vem vazio: o espaço embutido "Vila friends" é
      // instalado na primeira abertura, então o estado vazio
      // ("Nenhum ambiente salvo") só aparece se ele for excluído — o que
      // esta suíte não faz. Aceita qualquer um dos dois estados iniciais.
      await bodyHas(/Nenhum ambiente salvo|Vila friends/)
      const chooserPromise = ana.waitForEvent('filechooser', { timeout: 15000 })
      await clickName(ana, 'Importar')
      const chooser = await chooserPromise
      assert.ok(chooser, 'Importar deveria abrir o seletor de arquivo')
      // Cancelar sem arquivo: não chamar setFiles deixa a lista como está.
      await ana.getByText('Meus Espaços & Salas Salvas', { exact: true }).waitFor()
      await lobbyTab('Adicionar sala')
    })

    // ---------- 4. Amigos ----------
    await step('amigos no lobby: lista vazia, busca sem resultado e adicionar Bruno E2E abre o chat local', async () => {
      await lobbyTab(/Amigos/)
      await ana.getByRole('heading', { name: 'Sua lista de amigos está vazia' }).waitFor()
      const search = ana.getByPlaceholder(/Buscar amigos/)
      await search.fill('ninguem-xyz')
      await ana.getByRole('heading', { name: 'Sua lista de amigos está vazia' }).waitFor()
      await search.fill('')

      await clickName(ana, 'Adicionar amigo')
      await ana.getByPlaceholder(/Digite o nome ou apelido do amigo/).fill('Bruno E2E')
      await clickName(ana, 'Enviar solicitação')
      // A conversa e a prévia na barra lateral mostram a mesma mensagem.
      const dm = ana.getByPlaceholder(/Mensagem para Bruno/)
      await dm.waitFor({ timeout: 30000 })
      await dm.fill('Oi Bruno (teste local)')
      await dm.press('Enter')
      await ana.getByRole('region', { name: /Conversa direta com Bruno/ })
        .getByText('Oi Bruno (teste local)', { exact: true }).waitFor()
      await dismissDmAlert(ana)
      // Dispensar o alerta pode deixar o cursor sobre a versão e abrir as novidades.
      await dm.hover()
      await ana.getByRole('tooltip').filter({ hasText: /Últimas Alterações|Novidades da Atualização/ }).waitFor({ state: 'hidden' })
      await ana.getByRole('button', { name: 'Fechar conversa', exact: true }).click()
      await dm.waitFor({ state: 'hidden' })
      await dismissDmAlert(ana)
      await lobbyTab('Adicionar sala')
      await ana.getByLabel('Seu Nickname').waitFor()
    })

    // ---------- 5. Perfil ----------
    await step('perfil: bio salva e persiste ao reabrir, nota privada persiste', async () => {
      await openProfile()
      await ana.getByText('Clique para adicionar uma bio...', { exact: true }).click()
      await ana.getByPlaceholder('Escreva algo sobre você...').fill('Bio das telas E2E.')
      await clickName(ana, 'Salvar bio')
      await ana.getByText('Bio das telas E2E.', { exact: true }).waitFor()
      const nota = ana.getByPlaceholder('Clique para adicionar uma nota')
      await nota.scrollIntoViewIfNeeded()
      await nota.fill('nota privada das telas')
      await nota.blur()
      await closeProfile()

      await openProfile()
      await ana.getByText('Bio das telas E2E.', { exact: true }).waitFor()
      assert.equal(await ana.getByPlaceholder('Clique para adicionar uma nota').inputValue(), 'nota privada das telas')
      await closeProfile()
    })

    await step('perfil: abas Mural e Atividade, adicionar jogo do catálogo e remover', async () => {
      await openProfile()
      await clickName(ana, 'Atividade')
      await ana.getByPlaceholder(/Buscar jogo/).waitFor({ state: 'hidden' })
      await clickName(ana, 'Mural')
      const search = ana.getByPlaceholder(/Buscar jogo/)
      await search.scrollIntoViewIfNeeded()
      await search.fill('Minecraft')
      await ana.getByTitle(/Minecraft —/).first().click()
      await bodyHas(/1\s*\/\s*16/)
      // C4: "Limpar" do mural pede confirmação; cancelar mantém o jogo.
      await ana.getByRole('button', { name: 'Limpar', exact: true }).click()
      await ana.getByText('Limpar o mural de jogos?', { exact: true }).waitFor()
      await clickName(ana, 'Cancelar')
      await ana.getByText('Limpar o mural de jogos?', { exact: true }).waitFor({ state: 'hidden' })
      await bodyHas(/1\s*\/\s*16/)
      await ana.getByRole('button', { name: 'Limpar', exact: true }).click()
      await ana.getByText('Limpar o mural de jogos?', { exact: true }).waitFor()
      await clickName(ana, 'Limpar mural')
      await bodyHas(/0\s*\/\s*16/)
      await search.fill('')
      await closeProfile()
    })

    await step('perfil: editor de foto e borda troca borda e status e conclui', async () => {
      await openProfile()
      await ana.getByLabel('Editar foto e borda da imagem', { exact: true }).click()
      await ana.getByText('Foto, Borda & Status', { exact: true }).waitFor()
      await clickName(ana, 'Cristal Glacial')
      const status = ana.getByRole('button', { name: /Em foco/ })
      await status.scrollIntoViewIfNeeded()
      await status.click()
      await ana.waitForFunction(() => [...document.querySelectorAll('button[aria-pressed="true"]')]
        .some(el => el.textContent.includes('Em foco')), null, { timeout: 10000 })
      await clickName(ana, 'Concluir')
      await ana.getByText('Foto, Borda & Status', { exact: true }).waitFor({ state: 'hidden' })
      await closeProfile()
    })

    await step('perfil: editor de banner e barra de perfil abrem e concluem', async () => {
      await openProfile()
      await ana.getByLabel('Editar banner', { exact: true }).click()
      await ana.getByText('Banner & Tema do Cartão', { exact: true }).waitFor()
      await clickName(ana, 'Concluir')
      await ana.getByText('Banner & Tema do Cartão', { exact: true }).waitFor({ state: 'hidden' })

      await ana.getByLabel('Editar barra de perfil', { exact: true }).click()
      await ana.getByText('Barra de Perfil (Nameplate)', { exact: true }).waitFor()
      await clickName(ana, 'Concluir')
      await ana.getByText('Barra de Perfil (Nameplate)', { exact: true }).waitFor({ state: 'hidden' })
      await closeProfile()
    })

    await step('perfil: medalhas seleciona, limpar todas e conclui', async () => {
      await openProfile()
      // Título exato do botão quando não há medalha equipada; na exploração
      // o clique pelo texto "Medalhas" não achou o botão.
      const medalsButton = ana.getByTitle(/Escolher medalhas|Clique para editar medalhas/).first()
      await medalsButton.scrollIntoViewIfNeeded()
      await medalsButton.click()
      await ana.getByText('Medalhas do Perfil', { exact: true }).waitFor()
      // Estado inicial pode vir com medalha equipada: zera antes de medir.
      if (await ana.getByRole('button', { name: 'Limpar todas', exact: true }).count()) {
        await clickName(ana, 'Limpar todas')
        await ana.getByText('Limpar todas as medalhas?', { exact: true }).waitFor()
        await clickName(ana, 'Limpar medalhas')
      }
      await bodyHas(/Equipadas:\s*0\/8/)
      await ana.getByRole('button', { name: /Pioneiro Lira/ }).click()
      await bodyHas(/Equipadas:\s*1\/8/)
      // C4: "Limpar todas" pede confirmação; cancelar mantém a medalha.
      await clickName(ana, 'Limpar todas')
      await ana.getByText('Limpar todas as medalhas?', { exact: true }).waitFor()
      await clickName(ana, 'Cancelar')
      await ana.getByText('Limpar todas as medalhas?', { exact: true }).waitFor({ state: 'hidden' })
      await bodyHas(/Equipadas:\s*1\/8/)
      await clickName(ana, 'Limpar todas')
      await ana.getByText('Limpar todas as medalhas?', { exact: true }).waitFor()
      await clickName(ana, 'Limpar medalhas')
      await bodyHas(/Equipadas:\s*0\/8/)
      await clickName(ana, 'Concluir')
      await ana.getByText('Medalhas do Perfil', { exact: true }).waitFor({ state: 'hidden' })
      await closeProfile()
    })

    // ---------- 6. Avatar ----------
    await step('avatar: categorias Personagem, Aura, Passos, Pet e Config, e combinação aleatória', async () => {
      await ensureAvatarOpen()
      await clickName(ana, 'Aura')
      await ana.getByText('Criar Aura', { exact: true }).waitFor()
      await clickName(ana, 'Passos')
      await ana.getByText('Criar Passo', { exact: true }).waitFor()
      await clickName(ana, 'Pet / Mascote')
      await bodyHas(/Criar Pet|Nenhum/)
      await clickName(ana, 'Config. de Perfil')
      await bodyHas(/Abrir Perfil Interativo|Carregar Imagem|Trocar Imagem/)
      await clickAvatar('Personagem')
      await ana.getByText('Fatiar Imagem', { exact: true }).waitFor()
      // Dois previews (mobile/desktop): o visível neste viewport é o último.
      const dice = avatarDialog().getByTitle(/Aleatória|Dados/).filter({ visible: true }).first()
      await dice.scrollIntoViewIfNeeded().catch(() => {})
      await dice.click()
      await avatarDialog().waitFor()
      // Não fecha aqui: os próximos passos do avatar reaproveitam o diálogo
      // (ensureAvatarOpen reabre se algum subeditor fechar tudo).
    })

    await step('avatar aura: criar aura abre o criador de efeito e cancelar volta sem criar', async () => {
      await ensureAvatarOpen()
      await clickName(ana, 'Aura')
      await clickName(ana, 'Criar Aura')
      const name = ana.getByPlaceholder('Ex.: Chama Roxa, Raio Solar...')
      await name.waitFor()
      await name.fill('Aura Descartada E2E')
      // O rodapé do avatar também tem "Cancelar"; o do criador é o último.
      await ana.getByRole('button', { name: 'Cancelar', exact: true }).last().click()
      await name.waitFor({ state: 'hidden' })
      await avatarDialog().waitFor()
      assert.equal(await ana.getByText('Aura Descartada E2E', { exact: true }).count(), 0)
    })

    await step('avatar passos: criar passo e aplicar lista o efeito pelo nome', async () => {
      await ensureAvatarOpen()
      await clickName(ana, 'Passos')
      await clickName(ana, 'Criar Passo')
      const name = ana.getByPlaceholder('Ex.: Passos de Fogo...')
      await name.waitFor()
      await name.fill('Passo Telas E2E')
      await clickName(ana, 'Criar e aplicar')
      await ana.getByText('Passo Telas E2E', { exact: true }).waitFor()
    })

    await step('avatar personagem: fatiar imagem abre o fatiador e fecha sem salvar', async () => {
      await ensureAvatarOpen()
      await clickAvatar('Personagem')
      // "Fatiar Imagem" abre o seletor de arquivo; o fatiador só abre com
      // uma imagem escolhida (PNG 1x1 de teste).
      const chooserPromise = ana.waitForEvent('filechooser', { timeout: 15000 })
      await clickAvatar('Fatiar Imagem')
      const chooser = await chooserPromise
      await chooser.setFiles({
        name: 'spritesheet-e2e.png', mimeType: 'image/png',
        buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'),
      })
      await bodyHas(/Fatiador com Seletor Livre/)
      await ana.getByLabel('Fechar', { exact: true }).last().click()
      await ana.waitForFunction(() => !/Fatiador com Seletor Livre/.test(document.body.innerText),
        null, { timeout: 15000 })
      await ensureAvatarOpen()
    })

    await step('avatar personagem: importar atlas abre e fecha sem importar', async () => {
      await ensureAvatarOpen()
      await clickAvatar('Personagem')
      await clickAvatar('Importar Atlas')
      await ana.getByRole('heading', { name: /Importar Atlas Sparrow/ }).waitFor()
      await ana.getByLabel('Fechar', { exact: true }).last().click()
      await ana.getByRole('heading', { name: /Importar Atlas Sparrow/ }).waitFor({ state: 'hidden' })
      await ensureAvatarOpen()
    })

    await step('avatar personagem: exportar atlas abre e fecha sem exportar', async () => {
      await ensureAvatarOpen()
      await clickAvatar('Personagem')
      await clickAvatar('Exportar Atlas')
      await ana.getByLabel('Buscar objeto por nome', { exact: true }).waitFor()
      await ana.getByLabel('Fechar', { exact: true }).last().click()
      await ana.getByLabel('Buscar objeto por nome', { exact: true }).waitFor({ state: 'hidden' })
      await ensureAvatarOpen()
    })

    await step('avatar personagem: criar novo abre o estúdio pixel art, fecha sem salvar e cancelar descarta o rascunho', async () => {
      await ensureAvatarOpen()
      await clickAvatar('Personagem')
      await clickAvatar('Criar Novo')
      await bodyHas(/Estúdio Pixel Art/)
      // Esc não fecha o estúdio; fechar é o Cancelar do cabeçalho.
      await ana.getByTitle('Cancelar e descartar alterações', { exact: true }).click()
      await ana.waitForFunction(() => !/Estúdio Pixel Art/.test(document.body.innerText),
        null, { timeout: 15000 })
      await ensureAvatarOpen()
      // Cancelar descarta o rascunho: renomear e cancelar não muda o lobby.
      const nameInput = avatarDialog().getByPlaceholder('Seu Nickname')
      await nameInput.fill('Nome Descartado')
      await closeAvatarCancelando()
      assert.equal(await ana.getByLabel('Seu Nickname').inputValue(), 'Ana E2E')
      await ensureAvatarOpen()
      assert.equal(await avatarDialog().getByPlaceholder('Seu Nickname').inputValue(), 'Ana E2E')
      await closeAvatarCancelando()
    })

    // ---------- 7. Configurações ----------
    await step('configurações áudio e câmera: testar câmera e parar, testar som, testar microfone e parar', async () => {
      await ensureConfigOpen('Áudio & Câmera')
      await clickName(ana, 'Testar Câmera')
      await ana.getByRole('button', { name: 'Parar Teste', exact: true }).waitFor()
      await clickName(ana, 'Parar Teste')
      await ana.getByRole('button', { name: 'Testar Câmera', exact: true }).waitFor()

      await clickName(ana, 'Testar Som')
      // O botão vira "Tocando..." e volta; esperar o estado final.
      await ana.getByRole('button', { name: 'Testar Som', exact: true }).waitFor()

      await clickName(ana, 'Testar Microfone')
      await ana.getByRole('button', { name: 'Parar Teste', exact: true }).waitFor()
      await clickName(ana, 'Parar Teste')
      await ana.getByRole('button', { name: 'Testar Microfone', exact: true }).waitFor()
    })

    await step('configurações áudio: sensibilidade manual com slider, usar sugerido, automático e efeitos sonoros ida e volta', async () => {
      await ensureConfigOpen('Áudio & Câmera')
      await clickName(ana, 'Manual')
      const slider = ana.getByRole('slider', { name: 'Limiar de Ativação Manual' })
      await slider.waitFor()
      const before = await slider.getAttribute('aria-valuenow')
      await slider.focus()
      await ana.keyboard.press('ArrowRight')
      await ana.keyboard.press('ArrowRight')
      await ana.waitForFunction(
        ([label, old]) => document.querySelector(`[role="slider"][aria-label="${label}"]`)
          ?.getAttribute('aria-valuenow') !== old,
        ['Limiar de Ativação Manual', before], { timeout: 10000 })
      const suggested = ana.getByRole('button', { name: /Usar sugerido/ }).first()
      if (await suggested.isVisible().catch(() => false)) await suggested.click()
      await clickName(ana, 'Automático')
      await slider.waitFor({ state: 'hidden' })
      await toggleSwitchRestore('Efeitos Sonoros')
    })

    await step('configurações anti-eco e DSP: RNNoise C e switches ida e volta', async () => {
      await ensureConfigOpen('Anti-Eco & DSP')
      // "Analisar Microfone" (5 s de calibração) fica fora de propósito:
      // é lento e sensível ao mic sintético; o motor e os switches cobrem a aba.
      // A main removeu o motor RNNoise Rust: só o RNNoise C existe.
      await ana.getByText('Supressão de ruído (RNNoise C)', { exact: true }).waitFor()
      assert.equal(await ana.getByRole('button', { name: /RNNoise Rust/ }).count(), 0,
        'motor RNNoise Rust não existe mais na aba')
      await toggleSwitchRestore('Supressor de Ruído DSP')
      await toggleSwitchRestore('Cancelamento de Eco Acústico (AEC)')
      await toggleSwitchRestore('Controle Automático de Ganho (AGC)')
    })

    await step('configurações sistema: switches alternam e voltam ao estado original', async () => {
      await ensureConfigOpen('Sistema & Inicialização')
      for (const name of [
        'Inicialização Automática',
        'Atualizar automaticamente ao ligar o PC',
        'Manter rodando nos ícones ocultos ao fechar (X)',
        'Minimizar para a bandeja ao clicar em minimizar',
        'Aceleração por Hardware GPU (Live & Vídeo)',
      ]) await toggleSwitchRestore(name)
      // "Ocultar para a Bandeja Agora" e "Encerrar Aplicativo
      // Completamente" não são clicados: fechariam a instância de teste.
    })

    await step('configurações manutenção: conteúdo de backup e logs visível sem executar nada', async () => {
      await ensureConfigOpen('Manutenção')
      await bodyHas(/backup/i)
      await ana.getByRole('button', { name: 'Abrir pasta de logs', exact: true }).waitFor()
    })

    await step('configurações conta deslogado: modos criar, confirmar, esqueci e voltar, mostrar e ocultar senha, login inválido mostra erro e segue deslogado', async () => {
      await ensureConfigOpen('Conta')
      const email = ana.getByLabel('E-mail', { exact: true })
      await email.waitFor({ timeout: 30000 })

      await ana.getByRole('button', { name: 'Criar conta', exact: true }).click()
      await ana.getByRole('button', { name: 'Voltar para entrar', exact: true }).waitFor()
      await ana.getByRole('button', { name: 'Voltar para entrar', exact: true }).click()
      await ana.getByRole('button', { name: 'Esqueci a senha', exact: true }).waitFor()

      await ana.getByRole('button', { name: 'Confirmar e-mail', exact: true }).click()
      await ana.getByLabel('Código', { exact: true }).waitFor()
      await ana.getByRole('button', { name: 'Voltar para entrar', exact: true }).click()

      await ana.getByRole('button', { name: 'Esqueci a senha', exact: true }).click()
      await ana.getByRole('button', { name: 'Enviar código de recuperação', exact: true }).waitFor()
      await ana.getByRole('button', { name: 'Voltar para entrar', exact: true }).click()
      await ana.getByRole('button', { name: 'Entrar', exact: true }).waitFor()

      // Só validações deslogado, com domínio reservado que nunca resolve;
      // a rede externa do harness está bloqueada de qualquer forma.
      await email.fill('teste-telas@example.invalid')
      const password = ana.getByLabel('Senha', { exact: true })
      await password.fill('senha-invalida-123')
      assert.equal(await password.getAttribute('type'), 'password')
      await ana.getByRole('button', { name: 'Mostrar senha', exact: true }).click()
      assert.equal(await password.getAttribute('type'), 'text')
      await ana.getByRole('button', { name: 'Ocultar senha', exact: true }).click()
      assert.equal(await password.getAttribute('type'), 'password')

      await ana.getByRole('button', { name: 'Entrar', exact: true }).click()
      await ana.waitForFunction(() => [...document.querySelectorAll('[role="alert"]')]
        .some(el => (el.textContent || '').trim().length > 0), null, { timeout: 30000 })
      // Segue deslogado: o formulário continua e não há "Sair da conta".
      await email.waitFor()
      assert.equal(await ana.getByRole('button', { name: 'Sair da conta', exact: true }).count(), 0)
    })

    await step('configurações: reportar problema abre, preenche título e descrição e fecha sem enviar', async () => {
      await ensureConfigOpen()
      await ana.getByRole('button', { name: /Reportar problema/ }).first().click()
      await ana.getByRole('dialog', { name: 'Reportar problema' }).waitFor()
      await ana.getByPlaceholder('Ex: DJ cortando o som após alguns minutos')
        .fill('Teste das telas E2E (não enviar)')
      await ana.getByPlaceholder(/Explique detalhadamente o que aconteceu/)
        .fill('Preenchido pela suíte E2E de telas; não enviar.')
      await ana.getByRole('button', { name: /Criar Issue no GitHub/ }).waitFor()
      // NÃO clicar em "Criar Issue no GitHub": fechar sem enviar pelo X do
      // diálogo (caminho do usuário). Escape aqui já falhou 3x no CI com o
      // diálogo aninhado nas configurações (primeiro Escape consumido sem
      // fechar; o segundo, da limpeza do harness, fechava), embora feche
      // local e no unitário dialogsBatchB, que cobre o Escape aninhado.
      await ana.getByRole('dialog', { name: 'Reportar problema' })
        .getByTitle('Fechar', { exact: true }).click()
      await ana.getByRole('dialog', { name: 'Reportar problema' }).waitFor({ state: 'hidden' })
      await configDialog().waitFor()
      await ana.getByLabel('Fechar configurações', { exact: true }).click()
      await configDialog().waitFor({ state: 'hidden' })
      await ana.getByLabel('Seu Nickname').waitFor()
    })

    // ---------- 8. Transcrições e atualização ----------
    await step('lobby: transcrições abre o painel vazio e fecha, botão de atualização mostra o estado', async () => {
      await ana.getByRole('button', { name: 'Abrir transcrições e resumo', exact: true }).click()
      await ana.getByRole('heading', { name: 'Transcrições e resumo', exact: true }).waitFor()
      await bodyHas(/Transcrições e resumos salvos/)
      await ana.keyboard.press('Escape')
      await ana.getByRole('heading', { name: 'Transcrições e resumo', exact: true }).waitFor({ state: 'hidden' })

      // Só o estado visível do botão (versão atual); sem clicar para não
      // disparar verificação de rede nem popover de instalação.
      const update = ana.getByTitle(/Versão atual do Lira: v|Verificar atualizações/)
      await update.waitFor()
      assert.match(await update.innerText(), /v\d+\.\d+\.\d+|Atualizado|Verificando|Falha/)
    })

    // ---------- 9. Espaço solo e Salas Salvas ----------
    await step('criar espaço solo, permanecer na confirmação de saída e depois desconectar de volta ao lobby', async () => {
      await lobbyTab('Adicionar sala')
      await ana.getByLabel('Nome do espaço', { exact: true }).fill('Espaço Telas E2E')
      await ana.getByRole('button', { name: 'Criar espaço', exact: true }).click()
      await ana.getByRole('button', { name: 'Mapa 2D', exact: true }).waitFor({ timeout: 60000 })

      await clickName(ana, 'Sair / Desconectar deste espaço')
      await clickName(ana, 'Permanecer no Espaço')
      await ana.getByRole('button', { name: 'Mapa 2D', exact: true }).waitFor()

      await leaveSpace(ana)
    })

    await step('salas salvas: espaço criado aparece, duplicar cria cópia e renomear a cópia', async () => {
      await lobbyTab(/Salas Salvas/)
      await ana.getByText('Espaço Telas E2E', { exact: true }).waitFor()
      // A cópia entra no topo da lista, então o primeiro card é o dela.
      const cardsBefore = await ana.getByTitle('Duplicar Espaço').count()
      await ana.getByTitle('Duplicar Espaço').first().click()
      await ana.getByText('Espaço Telas E2E (Cópia)', { exact: true }).waitFor()
      assert.equal(await ana.getByTitle('Duplicar Espaço').count(), cardsBefore + 1)

      await ana.getByTitle('Editar Nome do Espaço').first().click()
      const editing = ana.locator('input:focus')
      assert.equal(await editing.inputValue(), 'Espaço Telas E2E (Cópia)')
      await editing.fill('Cópia Telas Renomeada')
      await editing.press('Enter')
      await ana.getByText('Cópia Telas Renomeada', { exact: true }).waitFor()
      assert.equal(await ana.getByText('Espaço Telas E2E (Cópia)', { exact: true }).count(), 0)
    })

    await step('salas salvas: exportar a cópia gera o download do arquivo do espaço', async () => {
      await lobbyTab(/Salas Salvas/)
      await ana.getByText('Cópia Telas Renomeada', { exact: true }).waitFor()
      // Download blob no Electron não emite o evento 'download' do
      // Playwright: intercepta o will-download da sessão (mesmo padrão do
      // system.e2e) e salva no cwd isolado da instância.
      const { desktop, native } = system.users[0]
      const savePath = `${native.cwd}/espaco-exportado.lira-space.json.gz`
      const download = await desktop.evaluateHandle(({ BrowserWindow }, savePath) => {
        const session = BrowserWindow.getAllWindows()[0].webContents.session
        const result = new Promise(resolve => {
          const timer = setTimeout(() => resolve({ state: 'timeout' }), 30000)
          session.once('will-download', (_event, item) => {
            const filename = item.getFilename()
            item.setSavePath(savePath)
            item.once('done', (_event, state) => {
              clearTimeout(timer)
              resolve({ filename, state })
            })
          })
        })
        return { result }
      }, savePath)
      try {
        await ana.getByTitle('Exportar Espaço (.lira-space.json.gz)').first().click()
        const done = await download.evaluate(handle => handle.result)
        assert.equal(done.state, 'completed')
        assert.match(done.filename, /lira-space/)
      } finally {
        await download.dispose()
      }
    })

    await step('salas salvas: excluir a cópia pede confirmação, exclui e o original permanece', async () => {
      await lobbyTab(/Salas Salvas/)
      await ana.getByText('Cópia Telas Renomeada', { exact: true }).waitFor()
      await ana.getByTitle('Excluir Espaço', { exact: true }).first().click()
      // Excluir pede confirmação ("Excluir Espaço Salvo"); confirmar só a
      // exclusão da cópia de teste criada nesta suíte.
      await ana.getByText('Excluir Espaço Salvo', { exact: true }).waitFor()
      await ana.getByRole('button', { name: 'Excluir Espaço', exact: true }).click()
      await ana.getByText('Cópia Telas Renomeada', { exact: true }).waitFor({ state: 'hidden' })
      await ana.getByText('Espaço Telas E2E', { exact: true }).waitFor()
      await lobbyTab('Adicionar sala')
      await ana.getByLabel('Seu Nickname').waitFor()
    })

    await step('layout da tela inicial: alterna para o layout antigo ao lado da versão e volta ao novo layout', async () => {
      await clickName(ana, 'Voltar ao layout antigo')
      await ana.getByRole('tab', { name: /Conectar/ }).waitFor()
      await ana.getByRole('tab', { name: /Salas Disponíveis \(Hub\)/ }).waitFor()
      await ana.getByRole('tab', { name: /Amigos/ }).waitFor()
      await ana.getByRole('tab', { name: /Salas Salvas/ }).waitFor()
      await clickName(ana, 'Usar novo layout')
      await ana.getByRole('tablist', { name: 'Início e salas' }).waitFor()
      await ana.getByRole('button', { name: 'Voltar ao layout antigo', exact: true }).waitFor()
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
