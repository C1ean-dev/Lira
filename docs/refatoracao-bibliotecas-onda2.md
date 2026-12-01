# Refatoração gradual do Lira com bibliotecas — Onda 2 (UI Radix e Menus de Contexto)

Branch: `substituir_por_bibliotecas` · início: 2026-12-01 · continuação de [refatoracao-bibliotecas.md](./refatoracao-bibliotecas.md).

## Objetivo e decisões

Adotar de forma sistemática os primitivos `@radix-ui/*` já instalados e encapsulados em `src/components/ui/` (`Dialog`, `Popover`, `DropdownMenu`, `Tabs`, `Slider`, `Switch`) e padronizar os menus de contexto, eliminando modais manuais com `fixed inset-0`, portais artesanais (`createPortal`), cálculos manuais de `getBoundingClientRect` / colisão com viewport, listeners globais repetidos de `mousedown`/`Escape`/`resize`/`scroll`, toggles checkbox duplicados, abas manuais e `<input type="range">` artesanais.

Decisões arquiteturais:
- **Reaproveitar o que já está instalado:** `package.json` já inclui `@radix-ui/react-dialog`, `@radix-ui/react-popover`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-select`, `@radix-ui/react-slider`, `@radix-ui/react-switch`, `@radix-ui/react-tabs` e `@radix-ui/react-tooltip`, além dos wrappers em `src/components/ui/`.
- **Menus de contexto por coordenada `{ x, y }` vs trigger DOM:** menus abertos programaticamente a partir de estado `{ x, y }` ou contendo controles interativos (como os sliders de volume e troca de rota em `ParticipantContextMenu.tsx`) usam um primitivo compartilhado baseado em `Popover` + `PopoverAnchor` com `virtualRef` (`getBoundingClientRect` no ponto `(x, y)`) e `avoidCollisions`. Onde houver trigger DOM direto de clique direito, avaliar `@radix-ui/react-context-menu`.
- **Hover cards / popovers:** para `UpdateChangelogHover.tsx`, avaliar `@radix-ui/react-hover-card` ou `Popover` com gatilho de hover/clique, preservando a prop `forceOpen` e os modos `placement="bottom" | "right"`.
- **Preservar visual e contratos:** manter os tokens `lira-*`, bordas tracejadas (`border-dashed border-lira-rule`), tipografia (`font-mono` / `font-display`) e as props públicas dos componentes consumidores.
- **Esclarecimento sobre RNNoise (fora desta onda):** `src/media/RnnoiseProcessor.ts` (motor `'rnnoise'`) **já utiliza `@jitsi/rnnoise-wasm`** (compilação WASM do RNNoise em C), enquanto `native/rnnoise-rust` (motor `'rnnoise-rust'`) é o segundo motor. Nenhum motor de supressão de ruído é alterado nesta onda; uma eventual inclusão de um terceiro motor (por exemplo, via crate `nnnoiseless`) fica fora deste roteiro para decisão separada.

## Regras, contratos e ambiente

- **TDD por etapa:** escrever ou ajustar os testes antes da migração, executar após implementar e remover o código manual substituído.
- **Compatibilidade SSR (`renderToStaticMarkup`) vs Portais do Radix:** diversas suítes existentes renderizam componentes com `renderToStaticMarkup` (ambiente Node, sem `document`). Os wrappers em `src/components/ui/` devem montar `Portal` somente quando `typeof document !== 'undefined'` (renderizando inline no fallback SSR), e cada etapa deve incluir testes reais de interação em `// @vitest-environment jsdom` com `@testing-library/react` e `@testing-library/user-event` (seguindo `src/__tests__/components/customDropdown.test.tsx`).
- **Allowlist de produção:** `package.json` deve manter `dependencies` estritamente igual a `['electron-log', 'ws']` (verificado por `src/__tests__/core/productionPackage.test.ts`). Qualquer nova dependência de UI eventualmente necessária (como `@radix-ui/react-context-menu` ou `@radix-ui/react-hover-card`) deve entrar em `devDependencies` com versão exata e `package-lock.json` atualizado.
- **Worktree com Junction de `node_modules`:** neste worktree, `node_modules` pode estar vinculado via NTFS Junction ao repositório principal (`C:\Users\DRT13961\Documents\Lira\node_modules`). **Nunca** executar `npm install` enquanto `node_modules` for um Junction. Caso alguma etapa futura exija instalar uma nova dependência, remover primeiro o junction (`cmd /c rmdir node_modules`) e rodar `npm ci` antes de instalar o novo pacote.
- **Validação e fluxo:** validar somente executando arquivos de teste relevantes e `src/__tests__/core/productionTypes.test.ts`. Não executar `test:all`, não abrir o aplicativo/navegador nem rodar build completo sem consultar o usuário. Não criar PR nem publicar; fazer commits separados por etapa.

## Linha de base (Etapa 0)

- Commit base: `c91a0d2` (branch `substituir_por_bibliotecas`).
- Comando executado na preparação:

```powershell
.\node_modules\.bin\vitest.cmd run `
  src/__tests__/core/productionTypes.test.ts `
  src/__tests__/core/productionPackage.test.ts `
  src/__tests__/components/customDropdown.test.tsx `
  src/__tests__/components/updateChangelogHover.test.tsx `
  src/__tests__/components/reportIssueModal.test.tsx `
  src/__tests__/components/screenShareModal.test.tsx `
  src/__tests__/components/spotifyDjModal.test.tsx `
  src/__tests__/components/atlasExportModal.test.tsx `
  src/__tests__/components/audioSettingsModalIssueButton.test.tsx `
  src/__tests__/crypto/safetyNumberDedup.test.tsx `
  src/__tests__/p2p/chatUserContextMenu.test.tsx `
  src/__tests__/p2p/roomSettingsPermissions.test.ts `
  --maxWorkers=2
```

- Resultado: **12 arquivos aprovados (12), 97 testes aprovados (97)** em 25,61 s (incluindo checagem TypeScript de produção e contratos de empacotamento).

## Etapas

### [x] 0. Preparação, roteiro e linha de base

- [x] Mapear componentes manuais vs primitivos `@radix-ui/*` já instalados e pendentes de adoção.
- [x] Registrar esclarecimento sobre `@jitsi/rnnoise-wasm` (`RnnoiseProcessor.ts`) e regra de `node_modules` Junction no worktree.
- [x] Executar linha de base direcionada e registrar contagem real (12 arquivos, 97 testes aprovados).

Aceite: roteiro documentado em `docs/refatoracao-bibliotecas-onda2.md` e linha de base verde registrada.

### [x] 1. Primitivos base em `src/components/ui/`

- [x] Tornar `Dialog.tsx`, `Popover.tsx` e `DropdownMenu.tsx` compatíveis com SSR (`renderToStaticMarkup` sem `document`) aplicando `Portal` apenas no browser (`typeof document !== 'undefined'`).
- [x] Criar componente compartilhado `PointMenu` em `src/components/ui/PointMenu.tsx` usando `Popover` + `PopoverAnchor` com `virtualRef` posicionado em `(x, y)` e colisão automática (`avoidCollisions`, `collisionPadding`), para menus abertos por coordenadas de ponteiro.
- [x] Decisão de contexto: todos os menus de contexto atuais são controlados por coordenadas `{ x, y }` (e um deles inclui sliders e controles interativos), adotando `PointMenu` exclusivamente sem adicionar `@radix-ui/react-context-menu` nesta etapa.
- [x] Exportar os novos helpers em `src/components/ui/index.ts`.
- [x] Criar `src/__tests__/components/uiPrimitives.test.tsx` (`// @vitest-environment jsdom`) e `src/__tests__/components/uiPrimitivesSsr.test.tsx` (SSR Node sem `document`) testando abertura, `Escape`, clique fora, retorno de foco e ancoragem virtual `(x, y)`.

Testar: `uiPrimitives.test.tsx`, `customDropdown.test.tsx`, `productionTypes.test.ts` e `productionPackage.test.ts`.

### [x] 2. Menus de Contexto

- [x] Migrar `src/components/chat/ChatContextMenu.tsx` (106 → 63 linhas) para `PointMenu`, removendo `placeContextMenu` e os listeners globais de `mousedown`/`keydown`.
- [x] Migrar `src/components/chat/ChatUserContextMenu.tsx` (134 → 105 linhas) para `PointMenu`, preservando `role="menu"`, `role="menuitem"`, foco prévio (`onOpenAutoFocus` preventDefault) e `onMouseDown={(e) => e.preventDefault()}` em `Copiar seleção`, além de todos os estados de amizade (`can-add`, `pending`, `friend`, `self`).
- [x] Migrar a camada de overlay, posicionamento `(x, y)`, clamping e fechamento de `src/components/grid/ParticipantContextMenu.tsx` para `PointMenu`, mantendo os controles internos de volume por participante, DJ, live e troca de rota TURN/P2P.
- [x] Adicionar testes `jsdom` em `src/__tests__/components/contextMenus.test.tsx` para fechamento por `Escape`, clique fora, clique em item e preservação de foco/seleção no chat.

Testar: `chatUserContextMenu.test.tsx`, novos testes de interação de `ChatContextMenu`/`ParticipantContextMenu` e `productionTypes.test.ts`.

### [x] 3. Popovers, Hover Cards e Menus Flutuantes

- [x] Migrar `src/components/common/UpdateChangelogHover.tsx` para `Popover` + `PopoverAnchor` (sem instalar pacote adicional), removendo `createPortal`, `rightCoords`, `updateRightCoords`, `resize`/`scroll` e `mousedown` click-outside, preservando `forceOpen`, `align` e `placement="bottom" | "right"`.
- [x] Migrar menus e popovers flutuantes em `AvatarAnimationsButton.tsx`, `LiveTransmissionInfo.tsx`, `CallControlsBar.tsx` (preservando ordem de hooks), `MapControlsWidget.tsx` e `TopNavBar.tsx` (`Sala e convites`) para `Popover` / `PopoverTrigger` / `PopoverAnchor` / `PopoverContent` de `src/components/ui/Popover.tsx`.
- [x] Garantir remoção de `createPortal` manual e handlers globais redundantes nesses componentes (apenas o `createPortal` de `ReportIssueModal` em `TopNavBar.tsx` permanece até a Etapa 4) e adicionar testes `jsdom` reais em `floatingPopovers.test.tsx`, `avatarAnimationsButton.test.tsx` e `liveTransmissionInfo.test.tsx`.

Testar: `updateChangelogHover.test.tsx`, suítes dos componentes alterados e `productionTypes.test.ts`.

### [x] 4. Modais com `Dialog` (Lote A — diálogos simples e de sistema)

- [x] Migrar `src/components/ConfirmModal.tsx` preservando o atalho `Enter` para confirmar e foco acessível.
- [x] Migrar `src/components/UpdateModal.tsx` e `src/components/ReportIssueModal.tsx` (removendo o `createPortal` restante em `src/components/TopNavBar.tsx` e preservando retorno de foco ao botão `Reportar erro`).
- [x] Migrar `src/components/security/SafetyNumberModal.tsx`.
- [x] Migrar `src/components/common/ImageCropModal.tsx` e `src/components/pets/PetApiSettings.tsx` (`PetApiSettings.tsx` removido posteriormente ao integrar `main` / PR #252).
- [x] Manter compatibilidade com testes SSR existentes e adicionar casos `jsdom` reais em `src/__tests__/components/dialogsBatchA.test.tsx`.

Testar: `reportIssueModal.test.tsx`, `safetyNumberDedup.test.tsx`, testes de `ConfirmModal`/`UpdateModal` e `productionTypes.test.ts`.

### [x] 5. Modais com `Dialog` (Lote B — configurações, sala, chamada, perfil e Spotify)

- [x] Migrar `src/components/AudioSettingsModal.tsx` e `src/components/RoomSettingsModal.tsx` para `Dialog`, preservando o fechamento isolado de `ReportIssueModal` ao pressionar `Escape`.
- [x] Migrar `src/components/ScreenShareModal.tsx` e `src/components/spotify/SpotifyJamModal.tsx` (bloqueando fechamento enquanto `djLoading` estiver ativo).
- [x] Migrar `src/components/lobby/LobbyChatModal.tsx` e `src/components/profile/UserProfileModal.tsx` (fechando o editor inline antes do perfil ao pressionar `Escape`).
- [x] Verificar interação com `CustomDropdown` (`@radix-ui/react-select`) e diálogos/editores aninhados em `src/__tests__/components/dialogsBatchB.test.tsx`.

Testar: `screenShareModal.test.tsx`, `spotifyDjModal.test.tsx`, `audioSettingsModalIssueButton.test.tsx`, `roomSettingsPermissions.test.ts`, `customDropdown.test.tsx` e `productionTypes.test.ts`.

### [x] 6. Modais com `Dialog` (Lote C — estúdios de avatar e assets)

- [x] Migrar `src/components/AvatarCustomizerModal.tsx`, `src/components/avatar-customizer/AtlasExportModal.tsx`, `src/components/avatar-customizer/AtlasImportModal.tsx` e `src/components/avatar-customizer/AvatarEffectCreatorModal.tsx`.
- [x] Migrar `src/components/avatar-customizer/AvatarSpritesheetSlicerModal.tsx`, `src/editor/avatar/AvatarPixelArtModal.tsx` e `src/editor/CustomElementModal.tsx`.
- [x] Tratar `onEscapeKeyDown` e `onPointerDownOutside` onde o editor possui ferramentas internas (ex.: cancelar seleção/ferramenta ativa antes de fechar o modal, ou evitar perda acidental de desenho ao clicar fora).
- [x] **Explicitamente fora do escopo de `Dialog`:** `AppUpdateScreen.tsx` (tela dedicada de boot/atualização), `ErrorBoundary.tsx` (fallback de erro fatal sem dependências extras de árvore React), `FullScreenLiveOverlay.tsx`, `WhiteboardPanel.tsx`, `ChatDrawer.tsx` e a tela inicial do `LobbyModal.tsx` (que atuam como superfícies/drawers ou fluxos de tela cheia, não diálogos modais simples).

Testar: `atlasExportModal.test.tsx`, suítes de editor/customizador de avatar e `productionTypes.test.ts`.

### [x] 7. `Switch` e `Tabs` com Radix

- [x] Substituir os 8 toggles `<input type="checkbox">` + estilização Tailwind duplicada em `src/components/settings/SystemSettingsTab.tsx` (5x) e `src/components/settings/AdvancedAudioTab.tsx` (3x), além dos `role="switch"` manuais em `AudioDevicesTab.tsx`, `AvatarEffectsPanel.tsx` e `AvatarEffectCreatorModal.tsx`, pelo componente `Switch` de `src/components/ui/Switch.tsx`.
- [x] Migrar os seletores manuais de aba (`activeTab` / `setActiveTab`) em `RoomSettingsModal.tsx`, `ScreenShareModal.tsx`, `UserProfileModal.tsx`, `LobbyModal.tsx`, `AssetPalette.tsx` e `CustomElementModal.tsx` para `Tabs`, `TabsList`, `TabsTrigger` e `TabsContent` de `src/components/ui/Tabs.tsx`.

Testar: suítes de configurações de áudio/sistema, modais migrados, navegação por teclado (`ArrowLeft`/`ArrowRight` nas abas e `Space` no switch) e `productionTypes.test.ts`.

### [x] 8. `Slider` com Radix + Revisão e encerramento

- [x] Migrar os `<input type="range">` de áudio, chamada e Spotify (`AudioDevicesTab.tsx`, `ParticipantContextMenu.tsx`, `GridParticipantTile.tsx`, `FullScreenLiveOverlay.tsx`, `MiniCallOverlay.tsx`, `ScreenShareModal.tsx`, `SpotifyJamModal.tsx`, `SpotifyJamSideDisplay.tsx`, `SpotifyPlaybackCrop.tsx`) para `Slider`/`ScalarSlider` (`src/components/ui/Slider.tsx`), criando um adaptador fino para manter API escalar (`value: number`, `onValueChange`).
- [x] Migrar os `<input type="range">` dos editores e pickers (`AvatarEffectCreatorModal.tsx`, `AvatarEffectsPanel.tsx`, `AvatarSpritesheetSlicerModal.tsx`, `ImageCropModal.tsx`, `ColorWheelPicker.tsx` preservando os gradientes via `trackStyle`, `AnimationTimeline.tsx`, `FurnitureLightControls.tsx`, `TransparencyControls.tsx`), além dos 3 toggles `sr-only peer` remanescentes (`ScreenShareModal.tsx`, `AvatarSpritesheetSlicerModal.tsx`, `TransparencyControls.tsx`).
- [x] Remover código morto, helpers de posicionamento órfãos e event listeners não utilizados (auditoria em `src/` confirmou zero `type="range"`, zero `sr-only peer`, zero `placeContextMenu` e zero `createPortal` fora de `src/components/ui/`).
- [x] Executar regressão completa `vitest run --maxWorkers=2` (505 arquivos: 500/505 na rodada geral + revalidação em 5/5 arquivos após shims/asserções de `Slider`, incluindo `src/__tests__/core/productionTypes.test.ts` e `src/__tests__/core/productionPackage.test.ts`).
- [x] Registrar build completo, abertura do aplicativo/navegador e validação visual como pendentes de consulta ao usuário.

## Registro de execução

| Etapa | Estado | Testes / resultado | Commit | Próxima ação |
| --- | --- | --- | --- | --- |
| 0 | Concluída | 12 arquivos; 97 testes aprovados (25,61 s) | — | Iniciar Etapa 1 (primitivos base em `src/components/ui/`) |
| 1 | Concluída | 5 arquivos; 30 testes aprovados (7,70 s) | — | Iniciar Etapa 2 (Menus de Contexto) |
| 2 | Concluída | 9 arquivos; 61 testes aprovados (15,75 s) | — | Iniciar Etapa 3 (Popovers, Hover Cards e Menus Flutuantes) |
| 3 | Concluída | 12 arquivos; 83 testes aprovados (26,79 s) | — | Iniciar Etapa 4 (Modais com `Dialog` — Lote A) |
| 4 | Concluída | 9 arquivos; 54 testes aprovados (19,55 s) | — | Iniciar Etapa 5 (Modais com `Dialog` — Lote B) |
| 5 | Concluída | 10 arquivos; 55 testes aprovados (22,52 s) | — | Iniciar Etapa 6 (Modais com `Dialog` — Lote C) |
| 6 | Concluída | 11 arquivos; 72 testes aprovados (20,79 s) | — | Iniciar Etapa 7 (`Switch` e `Tabs` com Radix) |
| 7 | Concluída | 16 arquivos; 130 testes aprovados (35,65 s) | — | Iniciar Etapa 8 (`Slider` com Radix + Revisão e encerramento) |
| 8 | Concluída | Regressão completa (500/505 na rodada geral de 594,84 s; `installerSelectiveBackup` 8/8 em 14,26 s; 7 arquivos / 38 testes revalidados em 36,67 s incl. `productionTypes` e `productionPackage`) | — | Concluído — build completo, abertura do app/navegador e validação visual aguardando autorização do usuário |

## Encerramento e manutenção dos padrões

Etapas 0–8 concluídas em 2026-12-01. A auditoria em `src/` (excluindo `src/__tests__/`) confirmou:
- zero `<input type="range">` remanescentes;
- zero toggles `sr-only peer` remanescentes;
- zero chamadas a `placeContextMenu`;
- zero `createPortal` fora de `src/components/ui/`;
- zero novas dependências adicionadas ao `package.json` (`dependencies` permanece `['electron-log', 'ws']`).

Documentações atualizadas para manter os contratos e o uso das bibliotecas:
- [Primitivos e padrões de UI](./ui-primitives.md) (guia permanente de componentes, escada de `z-index`, SSR e `jsdom`);
- [CONTEXT.md](../CONTEXT.md) (vocabulário canônico de interface em `### Interface & Primitivos de UI`);
- [README.md](../README.md) (arquitetura de UI e tabela de tecnologias das Ondas 1 e 2);
- [Pacote de produção](./production-package.md) (`ws` e `electron-log` externos vs bibliotecas incorporadas pelo Vite);
- [Animações no mini display](./avatar-animations.md) (`Popover` em `z-[160]` com reposicionamento automático);
- [Estúdio de Elementos](./asset-studio.md) (`Dialog`, `Tabs`, `Switch` e `ScalarSlider` em `CustomElementModal.tsx`);
- [Refatoração com bibliotecas (Onda 1)](./refatoracao-bibliotecas.md) (referência à Onda 2 e ao guia de UI).

