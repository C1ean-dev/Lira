# Guia de Criação, Padrões e Roadmap — Digimons em Voxel 3D (`#digibot`)

Este documento descreve a arquitetura, os padrões de design, o catálogo de gestos/animações e a lista priorizada de adição dos **148 Digimons** em estilo **Voxel 3D** no `#digibot` do Lira.

> **Status atual:** **148 / 148** concluídos (100% do catálogo). Todas as 6 ondas do roadmap foram implementadas em Voxel 3D com sprites pré-renderizados.

---

## 1. Visão Geral e Arquitetura Atual

Para entregar 3D interativo sem sobrecarregar memória de GPU/WebGL nem inflar o instalador, o `#digibot` adota uma **arquitetura híbrida em duas camadas**:

1. **Palco 3D Interativo (`Three.js`)** — usado onde há no máximo 1–2 destaques visíveis por vez:
   - Pedestal principal do Digivice ([`DigibotRpgScreen.tsx`](../src/components/chat/digibot/DigibotRpgScreen.tsx));
   - Cartões dos iniciais na tela de escolha;
   - Card do aliado ativo na arena de batalha ([`DigibotAnomalyBattleCard.tsx`](../src/components/chat/digibot/DigibotAnomalyBattleCard.tsx));
   - Modal ampliado com rotação livre por clique e arraste ([`DigimonVoxelModal.tsx`](../src/components/chat/digibot/DigimonVoxelModal.tsx)).
2. **Sprite Voxel 2D Pré-renderizado (`PNG` 512×512 transparente)** — usado em pontos de alta densidade ou envio P2P:
   - Barra da equipe (`5` slots `sm`), banco de batalha, anomalias, teia evolutiva e embeds do chat ([`DigibotRpgHelpers.tsx`](../src/components/chat/digibot/DigibotRpgHelpers.tsx), [`BotEmbedCard.tsx`](../src/components/chat/BotEmbedCard.tsx)).
3. **Fallback Automático:**
   - Espécies sem modelo 3D/sprite voxel usam automaticamente `https://digi-api.com/images/digimon/w/<imageSlug>.png` via [`digimonCatalog.ts`](../src/services/bots/digimonCatalog.ts).
   - Em ambientes sem suporte a WebGL (ou durante SSR/testes em `jsdom`), [`DigimonVoxelStage.tsx`](../src/components/chat/digibot/DigimonVoxelStage.tsx) faz fallback silencioso para `DigimonSprite`.

### Arquivos centrais do sistema Voxel 3D

| Arquivo | Responsabilidade |
| :--- | :--- |
| `src/components/chat/digibot/voxel/voxelBuilder.ts` | Grade inteira `VoxelGrid`, remoção de faces internas (*hidden-face culling*), sombreamento direcional e *Vertex Ambient Occlusion* (AO). |
| `src/components/chat/digibot/voxel/voxelTypes.ts` | Tipos compartilhados (`VoxelDigimonAction`, `VoxelRigDebugState`, `VoxelRigController` com `setResting`) e `ACTION_DURATION`. |
| `src/components/chat/digibot/voxel/voxelProps.ts` | Builders reutilizáveis de carne, barra de treino, escudo, orbe de energia e pool de partículas 3D. |
| `src/components/chat/digibot/voxel/voxelBipedRig.ts` | Rig de bípedes articulados. Cada espécie define sua geometria e seu especial. |
| `src/components/chat/digibot/voxel/voxelWolfRig.ts` | Rig quadrúpede com articulações para quatro patas e suporte a asas ou braços, como no Centarumon. O especial aceita um projétil e um ponto de disparo próprios da espécie. |
| `src/components/chat/digibot/voxel/koromonModel.ts` | Modelo de Koromon e rig de corpo arredondado usado também por Tsunomon e Tokomon. |
| `src/components/chat/digibot/voxel/angemonModel.ts` | Modelos de Angemon, MagnaAngemon e Seraphimon com trajes, asas e especiais próprios. |
| `src/components/chat/digibot/voxel/*Model.ts` | Modelos articulados por espécie. |
| `src/components/chat/digibot/voxel/voxelRegistry.ts` | Registro que mapeia `species.imageSlug` para seu `VoxelRigController`. |
| `src/components/chat/digibot/DigimonVoxelStage.tsx` | Palco WebGL `Three.js`, luzes de estúdio em 3 pontos, pedestal digital, giro automático 360°, arraste, `paused` e fallback sem WebGL. |
| `src/components/chat/digibot/DigimonVoxelModal.tsx` | Modal ampliado (`createPortal`) onde o usuário gira o modelo livremente e pode pré-visualizar todas as ações. |
| `src/services/bots/digimonCatalog.ts` | Catálogo das 148 espécies e `VOXEL_ARTWORK_BY_SLUG` para sprites `public/assets/digimon-voxel/*.webp`. |

> **Regra importante de empacotamento (`productionPackage.test.ts`):** `three` e `@types/three` devem permanecer **exclusivamente** em `devDependencies` no `package.json` (Vite faz o bundle para `dist/`). Nunca mova pacotes para `dependencies`, pois o pacote de produção valida que apenas `electron-log` e `ws` estejam listados lá.

---

## 2. Padrões de Design para Criação de Modelos Voxel 3D

### 2.1 Grade, escala e coordenadas
* **Sistema de eixos (`Three.js`):**
  * `+Y`: para cima (topo da cabeça);
  * `+Z`: para frente (focinho, garras dos pés, direção do ataque);
  * `+X`: lado esquerdo do personagem (lado direito da tela quando visto de frente).
* **Tamanho do voxel:** padrão **`VOXEL_SIZE = 0.12`**.
* **Apoio no solo (`y = 0`):** a sola dos pés (ou a base de flutuação de Digimons `In-Training`/voadores) deve alinhar em `y = 0` do `root` para encostar exatamente no disco do pedestal digital.
* **Câmera padrão do palco:** `PerspectiveCamera(34, aspect, 0.1, 100)`, `position = (0, 1.85, 5.4)`, `lookAt = (0, 1.15, 0)`.

### 2.2 Proporções por estágio
Para que todos os estágios caibam com conforto dentro da câmera padrão (inclusive durante pulos, ataques e props frontais como carne, barra ou bola de fogo), mantenha a **altura visual final entre `1.4` e `2.6` unidades** (ajustando levemente `VOXEL_SIZE` entre `0.09` e `0.13` quando o modelo precisar de mais detalhes):

| Estágio | Altura sugerida em voxels | `VOXEL_SIZE` típico | Observação de silhueta |
| :--- | :--- | :--- | :--- |
| **In-Training** | `10–13` voxels | `0.12–0.13` | Corpo compacto/esférico com orelhas, cauda ou asinhas bem marcadas. |
| **Rookie** | `18–22` voxels | `0.12` | Referência: **Agumon** tem ~21 voxels de altura; proporção *chibi* expressiva (cabeça ~40–45% da altura). |
| **Champion** | `22–28` voxels | `0.10–0.11` | Postura mais imponente, ombros/asas/cauda maiores sem sair do pedestal `r = 0.92`. |
| **Ultimate / Mega** | `26–32` voxels | `0.085–0.10` | Permite armaduras, lâminas e asas detalhadas mantendo a altura final ~`2.4–2.6` unidades. |

### 2.3 Silhueta, paleta e acabamento
1. **Paleta em 3 tons por cor principal:** sempre defina ao menos `base`, `light` (topos, barriga, cristas, sobrancelhas) e `dark` (costas, articulações, parte inferior da mandíbula).
2. **Quebrar blocos retos:** use `g.clear(...)` nos cantos externos de crânio e tronco para arredondar a silhueta voxel e evitar aparência de "caixa de sapato".
3. **Separação obrigatória de pés e garras:**
   * Mantenha pelo menos **1 voxel de espaço aberto** entre a pata esquerda e a pata direita (ex.: pernas em `x = ±3.0 * VOXEL_SIZE` com pés de largura `±2`), evitando que os pés se fundam em um bloco único.
   * Dedos/garras devem ter espaçamento ou escalonamento em triângulo para leitura clara em tamanho pequeno (`lg` e `md`).
4. **Olhos legíveis em ângulo 3/4:**
   * Posicione os olhos na metade **frontal** da lateral da cabeça (no Agumon, `z = 0..2`).
   * Use **contorno escuro + íris colorida (2 tons) + pupila + 1 voxel de brilho branco** no canto superior frontal.
5. **Iluminação e AO automáticos:** `buildVoxelGeometry` já aplica sombreamento por face (`+Y: 1.06`, `+Z: 1.00`, `±X: 0.92`, `-Z: 0.88`, `-Y: 0.74`) e *Vertex AO* nos cantos internos; evite texturas externas ou materiais com brilho metálico excessivo (`roughness ~0.55–0.65`, `metalness ~0.04–0.15`, exceto peças metálicas de `MetalGreymon`/`Andromon`).

### 2.4 Articulação, pivôs e prevenção de defeitos
* **Hierarquia recomendada:**
  ```text
  root
  ├── bodyRoot          (deslocamentos globais: agachamento, pulo, investida em Z)
  │   ├── leftLeg / rightLeg   (pivô no quadril)
  │   ├── torso                (pivô no quadril)
  │   │   ├── headGroup        (pivô no pescoço)
  │   │   │   └── lowerJaw     (pivô na dobradiça traseira da mandíbula; +rx abre para baixo)
  │   │   ├── leftArm / rightArm (pivô no ombro; sobrepor 1 voxel ao torso para nunca abrir vão)
  │   │   ├── tail             (pivô na base traseira do torso)
  │   │   └── barbellGroup     (prop de treino preso ao torso)
  │   ├── meatGroup            (prop de comida na frente da boca)
  │   ├── shieldGroup          (escudo octogonal ciano translúcido à frente do corpo)
  │   └── fireballGroup / skillProp (prop do ataque especial)
  └── particleGroup            (pool fixo de ~18 cubinhos reutilizáveis)
  ```
* **Evitar *z-fighting*:** nunca deixe voxels de dois subgrupos articulados (ex.: parte superior da cabeça e mandíbula inferior) ocuparem exatamente o mesmo plano externo em `rotation = 0`. Pare a bochecha atrás da dobradiça da mandíbula.
* **Limpeza de GPU (`dispose`):** toda geometria e todo material criado (incluindo materiais especiais de escudo, projétil e pool de partículas) devem ser explicitamente liberados em `dispose()`.

### 2.5 Padrão do Sprite Estático Complementar (`PNG`)
Todo Digimon adicionado em 3D também deve possuir um sprite correspondente em `public/assets/digimon-voxel/<imageSlug>.webp`:
* Resolução **`512 × 512` PNG RGBA** com fundo **100% transparente**.
* Sem plataforma, sem chão, sem sombra projetada no fundo e sem halo colorido nas bordas.
* Centralizado com margem aproximada de **6%** em volta da silhueta, em ângulo **3/4 frontal** alinhado ao modelo 3D.

---

## 3. Gestos, Animações e Interação na Interface

### 3.1 Contrato de código (`VoxelRigController`)
Todo modelo registrado em `voxelRegistry.ts` deve implementar `VoxelRigController` (`src/components/chat/digibot/voxel/agumonModel.ts`):

```ts
export type VoxelDigimonAction =
  | 'idle'
  | 'eat'
  | 'train'
  | 'attack'
  | 'defend'
  | 'special'
  | 'happy'
  | 'rest'

export interface VoxelRigDebugState {
  action: VoxelDigimonAction
  jawAngle: number
  meatScale: number
  shieldScale: number
  fireballScale: number
  barbellVisible: boolean
  bodyZ: number
}
```

### 3.2 Catálogo de gestos obrigatórios (8 estados)

| Ação (`type`) | Duração | Badge no palco | Gatilhos na UI / Chat | Diretriz visual e coreografia |
| :--- | :--- | :--- | :--- | :--- |
| **`idle`** | Contínuo | `3D` | Estado padrão | Respiração suave em `torso`/`headGroup`, leve balanço dos braços e abano contínuo da cauda. No palco principal gira automaticamente em 360° (`0.58 rad/s`). |
| **`eat`** | `3.4s` | `Comendo!` | Botão **Alimentar**, item de comida na Mochila ou `/care alimentar [id]` | Palco vira para 3/4 frontal (`0.35 rad`). Surge a **carne no osso** clássica na frente da boca (`12.2v` Y, `11.4v` Z), **3 mordidas rítmicas** com abertura de mandíbula e migalhas 3D com gravidade, finalizando com um pulo feliz e brilhos. |
| **`train`** | `2.6s` | `Treinando!` | Botões de atributo (`HP/ATK/DEF/SPA/SPD/SPE`) ou `/train <stat>` | **Focado estritamente em esforço físico (proibido corações/alegria).** 4 repetições pesadas de agachamento + levantamento com **barra metálica e anilhas**, tremor muscular, gotas de suor ciano saindo da cabeça e `0.6s` finais curvado ofegando. |
| **`attack`** | `1.6s` | `Atacando!` | Botão **Atacar** na arena ou `/battle attack` | Recuo de preparação (`bodyZ < 0`), investida rápida para frente (`bodyZ > 0.15`), golpes alternados de garra/membro/cabeçada e faíscas de impacto laranja/amarelo. |
| **`defend`** | `2.2s` | `Defendendo!` | Botão **Defender** na arena ou `/battle defend` | Postura agachada de guarda, braços cruzados protegendo o rosto/tronco e **escudo octogonal de energia ciano translúcido 3D** pulsando à frente com partículas. |
| **`special`** | `2.5s` | `Especial!` | Botão **Especial** na arena ou `/battle special` | Carregamento visível do ataque assinatura da espécie (no Agumon: **Bafo de Pimenta / Pepper Breath** carregando na boca aberta) + disparo de projétil/efeito 3D para frente com rastro e explosão de partículas. |
| **`happy`** | `2.4s` | `Feliz!` | Botão **Carinho** ou `/care carinho` | Pulo duplo animado, braços acenando, cauda rápida e explosão de corações/brilhos voxel. |
| **`rest`** | Contínuo (`2.8s` em prévia) | `Descansando!` | Botão **Descansar**, `/care descansar` ou estado `restingUntil > now` | Postura relaxada/abaixada, cabeça inclinada sonolenta, respiração lenta profunda e cubinhos azuis flutuando para cima. Permanece ativa via `setResting(true)` enquanto o Digimon estiver em descanso/recuperação (`!cooldowns.recovery.ready`). |

### 3.3 Comportamento de interação na tela principal vs. Modal 3D
* **Primeira tela (Pedestal principal, Seleção de inicial e Card do aliado em batalha):**
  * `interactive={false}`: o modelo gira sozinho em 360° e vira para frente quando uma ação (`eat`, `train`, `attack`, `defend`, `special`, `happy`, `rest`) é disparada.
  * **Clique / Enter / Espaço no palco** abre o [`DigimonVoxelModal`](../src/components/chat/digibot/DigimonVoxelModal.tsx) e pausa o loop WebGL de fundo (`paused={Boolean(expandedVoxel)}`).
* **Modal 3D ampliado (`DigimonVoxelModal`):**
  * `interactive={true}`: o usuário pode **clicar e arrastar** para girar o Digimon livremente (360° em Y e inclinação `-0.35..0.45 rad` em X); ao soltar, retoma a rotação suave após `1.8s`.
  * Inclui barra de pré-visualização rápida para testar todos os 7 gestos ativos em tamanho ampliado (`420×420`).

---

## 4. Passo a Passo para Adicionar um Novo Digimon

1. **Criar o modelo articulado** em `src/components/chat/digibot/voxel/<nome>Model.ts` exportando `create<Nome>VoxelRig(): VoxelRigController`.
   * Reaproveitar `voxelProps.ts` para carne, barra, escudo e partículas. Usar `voxelBipedRig.ts` ou `voxelWolfRig.ts` quando o modelo tiver a mesma configuração de articulações.
2. **Registrar no `voxelRegistry.ts`:**
   * Adicionar o `imageSlug` e a função de criação do rig em `VOXEL_RIG_BUILDERS`.
3. **Adicionar o sprite estático complementar:**
   * Salvar `public/assets/digimon-voxel/<imageSlug>.webp` (`512×512` transparente).
   * Mapear `<imageSlug>: '<arquivo>.png'` em `VOXEL_ARTWORK_BY_SLUG` dentro de `src/services/bots/digimonCatalog.ts`.
4. **Adicionar cobertura de testes** em `src/__tests__/components/digimonVoxelStage.test.tsx` validando ao menos `idle`, `eat`, `train`, `attack`, `defend`, `special` e `dispose()`.
5. **Inspeção visual em Chromium (WebGL):**
   * Renderizar o modelo nas poses `idle`, `eat`, `train`, `attack`, `defend` e `special` e verificar visualmente: enquadramento inteiro, pés separados, olhos legíveis, ausência de *z-fighting* e alinhamento correto da carne/barra/escudo/especial.
6. **Rodar checagens finais:**
   * `npx tsc --noEmit`
   * `npx vitest run src/__tests__/components/digimonVoxelStage.test.tsx src/__tests__/components/digibotRpgScreen.test.tsx src/__tests__/services/digimonBattle.test.ts src/__tests__/services/digimonEngine.test.ts src/__tests__/core/productionPackage.test.ts`

---

## 5. Lista de Adição Priorizada — Todos os 148 Digimons

A lista abaixo cobre **100% do catálogo** (`#1` a `#148` em [`digimonCatalog.ts`](../src/services/bots/digimonCatalog.ts)), ordenada em **6 ondas** para adição incremental, priorizando os **4 iniciais primários** (`STARTER_DIGIMON_IDS`: Agumon, Gabumon, Patamon, Veemon) e suas evoluções.

### Resumo de Progresso

| Onda | Foco | Quantidade | Concluídos |
| :--- | :--- | :---: | :---: |
| **Onda 1** | 4 Iniciais Primários, suas linhas canônicas e Fusão Lendária | 24 | **24** |
| **Onda 2** | Ramificações das teias dos 4 Iniciais Primários | 31 | **31** |
| **Onda 3** | Demais 8 Iniciais Escolhíveis (`ALLOWED_PICK_STARTER_IDS`) e suas linhas | 41 | **41** |
| **Onda 4** | Parceiros de Adventure 02 e Tamers secundários | 15 | **15** |
| **Onda 5** | Clássicos da Ilha Arquivo, Trevas & Vilões | 32 | **32** |
| **Onda 6** | Royal Knights & Modernos | 5 | **5** |
| **Total** | **Catálogo Completo** | **148** | **148 / 148** |

---

### Onda 1 — 4 Iniciais Primários e suas Linhas Canônicas + Fusão (24)

Prioridade máxima: desbloqueia a experiência 3D completa desde o onboarding até o estágio Mega dos 4 parceiros principais.

#### Linha Agumon (Primário #1)
- [x] `#1` **Koromon** (`In-Training` • `Data`) — slug: `Koromon` *(esférico com orelhas; especial: Bubble Blow)*
- [x] `#2` **Agumon** (`Rookie` • `Vaccine`) — slug: `Agumon` *(modelo de referência implementado)*
- [x] `#3` **Greymon** (`Champion` • `Vaccine`) — slug: `Greymon` *(dinossauro bípede com capacete de osso; especial: Mega Flame)*
- [x] `#4` **MetalGreymon** (`Ultimate` • `Vaccine`) — slug: `Metal_Greymon` *(asas, braço tridente metálico; especial: Giga Blaster)*
- [x] `#5` **WarGreymon** (`Mega` • `Vaccine`) — slug: `War_Greymon` *(armadura + Dramon Killers; especial: Gaia Force)*

#### Linha Gabumon (Primário #2)
- [x] `#6` **Tsunomon** (`In-Training` • `Data`) — slug: `Tunomon` *(esférico com chifre)*
- [x] `#7` **Gabumon** (`Rookie` • `Data`) — slug: `Gabumon` *(bípede com pele de Garurumon; especial: Blue Blaster)*
- [x] `#8` **Garurumon** (`Champion` • `Vaccine`) — slug: `Garurumon` *(quadrúpede lobo; especial: Fox Fire)*
- [x] `#9` **WereGarurumon** (`Ultimate` • `Vaccine`) — slug: `Were_Garurumon` *(bípede ágil; especial: Wolf Claw)*
- [x] `#10` **MetalGarurumon** (`Mega` • `Data`) — slug: `Metal_Garurumon` *(quadrúpede cibernético alado; especial: Cocytus Breath)*

#### Fusão Lendária (Agumon + Gabumon)
- [x] `#11` **Omnimon** (`Mega` • `Vaccine`) — slug: `Omegamon` *(capa, Grey Sword e Garuru Cannon)*

#### Linha Patamon (Primário #3)
- [x] `#12` **Tokomon** (`In-Training` • `Data`) — slug: `Tokomon` *(compacto com orelhas e dentes)*
- [x] `#13` **Patamon** (`Rookie` • `Data`) — slug: `Patamon` *(quadrúpede alado orelhudo; especial: Air Shot)*
- [x] `#14` **Angemon** (`Champion` • `Vaccine`) — slug: `Angemon` *(humanoide 6 asas + bastão; especial: Hand of Fate)*
- [x] `#15` **MagnaAngemon** (`Ultimate` • `Vaccine`) — slug: `Holy_Angemon` *(armadura + lâmina Excalibur; especial: Gate of Destiny)*
- [x] `#16` **Seraphimon** (`Mega` • `Vaccine`) — slug: `Seraphimon` *(armadura dourada + 10 asas; especial: Seven Heavens)*

#### Linha Veemon (Primário #4)
- [x] `#43` **DemiVeemon** (`In-Training` • `Free`) — slug: `Chibimon` *(compacto bípede azul)*
- [x] `#44` **Veemon** (`Rookie` • `Free`) — slug: `V-mon` *(bípede azul com V; especial: Vee Laser)*
- [x] `#45` **ExVeemon** (`Champion` • `Free`) — slug: `XV-mon` *(dragão alado; especial: Vee Laser)*
- [x] `#46` **Paildramon** (`Ultimate` • `Data`) — slug: `Paildramon` *(canhões Desperado Blaster)*
- [x] `#47` **Imperialdramon** (`Mega` • `Free`) — slug: `Imperialdramon(Dragon_Mode)` *(dragão gigante alado; especial: Positron Laser)*
- [x] `#48` **Flamedramon** (`Champion` • `Free`) — slug: `Fladramon` *(Armor da Coragem; especial: Fire Rocket)*
- [x] `#49` **Raidramon** (`Champion` • `Free`) — slug: `Lighdramon` *(quadrúpede Armor da Amizade; especial: Blue Thunder)*
- [x] `#50` **Magnamon** (`Mega` • `Free`) — slug: `Magnamon` *(armadura dourada; especial: Extreme Jihad)*

---

### Onda 2 — Ramificações das Teias dos 4 Iniciais Primários (31)

Completa todas as rotas alternativas, sombrias e catalisadores da teia evolutiva de Agumon, Gabumon, Patamon e Veemon. *(Nota: os cruzamentos `#56 Valkyrimon`, `#73 Beelzemon`, `#86 Devimon` e `#148 Lilithmon` pertencem às Ondas 3, 4 e 5 abaixo.)*

#### Ramificações da Teia Agumon
- [x] `#92` **Machinedramon** (`Mega` • `Virus`) — slug: `Mugendramon` *(canhões dorsais)*
- [x] `#96` **SkullGreymon** (`Ultimate` • `Virus`) — slug: `Skull_Greymon` *(esqueleto articulado e projétil dorsal)*
- [x] `#100` **Monzaemon** (`Ultimate` • `Vaccine`) — slug: `Monzaemon` *(projétil em forma de coração)*
- [x] `#101` **Numemon** (`Champion` • `Virus`) — slug: `Numemon` *(corpo baixo e olhos articulados)*
- [x] `#103` **Andromon** (`Ultimate` • `Vaccine`) — slug: `Andromon` *(corte de energia giratório)*
- [x] `#104` **Meramon** (`Champion` • `Data`) — slug: `Meramon` *(chama lançada pela mão)*
- [x] `#111` **Tyrannomon** (`Champion` • `Data`) — slug: `Tyranomon` *(hálito de fogo)*
- [x] `#112` **DarkTyrannomon** (`Champion` • `Virus`) — slug: `Dark_Tyranomon` *(escamas escuras e hálito de fogo rubro)*
- [x] `#143` **BlackWarGreymon** (`Mega` • `Virus`) — slug: `Black_War_Greymon` *(armadura escura, garras douradas e projétil roxo)*

#### Ramificações da Teia Gabumon
- [x] `#97` **Ogremon** (`Champion` • `Virus`) — slug: `Orgemon` *(clava de osso e esfera roxa)*
- [x] `#114` **Centarumon** (`Champion` • `Data`) — slug: `Centalmon` *(quatro patas, braços articulados e canhão no antebraço)*
- [x] `#118` **Drimogemon** (`Champion` • `Data`) — slug: `Drimogemon` *(broca nasal giratória)*
- [x] `#130` **Cerberumon** (`Ultimate` • `Vaccine`) — slug: `Cerberumon` *(máscaras de cão nos ombros e chama verde)*
- [x] `#137` **CresGarurumon** (`Mega` • `Data`) — slug: `Cres_Garurumon` *(armadura dourada e lâmina em haste)*

#### Ramificações da Teia Patamon
- [x] `#126` **Pegasusmon** (`Champion` • `Free`) — slug: `Pegasmon`
- [x] `#127` **Prairiemon** (`Champion` • `Vaccine`) — slug: `Prairiemon`
- [x] `#128` **Seasarmon** (`Champion` • `Vaccine`) — slug: `Siesamon`
- [x] `#129` **Baalmon** (`Ultimate` • `Free`) — slug: `Baalmon`
- [x] `#131` **Caturamon** (`Ultimate` • `Data`) — slug: `Caturamon`
- [x] `#132` **Bastemon** (`Ultimate` • `Virus`) — slug: `Bastemon`
- [x] `#133` **Kyukimon** (`Ultimate` • `Virus`) — slug: `Kyukimon`
- [x] `#134` **HippoGryphonmon** (`Ultimate` • `Data`) — slug: `Hippogriffomon`
- [x] `#135` **Chirinmon** (`Ultimate` • `Vaccine`) — slug: `Tyilinmon`
- [x] `#136` **Anubismon** (`Mega` • `Vaccine`) — slug: `Anubimon`
- [x] `#138` **Kuzuhamon** (`Mega` • `Data`) — slug: `Kuzuhamon`
- [x] `#139` **Leopardmon** (`Mega` • `Data`) — slug: `Duftmon`
- [x] `#140` **Mitamamon** (`Mega` • `Vaccine`) — slug: `Mitamamon`
- [x] `#141` **Valdurmon** (`Mega` • `Vaccine`) — slug: `Valdurmon`

#### Ramificações da Teia Veemon
- [x] `#144` **Veedramon** (`Champion` • `Vaccine`) — slug: `V-dramon` *(dragão azul com V branco no peito e chifre nasal; especial: V-Breath Arrow)*
- [x] `#145` **AeroVeedramon** (`Ultimate` • `Vaccine`) — slug: `Aero_V-dramon` *(asas carmesim, crista V dourada e lâminas no antebraço; especial: V-Wing Blade)*
- [x] `#146` **UlforceVeedramon** (`Mega` • `Vaccine`) — slug: `Ulforce_V-dramon` *(armadura cobalto/ouro, Ulforce Saber ciano e asas aero; especial: Shining V Force)*

---

### Onda 3 — Demais 8 Iniciais Escolhíveis e suas Linhas Completas (41)

Cobre os outros parceiros disponíveis via `/pick` (`ALLOWED_PICK_STARTER_IDS`) e suas respectivas linhas evolutivas.

#### Linha Biyomon
- [x] `#17` **Yokomon** (`In-Training` • `Data`) — slug: `Pyocomon` *(bulbo rosa com tentáculos em forma de raízes e flor azul de pétalas abertas; especial: bolhas)*
- [x] `#18` **Biyomon** (`Rookie` • `Vaccine`) — slug: `Piyomon` *(ave rosa com topete, asas em forma de mãos e cauda em leque com pontas ciano, bico curvo dourado e anel no tornozelo; especial: Spiral Twister)*
- [x] `#19` **Birdramon** (`Champion` • `Data`) — slug: `Birdramon` *(ave flamejante com bico dentado, garras escuras e penas longas nas asas e na cauda; especial: Meteor Wing duplo)*
- [x] `#20` **Garudamon** (`Ultimate` • `Vaccine`) — slug: `Garudamon` *(guerreiro aviário carmesim com manto de penas claras, faixa tribal e braços com garras; especial: Wing Blade)*
- [x] `#21` **Phoenixmon** (`Mega` • `Vaccine`) — slug: `Hououmon` *(fênix sagrada com quatro asas douradas, crista rubra e dois Holy Rings; especial: Starlight Explosion)*

#### Linha Tentomon
- [x] `#22` **Motimon** (`In-Training` • `Data`) — slug: `Mochimon` *(mochi rosa arredondado com saliências na base e bracinhos curtos; especial: bolhas)*
- [x] `#23` **Tentomon** (`Rookie` • `Vaccine`) — slug: `Tentomon` *(carapaça vermelha arqueada com pintas escuras, abdômen dourado segmentado, olhos verdes e três pares de membros; especial: Super Shocker)*
- [x] `#24` **Kabuterimon** (`Champion` • `Vaccine`) — slug: `Kabuterimon` *(besouro azul com elmo metálico, chifre bifurcado e dois pares de braços; especial: Electro Shocker)*
- [x] `#25` **MegaKabuterimon** (`Ultimate` • `Vaccine`) — slug: `Atlur_Kabuterimon_(Red)` *(carapaça carmesim, antebraços robustos e chifre curvo de metal; especial: Horn Buster)*
- [x] `#26` **HerculesKabuterimon** (`Mega` • `Vaccine`) — slug: `Herakle_Kabuterimon` *(besouro de armadura dourada com chifre central e grandes pinças laterais na cabeça; especial: Giga Blaster)*

#### Linha Palmon
- [x] `#27` **Tanemon** (`In-Training` • `Data`) — slug: `Tanemon` *(bulbo verde-claro com quatro patas curtas e duas folhas largas; especial: bolhas)*
- [x] `#28` **Palmon** (`Rookie` • `Data`) — slug: `Palmon` *(hibisco rosa aberto, pés em forma de raiz e garras de cipó roxas; especial: Poison Ivy)*
- [x] `#29` **Togemon** (`Champion` • `Data`) — slug: `Togemon` *(cacto com nervuras, espinhos, topete laranja e luvas de boxe vermelhas; especial: Needle Spray)*
- [x] `#30` **Lillymon** (`Ultimate` • `Data`) — slug: `Lilimon` *(fada com chapéu e saia de pétalas e quatro asas de folha; especial: Flower Cannon)*
- [x] `#31` **Rosemon** (`Mega` • `Data`) — slug: `Rosemon` *(coroa de rosa carmesim, joia Tifaret no peito, manto e chicote de espinhos; especial: Forbidden Temptation)*

#### Linha Gomamon
- [x] `#32` **Bukamon** (`In-Training` • `Data`) — slug: `Pukamon` *(filhote aquático creme com cauda longa, nadadeiras e crista avermelhada; especial: bolhas)*
- [x] `#33` **Gomamon** (`Rookie` • `Vaccine`) — slug: `Gomamon` *(foca branca com manchas violetas, crista laranja e quatro nadadeiras com garras; especial: Marching Fishes)*
- [x] `#34` **Ikkakumon** (`Champion` • `Vaccine`) — slug: `Ikkakumon` *(morsa ártica com pelo em camadas, presas curvas e chifre-arpão de mithril; especial: Harpoon Torpedo)*
- [x] `#35` **Zudomon** (`Ultimate` • `Vaccine`) — slug: `Zudomon` *(guerreiro de pelo acobreado com casco espinhoso, chifre serrilhado e martelo de Thor; especial: Vulcan's Hammer)*
- [x] `#36` **Vikemon** (`Mega` • `Data`) — slug: `Vikemon` *(viking com barba em mechas cristalinas, elmo de chifres e duas maças espinhadas nas costas; especial: Arctic Blizzard)*

#### Linha Salamon / Gatomon (incluindo rota sombria)
As silhuetas e os acessórios foram revisados com base nas ilustrações da [enciclopédia oficial Digimon Web](https://digimon.net/reference_en/).

- [x] `#37` **Nyaromon** (`In-Training` • `Free`) — slug: `Nyaromon` *(corpo felino arredondado, grandes olhos rosados, orelhas pontudas e cauda curva com ponta violeta; especial: bolhas)*
- [x] `#38` **Salamon** (`Rookie` • `Vaccine`) — slug: `Plotmon` *(filhote creme de focinho curto, orelhas caídas, quatro patas e Holy Ring no pescoço; especial: Puppy Howl)*
- [x] `#39` **Gatomon** (`Champion` • `Free`) — slug: `Tailmon` *(gata branca com olhos azuis, luvas tigradas com garras e Holy Ring na cauda listrada; especial: Lightning Paw)*
- [x] `#40` **Angewomon** (`Ultimate` • `Free`) — slug: `Angewomon` *(viseira prateada, cabelo loiro, fitas rosas e quatro pares de asas de penas com motivos de olhos; especial: Celestial Arrow)*
- [x] `#41` **Ophanimon** (`Mega` • `Vaccine`) — slug: `Ofanimon` *(armadura esmeralda e dourada, lança, escudo e cinco pares de asas; especial: Eden's Javelin)*
- [x] `#42` **Magnadramon** (`Mega` • `Free`) — slug: `Holydramon` *(dragão rosa quadrúpede com juba creme, chifres curvos, asas em cinco pares e cauda comprida; especial: Apocalypse)*
- [x] `#142` **LadyDevimon** (`Ultimate` • `Virus`) — slug: `Lady_Devimon` *(máscara escura, cabelo prateado, asas caídas, demônio negro ligado ao pescoço e garra carmesim na mão esquerda; especial: Darkness Wave)*
- [x] `#148` **Lilithmon** (`Mega` • `Virus`) — slug: `Lilithmon` *(cabelo preso com ornamentos dourados, vestes violetas, asas superiores pequenas, asas inferiores grandes apontando para baixo e a garra Nazar Nail no braço direito; especial: Phantom Pain)*

#### Linha Guilmon
- [x] `#60` **Guilmon** (`Rookie` • `Virus`) — slug: `Guilmon` *(focinho arredondado, olhos âmbar, orelhas em forma de asa, cauda listrada e Digital Hazard no peito; especial: Pyro Sphere)*
- [x] `#61` **Growlmon** (`Champion` • `Virus`) — slug: `Growmon` *(dragão carmesim de focinho alongado, juba branca, cauda grossa e lâminas de plasma nos antebraços; especial: Pyro Blaster)*
- [x] `#62` **WarGrowlmon** (`Ultimate` • `Virus`) — slug: `Megalo_Growmon` *(ciborgue com mordaça metálica, propulsores, Assault Balancer, duas Pendulum Blades e dois canhões no peito; especial: Atomic Blaster)*
- [x] `#63` **Gallantmon** (`Mega` • `Virus`) — slug: `Dukemon` *(Royal Knight com armadura clara, capa rubra, lança Gram na mão direita e escudo Aegis na esquerda; especial: Royal Saber)*
- [x] `#147` **Megidramon** (`Mega` • `Virus`) — slug: `Megidramon` *(dragão serpentino com costelas blindadas, Digital Hazard, lâminas nos braços e asas rasgadas; especial: Megiddo Flame)*

#### Linha Terriermon
- [x] `#64` **Terriermon** (`Rookie` • `Data`) — slug: `Terriermon` *(corpo compacto de pelagem creme, chifre frontal branco e orelhas caídas até perto dos pés, com pontas verdes; especial: Bunny Blast)*
- [x] `#65` **Gargomon** (`Champion` • `Vaccine`) — slug: `Galgomon` *(bandoleira de munição, calça jeans e canhões rotativos nos dois braços; especial: Gargo Laser)*
- [x] `#66` **Rapidmon** (`Ultimate` • `Vaccine`) — slug: `Rapidmon_Perfect` *(armadura verde aerodinâmica, orelhas de radar, lançadores nos braços e revólver dorsal; especial: Rapid Fire)*
- [x] `#67` **MegaGargomon** (`Mega` • `Vaccine`) — slug: `Saint_Galgomon` *(mecha pesado oliva com viseira canina, manoplas armadas, saídas no peito e mísseis com faces nos ombros; especial: Burst Shot)*

#### Linha Renamon
- [x] `#68` **Renamon** (`Rookie` • `Data`) — slug: `Renamon` *(raposa esguia de pelagem amarela, gola e patas brancas, marcas violetas nas coxas, manoplas violetas e cauda larga com ponta branca; especial: Diamond Storm)*
- [x] `#69` **Kyubimon** (`Champion` • `Data`) — slug: `Kyubimon` *(raposa dourada quadrúpede com olhos rosados, símbolo yin-yang na testa, laço trançado vermelho e branco e nove caudas volumosas em leque, com chamas azuis nas patas e nas pontas; especial: Fox Tail Inferno)*
- [x] `#70` **Taomon** (`Ultimate` • `Data`) — slug: `Taomon` *(mago Onmyoji com chapéu alto escuro, rosto dourado de raposa, ombreiras pontudas, mangas longas, yin-yang no peito, bordado dourado e pincel cerimonial; especial: Talisman of Light)*
- [x] `#71` **Sakuyamon** (`Mega` • `Data`) — slug: `Sakuyamon` *(sacerdotisa de armadura dourada, elmo de raposa, quatro tubos no cinto e cajado Kongou Shakujou; especial: Amethyst Mandala)*

---

### Onda 4 — Parceiros de Adventure 02 e Tamers Secundários (15)

As referências para as silhuetas e os detalhes desta onda incluem a [enciclopédia oficial do Digimon Web](https://digimon.net/reference_en/) e as [artes de personagens de Adventure 02 da Toei Animation](https://www.toei-anim.co.jp/movie/digimon-adventure/character/).

#### Wormmon, Hawkmon e Armadillomon
- [x] `#51` **Wormmon** (`Rookie` • `Free`) — slug: `Wormmon` *(lagarta verde com antenas roxas; especial: Sticky Net)*
- [x] `#52` **Stingmon** (`Champion` • `Free`) — slug: `Stingmon` *(ninja inseto esmeralda com espinho vermelho; especial: Spiking Finish)*
- [x] `#53` **Hawkmon** (`Rookie` • `Data`) — slug: `Hawkmon` *(falcão carmesim com faixa e pena na testa; especial: Feather Slash)*
- [x] `#54` **Aquilamon** (`Champion` • `Free`) — slug: `Aquilamon` *(águia gigante carmesim/branca com chifres dourados; especial: Blast Laser)*
- [x] `#55` **Silphymon** (`Ultimate` • `Data`) — slug: `Silphymon` *(guerreiro-fera com viseira alaranjada, penas brancas de pontas vermelhas nos antebraços e patas amarelas; especial: Top Gun)*
- [x] `#56` **Valkyrimon** (`Mega` • `Data`) — slug: `Valkyrimon` *(valquíria nórdica com manto emplumado, espada Fenrir e a ave dourada Freyja; especial: Aurvandil's Arrow)*
- [x] `#57` **Armadillomon** (`Rookie` • `Free`) — slug: `Armadimon` *(tatu baixo com carapaça em faixas e garras dianteiras alongadas; especial: Rolling Stone)*
- [x] `#58` **Ankylomon** (`Champion` • `Free`) — slug: `Ankylomon` *(anquilossauro blindado com clava na cauda; especial: choque sísmico)*
- [x] `#59` **Shakkoumon** (`Ultimate` • `Data`) — slug: `Shakkoumon` *(estátua Dogū prateada com olhos em aros dourados e asas brancas; especial: Justice Beam)*

#### Impmon e Lopmon
- [x] `#72` **Impmon** (`Rookie` • `Virus`) — slug: `Impmon` *(diabrete roxo com lenço vermelho e carinha no peito; especial: Bada Boom)*
- [x] `#73` **Beelzemon** (`Mega` • `Virus`) — slug: `Beelzebumon` *(motociclista sombrio com elmo de três olhos, gola de pelo, placas metálicas e uma Berenjena na lateral; especial: Double Impact)*
- [x] `#74` **Lopmon** (`Rookie` • `Data`) — slug: `Lopmon` *(coelho marrom e rosa com três chifrinhos e orelhas longas caídas até o chão; especial: Blazing Ice)*
- [x] `#75` **Wendigomon** (`Champion` • `Virus`) — slug: `Wendimon` *(besta de pelagem escura, máscara com chifre e antebraços em forma de clava; especial: Koko Crusher)*
- [x] `#76` **Antylamon** (`Ultimate` • `Data`) — slug: `Andiramon` *(coelho Deva com mãos de dedos longos que viram duas lâminas durante o especial Bunny Blades)*
- [x] `#77` **Cherubimon** (`Mega` • `Vaccine`) — slug: `Cherubimon_(Virtue)` *(querubim rosa e branco com mãos grandes, gola de plumas e anéis na base das orelhas emplumadas; especial: Lightning Spear)*

---

### Onda 5 — Clássicos da Ilha Arquivo, Trevas & Vilões (32)

As revisões das silhuetas e dos acessórios usam a [enciclopédia oficial do Digimon Web](https://digimon.net/reference_en/) como referência.

#### Clássicos & Selvagens da Ilha Arquivo
- [x] `#78` **Elecmon** (`Rookie` • `Data`) — slug: `Elecmon` *(leque de cauda com 9 plumas; especial: Super Thunder Strike)*
- [x] `#79` **Leomon** (`Champion` • `Vaccine`) — slug: `Leomon` *(juba laranja e espada Shishiou-maru na cintura; especial: Fist of the Beast King)*
- [x] `#80` **SaberLeomon** (`Mega` • `Data`) — slug: `Saber_Leomon` *(juba em mechas longas amarelas e vermelhas, com presas metálicas; especial: Howling Crusher)*
- [x] `#81` **Betamon** (`Rookie` • `Virus`) — slug: `Betamon` *(barbatana dorsal carmesim; especial: Electric Shock)*
- [x] `#82` **Seadramon** (`Champion` • `Data`) — slug: `Seadramon` *(serpente marinha azul enrolada, com elmo dourado; especial: Ice Arrow)*
- [x] `#83` **MegaSeadramon** (`Ultimate` • `Data`) — slug: `Mega_Seadramon` *(serpente carmesim com lâmina frontal em forma de raio; especial: Lightning Javelin)*
- [x] `#84` **MetalSeadramon** (`Mega` • `Data`) — slug: `Metal_Seadramon` *(Chrome Digizoid dourado e laser nasal; especial: River of Power)*
- [x] `#98` **Kuwagamon** (`Champion` • `Virus`) — slug: `Kuwagamon` *(pinças gigantes brancas e asas; especial: Scissor Claw)*
- [x] `#99` **Airdramon** (`Champion` • `Vaccine`) — slug: `Airdramon` *(serpente alada com elmo de osso; especial: Spinning Needle)*
- [x] `#102` **Sukamon** (`Champion` • `Virus`) — slug: `Sukamon` *(slime amarelo espiralado; especial: Poop Toss)*
- [x] `#105` **Wizardmon** (`Champion` • `Data`) — slug: `Wizarmon` *(chapéu roxo com caveira, capa com forro bordado e cajado solar; especial: Thunder Cloud)*
- [x] `#106` **Gotsumon** (`Rookie` • `Data`) — slug: `Gottsumon` *(golem de rocha cinza; especial: Rock Fist)*
- [x] `#107` **Gazimon** (`Rookie` • `Virus`) — slug: `Gazimon` *(orelhas longas cinza e garras; especial: Electric Stun)*
- [x] `#108` **Candlemon** (`Rookie` • `Data`) — slug: `Candmon` *(vela creme com uma chama de olhos azulados e sorriso no topo; especial: Bonfire)*
- [x] `#109` **Bakemon** (`Champion` • `Virus`) — slug: `Bakemon` *(fantasma de lençol branco; especial: Evil Charm)*
- [x] `#110` **Phantomon** (`Ultimate` • `Virus`) — slug: `Fantomon` *(ceifador de manto carmesim e foice; especial: Soul Chopper)*
- [x] `#113` **Unimon** (`Champion` • `Vaccine`) — slug: `Unimon` *(unicórnio branco com asas escuras, crina dourada e máscara vermelha; especial: Aerial Attack)*
- [x] `#115` **Frigimon** (`Champion` • `Vaccine`) — slug: `Yukidarumon` *(boneco de neve de focinho escuro e dois botões vermelhos; especial: Sub Zero Ice Punch)*
- [x] `#116` **Whamon** (`Champion` • `Vaccine`) — slug: `Whamon` *(baleia azul-profunda com barriga creme; especial: Blasting Spout)*
- [x] `#117` **Shellmon** (`Champion` • `Data`) — slug: `Shellmon` *(fera rosa com concha espiral turquesa; especial: Hydro Pressure)*
- [x] `#119` **Mojyamon** (`Champion` • `Vaccine`) — slug: `Mojyamon` *(yeti branco com osso ornamental; especial: Bone Boomerang)*
- [x] `#120` **Vegiemon** (`Champion` • `Virus`) — slug: `Vegimon` *(planta carnívora com sorriso dentuço; especial: Sweet Breath)*

#### Trevas & Vilões Icônicos
- [x] `#85` **DemiDevimon** (`Rookie` • `Virus`) — slug: `Pico_Devimon` *(morcego marinho com marca de caveira; especial: Demi Dart)*
- [x] `#86` **Devimon** (`Champion` • `Virus`) — slug: `Devimon` *(anjo caído negro com asas de morcego e emblema no peito; especial: Death Claw)*
- [x] `#87` **Myotismon** (`Ultimate` • `Virus`) — slug: `Vamdemon` *(vampiro com máscara azul e capa carmesim; especial: Grisly Wing)*
- [x] `#88` **VenomMyotismon** (`Mega` • `Virus`) — slug: `Venom_Vamdemon` *(titã demônio com olho no abdômen e asas roxas; especial: Venom Infuse)*
- [x] `#89` **Piedmon** (`Mega` • `Virus`) — slug: `Piemon` *(bobo-da-corte preto/branco com Trump Swords; especial: Trump Sword)*
- [x] `#90` **Etemon** (`Ultimate` • `Virus`) — slug: `Etemon` *(macaco laranja de óculos escuros; especial: Dark Network)*
- [x] `#91` **MetalEtemon** (`Mega` • `Virus`) — slug: `Metal_Etemon` *(Chrome Digizoid prateado e óculos escuros; especial: Dark Spirits Deluxe)*
- [x] `#93` **Puppetmon** (`Mega` • `Virus`) — slug: `Pinochimon` *(marionete metálica com estrutura em X nas costas e martelo com tambor de revólver; especial: Puppet Pummel)*
- [x] `#94` **Apocalymon** (`Mega` • `Unknown`) — slug: `Apocalymon` *(forma humanoide com elmo curvado, garras vermelhas e capa com forro carmesim; especial: Darkness Zone)*
- [x] `#95` **Diaboromon** (`Mega` • `Unknown`) — slug: `Diablomon` *(demônio cibernético esguio com núcleo dourado; especial: Web Wrecker)*

---

### Onda 6 — Royal Knights & Modernos (5)

- [x] `#121` **Dorumon** (`Rookie` • `Data`) — slug: `DORUmon` *(dragão peludo roxo com gema carmesim Digital Interface na testa e asas emplumadas; especial: Metal Cannon)*
- [x] `#122` **Alphamon** (`Mega` • `Vaccine`) — slug: `Alphamon` *(meca negro e dourado com ombreiras elevadas, manto bicolor e espada Seiken Gradalpha; especial: Digitalize of Soul)*
- [x] `#123` **Hackmon** (`Rookie` • `Data`) — slug: `Hackmon` *(dragão quadrúpede com armadura branca, chifre preto e capa carmesim sobre o dorso; especial: Fifth Rush)*
- [x] `#124` **Jesmon** (`Mega` • `Data`) — slug: `JESmon` *(meca prateado com cachecol vermelho rasgado e lâminas nos antebraços e na cauda; especial: Tekken Seibai)*
- [x] `#125` **Gammamon** (`Rookie` • `Virus`) — slug: `Gammamon` *(dragão branco com olhos dourados, três chifres escuros, bandana azul e uma faixa vermelha no braço; especial: Horn Attack)*
