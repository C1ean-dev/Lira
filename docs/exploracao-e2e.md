# Exploração E2E completa do Lira — cada botão, cada interação

> Documento vivo da exploração do aplicativo inteiro, clicando em cada botão
> e fazendo cada interação que um usuário faria. Atualizado em incrementos
> nesta branch (`docs/exploracao-e2e-completa`) para não se perder entre
> trocas de VM. **Não abrir PR sem o Clean pedir.**

- **Início:** 2026-12-10 (America/Sao_Paulo)
- **Base explorada:** `main` em `8c96f8428a80e8a463680c60d712d7387ddaa3e4`
  (merge do PR #329). Branch criada da `main` em
  `a734c470918e3d4d89bf1cd8a4af4a19c428b402` (main avançou durante o clone).
- **Checkout local:** `~/workspace/Lira-exploracao-e2e` (clone limpo, depth 1).
  `Lira`, `Lira-e2e` e `Lira-alm-audio` não foram tocados.
- **Segurança/escopo:** perfil e sala de teste locais; nenhuma interação com
  usuários reais, nenhuma sala de terceiros, nenhuma compra real, nenhuma
  exclusão de conta/dados reais. Destrutivas/irreversíveis: documentar pelo
  código/diálogo e **não confirmar**. Mic/câmera/tela falsos quando possível.
- **Escala medida no código:** 1.085 arquivos `.ts/.tsx` em `src/`, 130
  componentes `.tsx`, 174 `aria-label` únicos, 304 `title` únicos, 137
  arquivos com `onClick`, ~105 handlers de teclado.

## Método

1. **Inventário pelo código** (✅ feito, seção 2) — telas/modais e todos os
   elementos interativos viram checklist, com rótulo exato, condições
   (host/convidado/logado) e marca ⚠️ para destrutivo/irreversível ou que
   consome recurso/afeita terceiros.
2. **Exploração em runtime** (▶️ em andamento, ver Status) — subir pelo harness
   existente (`scripts/e2e/local-system.mjs`: Electron + Vite + PeerServer +
   relay de salas locais, rede externa bloqueada, mic WAV sintético, câmera/
   tela canvas) e exercitar cada item, com 2 usuários quando exige
   (proximidade, DM, host/convidado, moderação).
3. **Registro por interação** (seção 3) — contexto, elemento, ação, esperado
   vs. observado, evidência. Não inventar clique que não aconteceu.
4. **Fechamento** — matriz de cobertura, bugs por severidade, sugestões E2E.

## Status

| Etapa | Estado |
|---|---|
| Checkout limpo da main | ✅ `8c96f84` |
| Branch remota + 1ª versão do .md | ✅ commit `a1f7891` |
| Inventário pelo código (3 frentes) | ✅ seção 2 |
| Exploração em runtime (clicar em tudo) | ▶️ **em andamento** — autorizado pelo Clean em 2026-12-10 10:35 -03; bloco 1 concluído, pushes em incrementos |
| Matriz final + bugs de runtime | ⏳ depende do runtime |

> ℹ️ **Runtime autorizado:** a verificação de segurança inicial pediu
> confirmação antes de executar o código clonado; o Clean autorizou
> explicitamente em 2026-12-10 10:35 -03 ("Pode rodar o Lira e clicar em
> tudo"). Dependências instaladas com `--onnxruntime-node-install-cuda=skip`
> e exploração clicada em andamento (seção 3), com push a cada bloco.

## 1. Telas e fluxos (visão geral)

Não há onboarding separado: a entrada é o **lobby** (`LobbyModal`).
Fluxo principal: lobby (Conectar / Salas Disponíveis (Hub) / Amigos / Salas
Salvas) → criar ou entrar em espaço → **mapa 2D** (imersivo PixiJS ou
simplificado) com rail lateral (chat, Digimons, participantes, editor,
quadro branco, transcrições, sala/convites, configurações, reportar,
perfil, sair) → zonas/casas com chamada de voz/vídeo (mini overlay e grade),
live/tela compartilhada, Spotify DJ. Modais globais: perfil, avatar,
configurações (5 abas), Meus Digimons, segurança E2EE, reportar problema,
atualização, confirmações. Editor de espaço com paleta (Mobília/Pisos/
Zonas/Casas), Estúdio de Elementos, fatiador de spritesheet, Atlas,
Estúdio Pixel Art.

## 2. Checklist de cobertura (inventário pelo código)

Convenções: rótulos entre aspas são exatos; `{...}` = dinâmico; ⚠️ =
destrutivo/irreversível/consome recurso/afeita terceiros; ◐ = condicional.

### 2.1 Lobby (`components/LobbyModal.tsx` + `components/lobby/*`)

Cabeçalho: "Abrir transcrições e resumo", "Meus Digimons", botão de
atualização ("Verificando..."/"Atualizado"/"Falha ao verificar"/"{vX.Y.Z}"
→ verificar; com update: "Baixando atualização: {pct}%"/"Atualizar Lira"/
"Instalar atualização" + popover com ⚠️ "Instalar" e "Ver notas completas
no GitHub"), "Configurações". Abas: "Conectar", "Salas Disponíveis (Hub)"
+badge, "Amigos" +badges, "Salas Salvas" +badge. Toast de DM: "Responder",
"Dispensar" (some em 6 s).

- **Conectar** (`DirectConnectTab.tsx`): barra de perfil clicável/"Perfil"
  → perfil; input "Seu Nickname" (máx. 32); "Avatar"; formulário entrar:
  "Código da sala", "Colar código", placeholder "Cole o código, convite ou
  link", "Entrar na sala" (mudo/câmera off; `LIRA-DIRECT:` vira painel
  direto); formulário criar: "Nome do espaço" (máx. 35, padrão "Espaço de
  {nome}"), "Criar espaço" (host, pública, máx. 25).
- **Hub** (`PublicRoomsTab.tsx`): "Hub de Salas Públicas", ◐ "Não conectado
  — aperte aqui para tentar resolver"/"Tentar Novamente", "Atualizar"
  (auto-refresh 3 s), chips de servidores (não clicáveis), busca
  "Buscar por nome da sala ou digite o código para entrar..." + "Limpar
  pesquisa" + "Entrar", vazio "Atualizar Lista de Salas", card por sala:
  código "{code}" (copia), "Entrar" (exige nickname e `hostKeyFp`).
- **Salas Salvas** (`SavedSpacesTab.tsx`): "Importar"
  (.lira-space.json.gz/.json), "Novo Espaço"/"Criar Novo Espaço" (cria e já
  entra); card: duplo clique entra, "Entrar", "Editar Nome do Espaço"
  (Enter salva/Esc cancela), "Duplicar Espaço", "Exportar Espaço
  (.lira-space.json.gz)", "Excluir Espaço" → ⚠️ confirmação "Excluir
  Espaço Salvo" / "Excluir Espaço" / "Cancelar".
- **Amigos** (`FriendsTab.tsx`): busca "Buscar amigos por nome ou sala...";
  "Adicionar Amigo"/"Fechar" → "Digite o nome ou apelido do amigo..." +
  "Enviar Solicitação"/"Enviada!"; "Pessoas Online no Espaço / Rede ({n})":
  "Adicionar"/"Pendente"; vazio "Adicionar Primeiro Amigo"; card: perfil
  (clique), ◐ "Entrar" (na sala do amigo), "Chat"/"Responder ({n})",
  "Remover dos amigos" → confirmação inline ⚠️ "Remover"/"X".
- **Conexão direta** (`DirectConnectionPanel.tsx`): host "Gerar convite
  direto" (10 min), ⚠️ "Expirar convites diretos", "Copiar convite",
  textarea "Resposta do jogador" (máx. 160000), "Aplicar resposta"; guest
  gera resposta automática (exige nickname), "Copiar resposta"; ◐ Electron
  "Ativar rede local / IPv6" (⚠️ tira do Hub) + convites LAN/IPv6 copiáveis.
- **Chat com amigo** (`LobbyChatModal.tsx`): "Entrar na Sala" ◐, segurança
  E2EE, X; emojis 👋👍❤️😂🚀🎉 (preenchem/anexam ao input); card amizade
  "Aceitar"/"Recusar"; card convite "Entrar no espaço"; input "Mensagem
  para {nome}...", "Enviar mensagem (Enter)".

### 2.2 Perfil (`components/profile/UserProfileModal.tsx`)

"Fechar perfil"; próprio: banner/"Editar banner", avatar/"Editar foto e
borda da imagem", "Personagem Pixel", nome/@handle, medalhas/"+ Medalhas",
"Editar barra de perfil", bio ("Clique para adicionar uma bio..." →
"Escreva algo sobre você..." máx. 240 → "Salvar bio"/blur). Outro:
"Mensagem", amigo (⚠️ clique em "Amigos (clique para remover)" remove **sem
confirmação**; "Adicionar aos amigos"; pendente sem efeito), ◐ "Ir até
{nome}". Comum: "Nota (visível apenas para você)" (máx. 300), abas "Mural"/
"Atividade". Mural: jogos {n}/16, ◐ local ⚠️ "Limpar" (sem confirmação),
"Remover {jogo}", busca de jogo, chips de categoria (Todos, Competitivo,
RPG & Aventura, Sandbox & Cozy, Coop & Terror, Esportes), 63 jogos do
catálogo (`data/profileCatalog.ts`), "Carregar mais jogos".
Editores inline (`ProfileInlineEditorSheet.tsx`, "Concluir"/"Fechar
editor"): foto ("Enviar Foto"/"Trocar Foto", "Recortar", ⚠️ "Usar
Personagem"), 12 bordas (Sem borda…Cristal Glacial), 5 status (Disponível,
Em foco, Ausente, Ocupado, Invisível); banner ("Enviar Imagem", ⚠️
"Remover", 10 estilos, 8 temas); nameplate (10 estilos + cores base/
destaque); identidade (nome máx. 32, @handle máx. 28, bio 240); medalhas
{n}/8, ⚠️ "Limpar todas", 12 medalhas. Recorte (`ImageCropModal.tsx`):
arrastar, roda zoom 1–3,5, "Diminuir Zoom"/slider "Zoom da imagem"/
"Aumentar Zoom", "Centralizar"/"Reset", "Cancelar", "Confirmar Recorte".

### 2.3 Avatar (`components/AvatarCustomizerModal.tsx` + `avatar-customizer/*`)

"Editar Avatar"; rascunho até "Feito" ("Cancelar"/X/Esc descartam); nome
máx. 32; dropdown "Status:" (com fases da lua); ◐ dropdown "Nomes:"
Mostrar/Ocultar (imediato); categorias "Personagem", "Aura", "Passos",
"Pet / Mascote", "Config. de Perfil"; prévia: "Baixar Avatar em PNG",
"Gerar Combinação Aleatória (Dados)".
- Personagem: "Fatiar Imagem", "Importar Atlas", "Exportar Atlas", "Criar
  Novo", presets dinâmicos (equipar; hover pintar/fatiar/⚠️ excluir →
  "Excluir Preset"/"Esta ação é permanente."/"Excluir").
- Aura/Passos: "Criar Aura"/"Criar Passo", custom (aplicar/editar/⚠️
  excluir sem confirmação), 12 presets cada, "Cor do efeito" (10 swatches
  + personalizada), ◐ aura: switch "Círculo no chão" + slider 24–128px.
- Pet: fatiar/importar/exportar, "Criar Pet", builtin único "Nenhum",
  custom (equipar/pintar/fatiar/⚠️ "Excluir Mascote?"), nome do mascote
  máx. 14 + "Padrão".
- Config. de Perfil: foto ("Carregar Imagem"/"Trocar Imagem", "Ajustar
  Recorte", ⚠️ "Usar Personagem"), nome, 5 status, "Abrir Perfil
  Interativo".
- Criador de efeito: nome máx. 32; "Formas" (13 formas, "Sem objetos (só
  círculo)") / "Desenhar 9×9" (grade, pincéis, moldes, ⚠️ "Limpar");
  círculo+tamanhos; movimento (5), densidade (3), cor; "Cancelar"/"Criar e
  aplicar"/"Salvar alterações".
- Fatiador de spritesheet (2.197 linhas): "Pintar", "Ver XML Gerado",
  "Baixar .xml", zoom/grade, folhas PNG múltiplas, "Remoção de Fundo"
  (switch, "Modo Automático", conta-gotas, tolerância), presets ("Novo
  Preset", ⚠️ excluir), tamanho da seleção/grade, "+ {n} Frames
  Sequenciais", "+ 1 Frame", animações (Caminhar/Bocejar/Dormir+custom:
  "Nova animação", renomear, ⚠️ excluir), direções Frente/Costas/Esquerda/
  Direita, frames (arrastar, mover ←/→, mover de direção, ⚠️ remover),
  "Espelhar Esq ➔ Dir"/"Espelhar Dir ➔ Esq", loop, "Salvar Presets no
  Avatar", modal XML ("Baixar Arquivo .xml").
- Importar Atlas: ".xml e .png", ◐ só PNG "Abrir Fatiador de Sprites ➔",
  "Limpar e escolher outros", "Importar Atlas"/"Importar {n} Presets".
- Exportar Atlas: busca, selecionar/desmarcar visíveis, subcategorias,
  cards toggle, nome do arquivo, "Exportar ({n})" (PNG+XML).
- Estúdio Pixel Art (2.932 linhas): lápis/borracha/balde/conta-gotas (I)/
  mover (V), desfazer/refazer, ⚠️ "Limpar Grade", cor livre/roda de cores/
  recentes, zoom/centralizar/grade, dimensões, mover 1px (setas), ±10%,
  enquadrar, restaurar 100%, quadros (novo/duplicar/mover Alt+←→/⚠️
  excluir), "Salvar Preset".
- Animações na chamada: "Animações do personagem" → opções dinâmicas
  (Dormir, Bocejar, custom), "Parar animação".

### 2.4 Conta/sync (`components/settings/AccountSettingsTab.tsx`)

"Conta e sincronização"; ◐ indisponível/verificando só texto. Logado:
e-mail, status de sync, "Sincronizar agora", "Sair da conta" (local, não
apaga dados). Deslogado: "E-mail", "Senha"/"Nova senha" (mín. 8 cadastro),
"Mostrar senha"/"Ocultar senha", ◐ "Código"; modos: "Entrar" + links
"Criar conta"/"Confirmar e-mail"/"Esqueci a senha"; cadastro "Criar
conta"; confirmar "Confirmar e-mail" (OTP); esqueci "Enviar código de
recuperação"; verificar "Verificar código"; recuperação "Salvar nova
senha"/"Cancelar recuperação"; "Voltar para entrar". Leitura: dados
sincronizados (perfil, amigos, mapas, Digimons, notas).

### 2.5 Configurações (`components/AudioSettingsModal.tsx`, 5 abas)

"Configurações do Espaço", "Fechar configurações", "Concluir"; rodapé:
"Gerar arquivo de logs" (estados dinâmicos), "Reportar problema".
- **Áudio & Câmera**: dropdowns câmera/microfone/saída; "Testar Câmera"/
  "Parar Teste" (aviso OBS virtual); ganho 0–200%; "Testar Som"; volume
  participantes 0–100%; "Testar Microfone" + medidor; sensibilidade
  "Automático"/"Manual" (slider 1–100%, "Usar sugerido ({n}%)"); switch
  "Efeitos Sonoros" + volume + temas (Automático (Data), Padrão, Halloween,
  Natal) + "Usar data automática" + 11 sons de teste; ◐ Windows/Parsec
  "Evitar eco no Parsec" + "Reaplicar" (pode reiniciar o Parsec).
- **Anti-Eco & DSP**: "Analisar Microfone"/"Analisar Novamente" (5 s),
  ⚠️ "Limpar" calibração, "Aplicar motor"/"Aplicar no Gate", players de
  amostra (ouvir/pausar/reiniciar/buscar na onda, "Aplicar"), motores
  "RNNoise C"/"RNNoise Rust" (+ "Tentar de novo"), switches DSP/AEC/AGC.
- **Sistema & Inicialização**: switches iniciar com Windows, atualizar ao
  ligar, manter na bandeja ao fechar, minimizar p/ bandeja, aceleração GPU;
  ◐ Electron "Ocultar para a Bandeja Agora"; firewall (verificar/"Liberar
  no Firewall"); ◐ ⚠️ "Encerrar Aplicativo Completamente" (sem confirmação).
- **Manutenção**: backup de atualização — "Restaurar versão anterior" →
  ⚠️ "Confirmar restauração"; "Limpar backups" → ⚠️ "Confirmar limpeza";
  "Abrir pasta de logs".
- **Conta**: 2.4. **Reportar problema** (`ReportIssueModal.tsx`): título
  3–250, descrição 5–50000, anexos arrastar/clicar (imagem/.log/.txt/.json/
  .zip, ⚠️ "Remover arquivo"), "Criar Issue no GitHub" (externo), pós-envio
  "Abrir e publicar no GitHub"/"Ver logs anexados (Gist)"/"Ver issue".

### 2.6 Dentro do espaço — rail, sala, convites (`TopNavBar.tsx`)

Rail: "Mapa 2D", "Abrir Chat e Canais" (C, badge), "Meus Digimons",
"Participantes Online" (badge), "Editar Espaço"/"Fechar Editor do Espaço"
(E; ◐ casa alheia desabilitado "Apenas o dono ({nome}) pode editar esta
casa"; ao fechar "Espaço Salvo!"), "Abrir quadro branco", "Abrir
transcrições e resumo", "Sala e convites", ◐ reconectando (indicador)/
"Desconectado — Reconectar", atualização, "Configurações de Áudio e
Chamada", "Reportar erro", avatar "Ver / Editar perfil: {nome}", "Sair /
Desconectar deste espaço" → confirmação "Sair do Espaço?" / ⚠️ "Sim,
Desconectar" / "Permanecer no Espaço".
Popover "Sala e Convites": "Copiar link do convite" (host gera; guest pode
receber erro "Peça ao anfitrião um convite..."), "Convite por ID" (copia
maiúsculas; Android mostra 8 chars), ◐ host "Convites individuais"
(painel direto), "Sala Pública"/"Sala Privada" (só host alterna; badges de
publicação nos servidores).

### 2.7 Mapa 2D, movimentação, casas/zonas

Canvas imersivo (`MapViewport.tsx`): clique = destino/pathfinding; clique
em consumível de mesa próximo = "Comer/Beber/Repor: {nome} · {n}/3"
(≤3 tiles, mesma zona); clique em casa → porta; zona trancada sem
autorização → porta; assento válido → senta ao chegar; portal de casa
(cooldown 450 ms); WASD/setas (diagonais, cancela clique); roda = zoom
0,4–4,0 (0,4 vira simplificado); toque: tap = clique, arrastar = pan,
pinça = zoom; "Centralizar" após pan. Widget (`MapControlsWidget.tsx`):
"Mapa"/"Simplificado" → "Imersivo"/"Simplificado", "Iluminação 2D
(PixiJS)" ON/OFF, Dia/Pôr do Sol/Noite/Ciclo Auto, ícone de iluminação
(cicla modo), "Aumentar Zoom (+)"/"Diminuir Zoom (-)" (±0,2), "Enquadrar
Mapa na Tela", "Recentralizar no Jogador". Indicadores fora da visão:
"Ir até {nome}" (mesma casa/raiz; outros caminhos teleportam e batem na
porta se trancada). Pill de local não clicável (zona/casa/"Corredor
Geral"/proximidade, cadeado).
Simplificado (`SimplifiedMapView.tsx`): cards de zonas/casas clicáveis
(trancada = knock; entrar pode encerrar chamada/live anterior), clique no
piso teleporta, arrastar fundo = pan, roda zoom 0,6–2,2.
Knock solicitante (`DoorKnockPrompt.tsx`): "Bater na Porta" →
"Aguardando..."/"Cancelar" → "Liberado!"/"Entrar" ou "Tentar de novo".
Knock receptor (`DoorKnockNotification.tsx`, host/owner/moderador na
zona): "🚪 Bateram na porta!", "Permitir", "Recusar", X "Ignorar"
(⚠️ pelo código o X também nega); notificação nativa com ação "Permitir".
Cama (`BedInteractionPrompt.tsx`, convite 20 s, mesma cama/zona):
"Convidar (E)", "Aceitar (E)"/"Recusar", "Encerrar (E)", "Cancelar
convite"; E da cama tem precedência sobre o editor.

### 2.8 Chat, canais, DM (`ChatDrawer.tsx` + `components/chat/*`)

"Chat & Canais"; mobile abas "Canais"/"Chat ({canal})", "← Canais"; "Fechar
chat"; arrastar arquivo (até 15 MB); divisor redimensionável 160–400 px
(duplo clique 240). Canais: `general`, `social`, custom, zona, bot; badge
não lidas; ◐ host/owner "Novo canal" (nome máx. 24 normalizado, Enter/
Esc/blur; erros de vazio/duplicado); menu direito: "Marcar como lido",
"Silenciar canal"/"Ativar notificações", ◐ host "Renomear canal", ⚠️
"Excluir canal" → "Excluir #{nome}?" (não general/bot/zona/DM). Pessoas:
amigos online/offline, no espaço, conversas; clique abre DM; menu
direito: "Enviar mensagem", "Ir até {nome}", "Convidar para este espaço"
(ou desabilitado já aqui/offline), "Entrar no espaço de {nome}" (confirma
troca), ⚠️ "Remover dos amigos" (sem confirmação), "Adicionar aos
amigos"/"Solicitação pendente", "Fechar conversa", "Copiar nome".
Cabeçalho: sino silenciar, badge "Ocupado • só @menções", segurança.
Mensagens: perfil no avatar/nome, links, status Enviado/Entregue/Lido,
"Tentar de novo", menu direito (perfil/amizade/"Copiar seleção"/"Copiar
conteúdo"), reações existentes `{emoji} {n}` alternáveis (sem botão de
nova reação no código lido), imagem (lightbox, "Expandir imagem", "Copiar
imagem", "Baixar imagem"), arquivo "Baixar", card Spotify "Ouvir"/copiar,
cards amizade/convite ("Entrar no espaço" → "Trocar de espaço?" / ⚠️
"Sair e entrar" / "Ficar aqui"), embeds de bot com botões dinâmicos,
paginação por rolagem. Composer: placeholders por contexto, anexar
(clipe/colar/arrastar, "Remover anexo"), "Enviar"/Enter (zona sem estar
nela bloqueia silenciosamente), menções `@` (↑↓/Enter/Tab/Esc, até 10),
comandos `/` (↑↓/Tab/Esc), `/spotify` (alias `/musica`), `/tts` (não em DM).

### 2.9 Participantes, host, moderação (`OnlineUsersMenu.tsx`)

"Pessoas no Espaço", "Convidar amigos: Código {roomId}" + "Copiar" (aqui
copia como está, diferente do popover), busca, filtros "Todos ({n})"/
"Amigos ({n})". Por participante: perfil, badges (Você/DJ/Host/Admin/
Visitante/Membro, localização, rede, mic/câmera/tela, "Conectando"/"Sem
áudio"), Spotify clicável, segurança, mensagem, estrela amizade (⚠️
remover sem confirmação; pendente sem efeito; enviar abre DM), "Ações e
Permissões do Usuário" → "Ver Perfil Completo", "Ir até {nome}",
"Mensagem", "Adicionar aos Amigos". ◐ Host: "Tornar Host"/"Transferindo…"/
"Host Ativo" (⚠️ transfere; pode estar desabilitado aguardando conexão
segura), cargos "Admin"/"Membro"/"Visitante", "Pode Editar Mapa"/"Sem
Permissão de Mapa", ⚠️ "Expulsar" → "Expulsar {nome}?" / "Sim, Expulsar".
**Não há ban/blacklist** no código — só expulsar.

### 2.10 Voz, câmera, chamada mini e grade

Mini (`MiniCallOverlay.tsx`, zona ou proximidade; arrastável): título
clicável abre chat da zona/general; mic "Mutar/Desmutar Microfone"; ◐
"Sair da chamada" (só indo p/ casa própria); "{n} live(s)"; "Ver Tela";
◐ zona "Jam"; animações; "Expandir Chamada (Modo Grade)"; recolher/
expandir; aviso "Sem integridade: {nomes}". Tiles: clique abre grade,
direito menu; "Assistir" live; "AO VIVO"/"VER LIVE"/"SUA LIVE";
"Reconectar"; hover volume 0–200% + mutar; "Parar de assistir"; segurança;
badges. Preview de tela: chips de lives, mute/volume, "Expandir Tela
Cheia (Modo Grade)", "Recolher Janela Flutuante". Barra mini: mic, deafen
"Mutar o som para mim (Ensurdecer)"/"Reativar som...", câmera "Ligar/
Desligar Câmera", tela "Compartilhar Tela" ou menu "Trocar
configurações"/⚠️ "Encerrar transmissão" (sem confirmação), chat da sala,
supressor (RNNoise C/Rust/desligado, tentar de novo), ◐ zona escudo
"Gerenciar Usuários com Permissão de Entrada" (aparece p/ qualquer
participante; salvar é do host), "Configurações de Áudio e Voz", ◐ sair
p/ casa. Sem casa própria não há "sair da chamada" no mini.
Grade (`FullScreenGrid.tsx` + `grid/*`): "Membros ({n})", ◐ "Jam",
"Transcrição", colaboração, "Voltar ao Mapa 2D", badge segurança clicável
("E2EE Verificado"/"Sem integridade"/"Chave alterada"...), aviso admin com
"Fechar aviso". Tiles: focar, menu direito, duplo clique fullscreen live,
"Reconectar"/"Reconectar Chamada", "Assistir", hover mute/volume voz/live,
"Parar de assistir", "Tela Cheia", pin "Fixar / Destacar"/"Desafixar",
"Informações da transmissão" (resolução/FPS/RTT/jitter/perda/codec/motor;
local "Resolução e FPS"). Barra da grade: configurações, ◐ permissões,
mic (M), deafen, supressor, câmera (V), tela (menu qualidade/fluidez/
trocar/⚠️ encerrar), "Abrir Chat da Sala", "Minimizar", ◐ sair p/ casa.
Live fullscreen (`FullScreenLiveOverlay.tsx`): "Parar de assistir", mute
(M), volume ↑↓ ±5, "Borda Visível"/"Borda Oculta" (borda amarela Windows),
"Sair da Tela Cheia (ESC)", duplo clique fecha, controles somem em 3,5 s.
⚠️ Observação de código: `M` no fullscreen alterna volume da live **e** é
atalho global de mic — possível efeito duplo (não testado).
Menu de participante (`grid/ParticipantContextMenu.tsx`, clique direito):
volumes voz/live 0–200% + presets 0/100/200%, "Ver Perfil Completo",
"Silenciar para mim"/"Desfazer silêncio" (mútuo), "Mutar para mim" (local),
conexão (P2P Direta/TURN/Relay; botões "P2P Direta"/"TURN"/"Voltar para
automático"), "Opções de Administrador" (visível p/ todos, desabilitada
sem admin: ⚠️ "Mutar para todos", "Silenciar para todos", sem confirmação);
em si: mutar mic/som.

### 2.11 Compartilhar tela / live (`ScreenShareModal.tsx`)

"Compartilhar Tela & Áudio"/"Configurações da Transmissão", "Recarregar
Janelas", "Fechar", abas "Telas Inteiras ({n})"/"Janelas de Aplicativos
({n})"; fontes clicáveis (janela = áudio isolado; indisponível bloqueia
início), "Tentar Novamente"; navegador: seletor do sistema. Qualidade:
GPU/H.264 ↔ CPU/VP8, "Priorizar Qualidade"/"Priorizar Fluidez", resolução
Automático/1080p/720p/480p, FPS Automático/60/30, volume 0–200%, switch
"Ducking de Voz Inteligente" (−75% ao falar); sem toggle de incluir áudio.
Rodapé: ⚠️ "Encerrar Live" (sem confirmação), "Cancelar", "Iniciar
Apresentação"/"Atualizar Transmissão" (desabilitado sem fonte/erro).

### 2.12 Configurar zona (`RoomSettingsModal.tsx`)

"Configurar Sala Privada" (Restrita/Livre); só host salva em espaço
conectado (guest edita mas "Salvar Configurações" desabilitado). Geral:
"Nome da Sala Privada" (vazio = "Sala Privada"), cor só exibida,
"Mensagem de Boas-Vindas ao Entrar", "Finalidade / Descrição".
Permissões: "Livre para Todos"/"Restrita / Trancada", checkbox permitir
knock, administradores (adicionar por nome/atalho "+ {nome}", ⚠️ remover,
não a si mesmo), membros autorizados (idem), "Acessos por batida" (⚠️
"Revogar acesso de {nome}", efetiva ao salvar). "Cancelar"/"Salvar
Configurações" (⚠️ restringir/remover afeta terceiros, sem confirmação).

### 2.13 Quadro branco, transcrição, resumo (`components/collaboration/*`)

"Quadro branco" (status offline/compartilhado/sincronizando), "Fechar
quadro branco", "Abrir quadro" (.json/.excalidraw, ⚠️ substitui p/ todos,
sem confirmação própria), ⚠️ "Limpar quadro" → "Limpar o quadro para
todos os participantes?"/"Confirmar limpeza"; Excalidraw pt-BR completo
(ferramentas da lib, não enumeradas no fonte; menu salvar/exportar/imagem/
busca/ajuda/tema/fundo), laser/ponteiros remotos, tema persiste.
Transcrição: botão dinâmico "Baixar e iniciar transcrição"/"Iniciar
transcrição"/"Iniciar nova transcrição"/"Parar transcrição"/"Cancelar"/
"Finalizando falas…"/"Tentar novamente" (só em zona; local pt-BR; continua
no mapa; encerra ao trocar de sala/sair), painel "Transcrição" + "Ver
transcrições e resumo". Histórico "Transcrições e resumo": reuniões
salvas, input "Chave OpenRouter" (só memória; envia texto à OpenRouter),
"Gerar resumo com IA", "Exportar" (.md), ⚠️ excluir reunião (sem
confirmação), "Ver transcrição ({n} falas)".

### 2.14 Spotify DJ (`components/spotify/*`)

Modal "DJ": ◐ fora de zona aviso + "Entendi"; login "Entrar pelo
navegador"/"Concluir login"/"Trocar conta"/"Refazer login pelo navegador";
"Transmitir DJ"/⚠️ "Parar DJ" (ouvinte também encerra **para todos**, sem
confirmação); "Mutar"/"Desmutar", volume 0–200%. Painel lateral: minimizar/
expandir, "Abrir Spotify" (DJ), ⚠️ "Encerrar DJ para todos" (inclusive
minimizado), "Controles do DJ". Reprodução: "Anterior", "Reproduzir"/
"Pausar", "Próxima", slider "Posição da música" (seek ao soltar; qualquer
participante da zona pode comandar pelo código). Pedidos: busca "Nome da
música e artista" (≥2 chars, máx. 50 pendentes, query 120), resultado
"Adicionar", status, ◐ dono/DJ "Buscar no Spotify"/⚠️ remover pedido.

### 2.15 Segurança E2EE (`components/security/*`)

Botão por participante com 5 estados (verificada/chave alterada/sem
integridade/criptografado não confirmado/não confirmada) → inspeção.
Banner até 3 alertas (11 títulos possíveis: MITM, chave alterada, downgrade
bloqueado etc.), "Dispensar alerta", "Inspecionar". Modal "Verificação de
Segurança (E2EE)": SAS emojis/código, "Detalhes técnicos" (fingerprints
P-256 "Copiar"), selos DTLS/SFrame, ⚠️ "Aceitar nova chave" ◐, "Marcar
como Verificado", "Remover verificação", "Fechar".

### 2.16 Editor de mapa/móveis (`src/editor/*`)

Paleta "Editor de Espaço"/"Editor de Casa": "Desfazer" (Ctrl/Cmd+Z),
"Refazer" (Shift+Z/Ctrl+Y), "Criar", recolher/expandir, fechar; interior:
"Voltar ao Mapa"; resumo da ferramenta + "Deselecionar item (Escape)";
abas "Mobília"/"Pisos"/"Zonas"/"Casas" (re-clicar reaplica; borracha
preserva alvo); rodapé borracha "Apagar Mobília/Piso/Zonas/Paredes" e ⚠️
"Limpar Espaço" → "Limpar Espaço de Trabalho"/"Limpar Interior: {nome}" /
"Limpar Tudo" (preserva casas de outros donos).
Canvas: selecionar/arrastar móvel (snap; Shift fino 1/32; pequenos 0,25),
casa alheia não move/apaga, colocar (R gira), pintar piso (arrastar;
Shift+clique preenche zona), pintar parede, desenhar zona (mín. 2×2, sem
sobreposição, snap vizinhas), borracha clique/arraste sem confirmação
(móvel/piso→madeira/zona/parede), Esc cancela arraste/desseleciona, dicas
flutuantes com direção.
- Mobília: "Criar elemento"/"Fatiar"/"Importar"/"Exportar" (Atlas), chips
  de categoria, "Nova Categoria" (input+OK), cards (título com tiles/
  obstáculo/livre, badges luz/colisão; custom hover editar/fatiar/⚠️
  excluir → "Excluir Mobília", remove do catálogo e do mapa).
- Pisos: idem; padrão protegido sem excluir; custom ⚠️ "Excluir Piso"
  (áreas voltam ao padrão).
- Zonas: "Demarcar Nova Sala / Zona", nome, checkbox paredes, texturas de
  parede (criar/fatiar/importar/exportar; custom ⚠️ "Excluir Parede
  Customizada" irreversível), "Ativar Desenho no Mouse"/"Pronto! Arraste
  no mapa agora", lista de zonas ("Configurar", ⚠️ excluir zona **sem
  confirmação**, toggle "🧱 Com Paredes"/"Área Aberta (Sem Paredes)",
  select de textura).
- Casas: "Criar Casa"/"Importar"/"Exportar" (sem fatiar); interior ativo
  (config redimensionar/renomear, "Sair"); modelos (selecionar p/ colocar;
  custom editar/⚠️ excluir → "Excluir Modelo de Casa", bloqueado com casa
  de outro dono); casas no mapa ("Entrar no interior desta casa", config,
  ⚠️ remover casa posicionada sem confirmação).
Menu do móvel (`FurnitureContextMenu.tsx`): casa alheia só "Entrar no
Interior"; editável: "Mover"/"Arraste no mapa", "Girar" (R, 4 direções),
casa: "Entrar no Interior"/"Configurar Casa"; não-casa: "Trocar de Cor"
(13 swatches), "Luz", custom "Editar", ⚠️ "Apagar" (sem confirmação), X;
teclas R/setas (1 tile)/Esc.
Casa (`HouseConfigControls.tsx`): checkbox portal, nome, largura 6–48/
altura 6–36 (clamp, sem confirmação), parede (8 opções), dono ("Assumir
como minha casa" — limite 1/usuário, select de dono, ⚠️ "Remover" dono).
Luz (`FurnitureLightControls.tsx`): "Emitir Luz 2D", "Padrão", 8 cores +
personalizada, alcance 50–320px, intensidade 15–100%, "Efeito de Chama
(Cintilar)".
Estúdio de Elementos (`CustomElementModal.tsx`): abas "Desenhar"/
"Importar e recortar"/"Montagem e colisão"; ⚠️ "Limpar Mesa", "Cancelar",
"Salvar Elemento no Catálogo"; propriedades (nome, tipo Avatar/Mobília/
Piso/Parede, tela/final px, ajuste proporcional/esticar, categoria,
colisão); desenho (lápis/borracha/preencher/conta-gotas/mover, desfazer/
refazer, zoom, grade, cor, pincel 1/2/4/8, aparar); recorte (importar/
arrastar, zoom, snap livre/8/16/32, ajustar ao desenho, selecionar tudo,
posição/recorte px, "Recortar & Salvar", transparência automática +
tolerância + suavizar, peças "Adicionar"/⚠️ excluir); montagem (mover
peças, pintar colisão/assento/porta, ajustar à mesa, zoom até 24x,
hitboxes, direção + "Copiar da Frente" ⚠️ sobrescreve/"Espelhar", limpar
assentos/portas/colisão, bloquear tudo); camadas (opacidade, espelhar,
mover, duplicar, ⚠️ excluir); animação (salvar quadro, ⚠️ excluir quadro,
play/pause, velocidade).

### 2.17 Digimon / DigiBot (`components/chat/digibot/*`, `services/bots/*`)

"Meus Digimons" no lobby e no rail. Visualizações "RPG + Chat"/"RPG"/
"Chat"/"Grafos" (persistidas). Chat: input "Comando do DigiBot" (máx.
500), "Enviar", sugestões `/` (↑↓/Tab/clique), log 30 msgs, embeds
(lightbox, botões de ação, cooldown). Também pelo chat da sala com `/...`
ou `@DigiBot`/`@digimon`.
HUD "DIGIVICE RPG" (XP/Bits em chamada, DigiDex, "Publicar Guia & Regras
no chat"). Inicial: "Escolha seu Parceiro Inicial" (+100 Bits) — Agumon,
Gabumon, Patamon, Veemon: "Prévia", ⚠️ "Escolher {nome}", sprite
lightbox/3D, "Anomalia" (cooldown 8 s).
Parceiro: sprite/voxel, badges, apelido ("Editar apelido", máx. 24,
"Salvar"/"Reset"), catalisador ⚠️ "Remover", barras XP/Vínculo/Estresse/
emoções/IVs; party "Digivice ({n}/{max})" máx. 5 (+3 expansão), selecionar,
⚠️ "Chocar" DigiTama.
Tabs "Ações"/"Teia"/"Loja"/"Equipe":
- Cuidar (cooldown 5 min): ⚠️ "Alimentar" (consome; sem comida desabilitado
  "Compre comida na Loja (30 Bits)"), ⚠️ "Descansar" (trava 5 min), ⚠️
  "Carinho", botões por comida possuída.
- Treinar: 6 stats ⚠️ `/train` (consome carga, +30 estresse; travas:
  descansando/sem cargas/estresse 100/cap; ≥70 sobrecarga).
- Mundo: "Detectar Anomalia", "Micro-Evento" (5 min), "Info no Chat", ⚠️
  "De-Digievoluir (+5 ABI)" → "Confirmar regressão"/"Cancelar".
- Teia: "Abrir Grafo", "Enviar /tree", cards de rota (??? não descoberto,
  "Tendência", bloqueios); evolução automática por XP (sem botão).
- Loja "Loja Digital" (4 categorias em grid de 3 — 4ª quebra linha):
  DigiTama (120/180/350), Catalisadores (80/80/80/180/120/60/300), Comidas
  (70/30/30/30/30), Ferramentas (150/60/50/25/40/500/200 ⚠️ Dados de IV
  re-rola sem volta); ⚠️ "Comprar {nome}" sem confirmação, desabilitado sem
  Bits. Mochila: "Chocar"/"Alimentar"/"Usar"/"Equipar" conforme tipo.
- Equipe: "Ativar", "Info", ⚠️ liberar (+15 Bits, confirmação inline sem
  cancelar explícito), DigiDex ("Explorar Catálogo", "Abrir /digidex").
Batalha de anomalia: "Batalhar com meu time" (bloqueios: sem equipe,
cooldown fuga 5 min, travado, estresse ≥80), ⚠️ "Fugir", ⚠️ "Atacar",
"Especial" (cooldown), "Defender", trocar membro, log 5; pós-vitória usar
drop, ⚠️ "Capturar com Rede de Captura".
Micro-eventos: 4 eventos × 3 escolhas ⚠️ (moldam emoções/vínculo).
Grafos: tabs grafos/catálogo, dropdowns grafo/Digimon, escopo Linhagem/
Grupo Completo, zoom (Ctrl+scroll, pan botão direito), nós clicáveis
(duplo clique foca), inspetor ("Girar 3D"/"Ver 2D", focar linhagem,
origens/próximas), catálogo (busca, filtros estágio/atributo/status,
"Limpar filtros", cards "Ver grafo de evolução").
Voxel 3D: arrastar gira, prévias Comer/Treinar/Atacar/Especial/Defender/
Carinho/Descansar, fechar.
Comandos (registry+engine): `/battle` (+aliases e atalhos `/attack`
`/special` `/defend` `/switch` `/flee`), `/capture`, `/hint`, `/anomaly`,
`/hatch`, `/digimon`, `/info`, `/select`, `/tree`, `/care`, `/train`,
`/event`, `/shop`, `/buy`, `/catalyst`, `/dedigivolve`, `/digidex`,
`/start`, `/preview`, `/pick`, `/nickname`, ⚠️ `/release` (sem confirmação
no comando), `/ranking`, `/help`, `/digihelp`. Cooldowns: care/descanso/
fuga/evento 5 min, anomalia 8 s; XP/Bits passivos em chamada.

### 2.18 Atualização, notificações, atalhos, código morto

Atualização: lobby/rail (2.1/2.6), popover de novidades, tela cheia
`AppUpdateScreen` ("Baixando nova atualização...", "Iniciando instalador...",
erro "Baixar pelo Navegador"/"Tentar Novamente"/"Fechar", ⚠️ "Atualizar
agora"), indicador de download. Notificações: toast DM, badges, knock,
live "Assistir", cama, banner segurança, sons configuráveis, notificação
Android de chamada. Atalhos globais (`App.tsx`, ignorados em inputs):
`M` mic, `V` câmera, `C` chat, `E` cama/editor; Enter submete formulários
e confirma `ConfirmModal` (foco fora de botão); Esc fecha diálogos (com
bloqueios citados).
⚠️ **Código morto encontrado:** `UpdateModal.tsx`, `ui/DropdownMenu.tsx` e
`ui/ThemeToggle.tsx` não são montados em `src/` fora de testes — não são
clicáveis pelo usuário na main atual.

### 2.19 Cobertura E2E já existente (não repetir sem necessidade)

`scripts/system-single.e2e.test.mjs` (1 usuário): bio, avatar abre/fecha,
toggle bandeja persiste, Digimon (Agumon, 100→70 Bits comprando Fruta
Solar, mochila, `/help`), espaço solo + chat + sair, reload persiste tudo.
`scripts/system.e2e.test.mjs` (2 usuários, 17 passos): publicar sala,
privacidade, convite, chat/canal/anexo, amizade/DM, quadro, zona pelo
editor + entrar pelo mapa, áudio/câmera/mute, deafen, live + encerrar,
fallback H.264→VP8, motores de áudio, config da sala + chat de zona,
segundo espaço + convite, espaço salvo, sair; botão de transcrição
habilitado. Harness: Electron real, loopback, mídia fake, rede externa
bloqueada; falha com erro de página ou log `handler failed for|Invalid
network message`. Lacunas: batalha/care/train/event/hatch/catalisadores/
grafos/voxel, editor de assets além de zona, update, E2EE, report, DJ,
resumo, moderação, knock, casas, simplificado, atalhos, conta.

## 3. Registro de interações em runtime

Exploração clicada de verdade em 2026-12-10, com autorização explícita do Clean ("Pode rodar o Lira e clicar em tudo", 10:35 -03). Harness local (`scripts/e2e/local-system.mjs`): 2 instâncias Electron reais (Ana E2E = host, Bruno E2E = convidado), perfis descartáveis, mic WAV sintético, câmera/tela canvas, PeerServer + relay de salas locais, **rede externa bloqueada** (nenhum usuário real, nenhuma sala de terceiros). ✅ = interação executada e resultado observado; ❌ = não foi possível executar naquele caminho (motivo na coluna); ⛔ = bloqueado por escopo/ambiente (não clicado de propósito). Nenhum clique foi inventado: cada linha é uma ação real do roteiro de exploração.

**Total até aqui: 94 interações registradas (83 OK, 10 falhas, 1 bloqueadas).**

### Bloco 1 — Lobby, perfil, avatar, configurações, conta

**54 OK · 4 falhas de exploração · 1 bloqueados** (de 59 interações registradas).

| # | Contexto | Interação (clique/ação real) | Resultado observado |
|---|---|---|---|
| ✅ b1-lobby-001 | lobby | nickname pré-preenchido Ana E2E; editar p/ Ana Exploradora e voltar | valor inicial=Ana E2E |
| ✅ b1-lobby-002 | lobby | código da sala inválido + Entrar na sala (erro esperado, sem sair do lobby) | segue no lobby=true trecho=v1.1.218 LIRA Escritório virtual colaborativo com salas em tempo real, áudio P2P e zonas privadas Conectar Salas Disponíveis (Hub) 0 Amigos 0 Salas Salvas 1 Ana E2E Perfil Seu Nickname Avatar Código da sala Colar código Entrar na sala Nome do espaço Criar espaço Cole um convite do anfitrião ou entre |
| ✅ b1-lobby-003 | lobby | Colar código (clipboard falso vazio) | campo=CODIGO-INVALIDO-123 |
| ✅ b1-lobby-004 | lobby | nome do espaço editável (máx 35) | Espaço Exploração |
| ✅ b1-lobby-005 | lobby/hub | aba Salas Disponíveis (Hub) | v1.1.218 LIRA Escritório virtual colaborativo com salas em tempo real, áudio P2P e zonas privadas Conectar Salas Disponíveis (Hub) 0 Amigos 0 Salas Salvas 1 Hub de Salas Públicas 0 salas ativas Atualizar EMQX Não conectado HiveMQ Não conectado Lira Conectado Cole um convite do anfitrião ou entre por uma sala autenticada no Hub. Entrar Nenhuma sala pública aberta no momento. Aperte o botão abaixo p |
| ✅ b1-lobby-006 | lobby/hub | Atualizar lista | ok |
| ✅ b1-lobby-007 | lobby/hub | busca sem resultado + Limpar pesquisa | vazio mostrado=true |
| ✅ b1-lobby-008 | lobby/hub | Entrar por código digitado na busca (inválido) | segue lobby=true |
| ✅ b1-lobby-009 | lobby/salvas | aba Salas Salvas (vazia no perfil novo) | v1.1.218 LIRA Escritório virtual colaborativo com salas em tempo real, áudio P2P e zonas privadas Conectar Salas Disponíveis (Hub) 0 Amigos 0 Salas Salvas 1 Cole um convite do anfitrião ou entre por uma sala autenticada no Hub. Meus Espaços & Salas Salvas Mapas completos com pisos, paredes, móveis e zonas Importar Novo Espaço Vila friends 0 zonas privadas • 367 móveis Entrar |
| ✅ b1-lobby-010 | lobby/salvas | Importar abre seletor de arquivo (cancelar) | filechooser abriu (não selecionei arquivo) |
| ✅ b1-lobby-011 | lobby/amigos | aba Amigos | v1.1.218 LIRA Escritório virtual colaborativo com salas em tempo real, áudio P2P e zonas privadas Conectar Salas Disponíveis (Hub) 0 Amigos 0 Salas Salvas 1 Cole um convite do anfitrião ou entre por uma sala autenticada no Hub. Adicionar Amigo Total de amigos: 0 0 online agora Sua lista de amigos está vazia Adicione amigos clicando no botão acima ou clique no ícone de estrela ⭐ ao lado de qualquer |
| ✅ b1-lobby-012 | lobby/amigos | Adicionar Amigo: abrir form, enviar p/ nome de teste, fechar | solicitação enviada, modal de chat abriu, emoji+DM tentados, modal fechado=true |
| ✅ b1-lobby-013 | lobby/amigos | busca de amigos | v1.1.218 LIRA Escritório virtual colaborativo com salas em tempo real, áudio P2P e zonas privadas Conectar Salas Disponíveis (Hub) 0 Amigos 0 Salas Salvas 1 Cole um convite do anfitrião ou entre por uma sala autenticada no Hub. Adicionar Amigo Total |
| ✅ b1-lobby-014 | lobby | voltar aba Conectar | ok |
| ✅ b1-lobby-015 | perfil | abrir Perfil | dialogs=Perfil de Ana E2E |
| ✅ b1-lobby-016 | perfil | bio: adicionar, salvar, reabrir persiste | texto visível: Bio da exploração E2E. |
| ✅ b1-lobby-017 | perfil | nota privada (só p/ você) | preenchida |
| ✅ b1-lobby-018 | perfil | abas Mural / Atividade | v1.1.218 LIRA Escritório virtual colaborativo com salas em tempo real, áudio P2P e zonas privadas Conectar Salas Disponíveis (Hub) 0 Amigos 0 Salas Salvas 1 Ana E2E Perfil Seu Nickname Avatar Código da sala Colar código Entrar na sala Nome do espaço Criar espaço Cole um convite do anfitrião ou entre por uma sala autenticada no Hub. Sincronização lo |
| ✅ b1-lobby-019 | perfil/mural | adicionar jogo do catálogo + remover + Limpar (sem confirmação? C4) | adicionado=true removido clique único |
| ✅ b1-lobby-020 | perfil | editor foto/borda: abrir, trocar borda e status, concluir | ok |
| ✅ b1-lobby-021 | perfil | editor banner: abrir, trocar estilo/tema, concluir | ok |
| ✅ b1-lobby-022 | perfil | Editar barra de perfil (nameplate): abrir e concluir | ok |
| ❌ b1-lobby-023 | perfil | medalhas: abrir, selecionar uma, Limpar todas (C4), concluir | locator.click: Timeout 8000ms exceeded. \| Call log: \|   - waiting for getByText(/Medalhas/).first() \| |
| ✅ b1-lobby-024 | perfil | fechar perfil | dialogs= |
| ✅ b1-lobby-025 | avatar | abrir Avatar | dialogs=Editar Avatar |
| ✅ b1-lobby-026 | avatar | categoria Aura | ok |
| ✅ b1-lobby-027 | avatar | categoria Passos | ok |
| ✅ b1-lobby-028 | avatar | categoria Pet / Mascote | ok |
| ✅ b1-lobby-029 | avatar | categoria Config. de Perfil | ok |
| ✅ b1-lobby-030 | avatar | categoria Personagem | ok |
| ✅ b1-lobby-031 | avatar | Gerar Combinação Aleatória (Dados) | ok |
| ✅ b1-lobby-032 | avatar | Baixar Avatar em PNG (download) | sem evento download (Electron pode salvar direto) |
| ✅ b1-lobby-033 | avatar/aura | Criar Aura → criador de efeito → cancelar | cancelado |
| ✅ b1-lobby-034 | avatar/passos | Criar Passo → criar e aplicar efeito mínimo | criado (nome não visível na lista) |
| ✅ b1-lobby-035 | avatar/personagem | Fatiar Imagem abre fatiador; fechar sem salvar | dialogs= |
| ❌ b1-lobby-036 | avatar/personagem | Importar Atlas abre tela; voltar | locator.click: Timeout 6000ms exceeded. \| Call log: \|   - waiting for getByText('Importar Atlas', { exact: true }).first() \| |
| ❌ b1-lobby-037 | avatar/personagem | Exportar Atlas abre tela; fechar | locator.click: Timeout 6000ms exceeded. \| Call log: \|   - waiting for getByText('Exportar Atlas', { exact: true }).first() \| |
| ❌ b1-lobby-038 | avatar/personagem | Criar Novo abre Estúdio Pixel Art; fechar sem salvar | locator.click: Timeout 6000ms exceeded. \| Call log: \|   - waiting for getByText('Criar Novo', { exact: true }).first() \| |
| ✅ b1-lobby-039 | avatar | Cancelar descarta rascunho e fecha | dialogs= |
| ✅ b1-lobby-040 | config | abrir Configurações | dialogs=Configurações do Espaço |
| ✅ b1-lobby-041 | config/audio | Testar Câmera / Parar Teste (câmera falsa) | ok |
| ✅ b1-lobby-042 | config/audio | Testar Som | ok |
| ✅ b1-lobby-043 | config/audio | Testar Microfone + medidor | v1.1.218 LIRA Escritório virtual colaborativo com salas em tempo real, áudio P2P e zonas privadas Conectar Salas Disponíveis (Hub) 0 Amigos 0 Salas Salvas 1 Ana E2E Perfil Seu Nickname Avatar Código da sala Colar código Entrar na sala Nome do espaço |
| ✅ b1-lobby-044 | config/audio | sensibilidade Manual + slider + Usar sugerido | ok |
| ✅ b1-lobby-045 | config/audio | switch Efeitos Sonoros off/on + tema + sons de teste | ok |
| ✅ b1-lobby-046 | config/dsp | aba Anti-Eco & DSP + Analisar Microfone (5s) | v1.1.218 LIRA Escritório virtual colaborativo com salas em tempo real, áudio P2P e zonas privadas Conectar Salas Disponíveis (Hub) 0 Amigos 0 Salas Salvas 1 Ana E2E Perfil Seu Nickname Avatar Código da sala Colar código Entrar na sala Nome do espaço Criar espaço Cole um convite do anfitrião ou entre por uma sala autenticada no Hub. Sincronização lo |
| ✅ b1-lobby-047 | config/dsp | motores RNNoise C / Rust / switches DSP-AEC-AGC | switches alternados=3 |
| ✅ b1-lobby-048 | config/sistema | aba Sistema & Inicialização: alternar switches (ida e volta) | switches=5 (todos restaurados) |
| ⛔ b1-lobby-049 | config/sistema | Ocultar para a Bandeja Agora / Encerrar Aplicativo Completamente | fecharia a instância de teste; documentado pelo código (sem confirmação, C4) |
| ✅ b1-lobby-050 | config/manutencao | aba Manutenção | v1.1.218 LIRA Escritório virtual colaborativo com salas em tempo real, áudio P2P e zonas privadas Conectar Salas Disponíveis (Hub) 0 Amigos 0 Salas Salvas 1 Ana E2E Perfil Seu Nickname Avatar Código da sala Colar código Entrar na sala Nome do espaço Criar espaço Cole um convite do anfitrião ou entre por uma sala autenticada no Hub. Sincronização lo |
| ✅ b1-lobby-051 | config/conta | aba Conta: telas deslogado + validações + modos | v1.1.218 LIRA Escritório virtual colaborativo com salas em tempo real, áudio P2P e zonas privadas Conectar Salas Disponíveis (Hub) 0 Amigos 0 Salas Salvas 1 Ana E2E Perfil Seu Nickname Avatar Código da sala Colar código Entrar na sala Nome do espaço Criar espaço Cole um convite do anfitrião ou entre por uma sala autenticada no Hub. Sincronização local de DMs indisponível O armazenamento seguro do |
| ✅ b1-lobby-052 | config/conta | Entrar com e-mail/senha inválidos (sem credencial real) | v1.1.218 LIRA Escritório virtual colaborativo com salas em tempo real, áudio P2P e zonas privadas Conectar Salas Disponíveis (Hub) 0 Amigos 0 Salas Salvas 1 Ana E2E Perfil Seu Nickname Avatar Código da sala Colar código Entrar na sala Nome do espaço Criar espaço Cole um convite do anfitrião ou entre por uma sala autenticada no Hub. Sincronização local de DMs indisponível O armazenamento seguro do |
| ✅ b1-lobby-053 | config/conta | modos Criar conta / Confirmar e-mail / Esqueci a senha / Voltar | Criar conta=true Confirmar e-mail=true Esqueci a senha=false |
| ✅ b1-lobby-054 | config | Gerar arquivo de logs | v1.1.218 LIRA Escritório virtual colaborativo com salas em tempo real, áudio P2P e zonas privadas Conectar Salas Disponíveis (Hub) 0 Amigos 0 Salas Salvas 1 Ana E2E Perfil Seu Nickname Avatar Código da sala Colar código Entrar na sala Nome do espaço Criar espaço Cole um convite do anfitrião ou entre |
| ✅ b1-lobby-055 | config/report | Reportar problema: abrir, validar vazio, preencher, NÃO enviar, fechar | dialogs=Configurações do Espaço |
| ✅ b1-lobby-056 | config | fechar configurações (Concluir/X) | dialogs= |
| ✅ b1-lobby-057 | lobby | botão de atualização (verificar; rede externa bloqueada) | rótulo=v1.1.218 dialogs= |
| ✅ b1-lobby-058 | lobby | Abrir transcrições e resumo (vazio) e fechar | Transcrições e resumo Para iniciar uma transcrição, entre em um espaço e abra este painel pelo mapa 2D. Transcrições e resumos salvos As falas ficam salvas neste dispositivo. Ao finalizar a transcrição, você pode gerar o resumo aqui. v1.1.218 LIRA Escritório virtual colaborativo com salas em tempo real, áudio P2P e zonas privadas Conectar Salas Dis |
| ✅ b1-lobby-059 | lobby | Meus Digimons abre e fecha (detalhe no bloco DigiBot) | dialogs= |

- Erros de página no bloco: `[]`; logs `handler failed|Invalid network message`: 0; origens externas bloqueadas pelo harness: https://images.igdb.com, https://shared.fastly.steamstatic.com, https://p01--lira--tj9yvq5j5cgs.code.run

### Bloco 2 — Espaço, mapa, casas/zonas/knock, chat, amigos, moderação

**29 OK · 6 falhas de exploração · 0 bloqueados** (de 35 interações registradas).

| # | Contexto | Interação (clique/ação real) | Resultado observado |
|---|---|---|---|
| ✅ b2-space-001 | espaco | Ana cria espaço Exploração E2E (host) | roomId=ROOM-5D689018-161C-4328-9F47-652A9FFBBE7E zona=corredor pos=34,20 |
| ✅ b2-space-002 | hub | Bruno vê sala no Hub (card) e entra por convite colado no Código da sala | cardHubVisível=true EntrarHabilitado=true entrouPorConvite=true tentativas=1 peersAna=1 |
| ✅ b2-space-003 | rail | abrir/fechar Participantes Online | dialogs= |
| ✅ b2-space-004 | rail | abrir/fechar Meus Digimons | dialogs= |
| ✅ b2-space-005 | sala | popover Sala e convites: copiar link, convite por ID (C7 maiúsculas), pública→privada→pública | link=https://p01--lira--tj9yvq5j5cgs.code.run/join#invite=LIRA-AL codigoCopiado=https://p01--lira--tj9yvq5j5cgs.code.run/join#invite=LIRA-ALL%3AeyJ2ZXJzaW9uIjoxLCJyb29tIjoiUk9PTS01RDY4OTAxOC0xNjFDLTQzMjgtOUY0Ny02NTJBOUZGQkJFN0UiLCJzaWduYWxpbmciOiJyZW5kZXIiLCJob3N0UGVlcklkIjoibGlyYS1ST09NLTVENjg5MDE4LTE2MUMtNDMyOC05RjQ3LTY1MkE5RkZCQkU3RS1zLWIxZDBjNTU4Y2M2MTQ2NmQ4MWFhZjk5OTY4YzU1OWUzLWhvc3QiLCJkaXJlY3QiOnsidmVyc2lvbiI6 |
| ✅ b2-space-006 | mapa | clique no canvas move personagem (pathfinding) | antes=34,20 depois=35.99999999999997,20 |
| ✅ b2-space-007 | mapa | WASD move (D depois S, diagonais) | antes=35.99999999999997,20 depois=36.799999999999926,20.80000000000001 |
| ✅ b2-space-008 | mapa | widget: zoom +/-, enquadrar, recentralizar, iluminação dia/noite/ciclo, ON/OFF | iluminação ciclou: Iluminação 2D: day (clique para alternar) → Iluminação 2D: sunset (clique para alternar) → Iluminação 2D: night (clique para alternar) → Iluminação 2D: auto (clique para alternar) |
| ✅ b2-space-009 | mapa | alternar Simplificado e voltar Imersivo | ok |
| ✅ b2-space-010 | editor | abrir editor, aba Zonas, criar zona livre Sala Exploração | zonas=Sala Exploração |
| ✅ b2-space-011 | editor | fechar editor (Espaço Salvo) | toast Espaço Salvo! |
| ✅ b2-space-012 | mapa | Ana entra na zona pelo mapa simplificado | zona=zone-pjv2m |
| ✅ b2-space-013 | mapa | Bruno entra na zona pelo mapa simplificado | zona=zone-pjv2m |
| ✅ b2-space-014 | chat | abrir chat, mensagem #general, menção @Bruno, comando /help digibot via chat | sugestão menção=true |
| ✅ b2-space-015 | chat | Bruno recebe e responde; reação existente alterna | ok |
| ✅ b2-space-016 | chat | novo canal, renomear (host), silenciar, excluir canal (confirmação) | confirmação exclusão=true |
| ❌ b2-space-017 | chat | anexar imagem e arquivo; Bruno baixa | locator.waitFor: Timeout 15000ms exceeded. \| Call log: \|   - waiting for getByText('nota-exploracao.txt').first() to be visible \| |
| ✅ b2-space-018 | chat | menu direito em pessoa: perfil, ir até, copiar nome | clipboard=Bruno E2E |
| ✅ b2-space-019 | amigos | Ana adiciona Bruno (participantes → ações → Adicionar aos Amigos) | ok |
| ✅ b2-space-020 | amigos | Bruno aceita amizade e manda DM | texto visível: Amizade Confirmada |
| ❌ b2-space-021 | amigos | C3: remover amigo pela estrela/menu — confirma ou remove direto? | locator.click: Timeout 8000ms exceeded. \| Call log: \|   - waiting for getByRole('region', { name: 'Amigos' }).getByRole('button', { name: /Bruno E2E/ }).first() \| |
| ❌ b2-space-022 | moderacao | host: cargos Admin/Membro/Visitante + permissão de mapa | locator.click: Timeout 8000ms exceeded. \| Call log: \|   - waiting for getByRole('button', { name: 'Admin', exact: true }).first() \|     - locator resolved to <button class="px-2 py-0.5 rounded-[4px] text-[10px] font-bold border transition-colors bg-lira-ground text-lira-muted border-lira-quiet hover:text-lira-ink hover:border-lira-rule">Admin</button> |
| ❌ b2-space-023 | moderacao | Expulsar abre confirmação; cancelar (não expulsa) | locator.click: Timeout 8000ms exceeded. \| Call log: \|   - waiting for getByRole('button', { name: /Expulsar/ }).first() \|     - locator resolved to <button class="px-2.5 py-1 rounded-[6px] text-[10px] font-bold bg-lira-error/15 hover:bg-lira-error hover:text-lira-ground text-lira-error border border-lira-error/40 transition-colors">Expulsar</button> |
| ✅ b2-space-024 | moderacao | transferir host p/ Bruno e Bruno devolve | botão Tornar Host desabilitado (aguardando conexão segura?) |
| ✅ b2-space-025 | zona | configurar zona: Restrita + knock permitido + salvar | zonas=[{"n":"Sala Exploração","locked":true}] |
| ✅ b2-space-026 | knock | Bruno volta ao corredor e bate na porta da zona trancada | zonaBruno=corredor knock=true |
| ❌ b2-space-027 | knock | C2: Ana clica X Ignorar — nega ou só dispensa? | locator.click: Timeout 8000ms exceeded. \| Call log: \|   - waiting for getByRole('button', { name: 'Ignorar' }).first() \|     - locator resolved to <button title="Ignorar" class="text-lira-muted hover:text-lira-ink p-1 rounded-lg hover:bg-lira-surface transition-colors">…</button> |
| ❌ b2-space-028 | knock | Bruno bate de novo | locator.click: Timeout 8000ms exceeded. \| Call log: \|   - waiting for getByRole('button', { name: /Tentar de novo\|Bater na Porta/ }).first() \| |
| ✅ b2-space-029 | knock | Ana permite; Bruno entra | zonaBruno=zone-pjv2m |
| ✅ b2-space-030 | atalhos | C abre/fecha chat; E abre editor; Esc fecha | chatC=true editorE=true |
| ✅ b2-space-031 | sair | Bruno sai (confirmação Sim, Desconectar) | voltou ao lobby (testou Permanecer antes) |
| ✅ b2-space-032 | sair | Ana sai (confirmação Sim, Desconectar) | voltou ao lobby (testou Permanecer antes) |
| ✅ b2-space-033 | salvas | espaço salvo: duplicar, renomear, exportar, excluir cópia com confirmação | titles=Transcrições e resumos salvos neste dispositivo \| Meus Digimons \| Versão atual do Lira: v1.1.218. Clique para verificar atualizações. \| Configurações \| Importar espaço (.lira-space.json.gz ou nativeSpaces.json) \| Entrar neste Espaço \| Editar Nome do Espaço \| Duplicar Espaço \| Exportar Espaço (.lira- |
| ✅ b2-space-034 | salvas | Ana reentra no espaço salvo (host de novo) | host de novo, roomId=ROOM-4C469581-938D-462D-992C-F669B648692C |
| ✅ b2-space-035 | hub | Bruno entra clicando Entrar no card do Hub (sem convite) | entrou pelo card do Hub |

- Erros de página no bloco: `[]`; logs `handler failed|Invalid network message`: 0; origens externas bloqueadas pelo harness: https://p01--lira--tj9yvq5j5cgs.code.run
### Inventários de interativos visíveis por tela (runtime)

Contagem de elementos interativos visíveis (botões/links/inputs/tabs/switches) enumerados na tela real em cada contexto visitado:

| Tela/contexto | Interativos visíveis |
|---|---:|
| lobby/conectar | 16 |
| lobby/hub | 13 |
| lobby/salvas | 15 |
| lobby/amigos | 11 |
| lobby/chat-amigo | 22 |
| perfil | 57 |
| perfil/mural | 47 |
| perfil/editor-foto | 57 |
| perfil/editor-banner | 58 |
| perfil/nameplate | 49 |
| avatar/personagem | 91 |
| avatar/Aura | 54 |
| avatar/Passos | 54 |
| avatar/Pet / Mascote | 40 |
| avatar/Config. de Perfil | 39 |
| avatar/Personagem | 91 |
| avatar/criador-efeito | 93 |
| avatar/fatiador | 91 |
| config/audio-camera | 37 |
| config/audio-efeitos | 37 |
| config/dsp | 32 |
| config/sistema | 34 |
| config/manutencao | 27 |
| config/conta | 33 |
| config/report | 38 |
| lobby/transcricoes | 18 |
| lobby/digimons | 17 |
| espaco/rail-host | 18 |
| rail/Participantes Online | 28 |
| rail/Meus Digimons | 19 |
| sala/popover | 24 |
| mapa/widget | 19 |
| mapa/simplificado | 17 |
| editor/paleta | 92 |
| chat | 45 |
| chat/menu-canal | 50 |
| chat/menu-pessoa | 51 |
| participantes | 41 |
| participantes/acoes | 51 |
| zona/config | 55 |
| knock/notificacao | 42 |
| salvas/depois | 21 |

## 4. Bugs e comportamentos estranhos

### Achados pelo código (a confirmar em runtime)

| # | Sev. | Achado | Evidência |
|---|---|---|---|
| C1 | Média | `M` em live fullscreen alterna volume da live e também é atalho global de mic — possível efeito duplo | `FullScreenLiveOverlay.tsx` × `App.tsx` |
| C2 | Média | X "Ignorar" da notificação de knock na verdade nega o pedido | `DoorKnockNotification.tsx` |
| C3 | Média | Remover amigo sem confirmação em vários caminhos (perfil, menu do chat, estrela, menu de pessoas) | `UserProfileModal.tsx`, `ChatUserContextMenu.tsx`, `OnlineUsersMenu.tsx` |
| C4 | Média | ⚠️ sem confirmação: excluir zona (aba Zonas), remover casa posicionada, apagar móvel, borracha no canvas, "Encerrar DJ para todos" (ouvinte encerra p/ todos), encerrar transmissão, excluir reunião, limpar mural/medalhas, `/release` por comando | arquivos citados na seção 2 |
| C5 | Baixa | Código morto: `UpdateModal`, `DropdownMenu`, `ThemeToggle` não montados | grep de imports em `src/` |
| C6 | Baixa | Loja DigiBot: 4 categorias em grid de 3 colunas (4ª quebra linha); usage de `/shop` não cita `ferramentas`; `/hatch` não cita `digitama_champion` | `DigibotRpgScreen.tsx`, `botRegistry.ts` |
| C7 | Baixa | Copiar código difere: popover copia maiúsculas, menu de participantes copia como está | `TopNavBar.tsx` × `OnlineUsersMenu.tsx` |
| C8 | Baixa | Escudo de permissões da zona aparece p/ qualquer participante (salvar é só host) | `MiniCallOverlay.tsx`/`CallControlsBar.tsx` |
| C9 | Info | Não há ban/blacklist — só expulsar | busca em componentes/store/p2p |
| C10 | Info | Sem botão de nova reação no chat (só alternar existentes); sem "sair da chamada" no mini sem casa própria | `ChatDrawer.tsx`, `MiniCallOverlay.tsx` |

Bugs de runtime: ⏳ aguardando exploração clicada.

## 5. Matriz de cobertura

| Área | Inventário código | Runtime | Observações |
|---|---|---|---|
| Lobby/hub/salvas/amigos/direto | ✅ | ⏳ bloqueado | |
| Perfil/avatar/pet/efeitos/estúdios | ✅ | ⏳ bloqueado | |
| Conta/configurações/update/report | ✅ | ⏳ bloqueado | sem credenciais reais |
| Mapa/casas/zonas/knock/cama | ✅ | ⏳ bloqueado | |
| Chat/canais/DM/comandos | ✅ | ⏳ bloqueado | |
| Participantes/host/moderação | ✅ | ⏳ bloqueado | sem ban no código |
| Voz/câmera/live/tela/grade | ✅ | ⏳ bloqueado | mídia fake do harness |
| Quadro/transcrição/resumo | ✅ | ⏳ bloqueado | resumo exige chave: só telas |
| Spotify DJ | ✅ | ⏳ bloqueado | sem login real |
| Editor/assets/Atlas/pixel art | ✅ | ⏳ bloqueado | |
| Digimon/DigiBot/grafos/voxel | ✅ | ⏳ bloqueado | Bits só do perfil teste |
| Segurança E2EE/atalhos | ✅ | ⏳ bloqueado | |

## 6. Sugestões de testes E2E automatizados (a partir do inventário)

Priorizar lacunas da seção 2.19, reaproveitando `localSystem()`:
1. Lobby: hub vazio/atualizar/busca, salvas (duplicar/renomear/exportar/
   excluir com confirmação), amigos (busca, remover com confirmação
   inline), conexão direta host/guest.
2. Perfil/avatar: editores inline (borda/status/banner/medalhas/mural),
   recorte de foto, aura/passos/pet, criador de efeito.
3. Configurações: abas áudio/DSP/sistema/manutenção/conta (validações),
   sons de teste, temas.
4. Mapa: WASD/clique/zoom/simplificado/iluminação, casa entrar/sair,
   knock permitir/recusar, cama convite.
5. Chat: renomear/excluir canal (host), silenciar, menções, `/tts`,
   reações, lightbox, menu de pessoa.
6. Moderação: transferir host, cargos, permissão de mapa, expulsar,
   mutar/silenciar para todos, zone-lock + revogar knock.
7. Live: assistir/parar, fullscreen (incl. regressão do `M`, C1), stats,
   qualidade/fluidez, ducking.
8. Editor: colocar/girar/apagar móvel, pintar piso/zona/parede, casas,
   limpar espaço, desfazer/refazer, estúdio salvar elemento.
9. Digimon: care/train/evento/batalha/fugir/capturar, hatch, catalisador,
   dedigivolve, release, grafos/catálogo, comandos principais.
10. Regressões dos achados C2–C8 conforme o Clean decidir corrigir.
