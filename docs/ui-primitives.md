# Primitivos e padrões de UI (`@radix-ui/*`)

Os componentes de interface do Lira usam os wrappers centralizados em `src/components/ui/` (reexportados em `src/components/ui/index.ts`) e `src/components/common/CustomDropdown.tsx`, construídos sobre `@radix-ui/*` e estilizados com Tailwind e os tokens `lira-*`.

## Regra de manutenção

Novos modais, popovers, menus flutuantes ou de contexto, seletores, abas, alternadores, sliders e tooltips devem reutilizar esses primitivos.

Não reintroduzir:
- modais manuais com `fixed inset-0`;
- chamadas diretas a `createPortal` fora de `src/components/ui/`;
- cálculo manual de coordenadas com `getBoundingClientRect` / `placeContextMenu`;
- listeners globais manuais de `mousedown`, `Escape`, `resize` ou `scroll` para fechar/reposicionar overlays;
- checkboxes artesanais `sr-only peer` para alternadores binários;
- seletores de aba manuais sem `Tabs`;
- elementos `<input type="range">` artesanais para controles deslizantes.

Superfícies que atuam como telas dedicadas, fallbacks críticos ou drawers permanecem explicitamente fora do escopo de `Dialog`: `AppUpdateScreen.tsx`, `ErrorBoundary.tsx`, `FullScreenLiveOverlay.tsx`, `WhiteboardPanel.tsx`, `ChatDrawer.tsx` e a tela inicial de `LobbyModal.tsx`.

## Mapa de primitivos

| Primitivo | Base `@radix-ui/*` | Origem | Uso principal |
| --- | --- | --- | --- |
| `Dialog`, `DialogTrigger`, `DialogPortal`, `DialogClose`, `DialogOverlay`, `DialogContent`, `DialogHeader`, `DialogFooter`, `DialogTitle`, `DialogDescription` | `@radix-ui/react-dialog` | `src/components/ui/Dialog.tsx` | Modais, confirmações, configurações e estúdios |
| `Popover`, `PopoverTrigger`, `PopoverAnchor`, `PopoverPortal`, `PopoverContent` | `@radix-ui/react-popover` | `src/components/ui/Popover.tsx` | Painéis flutuantes, menus ancorados em botões e hover cards (`UpdateChangelogHover`, `AvatarAnimationsButton`, `LiveTransmissionInfo`, `CallControlsBar`, `MapControlsWidget`, `TopNavBar`) |
| `PointMenu`, `createPointRect` | `@radix-ui/react-popover` (`PopoverAnchor` + `virtualRef`) | `src/components/ui/PointMenu.tsx` | Menus de contexto e flutuantes abertos por coordenada `{ x, y }` com colisão automática (`ChatContextMenu`, `ChatUserContextMenu`, `ParticipantContextMenu`) |
| `DropdownMenu*` | `@radix-ui/react-dropdown-menu` | `src/components/ui/DropdownMenu.tsx` | Menus de ação disparados por botão (itens, checkbox, radio e submenus) |
| `CustomDropdown` | `@radix-ui/react-select` | `src/components/common/CustomDropdown.tsx` | Seletores de valor único (combobox/select) |
| `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` | `@radix-ui/react-tabs` | `src/components/ui/Tabs.tsx` | Grupos de abas com navegação por teclado (`ArrowLeft`/`ArrowRight`) |
| `Switch` | `@radix-ui/react-switch` | `src/components/ui/Switch.tsx` | Alternadores binários acessíveis via clique ou `Space` |
| `Slider`, `ScalarSlider` | `@radix-ui/react-slider` | `src/components/ui/Slider.tsx` | Controles deslizantes; preferir `ScalarSlider` (`value: number`, `onValueChange`, `onValueCommit`), com `size="sm" \| "md"` e `trackStyle`/`trackClassName`/`rangeClassName`/`thumbClassName` |
| `TooltipProvider`, `Tooltip`, `TooltipTrigger`, `TooltipContent` | `@radix-ui/react-tooltip` | `src/components/ui/Tooltip.tsx` | Dicas de ferramenta ancoradas em controles |

## Hierarquia de camadas (`z-index`) e modais aninhados

Modais e painéis sobrepostos devem respeitar a escada explícita de `z-index` (passada via `overlayClassName` e `className` no `DialogContent`, ou `className` no `PopoverContent`/`PointMenu`):

| Camada | Uso | Exemplos |
| --- | --- | --- |
| `z-50` | Padrão dos wrappers | `DialogOverlay`, `DialogContent`, `PopoverContent`, `DropdownMenuContent` |
| `z-[95]` | Popovers ancorados à barra lateral | `TopNavBar`, `UpdateChangelogHover` |
| `z-[100]`–`z-[105]` | Menus de contexto e modais de base | `PointMenu` (`z-[100]`), `AvatarCustomizerModal` (`z-[100]`), `RoomSettingsModal` (`z-[105]`) |
| `z-[110]` | Modais de sistema/configuração e submodais de nível 2 | `ConfirmModal`, `ScreenShareModal`, `AtlasExportModal`, `AtlasImportModal`, `CustomElementModal` |
| `z-[120]` | Áudio, estúdios sobrepostos e popovers em tela cheia | `AudioSettingsModal`, `AvatarEffectCreatorModal`, `AvatarSpritesheetSlicerModal`, `LiveTransmissionInfo` |
| `z-[130]` | Alertas/reporte e submodais de nível 3 | `ReportIssueModal`, `UpdateModal`, `AvatarPixelArtModal`, modal XML de `AvatarSpritesheetSlicerModal` |
| `z-[140]` | Dicas de ferramenta | `TooltipContent` |
| `z-[160]` | Popovers acima de mini-displays e overlays | `AvatarAnimationsButton` |

Modais aninhados devem ser montados como `<Dialog>` irmãos no JSX (nunca dentro de outro `DialogContent`), coordenando `z-index` e fechamento por `Escape` para que o diálogo superior feche primeiro.

## Contratos técnicos (Radix + Tailwind + SSR/jsdom)

1. **Portais seguros em SSR (`renderToStaticMarkup`):** `DialogContent`, `PopoverContent` e `DropdownMenuContent` (além de `PointMenu`, que delega ao `Popover`) verificam `typeof document !== 'undefined'` para montar `Portal` no navegador e renderizar inline no fallback SSR em ambiente Node.
2. **Não passar `relative` em `DialogContent`:** o utilitário `cn` (`tailwind-merge`) remove `fixed` quando `relative` é informado no `className`, quebrando a centralização do diálogo.
3. **`id` explícito em `DialogTitle`:** ao definir um `id` próprio em `DialogTitle`, passar o mesmo identificador em `aria-labelledby` no `DialogContent` para preservar a associação acessível do Radix.
4. **Proteção em editores com canvas:** estúdios com pintura ou recorte devem usar `onPointerDownOutside={(e) => e.preventDefault()}` e tratar `onEscapeKeyDown` quando houver ferramenta ou seleção ativa (`AvatarEffectCreatorModal`, `AvatarSpritesheetSlicerModal`, `AvatarPixelArtModal`, `CustomElementModal`).
5. **`TabsContent` com `flex`:** sempre incluir `data-[state=inactive]:hidden` ao aplicar `flex` em `TabsContent`, evitando que `display: flex` sobreponha o atributo HTML `[hidden] { display: none }`.
6. **`Slider` e `ScalarSlider`:** `@radix-ui/react-slider` coloca `role="slider"` no `Thumb` (não no `Root`); por isso `Slider.tsx` encaminha `aria-label`, `aria-labelledby` e `aria-valuetext` diretamente ao `Thumb`. Em testes `jsdom`, fornecer shim de `ResizeObserver` (usado por `@radix-ui/react-use-size`). Na renderização SSR (`renderToStaticMarkup`), o Radix omite `aria-valuenow` até a montagem no cliente, preservando `role="slider"` e o `style` do `Range`. Para trilhos com gradiente (como matiz/luminosidade em `ColorWheelPicker`), usar `trackStyle` em vez de recriar `<input type="range">`.
7. **Tokens e composição visual:** preservar os tokens `lira-*`, bordas tracejadas (`border-dashed border-lira-rule`), tipografia (`font-mono` / `font-display`) e composição com `cn`.

## Empacotamento e dependências

As bibliotecas de UI (`@radix-ui/*`, `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority`) permanecem em `devDependencies` e são incorporadas aos bundles pelo Vite. No `package.json`, `dependencies` mantém exclusivamente `electron-log` e `ws` (verificado por `src/__tests__/core/productionPackage.test.ts`). Consulte [Pacote de produção](./production-package.md).

## Validação padrão

Alterações nesses primitivos ou em componentes consumidores devem incluir:
- testes reais de interação em `// @vitest-environment jsdom` com `@testing-library/react` e `@testing-library/user-event` (seguindo `src/__tests__/components/customDropdown.test.tsx`);
- compatibilidade com `renderToStaticMarkup` sem `document` (`src/__tests__/components/uiPrimitivesSsr.test.tsx`);
- checagem TypeScript via `src/__tests__/core/productionTypes.test.ts` e contratos de empacotamento via `src/__tests__/core/productionPackage.test.ts`;
- suítes canônicas dos primitivos em `src/__tests__/components/`: `uiPrimitives.test.tsx`, `customDropdown.test.tsx`, `contextMenus.test.tsx`, `floatingPopovers.test.tsx`, `dialogsBatchA.test.tsx`, `dialogsBatchB.test.tsx`, `dialogsBatchC.test.tsx`, `switchesAndTabs.test.tsx` e `sliders.test.tsx`.

Histórico completo das migrações em [Refatoração com bibliotecas (Onda 1)](./refatoracao-bibliotecas.md) e [Refatoração com bibliotecas — Onda 2](./refatoracao-bibliotecas-onda2.md).
