# Lira Context

Lira Desktop Virtual Office & Coworking with Pixel Art, Realtime Map Editor, Zone Calls, Screenshare, and Noise Suppression.

## Language

### Avatar & Character Customization

**Avatar Preset**:
A selectable, reusable visual variant of a modular avatar component (e.g. hair style, shirt type, facial hair).
_Avoid_: Skin preset, character template

**Component Layer**:
One of the eleven canonical visual rendering layers that compose the complete modular avatar (`skin`, `eyes`, `hair`, `facialHair`, `top`, `jacket`, `bottom`, `shoes`, `hat`, `glasses`, `other`).
_Avoid_: Body part, sprite slot

**Avatar Sprite Sheet**:
A PNG image file containing packed graphic frames, poses, and angles for modular avatar components.
_Avoid_: Spritemap, texture page

**Sprite Atlas XML**:
An XML metadata file in Sparrow/Starling/TexturePacker format mapping subtexture names (`<category>_<presetId>_<direction>_<frame>`), source coordinates `(x, y)`, dimensions `(width, height)`, and frame offsets for elements packed in an Avatar Sprite Sheet.
_Avoid_: Coordinates list, sprite config

**AvatarAtlasManager**:
Engine service that asynchronously fetches, parses, and caches avatar spritesheets and XML atlases, providing O(1) subtexture coordinates and canvas draw calls.
_Avoid_: Sprite cache, texture helper

**Custom Asset**:
A user-created or user-customized pixel art graphic element stored permanently in native assets or space data.
_Avoid_: Upload, custom image

**Bake on Demand**:
Dynamic offscreen canvas rasterization that renders a procedural or composite preset into an editable pixel art raster buffer.
_Avoid_: Screenshot, raster copy

**Hybrid Fallback**:
Rendering resolution order where the engine attempts to draw from the Sprite Atlas first, then custom native assets, falling back to legacy procedural renderers if no raster sprite exists.
_Avoid_: Fallback cascade, double render

### Chamada de Zona & Mídia

**Chamada de Zona**:
Mesh de áudio e vídeo formada automaticamente entre os participantes cujo identificador de zona atual coincide dentro de uma sala privada.
_Avoid_: Videochamada, conferência

**Live**:
Transmissão da tela de um participante para os demais presentes na mesma zona.
_Avoid_: Stream, broadcast

**Trilha Local**:
Fluxo de microfone e webcam do próprio usuário após processamento de áudio, sempre com uma trilha de áudio e uma de vídeo.
_Avoid_: Stream do mic

### Interface & Primitivos de UI

Contrato completo dos componentes, z-index e portais em `docs/ui-primitives.md`.

**Primitivos de UI (`src/components/ui/`)**:
Wrappers centralizados sobre `@radix-ui/*` (`Dialog`, `Popover`, `DropdownMenu`, `Tabs`, `Switch`, `Slider`, `Tooltip`) com portais seguros para SSR e tokens `lira-*`.
_Avoid_: Modais manuais com `fixed inset-0`, `createPortal` avulso ou listeners manuais de overlay

**PointMenu**:
Wrapper baseado em `Popover` + `PopoverAnchor` com `virtualRef` e colisão automática de viewport para menus abertos por coordenada `{ x, y }`.
_Avoid_: `placeContextMenu`, cálculo manual de `getBoundingClientRect` ou menus `{ x, y }` artesanais

**CustomDropdown**:
Seletor único padronizado sobre `@radix-ui/react-select` em `src/components/common/CustomDropdown.tsx`.
_Avoid_: `<select>` nativo ou dropdowns manuais

**ScalarSlider**:
Adaptador fino de `Slider` (`@radix-ui/react-slider`) para controles escalares (`value: number`, `onValueChange`, `onValueCommit`), incluindo suporte a trilhos customizados via `trackStyle`.
_Avoid_: `<input type="range">` artesanal

**Switch e Tabs Radix**:
Primitivos `Switch` (`@radix-ui/react-switch`) e `Tabs` (`@radix-ui/react-tabs`) para alternadores binários e grupos de abas com suporte a teclado.
_Avoid_: Toggles `sr-only peer` ou seletores manuais de aba sem `Tabs`

