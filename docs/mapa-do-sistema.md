# Mapa das funcionalidades do Lira

**Lira 1.1.218 · atualizado em 9 de dezembro de 2026**

O Lira é um espaço virtual de colaboração. Os jogadores entram em um mapa compartilhado, conversam por texto, voz ou vídeo e podem transmitir a tela, tocar música e editar um quadro branco. Este mapa mostra o que acontece desde a ação do usuário até o resultado na tela de quem recebe.

## Visão geral

| O que circula | Tecnologia e caminho |
| --- | --- |
| Descoberta de salas públicas | **MQTT** publica anúncios e atualiza o lobby. |
| Entrada de um jogador | A **sinalização** troca informações de conexão e o **WebRTC** abre o canal de dados com o anfitrião. |
| Posição, mapa, chat de sala e quadro | **WebRTC DataChannel**. O anfitrião da sala coordena e encaminha o estado e os eventos conforme o recurso. |
| Voz e câmera | **WebRTC de mídia**. O microfone é processado no dispositivo e a voz usa **Opus** nas chamadas entre pares. **TURN** pode retransmitir pacotes quando necessário. |
| Compartilhamento de tela | **Chromium** ou **GStreamer** captura o vídeo. **WebRTC** entrega a live por trilhas RTP ou, na rota ALM, por uma árvore de DataChannels. No Windows, **WASAPI** captura separadamente o áudio da fonte. |
| Conta e dados sincronizados | **Supabase Auth** identifica a conta. A sincronização envia e recupera itens selecionados no **Supabase**. |
| Transcrição e resumo | **Whisper** transcreve o áudio localmente. **OpenRouter** recebe o texto quando o usuário solicita o resumo. |

## 1. Entrar no espaço e conectar os jogadores

No lobby, o anfitrião cria ou abre um espaço salvo. Um convidado entra pelo código, por link ou pelo convite recebido de um amigo. O lobby também mostra salas que foram publicadas via MQTT.

A sinalização pode usar o serviço principal, o PeerJS público, o servidor da rede local ou uma oferta e resposta trocadas manualmente. A rota depende do convite, do modo escolhido e do que estiver alcançável. Terminada essa negociação, o WebRTC usa ICE para encontrar um caminho entre os dispositivos. STUN ajuda a identificar rotas diretas e TURN retransmite pacotes quando essa alternativa é selecionada. Na política automática do PeerJS, conexões compatíveis começam com a tentativa direta e podem passar por Cloudflare e depois Metered, conforme a configuração.

```mermaid
flowchart TD
    A["Convidado abre um código ou convite"] --> B{"Rota disponível no convite"}
    B -->|"Online ou LAN"| C["Serviço de sinalização troca oferta e resposta"]
    B -->|"Convite manual"| D["Jogadores trocam oferta e resposta"]
    C --> E{"ICE encontra rota direta?"}
    D --> E
    E -->|"Sim"| F["WebRTC direto com o anfitrião"]
    E -->|"TURN alcançável"| G["WebRTC por relay TURN"]
    E -->|"Sem rota alcançável"| J["Informa falha de conexão"]
    F --> H["Anfitrião valida a entrada e sincroniza o espaço"]
    G --> H
    H --> I["Mapa, jogadores, canais e estado inicial"]
```

O **anfitrião é uma instância do Lira**. Depois da entrada, ele distribui dados iniciais e encaminha eventos da sessão, como a posição de outros jogadores. A continuidade da sala cobre a [queda do anfitrião](#quando-a-conexão-com-o-anfitrião-cai) e a [transferência a um sucessor escolhido](#quando-o-anfitrião-escolhe-um-sucessor).

Fontes · [PeerManager.ts](../src/p2p/PeerManager.ts) · [Serviço de salas públicas](../src/services/publicRoomsService.ts) · [Conexões autônomas](autonomous-connections.md) · [TURN](call-relays.md)

### Quando a conexão com o anfitrião cai

O Lira detecta a perda pelo fechamento do canal de dados ou pela ausência de sinais periódicos de atividade (*heartbeat*). Durante a eleição, os convidados veem o estado **Reconectando**. O candidato de maior prioridade já pode tentar assumir enquanto os demais tentam se conectar ao identificador da sala.

```mermaid
flowchart TD
    A["Convidado perde o canal de dados do anfitrião"] --> B{"A sala usa um convite LAN?"}
    B -->|"Sim"| C["Tenta voltar ao endereço do convite"]
    B -->|"Outra rota"| D{"A sala permite eleger um sucessor?"}
    D -->|"Precisa de prova e está sem candidatos verificados"| E["Tenta reconectar ao anfitrião esperado"]
    D -->|"Sim"| F["Ordena os candidatos pelo identificador de conexão"]
    F -->|"Candidato prioritário"| G["Tenta registrar o ID da sala"]
    F --> H["Demais convidados tentam conectar ao mesmo ID"]
    G -->|"Registro aceito"| I["Candidato assume como anfitrião"]
    G -->|"Registro falha"| H
    H -->|"Conexão restabelecida"| J["Valida a identidade quando exigida e retoma a sala"]
    H -->|"Rodada expira"| K["Candidatos tentam assumir em ordem escalonada"]
    K --> G
    I --> J
```

- **Quem pode assumir.** A ordem inicial vem dos identificadores de conexão dos jogadores. O Lira exclui o anfitrião que caiu e os bots de DJ. Quando a sala exige prova da identidade do anfitrião, o anfitrião atual distribui previamente uma lista assinada de candidatos com suas identidades verificadas. Se o convidado estiver sem candidatos verificados, segue tentando recuperar a conexão esperada.
- **Como a sala continua.** Na sinalização online, o candidato tenta registrar o mesmo identificador de conexão que servia à sala. Se o anfitrião original voltar ou outro candidato assumir, os convidados voltam a se conectar a esse identificador. A promoção mantém o código e o estado do mapa e dos canais que o novo anfitrião já tinha sincronizado. Ele volta a publicar a sala se ela era pública. Chamadas e lives podem sofrer interrupção enquanto a conexão é refeita.
- **Rede local.** Um convite LAN aponta para o endereço do computador que hospeda a sinalização. A recuperação tenta voltar a esse endereço. Para mudar de computador anfitrião nesse modo, gere um novo convite no computador que vai hospedar.

Fontes · [Detecção e eleição](../src/p2p/PeerManager.ts#L2887) · [Promoção do candidato](../src/p2p/PeerManager.ts#L3082) · [Reconexão e novas rodadas](../src/p2p/PeerManager.ts#L3204) · [Testes de recuperação](../src/__tests__/p2p/hostFailoverHeartbeat.test.ts)

### Quando o anfitrião escolhe um sucessor

No menu de um jogador conectado, o anfitrião atual usa **Tornar Host**. A opção exige que os participantes conectados tenham uma sessão segura pronta. O aplicativo envia um plano assinado com a identidade do escolhido e os dados da sala. Os clientes validam o plano e informam que estão prontos. Essa confirmação é automática no cliente.

```mermaid
flowchart TD
    A["Anfitrião escolhe Tornar Host"] --> B["Envia plano assinado aos participantes"]
    B --> C{"Todos os clientes conectados confirmam prontidão?"}
    C -->|"Prazo expira"| D["Cancela a troca e mantém o anfitrião atual"]
    C -->|"Sim"| E["Anfitrião libera o ID da sala e volta como membro"]
    E --> F["Participante escolhido tem prioridade para assumir"]
    F --> G{"Sucessor escolhido foi confirmado?"}
    G -->|"Sim"| H["Novo anfitrião ativo e transferência confirmada"]
    G -->|"Prazo expira"| I["Informa falha na transferência e continua a recuperação"]
```

O código usa **5 segundos** para a etapa de preparação e **45 segundos** para confirmar a troca após o anfitrião liberar o identificador da sala. Se a pessoa escolhida cair depois da liberação, os clientes continuam tentando recuperar a sala conforme as regras de identidade daquela sessão. A interface só confirma a transferência solicitada quando o sucessor escolhido assume.

Fontes · [Opção Tornar Host](../src/components/OnlineUsersMenu.tsx#L620) · [Preparação e confirmação da transferência](../src/p2p/PeerManager.ts#L2674) · [Validação do plano e liberação do identificador](../src/p2p/PeerManager.ts#L2775) · [Testes de transferência e sucessão](../src/__tests__/p2p/hostTransferRoundTrip.test.ts)

## 2. Andar pelo mapa, entrar em zonas e usar portas

O usuário se move pelo teclado ou clica em um destino. O motor resolve o caminho, as colisões e o estado do jogador. **PixiJS** desenha pisos, paredes, mobília, iluminação e avatares a partir desse estado. A posição também segue pela conexão de dados para que os demais clientes atualizem o avatar remoto.

O motor identifica a zona ou o interior do jogador. A zona passa a ser usada na elegibilidade de chamadas, no chat da região e nos controles da porta. Uma porta trancada pode gerar uma batida, que o participante autorizado responde.

```mermaid
flowchart TD
    A["Teclado ou clique no mapa"] --> B["Motor calcula caminho e colisão"]
    B --> C["Atualiza a posição local"]
    C --> D["PixiJS redesenha o avatar"]
    C --> E["Envia posição aos participantes"]
    C --> F{"Mudou de zona?"}
    F -->|"Sim"| G["Reavalia acesso, chat e chamadas"]
    F -->|"Continua na região"| H["Mantém o contexto atual"]
```

Fontes · [CanvasEngine.ts](../src/engine/CanvasEngine.ts) · [PixiWorldRenderer.ts](../src/engine/pixi/PixiWorldRenderer.ts) · [Controles da sala](../src/p2p/roomControl.ts)

## 3. Voz, microfone e câmera

O Lira abre chamadas automaticamente entre jogadores elegíveis. Estar na **mesma zona** é um dos critérios. No **corredor**, a chamada pode abrir a até **10 tiles** de distância e permanece elegível até **11 tiles**. Essa margem reduz aberturas e encerramentos repetidos quando alguém se move perto do limite.

O navegador ou o Electron fornece a trilha do microfone a partir de `getUserMedia`. A redução de ruído é local e usa **RNNoise C 0.2** via WebAssembly. O gate controla quando o nível do microfone abre a passagem da voz. Se o filtro falhar, a chamada usa a trilha original e o usuário pode tentar reativar a supressão pelo menu. A câmera fornece outra trilha à chamada.

```mermaid
flowchart TD
    A["Jogadores mudam de zona ou se aproximam"] --> B{"A chamada está elegível?"}
    B -->|"Sim"| C["PeerJS negocia uma conexão de mídia WebRTC"]
    B -->|"Perdeu elegibilidade"| D["Encerra a chamada entre os pares"]
    E["Microfone"] --> F["RNNoise, gate e volume"]
    G["Câmera"] --> H["Trilha de vídeo"]
    C --> I["WebRTC envia as trilhas entre os pares"]
    F -->|"Voz em Opus"| I
    H --> I
    I --> J["Receptor reproduz áudio e vídeo"]
```

O receptor aplica o volume do participante e acompanha perda, atraso e jitter. O monitor de qualidade pode ajustar o buffer e acionar recuperação de rota. O código também prevê uma rota de recuperação de voz pelo anfitrião em condições específicas. A mídia usa a proteção do WebRTC e pode receber proteção adicional em SFrame entre pares compatíveis.

Fontes · [Regras de proximidade](../src/engine/proximityCall.ts) · [MediaManager.ts](../src/media/MediaManager.ts) · [Chamadas WebRTC](../src/p2p/mediaCalls.ts) · [Opus para voz](../src/p2p/opusVoiceSdp.ts) · [Monitor de qualidade](../src/services/DynamicBufferManager.ts)

## 4. Compartilhar tela ou janela

A pessoa escolhe uma tela ou janela e define resolução, quadros por segundo e preferência por qualidade ou fluidez. No Windows, o Electron lista as fontes disponíveis com `desktopCapturer`. A partir da escolha, o Lira decide como capturar **vídeo e áudio separadamente**.

**Como o vídeo chega ao espectador**

| Caminho | Quando entra | O que chega a quem assiste |
| --- | --- | --- |
| **GStreamer nativo** | O desktop pode tentar essa captura no modo Qualidade, com aceleração habilitada e ponte nativa disponível. | Windows Graphics Capture ou DXGI captura a tela e o AMF codifica em H.264. O Lira reaproveita esses quadros no ALM. O `webrtcsink` oferece o envio direto. |
| **Chromium** | O Lira solicita a captura via `getDisplayMedia` no navegador e quando o desktop recorre a ela. | O WebCodecs fornece os quadros ao ALM e a chamada oferece a trilha RTP para envio direto. |
| **Árvore ALM** | O espectador precisa aceitar a configuração do vídeo e confirmar que conseguiu reproduzir pela árvore. | O Lira suspende o vídeo direto para esse espectador. Cada nó retransmite os quadros comprimidos para até três filhos. |

**Fluxo da live com captura nativa ou Chromium**

O apresentador seleciona a fonte. A captura nativa oferece quadros H.264 já comprimidos ao ALM. Quando a captura usa Chromium, o ALM obtém os quadros pelo WebCodecs. A entrega direta fica disponível enquanto a árvore é negociada.

```mermaid
flowchart TD
    A["Apresentador escolhe a fonte e a qualidade"] --> B{"Captura nativa iniciou?"}
    B -->|"Sim"| C["GStreamer captura e codifica em H.264"]
    B -->|"Outra rota"| D["Chromium captura a tela"]
    C --> E["H.264 alimenta a árvore e a sessão direta"]
    D --> F["WebCodecs alimenta a árvore e a chamada oferece RTP"]
    E --> G["Espectador elegível solicita a live"]
    F --> G
    G --> H{"Espectador confirmou a reprodução pelo ALM?"}
    H -->|"Sim"| I["Suspende o envio direto para esse espectador"]
    H -->|"Aguardando, incompatível ou em recuperação"| J["Mantém o envio direto por WebRTC"]
    I --> K["Quem tem filhos retransmite os quadros comprimidos"]
    K -->|"Árvore falha para este espectador"| J
    I -->|"Live encerrada"| L["Libera captura e conexões"]
    J -->|"Live encerrada"| L
```

Com dez espectadores a 10 Mbps e três filhos diretos, o apresentador envia cerca de 30 Mbps de vídeo pela árvore. Cada espectador que usar a rota direta soma cerca de 10 Mbps enquanto estiver nela. Esses números são um exemplo de bitrate, sem áudio e overhead de rede.

**Por onde vai o som da live**

- **Windows:** um auxiliar em C++ usa **WASAPI Loopback** para capturar os processos da fonte selecionada. O Electron entrega as amostras ao renderer, que monta a trilha de áudio da live. Se a fonte não fornecer áudio, a live pode seguir só com vídeo.
- **Navegador:** quando o seletor entrega áudio da fonte, o Lira usa essa trilha. A captura pode ser aberta só com vídeo se a tentativa com áudio falhar.
- **Envio:** o microfone continua como trilha da conversa. O áudio da fonte segue como mídia da live, via Opus na árvore ALM quando aplicável ou pelas trilhas RTP. A escolha de fonte, a disponibilidade de áudio e a preferência do espectador determinam o que será reproduzido. Se o navegador do desktop perder a janela capturada, o gerenciador avalia se pode recuperar a live ou se deve encerrar a captura.

```mermaid
flowchart TD
    A["Evento de compartilhamento"] --> B{"Origem do áudio"}
    B -->|"Desktop Windows"| C["WASAPI captura os processos da fonte"]
    B -->|"Navegador"| D["Seletor fornece a trilha da fonte"]
    C --> E["Lira ajusta o volume da trilha da live"]
    D --> E
    E --> F["Áudio da live segue por ALM ou RTP"]
    G["Microfone processado"] --> H["Trilha separada da conversa"]
    F --> I["Lira reproduz os fluxos no receptor"]
    H --> I
```

Fontes · [Tela de compartilhamento](../src/components/ScreenShareModal.tsx) · [Captura e recuperação](../src/media/MediaManager.ts#L1031) · [GStreamer](../electron/gstreamerLive.ts) · [Captura WASAPI](../native/process-audio-capture/main.cpp) · [Distribuição ALM](live-alm.md)

## 5. Chat da sala, de zona e mensagens privadas

O chat registra a mensagem localmente e seleciona o transporte pelo tipo de conversa. Mensagens da sala podem chegar a todos os destinatários elegíveis; mensagens de zona são limitadas às pessoas daquela região. Na rota segura, o Lira distribui uma chave de grupo aos destinatários que têm sessão preparada e envia o conteúdo cifrado. O anfitrião encaminha pelo canal de dados da sala.

As mensagens privadas usam **cifragem entre os dois participantes** quando a sessão segura está pronta. Para usuários da sala, o aplicativo pode usar uma conexão direta de dados ou encaminhar pelo anfitrião. Entre amigos, pode usar a rede P2P de amizades, inclusive enquanto estão em espaços diferentes.

```mermaid
flowchart TD
    A["Usuário envia uma mensagem"] --> B{"Tipo de conversa"}
    B -->|"Sala ou zona"| C["Seleciona destinatários e chave de grupo"]
    B -->|"Privada"| D["Seleciona destinatário e sessão do par"]
    C --> E["Canal de dados da sala e encaminhamento pelo anfitrião"]
    D --> F["Rota da sala ou conexão P2P de amizade"]
    E --> G["Receptor valida e registra a mensagem"]
    F --> G
    G --> H["Exibe no chat, atualiza leitura e pode notificar"]
```

O status pode avançar de enviada para entregue e lida. O cliente sinaliza quando a sessão segura ainda está sendo estabelecida ou quando parte dos destinatários ficou sem entrega. Existe modo de compatibilidade com clientes antigos em cenários específicos, identificado na interface. O histórico de mensagens privadas é protegido no armazenamento local.

Fontes · [ChatDrawer.tsx](../src/components/ChatDrawer.tsx) · [Envio no PeerManager](../src/p2p/PeerManager.ts#L5981) · [Rede de amigos](../src/p2p/FriendsNetwork.ts) · [Estado do chat](../src/store/useChatStore.ts)

## 6. Presença, amizades, perfil e notificações

- **Presença e amizades.** Uma rede própria mantém a comunicação entre amigos, anuncia o estado do usuário e envia pedidos e convites. Quando um amigo pede para entrar no espaço atual, o cliente consulta o outro lado pelo vínculo de amizade e confirma se o espaço continua disponível.
- **Perfil e avatar.** A pessoa personaliza o perfil e o avatar com partes, efeitos, animações e companheiros. O motor usa essa configuração ao desenhar os jogadores no mapa. Os estados de online, inatividade e chamada alimentam os indicadores da interface.
- **Notificações.** O Lira decide quando avisar uma nova mensagem ou uma alteração de chamada. No desktop as notificações passam pelo Electron; no Android, pelo plugin nativo.

```mermaid
flowchart TD
    A["Jogador publica seu estado na rede de amigos"] --> B["Amigos recebem presença e espaço atual"]
    B --> C{"Amigo pede para entrar?"}
    C -->|"Sim"| D["Solicita convite pelo vínculo seguro"]
    D --> E{"Espaço continua disponível?"}
    E -->|"Sim"| F["Recebe convite e segue o fluxo da sala"]
    E -->|"Mudou ou fechou"| G["Mostra o erro do pedido"]
    C -->|"Acompanha a presença"| H["Atualiza a lista de amigos"]
```

Fontes · [Presença e convites entre amigos](../src/services/friendsPresenceService.ts) · [Personalização do avatar](../src/components/AvatarCustomizerModal.tsx) · [Notificações de chamada](../src/services/callNotificationService.ts)

## 7. Editar mapas e criar elementos visuais

No editor, é possível posicionar pisos, paredes, mobília, zonas e casas. As alterações atualizam o documento do mapa, entram no histórico de desfazer/refazer e são salvas com o espaço. Em um espaço conectado, o Lira distribui as atualizações permitidas pela sala.

O **Estúdio de Elementos** cria e edita imagens de mobília e outros elementos. Ele aceita desenho pixel a pixel, importação, recortes, composição por camadas, direções, animação, colisões e assentos. O catálogo guarda os metadados e referencia imagens identificadas pelo conteúdo. Durante a sincronização da biblioteca P2P, os clientes pedem os arquivos ausentes e conferem o SHA-256.

```mermaid
flowchart TD
    A["Usuário abre o editor do espaço"] --> B{"O que ele quer editar?"}
    B -->|"Mapa"| C["Altera piso, mobília, zona ou casa"]
    B -->|"Elemento visual"| D["Desenha, recorta ou monta camadas"]
    C --> E["Histórico e documento do espaço"]
    D --> F["Catálogo e imagens individuais"]
    E -->|"Espaço conectado"| G["Compartilha a alteração do mapa"]
    F -->|"Biblioteca compartilhada"| H["Envia metadados e imagens ausentes"]
```

Fontes · [Editor do espaço](../src/editor/AssetPalette.tsx) · [Estúdio de Elementos](asset-studio.md) · [Biblioteca de imagens individuais](individual-asset-library.md)

## 8. Spotify, DJ, texto falado e sons da interface

| Tipo de som | Origem e caminho |
| --- | --- |
| **Spotify e DJ** | No Windows, o Lira abre o Spotify oficial em um perfil dedicado do Chrome ou Edge. Após o login, o usuário seleciona a aba do Spotify no seletor de compartilhamento. O Lira valida a aba e captura seu áudio estéreo. A ponte de captura fornece PCM ao aplicativo, que publica uma trilha separada em Opus estéreo para os ouvintes da zona. |
| **Texto falado em chamada** | O Lira envia o texto como uma mensagem da zona. Cada participante elegível sintetiza a voz no próprio dispositivo e aplica suas preferências de áudio. |
| **Sons e alertas da interface** | Entradas, notificações e outros efeitos são reproduzidos no próprio cliente. O tema e o volume dos efeitos vêm das preferências. |

```mermaid
flowchart TD
    A["DJ abre o Spotify no navegador dedicado"] --> B["Entra na conta e seleciona a aba"]
    B --> C{"A aba entrega áudio válido?"}
    C -->|"Sim"| D["Captura estéreo e publica a trilha Opus"]
    C -->|"Captura recusada"| E["Mostra o motivo e aguarda nova seleção"]
    D --> F["Participantes na zona recebem a música"]
    D --> G["Painel controla busca, pedidos e fila"]
```

Fontes · [Fluxo Spotify e DJ](spotify-dj.md) · [Controle da captura](../electron/spotifyTabAudio.ts) · [Texto falado](../src/services/callTts.ts) · [Efeitos sonoros](../src/utils/soundEffects.ts)

## 9. Quadro branco colaborativo

O painel carrega o **Excalidraw** para desenhar e importar materiais incorporados. Uma edição é convertida em operação e aplicada por revisão de objeto. O Lira envia pela sala as operações aceitas e pode persistir o documento por espaço no IndexedDB. A colaboração é no espaço todo, independentemente da zona.

```mermaid
flowchart TD
    A["Usuário abre o quadro"] --> B{"Já tem o estado do espaço?"}
    B -->|"Convidado sincronizando"| C["Solicita o quadro ao anfitrião"]
    C --> D["Recebe objetos e imagens ausentes em lotes"]
    B -->|"Quadro disponível"| E["Desenha, edita ou importa"]
    D --> E
    E --> F["Aplica a revisão da operação"]
    F --> G["Grava documento local"]
    F --> H["Envia operações aos participantes"]
```

Fontes · [Colaboração](collaboration.md) · [Editor Excalidraw](../src/components/collaboration/ExcalidrawBoard.tsx) · [Rede do quadro](../src/services/whiteboardNetwork.ts)

## 10. Transcrição, histórico e resumo com IA

Quando alguém inicia a transcrição, o Lira prepara o runtime e o modelo **Whisper**. O primeiro uso pode baixar os arquivos. O processamento acompanha as trilhas de áudio e gera falas com identificação de quem falou. As reuniões recentes podem ser consultadas e exportadas em Markdown.

Após finalizar a transcrição, o usuário pode solicitar um resumo com sua chave **OpenRouter**. A ação envia o texto para o modelo `openrouter/free`, agrupando transcrições longas em blocos. Em caso de falha da IA, a transcrição segue disponível.

```mermaid
flowchart TD
    A["Usuário inicia a transcrição"] --> B{"Runtime e modelo em cache?"}
    B -->|"Disponíveis"| C["Whisper processa as trilhas localmente"]
    B -->|"Primeiro uso"| D["Baixa o runtime e o modelo"]
    D --> C
    C --> E["Grava falas no histórico da reunião"]
    E --> F{"Usuário solicita resumo?"}
    F -->|"Sim"| G["Envia o texto à OpenRouter e salva o resumo"]
    F -->|"Consulta ou exportação"| H["Usa o histórico local"]
```

Fontes · [Transcrição e colaboração](collaboration.md) · [Captura de falas](../src/media/callTranscription.ts) · [Serviço de resumo](../src/services/meetingSummary.ts)

## 11. Conta, sincronização e uso offline

A conta usa **Supabase Auth** para cadastro, login e recuperação. O cliente mantém os dados locais e, ao entrar na conta, compara os itens com suas versões remotas. Sincroniza, por exemplo, perfil, amizades, mapas salvos, progresso do Digibot e algumas preferências. Conversas, chaves privadas e biblioteca de sprites importados permanecem nos respectivos armazenamentos locais.

```mermaid
flowchart TD
    A["Usuário edita o perfil ou um espaço"] --> B["Salva a edição no dispositivo"]
    B --> C{"Conta ativa e rede disponível?"}
    C -->|"Sim"| D["Compara item local e revisão da conta"]
    C -->|"Retomada necessária"| E["Mantém alterações locais pendentes"]
    E -->|"Rede e sessão voltam"| D
    D --> F{"Conflito de edição no mesmo mapa?"}
    F -->|"Sim"| G["Preserva cópia local e restaura o mapa remoto"]
    F -->|"Fluxo normal"| H["Envia ou recupera a versão adequada"]
```

Fontes · [Conta e sincronização](conta-e-sincronizacao.md) · [Reconciliação de itens](../src/services/accountSync/reconcile.ts) · [Migração SQL](https://github.com/C1ean-dev/lira-signaling/blob/main/supabase/migrations/20261207120932_account_sync.sql)

## 12. Digibot, interações e manutenção do aplicativo

| Funcionalidade | Como funciona |
| --- | --- |
| **Digibot** | O jogador interage com comandos ou com a tela do parceiro. O motor interpreta a ação, aplica regras de batalha, inventário, XP e evolução, salva o estado por perfil e devolve a resposta à interface. O anfitrião ou dono pode gerenciar o bot do espaço. |
| **Companheiros, casas e mobília interativa** | O mapa associa comportamentos aos objetos e aos avatares. Isso permite ter um companheiro, entrar em interiores, sentar, aceitar interações em camas e consumir itens com mudanças visuais de estado. |
| **Atualizações** | O serviço verifica a versão publicada. No Windows, o Electron pode aplicar uma atualização incremental e tem a rota de instalador completo. No Android, um plugin nativo trata o APK. |
| **Relatórios de problema** | Renderer e desktop registram eventos que podem ser exportados. O fluxo de reporte integra o GitHub e existe uma automação de triagem para issues. |

Fontes · [Motor do Digibot](../src/services/bots/digimonEngine.ts) · [Casas e interiores](../src/engine/houseInterior.ts) · [Atualização Windows](windows-selective-updates.md) · [Logs e relatórios](logs.md)

Os fluxos foram conferidos no código e na documentação dos módulos. A disponibilidade efetiva das rotas de rede, captura e mídia depende da plataforma, dos dispositivos, das capacidades dos participantes e da configuração dos serviços.

