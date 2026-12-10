# Lira — Espaço Virtual de Colaboração e Chamadas P2P

[![React](https://img.shields.io/badge/React-18.3-20232A?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Electron](https://img.shields.io/badge/Electron-33.2-47848F?style=flat-square&logo=electron)](https://www.electronjs.org/)
[![Capacitor](https://img.shields.io/badge/Capacitor-7.6-119EFF?style=flat-square&logo=capacitor)](https://capacitorjs.com/)
[![Vite](https://img.shields.io/badge/Vite-6.1-646CFF?style=flat-square&logo=vite)](https://vitejs.dev/)
[![Vitest](https://img.shields.io/badge/Vitest-387_Suites_|_3.550+_Tests-6E9F18?style=flat-square&logo=vitest)](https://vitest.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC?style=flat-square&logo=tailwindcss)](https://tailwindcss.com/)
[![WebRTC](https://img.shields.io/badge/WebRTC-P2P_Mesh-333333?style=flat-square)](https://webrtc.org/)
[![WASM](https://img.shields.io/badge/WebAssembly-DeepFilterNet_&_RNNoise-blueviolet?style=flat-square)](https://github.com/Rikorose/DeepFilterNet)
[![AI Triage](https://img.shields.io/badge/AI_Triage-Gemini_&_OpenRouter-orange?style=flat-square)](https://github.com/C1ean-dev/Lira)
[![License](https://img.shields.io/badge/License-MIT-gray?style=flat-square)](LICENSE)



Ambiente virtual para coworking, reuniões e interação em tempo real, integrando interface gráfica em pixel art 2D a chamadas de voz e vídeo descentralizadas via WebRTC. O sistema conta com processamento avançado de áudio em tempo real (DeepFilterNet, RNNoise e DSP clássico), isolamento acústico por zonas, compartilhamento de tela em alta definição, editor interativo de espaços com drag-and-drop livre, chat com gaveta redimensionável, sistema de presença e notificações nativas.

<p align="center">
  <img src="docs/assets/readme/hero.gif" alt="Tour rápido pelo Lira: lobby, espaço com zonas, chat, quadro branco e Digimon" width="880">
</p>

<p align="center"><em>Do lobby ao espaço em segundos: zonas acústicas, chat, quadro branco e seu Digimon parceiro.</em></p>



---



## Mapa do sistema

**Lira 1.1.218 (versão do `package.json` nesta revisão; releases publicadas podem estar à frente) · atualizado em 10 de dezembro de 2026**

O mapa acompanha as mudanças publicadas na [`main` em `4995744`](https://github.com/C1ean-dev/Lira/commit/499574477c2e9d8240e75898e732924fda50a30c) e foi conferido afirmação por afirmação contra o código dessa revisão (a redução de ruído foi atualizada depois da remoção do RNNoise Rust, no PR #340). Os fluxogramas foram desenhados no **quadro branco colaborativo do próprio Lira**; ao lado de cada imagem fica o arquivo `.excalidraw` editável, que pode ser aberto no quadro pela opção **Abrir quadro**.

O Lira é um espaço virtual de colaboração. Os jogadores entram em um mapa compartilhado, conversam por texto, voz ou vídeo e podem transmitir a tela, tocar música e editar um quadro branco. Este mapa mostra o que acontece desde a ação do usuário até o resultado na tela de quem recebe.

### Visão geral

| O que circula | Tecnologia e caminho |
| --- | --- |
| Descoberta de salas públicas | O Hub publica anúncios assinados em dois brokers **MQTT** (EMQX e HiveMQ) e num relay **JSON/WebSocket** do próprio serviço do Lira; o lobby assina os três e lista as salas vivas. |
| Entrada de um jogador | A **sinalização** troca oferta, resposta e candidatos. O **ICE** testa rotas, e o **WebRTC** abre o canal de dados com o anfitrião. |
| Posição, mapa, chat de sala e quadro | **Topologia em estrela** com **WebRTC DataChannel**. O anfitrião coordena e encaminha o estado e os eventos. |
| Voz e câmera | **Malha WebRTC** entre jogadores elegíveis, com uma conexão de mídia por dupla (a live direta reaproveita essa conexão; ver seção 4). O microfone é processado localmente e a voz usa **Opus**. **TURN** pode retransmitir a mídia quando necessário. |
| Compartilhamento de tela | **Chromium** ou **GStreamer** captura o vídeo. **WebRTC** entrega a live por trilhas RTP ou, na rota ALM, por uma árvore de DataChannels. No Windows, **WASAPI** captura separadamente o áudio da fonte. |
| Conta e dados sincronizados | **Supabase Auth** identifica a conta. A sincronização envia e recupera itens selecionados no **Supabase**. |
| Transcrição e resumo | **Whisper** transcreve o áudio localmente. **OpenRouter** recebe o texto quando o usuário solicita o resumo. |

### 1. Entrar no espaço e conectar os jogadores

No lobby, o anfitrião cria ou abre um espaço salvo. Um convidado entra pelo código, por link ou pelo convite recebido de um amigo. O lobby também mostra salas publicadas no Hub (MQTT e relay do serviço).

A sinalização pode usar o serviço principal do Lira, o PeerJS público, o servidor embutido do anfitrião — alcançável pela rede local ou, com IPv6 global, pela internet, sem troca de resposta — ou uma oferta e resposta trocadas manualmente. O convite completo tenta, nesta ordem: a rota de sinalização do espaço, os endereços IPv6 do anfitrião e, por último, a oferta direta manual. A rota depende do convite, do modo escolhido e do que estiver alcançável. O **ICE** é o padrão usado pelo WebRTC para testar as rotas disponíveis. O Lira configura os servidores e a ordem das tentativas. STUN ajuda a descobrir endereços para a rota direta e TURN retransmite pacotes quando escolhido pelo ICE. Na política automática **do Lira** (não do PeerJS), uma conexão entre clientes compatíveis começa só com candidatos diretos/STUN por até **1,5 s**; sem conectar, o Lira reinicia o ICE na mesma conexão adicionando os servidores **TURN da Cloudflare** e, após mais **3,5 s** sem conectar, os do **Metered** — nos dois reinícios os caminhos diretos continuam permitidos (`iceTransportPolicy: 'all'`), ou seja, o TURN entra como alternativa, não como rota forçada. As credenciais TURN são temporárias e buscadas no serviço de sinalização. Clientes antigos, sem suporte a esse reinício, recebem direto os servidores Metered.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/01-entrada-conexao.svg" alt="Fluxograma desenhado no quadro branco do Lira: convidado abre código ou convite, a rota online/LAN passa pela sinalização e a manual troca oferta e resposta; o ICE escolhe rota direta ou relay TURN, ou informa falha; o anfitrião valida a entrada e sincroniza mapa, jogadores, canais e estado inicial." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/01-entrada-conexao.excalidraw">arquivo editável (.excalidraw)</a></em></p>

O **anfitrião é uma instância do Lira que coordena a sala** (o README o chama de Superpeer; não confundir com o módulo SuperPeer Voice Relay da seção 3, cujo transporte está desativado). Depois da entrada, ele distribui os dados iniciais e encaminha eventos como a posição dos jogadores. A continuidade da sala cobre a [queda do anfitrião](#quando-a-conexão-com-o-anfitrião-cai) e a [transferência a um sucessor escolhido](#quando-o-anfitrião-escolhe-um-sucessor).

Fontes · [PeerManager.ts](src/p2p/PeerManager.ts) · [Serviço de salas públicas](src/services/publicRoomsService.ts) · [Conexões autônomas](docs/autonomous-connections.md) · [TURN](docs/call-relays.md)

#### Como os pares se conectam

Neste exemplo, A e B podem conversar porque estão na mesma zona. C e o anfitrião estão em outras zonas. Todos continuam recebendo o mapa e o estado da sala.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/02-pares-conectados.svg" alt="Diagrama desenhado no quadro branco do Lira: anfitrião Superpeer no centro ligado por dados da sala e sinalização aos jogadores A e B na Zona 1 e C na Zona 2; A e B também têm ligação direta de voz e vídeo WebRTC." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/02-pares-conectados.excalidraw">arquivo editável (.excalidraw)</a></em></p>

1. **Entrada na sala.** Cada convidado abre um canal de dados com o anfitrião. Uma atualização de posição de A percorre A → anfitrião → demais jogadores.
2. **Negociação da chamada.** A e B trocam oferta, resposta e candidatos ICE. Essas mensagens passam preferencialmente pelo anfitrião no canal de dados; o serviço de sinalização é o caminho alternativo quando esse roteamento não está disponível.
3. **Transmissão.** O WebRTC envia a mídia entre A e B pela rota selecionada, direta ou via TURN. Cada dupla elegível abre a própria conexão. Quatro jogadores elegíveis entre si podem ter seis conexões de mídia. Na [live ALM](#4-compartilhar-tela-ou-janela), a mídia se distribui por uma árvore de espectadores.

Fontes · [Sinalização entre pares](src/p2p/directSignaling.ts) · [Conexões de mídia](src/p2p/mediaCalls.ts) · [Árvore ALM](src/p2p/almLive.ts)

#### Quando a conexão com o anfitrião cai

O Lira detecta a perda pelo fechamento do canal de dados ou pela ausência de sinais periódicos de atividade (*heartbeat*). Durante a eleição, os convidados veem o estado **Reconectando**. O candidato de maior prioridade já pode tentar assumir enquanto os demais tentam se conectar ao identificador da sala.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/03-queda-anfitriao.svg" alt="Fluxograma desenhado no quadro branco do Lira: ao perder o canal do anfitrião, convite LAN tenta voltar ao endereço; nas outras rotas, sem candidatos verificados tenta reconectar ao anfitrião esperado, senão ordena candidatos, o prioritário tenta registrar o ID da sala, os demais tentam conectar, e rodadas expiradas repetem a tentativa em ordem escalonada até validar a identidade e retomar a sala." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/03-queda-anfitriao.excalidraw">arquivo editável (.excalidraw)</a></em></p>

- **Quem pode assumir.** A ordem inicial vem dos identificadores de conexão dos jogadores. O Lira exclui o anfitrião que caiu e os bots de DJ. Quando a sala exige prova da identidade do anfitrião, o anfitrião atual distribui previamente uma lista assinada de candidatos com suas identidades verificadas. Se o convidado estiver sem candidatos verificados, ele abandona a eleição e tenta reentrar na sala pelo caminho normal de reconexão. Em sala criada só por convite manual, sem sinalização alcançável, não há eleição de sucessor: é preciso gerar uma nova troca de convite e resposta. Estados transitórios de desconexão do WebRTC têm uma graça de **8 s** antes de a recuperação começar.
- **Como a sala continua.** Na sinalização online, o candidato tenta registrar o mesmo identificador de conexão que servia à sala. Se o anfitrião original voltar ou outro candidato assumir, os convidados voltam a se conectar a esse identificador. A promoção mantém o código e o estado do mapa e dos canais que o novo anfitrião já tinha sincronizado. Ele volta a publicar a sala se ela era pública.
- **Rede local.** Um convite LAN aponta para o endereço do computador que hospeda a sinalização. A recuperação tenta voltar a esse endereço. Para mudar de computador anfitrião nesse modo, gere um novo convite no computador que vai hospedar.

**Por que uma chamada pode pausar.** Se A só coordena a sala, a chamada já aberta entre B e C pode continuar logo após a queda de A. Se B for eleito, o Lira fecha a sessão PeerJS anterior de B para registrar o identificador do anfitrião. O fechamento também encerra a chamada B ↔ C. O Lira pode negociar a chamada novamente depois que os pares se reconectarem. Em uma live, a saída do apresentador encerra a fonte. Se o participante que saiu retransmitia um ramo do ALM, o Lira pode reorganizar a árvore ou retomar a rota direta para os espectadores afetados.

| Etapa | Tempo configurado |
| --- | --- |
| Detectar que o canal se fechou | A recuperação pode iniciar assim que o WebRTC informa o fechamento. |
| Detectar silêncio pelo heartbeat | O Lira envia heartbeat a cada **3 s** e verifica o silêncio a cada **4 s**. O limite desde a última atividade é de **18 s** para um par sem chamada ativa ou **25 s** se houver uma chamada de mídia registrada com aquele par. Sem atrasos de execução, a verificação detecta o silêncio em cerca de **18–22 s** ou **25–29 s**, respectivamente. |
| Primeira tentativa de reconexão dos demais convidados | O atraso padrão é **2,5 s** depois que a recuperação é iniciada. |
| Tentativa e nova rodada | A tentativa de se conectar ao anfitrião tem limite de **10 s**. A janela inicial é de **17,5 s** contados do início da recuperação e conferidos entre tentativas, então a nova rodada pode começar um pouco depois desse prazo. Nela, os candidatos tentam assumir escalonados pela posição na ordem (**0,25 s** por posição, até 5 s), e o registro do ID da sala tem limite de **15 s**. Os valores são temporizadores, e o tempo sem áudio também depende da nova negociação WebRTC. |

Fontes · [Detecção e eleição](https://github.com/C1ean-dev/Lira/blob/499574477c2e9d8240e75898e732924fda50a30c/src/p2p/PeerManager.ts#L2887) · [Encerramento da sessão antiga](https://github.com/C1ean-dev/Lira/blob/499574477c2e9d8240e75898e732924fda50a30c/src/p2p/PeerManager.ts#L3062) · [Reconexão e novas rodadas](https://github.com/C1ean-dev/Lira/blob/499574477c2e9d8240e75898e732924fda50a30c/src/p2p/PeerManager.ts#L3204) · [Testes de recuperação](src/__tests__/p2p/hostFailoverHeartbeat.test.ts)

#### Quando o anfitrião escolhe um sucessor

No menu de um jogador conectado, o anfitrião atual usa **Tornar Host**. A opção não existe na sinalização da rede local/IPv6 — nesse modo, para trocar de anfitrião, gera-se um convite no computador que vai hospedar. A opção exige que os participantes conectados tenham uma sessão segura pronta. O aplicativo envia um plano assinado com a identidade do escolhido e os dados da sala. Os clientes validam o plano e informam que estão prontos. Essa confirmação é automática no cliente.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/04-transferir-anfitriao.svg" alt="Fluxograma desenhado no quadro branco do Lira: anfitrião escolhe Tornar Host, envia plano assinado, clientes confirmam prontidão ou a troca é cancelada no prazo; o anfitrião libera o ID e volta como membro, o escolhido assume com prioridade e a transferência é confirmada, ou a falha é informada e a recuperação continua." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/04-transferir-anfitriao.excalidraw">arquivo editável (.excalidraw)</a></em></p>

O código usa **5 segundos** para a etapa de preparação e **45 segundos** para confirmar a troca após o anfitrião liberar o identificador da sala. O plano assinado vale por **15 s**. Se a pessoa escolhida cair depois da liberação, os demais aguardam a janela de preferência de 45 s tentando conectar ao identificador da sala; só depois dela a eleição comum pode promover outro participante, e nesse caso a transferência solicitada não é confirmada. A interface só confirma a transferência solicitada quando o sucessor escolhido assume.

Fontes · [Opção Tornar Host](src/components/OnlineUsersMenu.tsx#L626) · [Preparação, validação e confirmação da transferência](src/p2p/PeerManager.ts) · [Testes de transferência e sucessão](src/__tests__/p2p/hostTransferRoundTrip.test.ts)

### 2. Andar pelo mapa, entrar em zonas e usar portas

O usuário se move pelo teclado ou clica em um destino. O motor resolve o caminho, as colisões e o estado do jogador. No modo imersivo, o **PixiJS** desenha pisos, paredes, mobília, iluminação e avatares a partir desse estado; no modo simplificado, uma vista resumida substitui o mapa e o motor de movimento fica suspenso. A posição também segue pela conexão de dados para que os demais clientes atualizem o avatar remoto.

O motor identifica a zona ou o interior do jogador. A zona passa a ser usada na elegibilidade de chamadas, no chat da região e nos controles da porta. Numa zona trancada que aceita batidas, quem está fora pode bater à porta; só quem está dentro da zona vê o pedido, e a resposta só vale se vier de quem tem autoridade de moderação da zona (validada pelo anfitrião); aprovada, a entrada fica registrada para aquela identidade. O pedido expira em **2 minutos**.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/05-mapa-zonas.svg" alt="Fluxograma desenhado no quadro branco do Lira: teclado ou clique, motor calcula caminho e colisão, atualiza a posição local, o PixiJS redesenha, a posição é enviada aos participantes e, se mudou de zona, acesso, chat e chamadas são reavaliados." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/05-mapa-zonas.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [CanvasEngine.ts](src/engine/CanvasEngine.ts) · [PixiWorldRenderer.ts](src/engine/pixi/PixiWorldRenderer.ts) · [Controles da sala](src/p2p/roomControl.ts)

### 3. Voz, microfone e câmera

O Lira abre chamadas automaticamente entre jogadores elegíveis. Estar na **mesma zona** é um dos critérios. No **corredor**, a chamada pode abrir a até **10 tiles** de distância e permanece elegível até **11 tiles**. Essa margem reduz aberturas e encerramentos repetidos quando alguém se move perto do limite.

O navegador ou o Electron fornece a trilha do microfone a partir de `getUserMedia`. A redução de ruído é local e usa **RNNoise C 0.2** via WebAssembly. O gate abre e fecha a passagem da voz combinando nível do microfone e probabilidade de fala do RNNoise (ou um limiar manual), com uma margem de permanência após a fala. Quando o Opus é negociado, o Lira ajusta seus parâmetros (FEC, DTX e pacotes de 20 ms). Se o filtro falhar, a chamada usa a trilha original e o usuário pode tentar reativar a supressão pelo menu. A câmera fornece outra trilha à chamada.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/06-voz-camera.svg" alt="Fluxograma desenhado no quadro branco do Lira: mudança de zona ou aproximação avalia elegibilidade; se elegível, o PeerJS negocia mídia WebRTC com microfone processado por RNNoise, gate e volume em Opus e trilha de câmera; o receptor reproduz áudio e vídeo, e perder elegibilidade encerra a chamada." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/06-voz-camera.excalidraw">arquivo editável (.excalidraw)</a></em></p>

O receptor aplica o volume do participante e acompanha perda, atraso e jitter. O monitor de qualidade pode ajustar o buffer de reprodução e, após degradação sustentada da rota direta (perda acima de 6%, ou acima de 3% com jitter acima de 80 ms, em três amostras seguidas), tentar migrar a chamada para TURN, respeitando a preferência manual por rota direta. O transporte de mídia do **SuperPeer Voice Relay**, que retransmitiria voz pelo anfitrião, está desativado nesta revisão: nenhum cliente pede o relay e nenhum áudio real atravessa o anfitrião, embora o canal e as mensagens de controle do módulo continuem presentes nas conexões. A mídia usa a proteção do WebRTC e pode receber proteção adicional em SFrame entre pares compatíveis.

Fontes · [Regras de proximidade](src/engine/proximityCall.ts) · [MediaManager.ts](src/media/MediaManager.ts) · [Chamadas WebRTC](src/p2p/mediaCalls.ts) · [Opus para voz](src/p2p/opusVoiceSdp.ts) · [Monitor de qualidade](src/services/DynamicBufferManager.ts) · [SuperPeer Voice Relay](src/p2p/SuperPeerVoiceRelay.ts)

### 4. Compartilhar tela ou janela

A pessoa escolhe uma tela ou janela e define resolução, quadros por segundo e preferência por qualidade ou fluidez. No aplicativo desktop, o Electron lista telas e janelas com `desktopCapturer`; no navegador, quem escolhe a fonte é o seletor nativo. A partir da escolha, o Lira decide como capturar **vídeo e áudio separadamente**.

**Como o vídeo chega ao espectador**

| Caminho | Quando entra | O que chega a quem assiste |
| --- | --- | --- |
| **GStreamer nativo** | No desktop Windows, com uma fonte selecionada, o Lira pode tentar essa captura no modo Qualidade, com aceleração de hardware habilitada e a ponte nativa disponível; se ela não iniciar, recorre ao Chromium. | Para janela, o Windows Graphics Capture captura; para monitor, o DXGI. O AMF codifica em H.264. O Lira reaproveita esses quadros no ALM. O `webrtcsink` oferece o envio direto. |
| **Chromium** | O Lira solicita a captura via `getDisplayMedia` no navegador e quando o desktop recorre a ela. | O WebCodecs fornece os quadros ao ALM e a chamada oferece a trilha RTP para envio direto. |
| **Árvore ALM** | O espectador precisa aceitar a configuração do vídeo e confirmar que conseguiu reproduzir pela árvore. | O Lira suspende o envio direto para esse espectador: encerra a sessão de vídeo direto e silencia o áudio da live na trilha RTP, que passa a vir só pela árvore. Cada nó retransmite os quadros comprimidos para até três filhos. |

**Fluxo da live com captura nativa ou Chromium**

O apresentador seleciona a fonte. Quando a captura nativa inicia e entrega H.264 compatível, o ALM reutiliza os quadros da prévia WebRTC local antes de decodificá-los. Quando a captura usa Chromium, o ALM obtém os quadros pelo WebCodecs. A entrega direta fica disponível enquanto a árvore é negociada. O Lira alterna a entrega por espectador.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/07-live-video.svg" alt="Fluxograma desenhado no quadro branco do Lira: apresentador escolhe fonte e qualidade; captura nativa GStreamer codifica H.264 ou Chromium captura e o WebCodecs alimenta a árvore; espectador elegível solicita a live e, ao confirmar reprodução pelo ALM, o envio direto é suspenso e nós retransmitem quadros aos filhos, com volta ao direto se a árvore falhar." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/07-live-video.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Com dez espectadores na árvore, vídeo a 10 Mbps e três filhos diretos, o apresentador envia cerca de 30 Mbps de vídeo. Cada cópia direta simultânea acrescenta cerca de 10 Mbps nesse exemplo. Os valores excluem áudio e overhead de rede.

**Por onde vai o som da live**

- **Windows:** o Electron inicia o auxiliar `process-audio-capture.exe`, em **C++**, com o identificador da fonte. O auxiliar usa **WASAPI Loopback por processo**: para janela, captura a árvore do processo dono dela; para monitor, mistura os processos elegíveis com janela naquele monitor, acompanhando janelas que entram e saem. Nos dois casos exclui a árvore de processos do próprio Lira — se a janela escolhida for do Lira, a captura de áudio é recusada e a live segue só com vídeo. Ele envia PCM de 16 bits, estéreo e 48 kHz pela saída padrão. O Electron encaminha as amostras por IPC para criar a trilha da live. Se a fonte estiver sem áudio capturável, a live pode seguir só com vídeo.
- **Navegador:** quando o seletor entrega áudio da fonte, o Lira usa essa trilha. Se a tentativa com áudio falhar por motivo que não seja negação de permissão ou cancelamento, a captura é reaberta só com vídeo.
- **Envio:** o microfone do apresentador segue por uma chamada auxiliar separada, enquanto a chamada principal carrega o áudio da fonte (ou silêncio). O áudio da fonte segue como mídia da live, via Opus na árvore ALM quando aplicável ou pelas trilhas RTP. A escolha de fonte, a disponibilidade de áudio e a preferência do espectador determinam o que será reproduzido. Se a trilha capturada terminar no desktop Electron, o gerenciador tenta recapturar a mesma fonte algumas vezes e encerra a live se ela tiver fechado ou a recuperação falhar; no navegador, o fim da trilha encerra a live.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/08-live-audio.svg" alt="Fluxograma desenhado no quadro branco do Lira: áudio da fonte vem do WASAPI no desktop Windows ou do seletor no navegador, tem volume ajustado e segue por ALM ou RTP, enquanto o microfone processado segue em trilha separada; o receptor reproduz os dois fluxos." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/08-live-audio.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Na rota ALM, o apresentador codifica o áudio da fonte em blocos Opus de **20 ms**. Se um pacote se perder, o receptor espera até o prazo de reprodução daquele bloco e então usa a redundância do pacote seguinte (**FEC**), quando ela existe, ou preenche a lacuna com uma estimativa do codec (**PLC**), por no máximo três blocos seguidos. O agendamento mantém os blocos contíguos em condições normais e usa um relógio comum para sincronizar som e imagem. Perdas prolongadas podem acionar a volta à rota direta.

**Possível migração do auxiliar (proposta, sem protótipo nesta revisão).** Rust é uma opção para um futuro protótipo do executável WASAPI. A comparação com o C++ deve manter o mesmo contrato com o Electron e medir latência, estabilidade, CPU, memória e paridade na seleção de fontes. O build desta revisão empacota o auxiliar em C++.

Fontes · [Tela de compartilhamento](src/components/ScreenShareModal.tsx) · [Captura e recuperação](src/media/MediaManager.ts#L1031) · [GStreamer](electron/gstreamerLive.ts) · [Captura WASAPI](native/process-audio-capture/main.cpp) · [Build do auxiliar](scripts/build-process-audio.ps1) · [Distribuição ALM na revisão de referência](https://github.com/C1ean-dev/Lira/blob/499574477c2e9d8240e75898e732924fda50a30c/docs/live-alm.md) · [Correção do playout Opus](https://github.com/C1ean-dev/Lira/pull/339)

### 5. Chat da sala, de zona e mensagens privadas

O chat registra a mensagem localmente e seleciona o transporte pelo tipo de conversa. Mensagens da sala podem chegar a todos os destinatários elegíveis; mensagens de zona são limitadas às pessoas autorizadas naquela região (bots de DJ ficam fora de qualquer escopo). Na rota segura, cada remetente distribui sua *sender key* do escopo (sala ou zona), cifrada pela sessão par-a-par, aos destinatários com sessão preparada, e envia o conteúdo cifrado com ela. O anfitrião encaminha pelo canal de dados da sala.

As mensagens privadas usam **cifragem entre os dois participantes** quando a sessão segura está pronta. Entre amigos sem sessão segura nem vínculo autenticado, a mensagem pode seguir sem E2EE pela rede de amizades; com vínculo autenticado ou fixado, o envio sem sessão é bloqueado. Para usuários da sala, o aplicativo pode usar uma conexão direta de dados ou encaminhar pelo anfitrião. Entre amigos, pode usar a rede P2P de amizades, inclusive enquanto estão em espaços diferentes.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/09-chat.svg" alt="Fluxograma desenhado no quadro branco do Lira: mensagem de sala ou zona seleciona destinatários e sender key do escopo e vai pelo canal de dados com encaminhamento do anfitrião; mensagem privada seleciona destinatário e sessão do par e vai pela rota da sala ou conexão P2P de amizade; o receptor valida, registra, exibe e pode notificar." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/09-chat.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Nas mensagens privadas, o status pode avançar de enviada para entregue e lida; no chat seguro de sala e zona não há recibos de entrega/leitura. O cliente sinaliza quando a sessão segura ainda está sendo estabelecida ou quando parte dos destinatários ficou sem entrega. Existe modo de compatibilidade sem E2EE, identificado na interface, apenas para mensagem privada a cliente antigo e para sala em que todos os destinatários são antigos; o chat de zona nunca usa esse modo. O histórico de mensagens privadas (últimas 300) é protegido no armazenamento local.

Fontes · [ChatDrawer.tsx](src/components/ChatDrawer.tsx) · [Envio no PeerManager](src/p2p/PeerManager.ts) · [Rede de amigos](src/p2p/FriendsNetwork.ts) · [Estado do chat](src/store/useChatStore.ts)

### 6. Presença, amizades, perfil e notificações

- **Presença e amizades.** Uma rede própria mantém a comunicação entre amigos, anuncia o estado do usuário e envia pedidos e convites. Quando um amigo pede para entrar no espaço atual, o pedido vai pelo vínculo autenticado; o outro lado confirma que continua na mesma sala e devolve um convite online, ou o erro correspondente.
- **Perfil e avatar.** A pessoa personaliza o perfil e o avatar com partes, efeitos, animações e companheiros. O motor usa essa configuração ao desenhar os jogadores no mapa. Os estados de presença (disponível, ocupado, focando, ausente, invisível), a inatividade e o estado de chamada alimentam os indicadores da interface.
- **Notificações.** O Lira decide quando avisar uma nova mensagem ou uma alteração de chamada. No desktop as notificações de mensagem passam pelo Electron (com fallback para a API de notificações do navegador); no Android, um plugin nativo cuida da notificação de chamada.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/10-presenca-amigos.svg" alt="Fluxograma desenhado no quadro branco do Lira: jogador publica estado na rede de amigos, amigos recebem presença e espaço atual; pedido de entrada solicita convite pelo vínculo seguro e, se o espaço continua disponível, recebe o convite e segue o fluxo da sala, senão vê o erro." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/10-presenca-amigos.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [Presença e convites entre amigos](src/services/friendsPresenceService.ts) · [Personalização do avatar](src/components/AvatarCustomizerModal.tsx) · [Notificações de chamada](src/services/callNotificationService.ts)

### 7. Editar mapas e criar elementos visuais

No editor, é possível posicionar pisos, paredes, mobília, zonas e casas. As alterações atualizam o documento do mapa, entram no histórico de desfazer/refazer e são salvas com o espaço. Em um espaço conectado, o Lira distribui as atualizações permitidas pela sala.

O **Estúdio de Elementos** cria e edita imagens de mobília e outros elementos. Ele aceita desenho pixel a pixel, importação, recortes, composição por camadas, direções, animação, colisões e assentos. O catálogo guarda os metadados e referencia imagens identificadas pelo conteúdo. Durante a sincronização da biblioteca P2P, os clientes pedem os arquivos ausentes e conferem o SHA-256.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/11-editor-elementos.svg" alt="Fluxograma desenhado no quadro branco do Lira: no editor, alterar mapa atualiza histórico e documento do espaço e compartilha em espaço conectado; desenhar elemento visual atualiza catálogo e imagens individuais e envia metadados e imagens ausentes na biblioteca compartilhada." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/11-editor-elementos.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [Editor do espaço](src/editor/AssetPalette.tsx) · [Estúdio de Elementos](docs/asset-studio.md) · [Biblioteca de imagens individuais](docs/individual-asset-library.md)

### 8. Spotify, DJ, texto falado e sons da interface

| Tipo de som | Origem e caminho |
| --- | --- |
| **Spotify e DJ** | No Windows, o Lira abre o Spotify oficial em um perfil dedicado do Chrome ou Edge. Após o login, o usuário seleciona a aba do Spotify no seletor de compartilhamento. O Lira valida a aba e captura seu áudio estéreo. A ponte de captura fornece PCM ao aplicativo, que publica uma trilha separada em Opus estéreo para os ouvintes da zona. |
| **Texto falado em chamada** | O Lira envia o texto à sala identificando a zona; só quem está nela sintetiza a voz no próprio dispositivo, respeitando volume e surdez locais. |
| **Sons e alertas da interface** | Entradas, notificações e outros efeitos são reproduzidos no próprio cliente. O tema e o volume dos efeitos vêm das preferências. |

<p align="center">
  <img src="docs/assets/mapa-do-sistema/12-spotify-dj.svg" alt="Fluxograma desenhado no quadro branco do Lira: DJ abre o Spotify no navegador dedicado, entra e seleciona a aba; se a aba entrega áudio válido, captura estéreo e publica trilha Opus para a zona com painel de busca, pedidos e fila; se recusada, mostra o motivo e aguarda nova seleção." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/12-spotify-dj.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [Fluxo Spotify e DJ](docs/spotify-dj.md) · [Controle da captura](electron/spotifyTabAudio.ts) · [Texto falado](src/services/callTts.ts) · [Efeitos sonoros](src/utils/soundEffects.ts)

### 9. Quadro branco colaborativo

O painel carrega o **Excalidraw** para desenhar e importar materiais incorporados. Uma edição é convertida em operação e aplicada por revisão de objeto. O Lira envia pela sala as operações aceitas e grava o documento no IndexedDB por código de sala. A colaboração é no espaço todo, independentemente da zona.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/13-quadro-branco.svg" alt="Fluxograma desenhado no quadro branco do Lira: ao abrir o quadro, convidado sincronizando solicita ao anfitrião e recebe objetos e imagens ausentes em lotes; desenhar, editar ou importar aplica a revisão da operação, grava o documento local e envia operações aos participantes." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/13-quadro-branco.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [Colaboração](docs/collaboration.md) · [Editor Excalidraw](src/components/collaboration/ExcalidrawBoard.tsx) · [Rede do quadro](src/services/whiteboardNetwork.ts)

### 10. Transcrição, histórico e resumo com IA

Quando alguém inicia a transcrição, o Lira prepara o runtime e o modelo **Whisper**. O primeiro uso pode baixar os arquivos. O processamento acompanha as trilhas de áudio e gera falas com identificação de quem falou. As reuniões recentes podem ser consultadas e exportadas em Markdown.

Após finalizar a transcrição, o usuário pode solicitar um resumo com sua chave **OpenRouter**. A ação envia o texto para o modelo `openrouter/free`, agrupando transcrições longas em blocos de 24 mil caracteres, resumidos e depois consolidados. Em caso de falha da IA, a transcrição segue disponível.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/14-transcricao-resumo.svg" alt="Fluxograma desenhado no quadro branco do Lira: iniciar transcrição usa runtime e modelo Whisper em cache ou baixa no primeiro uso, processa trilhas localmente, grava falas no histórico e, se solicitado, envia o texto à OpenRouter e salva o resumo, ou usa o histórico local para consulta e exportação." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/14-transcricao-resumo.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [Transcrição e colaboração](docs/collaboration.md) · [Captura de falas](src/media/callTranscription.ts) · [Serviço de resumo](src/services/meetingSummary.ts)

### 11. Conta, sincronização e uso offline

A conta usa **Supabase Auth** para cadastro, login e recuperação. O cliente mantém os dados locais e, ao entrar na conta, compara os itens com suas versões remotas. Sincroniza perfil, amizades, mapas salvos, notas, progresso do Digibot e algumas preferências (por padrão, pelo proxy de conta do serviço de sinalização). Conversas, chaves privadas e biblioteca de sprites importados permanecem nos respectivos armazenamentos locais. Se o mesmo mapa mudou nos dois lados desde a última sincronização, o Lira preserva uma cópia local e restaura o mapa remoto no original (aguardando o espaço fechar, se estiver aberto; na primeira sincronização, o remoto é adotado sem cópia); nos demais itens, em conflito a versão local prevalece.

<p align="center">
  <img src="docs/assets/mapa-do-sistema/15-conta-sincronizacao.svg" alt="Fluxograma desenhado no quadro branco do Lira: edição salva no dispositivo; com conta ativa e rede, compara item local e revisão da conta, mantendo pendências até rede e sessão voltarem; conflito no mesmo mapa preserva cópia local e restaura o remoto, senão envia ou recupera a versão adequada." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="docs/assets/mapa-do-sistema/15-conta-sincronizacao.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [Conta e sincronização](docs/conta-e-sincronizacao.md) · [Reconciliação de itens](src/services/accountSync/reconcile.ts) · [Migração SQL](supabase/migrations/20261207120932_account_sync.sql)

### 12. Digibot, interações e manutenção do aplicativo

| Funcionalidade | Como funciona |
| --- | --- |
| **Digibot** | O jogador interage com comandos ou com a tela do parceiro. O motor interpreta a ação, aplica regras de batalha, inventário, XP e evolução, salva o estado por perfil e devolve a resposta à interface. O anfitrião ou dono pode gerenciar o bot do espaço. |
| **Companheiros, casas e mobília interativa** | O mapa associa comportamentos aos objetos e aos avatares. Isso permite ter um companheiro, entrar em interiores, sentar, aceitar interações em camas e consumir itens com mudanças visuais de estado. |
| **Atualizações** | O serviço verifica a versão publicada. No Windows, o Electron tenta a atualização incremental e, quando ela não é aplicável, usa o instalador completo. No Android, um plugin nativo trata o APK. |
| **Relatórios de problema** | Renderer e desktop registram eventos que podem ser exportados. O fluxo de reporte integra o GitHub e existe uma automação de triagem para issues. |

Fontes · [Motor do Digibot](src/services/bots/digimonEngine.ts) · [Casas e interiores](src/engine/houseInterior.ts) · [Atualização Windows](docs/windows-selective-updates.md) · [Logs e relatórios](docs/logs.md)

Os fluxos foram conferidos no código e na documentação dos módulos. A disponibilidade efetiva das rotas de rede, captura e mídia depende da plataforma, dos dispositivos, das capacidades dos participantes e da configuração dos serviços.

## Conexões sem sinalização externa

O modo automático pode criar o espaço mesmo quando os servidores externos não
respondem. Dentro do espaço, use **Convites individuais** para trocar um convite e uma resposta,
ou ative **Rede local / IPv6** no desktop e compartilhe o convite com o endereço do
anfitrião. STUN e TURN ajudam quando disponíveis; a ausência de TURN não impede
a tentativa direta. Veja [como conectar e os limites de rede](docs/autonomous-connections.md).

### Convite direto por IPv6

Com IPv6 global nos dois computadores, o anfitrião abre **Convites individuais** dentro
do espaço, clica em **Ativar rede local / IPv6** e usa **Copiar convite IPv6**.
O outro jogador cola o convite em **Conectar → Código da sala**. A sinalização acontece no
computador do anfitrião, dispensando
servidores externos de sinalização e a troca manual de uma resposta.

O servidor embutido atende IPv4 e IPv6 e volta para IPv4 se IPv6 não estiver
disponível. Os convites incluem o endereço e a porta corretos; endereços IPv6
restritos à rede local são identificados separadamente. O IPv6 global e a porta
do anfitrião precisam estar alcançáveis: firewalls ou regras da operadora ainda
podem bloquear a conexão. O Lira não altera essas permissões automaticamente.
Se não funcionar, permanecem disponíveis o convite com resposta e os serviços
STUN/TURN configurados. Quando a rota IPv6 direta funciona, TURN não é necessário.

## Testes locais

`npm run test:e2e` percorre o aplicativo completo em duas instâncias isoladas do
Electron, com serviços locais e mídia simulada transmitida por WebRTC real.
Use `npm run test:e2e:visible` para acompanhar as duas janelas. Veja a
[cobertura, execução e relatórios](docs/testes-e2e.md).



Os testes são executados localmente para economizar a cota do GitHub Actions. O projeto possui **387 suítes de teste e mais de 3.550 testes automatizados** cobrindo P2P Mesh, processamento digital de áudio (DSP), motores neurais WASM, renderização de salas, componentes de UI, IA em cascata e integração Electron.

O CI/CD mantém os builds e a publicação de Windows e Android, sem executar testes.

Preparação inicial (Node 22.12+, Python 3 e Pillow):



```bash

npm ci

python -m pip install Pillow

npx playwright install chromium

```



Antes de publicar, execute todas as suítes com:



```bash

npm run teste:all

```



`npm run test:all` é um alias equivalente. O comando executa, em sequência,

os testes unitários, a migração da biblioteca (Python), chamadas e compartilhamento

de tela (Chromium), sprites (Electron) e transcrição (Electron). A execução para

na primeira falha. Os testes de Chromium e Electron abrem sessões automatizadas;

o teste de transcrição baixa o runtime e o modelo Whisper em um perfil temporário

e exige acesso à internet. Não é necessário gerar um build antes dos testes.



No comando completo, a saída mostra apenas alertas, erros e testes acima de

5000 ms (marcados com `[LENTO]`). Testes rápidos aprovados e resumos são ocultados.

Mensagens de console de testes unitários aprovados também são ocultadas, incluindo

erros simulados e falhas esperadas. Testes reprovados mantêm seus diagnósticos.



Para executar apenas a suíte unitária, use `npm test`.



## Recursos e Funcionalidades



### 1. Sistema de Áudio e Processamento Digital de Sinais (DSP)



- **Três Motores de Processamento Selecionáveis**:

  - **DSP Clássico**: Filtro passa-altas (80 Hz contra impactos na mesa), filtro high-shelf (6.500 Hz) e Noise Gate rápido com corte imediato de silêncio e compressor de pico.

  - **DeepFilterNet**: DeepFilterNet3/libDF em WebAssembly SIMD, com modelo incluído no pacote e processamento local a 48 kHz. Usa o mesmo AudioWorklet no desktop (Electron), Android (Capacitor/WebView) e web. Oferece a melhor qualidade, com maior custo de processamento e fallback para RNNoise; escolhas manuais são preservadas.

  - **RNNoise Neural**: Rápido e eficiente; é o padrão para quem ainda não escolheu um motor. A preferência manual por DeepFilterNet ou DSP clássico permanece salva, inclusive após fallback e reinício. Executa localmente via WebAssembly e AudioWorklet.

- **Fallback automático**: DeepFilterNet → RNNoise → DSP clássico em falha de carregamento, incompatibilidade de WASM/SIMD, erro de inferência ou sobrecarga persistente. O motor em uso aparece nos menus; a preferência continua salva e pode ser tentada novamente sem sair da chamada. Preferências e calibrações antigas de DSP suave migram para DeepFilterNet.

- **Modelo e licença**: utiliza `@lofcz/deepfilternet-web` 0.1.0, [port WASM de libDF](https://github.com/lofcz/DeepFilterNet/tree/main/packages/web) baseado em [Rikorose/DeepFilterNet](https://github.com/Rikorose/DeepFilterNet), sob MIT ou Apache-2.0. O Vite inclui o WASM e os pesos nos assets da distribuição; não há download de modelo de CDN em produção.

- **Noise Gate Automático (nos três motores)**:

  - Aprende o ruído de fundo da sala em tempo real e abre o gate 6 dB acima dele (fecha em 3 dB), então um ventilador ou ar-condicionado ligado no meio da chamada passa a ser filtrado em poucos segundos.

  - A fala não é confundida com ruído: sons acima do nível de fechamento são ignorados, a menos que durem vários segundos sem nenhuma pausa (aí é a sala, não uma voz), e o aprendizado fica congelado enquanto o detector de voz do RNNoise ouve fala. Numa sala silenciosa o limiar nunca fica abaixo do mínimo de cada motor, para não cortar voz baixa.

  - O marcador "Corte atual" do medidor acompanha o limiar aprendido (lógica compartilhada em `src/media/autoGate.ts`).

- **Análise de Microfone & Supressão**:

  - Medição acústica do ruído de fundo (*noise floor* em dBFS) e SNR a partir de uma amostra de 5 segundos com cálculo pela mediana da metade inferior, evitando distorções causadas por fala ou ruídos esporádicos.

  - Recomendação do motor de supressão mais adequado e comparação A/B/C respeitando o modo atual do Noise Gate (no modo Automático o gate continua adaptativo em tempo real; no modo Manual sugere o limiar na mesma escala linear de RMS do gate).

- **Visualizador de Formas de Onda (Waveform)**:

  - Renderização vetorial SVG de alta resolução (64 a 75 barras simétricas) com gradiente contínuo e oscilação orgânica, reagindo em tempo real ao espectro vocal e aos picos de pressão sonora.

- **Comparação A/B/C Sincronizada**:

  - Exibição paralela das três faixas tratadas (DSP Clássico, DeepFilterNet e RNNoise) no mesmo espaço da interface.

  - Sincronização automática do indicador de tempo de reprodução entre as trilhas, permitindo alternar entre os motores instantaneamente na mesma sílaba.

- **Isolamento de Áudio de Compartilhamento de Tela & Ducking Inteligente**:

  - Módulo nativo em C++ (WASAPI Loopback) para captura direta de áudio de janelas e processos de software.

  - Isolamento acústico automático das vozes dos participantes da conferência, impedindo realimentação (eco de retorno).

  - Atenuação automática (*ducking*) do áudio da tela durante a fala do transmissor.



### 2. Espaços Virtuais, Zonas Acústicas e Câmera

<p align="center">
  <img src="docs/assets/readme/espaco-vila.png" alt="Espaço Vila friends com zonas demarcadas e avatar" width="880">
</p>



- **Isolamento por Zonas**: Conexão automática de áudio e vídeo restrita aos participantes posicionados dentro do perímetro da mesma sala ou mesa demarcada.

- **Sistema de Controle de Acesso e Trancamento**:

  - Fechamento de portas com controle de acesso para ocupantes autorizados.

  - Sinalização de batida na porta (*door knocking*) com notificação sonora e visual para os ocupantes.

- **Modos de Exibição de Chamada**:

  - **Mini-Call Flutuante**: Prévias de vídeo integradas ao mapa para colaboração contínua.

  - **Modo Grade (Lira Grid)**: Tela cheia com palco principal e barra lateral de participantes.

  - **Modo Foco (Spotlight)**: Destaque para palestrantes ou compartilhamento de tela.

- **Visualização Flexível do Mapa**:

  - **Modo Imersivo**: Renderizador Canvas 2D em 60 FPS com pixel art nítido, sombreamento e profundidade em Y.

  - **Modo Simplificado (Visão Vetorial)**: Visão esquemática estilo planta-baixa / minimapa para navegação rápida e baixo consumo de recursos.

  - **Zoom e Auto-ajuste**: Zoom contínuo na roda do mouse e botão de auto-ajuste (*Fit to Screen*) cobrindo 95%+ da tela.



### 3. Editor de Espaço Interativo & Estúdio de Criação



- **Movimentação por Arraste Direto (Drag-and-Drop)**:

  - Arraste livre de mobílias diretamente pelo mapa com preservação do ponto de apoio sob o cursor.

  - Alinhamento automático ao grid de 32x32 pixels ou posicionamento contínuo pixel a pixel segurando <kbd>Shift</kbd>.

  - Prevenção de teletransporte acidental: clicar no mapa vazio apenas desmarca a seleção.

  - Restrição de limites: cálculo automático que impede objetos de ultrapassarem as bordas da sala.

- **Seleção e Desmarcação Eficiente**:

  - Clique duplo ou novo clique no mesmo item (no mapa ou na paleta) desmarca a mobília.

  - Botão de fechar `(X)` no resumo inferior da paleta e suporte universal à tecla <kbd>Esc</kbd>.

- **Menu Contextual de Mobílias**:

  - **Rotação Rápida**: Tecla de atalho <kbd>R</kbd> para girar entre as 4 direções (Frente, Costas, Esquerda, Direita).

  - **Paleta Cromática**: Aplicação instantânea de 13 tons de tingimento preservando as texturas.

  - **Ajuste Fino**: Deslocamento ortogonal via setas direcionais do teclado (<kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd>).

  - **Edição no Estúdio**: Atalho direto para editar a peça no Estúdio de Criação.

- **Pintura e Demarcação Contínua**:

  - Pintura de pisos e paredes por arrasto contínuo do mouse.

  - Preenchimento total de salas com <kbd>Shift</kbd> + Clique.

  - Suporte completo a **Paredes Direcionais** com profundidade e oclusão de avatares.

  - Desenho e redimensionamento de zonas acústicas privadas por caixa delimitadora elástica.

- **Estúdio de Criação de Sprites**:

  - Importação de imagens (PNG, JPG) com recorte inteligente, remoção de fundo e transparência.

  - Composição em camadas, espelhamento e máscaras de colisão personalizadas.



### 4. Comunicação, Chat Drawer e Mensagens Diretas

<p align="center">
  <img src="docs/assets/readme/chat.png" alt="Chat com canais dentro do espaço" width="880">
</p>



- **Gaveta de Chat Redimensionável**:

  - Arraste interativo da borda direita com alça de toque e destaque visual (*glow* suave ao interagir).

  - Divisor interno ajustável entre lista de canais/conversas e o fluxo de mensagens.

  - Botão de maximizar/restaurar em tela cheia no cabeçalho.

  - Persistência automática das dimensões no `localStorage`.

- **Transferência Direta de Arquivos P2P**:

  - Compartilhamento de arquivos diretamente pela conexão WebRTC sem limites de servidores intermediários.

  - Fragmentação em blocos (*chunking*) com barra de progresso em tempo real e verificação de integridade.

- **Mensagens Diretas e Chat da Sala**:

  - Conversas individuais privadas e chat geral da sala com formatação de texto e timestamp.



### 5. Presença, Status, Notificações Nativas e Companheiros

<p align="center">
  <img src="docs/assets/readme/digimon-parceiro.png" alt="Digimon parceiro com nível, vínculo e Bits" width="440">
  <img src="docs/assets/readme/loja-digimon.png" alt="Loja do Digimon com itens e preços em Bits" width="440">
</p>

<p align="center"><em>Seu Digimon parceiro evolui com você — e a loja tem itens para cuidar dele.</em></p>



- **Detecção de Ausência (AFK)**:

  - Transição automática para o modo ausente após inatividade do mouse e teclado.

  - Restauração instantânea do status ativo ao interagir novamente.

  - Opção de ausência manual permanente (não sobrescrita pelo detector automático).

- **Notificações Nativas do Windows & Bandeja**:

  - Notificações do sistema operacional para menções, mensagens diretas e batidas na porta quando a janela está em segundo plano.

  - Integração com a bandeja do sistema (*System Tray*) para manter o app ativo sem ocupar a barra de tarefas.

- **Efeitos Sonoros Sintetizados**:

  - Notificações acústicas sintetizadas em tempo real via Web Audio API (sem dependência de arquivos externos de áudio).

- **Telemetria de Qualidade da Rede**:

  - Monitoramento em tempo real de latência (RTT em ms), variação de atraso (*jitter*) e perda de pacotes.

- **Mascotes Interativos (Pets)**:

  - Companheiros animados que seguem o avatar pelo mapa com algoritmo de trilha suave e desvio de obstáculos.



### 6. Compartilhamento de Tela em Alta Resolução



- **Seleção de Monitores e Janelas**: Captura de telas completas ou aplicativos específicos (editores de código, navegadores, softwares de design).

- **Perfis de Taxa de Quadros e Resolução**:

  - 720p a 30 FPS (5.000 kbps) e 60 FPS (6.000 kbps).

  - 1080p a 30 FPS (7.000 kbps) e 60 FPS (8.000 kbps), otimizado para legibilidade de texto e código.

- **Visualizador Imersivo**: Interface com controles auto-ocultáveis e suporte a atalhos de teclado.



### 7. Diagnóstico, Reporte de Problemas & Triagem Inteligente com IA



- **Modal Integrado "Reportar Problema"**:

  - Acessível diretamente pelo rodapé das configurações de áudio e tela de erro do aplicativo.

  - Coleta automática de telemetria técnica não sensível (versão do aplicativo, SO, versões de Electron/Chrome/Node e linha do tempo de execução).

  - Empacotamento inteligente de logs (`resumo.txt`, `lira-errors.log`, `call-debug.log`, `lira.log`), gerando Gist confidencial automaticamente.

  - Suporte a múltiplos anexos do usuário por drag-and-drop (capturas de tela, imagens e arquivos de log adicionais).

  - Envio anônimo transparente via backend Render (`lira-signaling`), permitindo que qualquer usuário abra issues sem necessidade de conta no GitHub ou CLI `gh`, com fallback seguro via navegador.

- **Triagem e Planejamento Arquitetural por IA em Cascata**:

  - Workflow no GitHub Actions disparado na abertura de issues que analisa o relato, logs de diagnóstico e contexto técnico.

  - Estratégia de contingência em 3 camadas (3 tentativas por camada com backoff):

    1. **Google Gemini (`gemini-3.8-flash`)**: Processamento primário gratuito via Google AI Studio.

    2. **DeepSeek V4.1 Flash (`deepseek/deepseek-v4.1-flash-1017`)**: Fallback automático no OpenRouter com roteamento dinâmico pelo provedor de menor preço (`sort: "price"`).

    3. **NVIDIA Nemotron 3 Ultra (`nvidia/nemotron-3-ultra-550b-a55b:free`)**: Fallback de contingência final gratuito no OpenRouter.

  - Diagnóstico automatizado da causa raiz, evidências extraídas dos logs, plano de arquivos a modificar, estratégia de testes TDD e aplicação automática das labels canônicas (`ready-for-agent`, `needs-info`, `ready-for-human`, `wontfix`).



---



## Capturas de Tela

<p align="center">
  <img src="docs/assets/readme/lobby.png" alt="Lobby com salas disponíveis e salvas" width="440">
  <img src="docs/assets/readme/quadro-branco.png" alt="Quadro branco colaborativo" width="440">
</p>

<p align="center">
  <img src="docs/assets/readme/perfil.png" alt="Perfil do usuário com bio e avatar" width="440">
</p>

<p align="center"><em>Lobby de salas, quadro branco colaborativo e perfil personalizável.</em></p>

## Funcionamento da Conexão P2P (WebRTC)



O sistema adota uma arquitetura híbrida descentralizada, combinando topologia em estrela para controle de estado da sala e topologia em malha (*mesh*) dinâmica para tráfego de mídia em tempo real:



```

[Cliente A] <====== Data Channel ======> [Host da Sala / Superpeer] <====== Data Channel ======> [Cliente B]

    ||                                                                                                  ||

    || (Entram na mesma Zona Privada)                                                                  ||

    ╚════════════════════════════════ Media Stream Direto (P2P Mesh) ═══════════════════════════════════╝

```



### 1. Topologia Híbrida: Estado vs. Mídia



- **Canal de Dados e Estado (Topologia em Estrela / Superpeer)**:

  - Ao criar a sala, o anfitrião registra um identificador de peer aleatório para a sessão. O visitante recebe esse identificador pelo convite ou pelo Hub e precisa de uma versão atualizada do Lira para entrar em salas novas.

  - Os demais clientes conectam-se ao Host por meio de canais de dados seguros (`RTCDataChannel` via PeerJS) com entrega ordenada (`ordered: true`).

  - O Host centraliza a retransmissão de coordenadas de movimento dos avatares, mensagens de chat, alterações no mapa em tempo real e sincronização de permissões administrativas.

- **Mídia por Zonas Acústicas (Topologia em Malha Direta)**:

  - Os fluxos de áudio, vídeo e compartilhamento de tela preferem conexões diretas entre os participantes. Quando configurado e necessário para atravessar redes restritivas, um servidor TURN retransmite o tráfego WebRTC criptografado.

  - As conexões de mídia (`MediaConnection`) são estabelecidas sob demanda apenas entre participantes posicionados dentro do mesmo polígono de zona privada ou mesa.

  - Quando um participante sai da zona, todas as conexões de mídia com os membros daquela área são imediatamente fechadas (`call.close()`), liberando recursos de rede e processamento local.



### 2. Resolução Determinística de Conflitos de Chamada (Call Glare)



- **O Problema de Glare**: Em uma rede descentralizada, quando dois participantes entram simultaneamente na mesma zona acústica, ambos disparam uma oferta de conexão um para o outro (A disca B e B disca A). Sem tratamento, isso gera conexões duplicadas, consumo redundante de largura de banda e interrupções na reprodução de vídeo (`AbortError`).

- **Resolução Determinística**: O módulo `mediaCalls.ts` implementa o algoritmo `resolveCallGlare`. Ao detectar uma chamada concorrente, os identificadores de peer de ambos os lados são comparados lexicograficamente (`myId < remoteId`). A ligação originada pelo nó com o menor identificador prevalece, enquanto a concorrente é descartada de forma simétrica em ambos os clientes sem necessidade de troca de mensagens de controle adicionais.



### 3. Estabelecimento de Transporte, ICE, STUN e Fallback TURN



As conexões usam prioridade automática **P2P → Cloudflare → Metered**, com reinício

ICE na mesma conexão quando uma etapa falha. O backend emite credenciais Cloudflare

e Metered temporárias em runtime; tokens e chaves administrativas ficam somente no servidor.

Configure `CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_API_TOKEN`, `METERED_APP_NAME` e

`METERED_SECRET_KEY` no backend (`lira-signaling`). O cliente usa apenas as URLs públicas

`VITE_TURN_CREDENTIALS_URL` (padrão: `https://p01--lira--tj9yvq5j5cgs.code.run/turn/credentials`)

e `VITE_METERED_TURN_CREDENTIALS_URL` (padrão: `https://p01--lira--tj9yvq5j5cgs.code.run/turn/metered-credentials`).

Consulte [configuração e fallback TURN](docs/call-relays.md) para implantação.



- **Coleta de Candidatos ICE sob Demanda (`iceCandidatePoolSize: 0`)**:

  - A coleta acompanha a negociação de cada transporte via trickle ICE do PeerJS. A pré-coleta foi desabilitada após reproduzir conexões que ficavam com ICE conectado, mas sem concluir a abertura do canal de dados ou da mídia.

- **Topologia de Travessia NAT (STUN/TURN)**:

  - O sistema tenta conexões diretas via candidatos locais (`host`) e reflexivos públicos (`srflx`) utilizando servidores STUN do Google e Twilio.

  - Para redes que impedem conexão direta (como certos NATs e firewalls), o aplicativo busca credenciais TURN temporárias em runtime nos endpoints configurados (`VITE_TURN_CREDENTIALS_URL` e `VITE_METERED_TURN_CREDENTIALS_URL`). Nenhuma credencial TURN estática é embutida no pacote do cliente e não há relay anônimo habilitado por padrão.

  - A entrada aguarda até 30 segundos pela conexão com o anfitrião, a partir do registro no servidor de sinalização. Falhas de transporte não promovem o visitante a anfitrião; a retomada automática continua disponível quando o servidor informa que o anfitrião está indisponível.



O arquivo [`.env.example`](.env.example) contém apenas os endereços públicos dos endpoints de credenciais temporárias. Para apontar para outro backend localmente:



1. Crie `.env.local` a partir do modelo, caso ainda não exista. No PowerShell:



   ```powershell

   if (-not (Test-Path -LiteralPath .env.local)) {

     Copy-Item -LiteralPath .env.example -Destination .env.local

   }

   ```



2. Ajuste `VITE_TURN_CREDENTIALS_URL` e `VITE_METERED_TURN_CREDENTIALS_URL` se estiver usando uma instância própria de `lira-signaling`.

3. Reinicie o processo de desenvolvimento para carregar as variáveis. O arquivo `.env.local` já é ignorado pelo Git.



Sem esses endpoints disponíveis, o aplicativo tenta conexões diretas P2P via STUN. As chaves administrativas e segredos de emissão da Cloudflare e do Metered permanecem exclusivamente no servidor.



- **Otimização de Portas UDP (`max-bundle` e `rtcp-mux`)**:

  - Todas as faixas de áudio, vídeo e mensagens de controle RTCP são multiplexadas em uma única porta UDP compartilhada por sessão, minimizando o número de portas abertas na tabela NAT do roteador.



### 4. Gerenciamento Adaptativo de Buffer de Jitter (Dynamic Buffer)



- O `DynamicBufferManager` monitora continuamente os parâmetros de qualidade da conexão (RTT, variação de atraso/jitter e taxa de perda de pacotes).

- **Tratamento Diferenciado por Tipo de Mídia**:

  - **Áudio Vocal**: Prioriza fluidez conversacional. Em conexões estáveis, o *playout delay* opera em 1 ms; em redes com alta oscilação de pacotes, é limitado a no máximo 500 ms, evitando atrasos que levam participantes a falarem simultaneamente.

  - **Vídeo e Compartilhamento de Tela**: O buffer se adapta entre 100 ms e 500 ms para absorver oscilações de quadros e manter a taxa contínua de 60 FPS sem congelamentos visíveis.



### 5. Eleição de Host e Recuperação de Falhas (Failover)



- **Detecção de Queda de Conexão**: O sistema executa um ciclo de heartbeat a cada 2 segundos. Se um peer não responder por mais de 10 segundos (`peerLastSeen`), sua conexão é encerrada e seus recursos são liberados.

- **Autohospedagem e Superpeer**: Caso o Host original sofra desconexão inesperada, os clientes restantes detectam a ausência de sinalização e podem assumir automaticamente o papel de coordenação da sala ou transferir a liderança para o participante de melhor rota e menor ping, preservando a continuidade da sessão para os demais membros.



---



## Arquitetura do Sistema



O projeto é estruturado segundo princípios de modularidade e separação de responsabilidades:



- **Motor de Renderização (`src/engine/rendering/`)**:

  - `floorRenderer.ts`: Renderização de pisos nativos e texturas personalizadas.

  - `wallRenderer.ts`: Paredes estruturais e direcionais com iluminação temática.

  - `zoneRenderer.ts`: Delimitação de zonas acústicas privadas.

  - `furnitureRenderer.ts`: Renderização e profundidade de mobílias e sprites compostos.

  - `worldRenderer.ts`: Coordenação de viewport, culling de tiles, destaque de seleção e ordenação por profundidade Y.

  - `staticLayerCache.ts`: Cache de camadas estáticas para renderização de alta performance a 60 FPS.

- **Áudio e Processamento de Sinais (`src/media/`)**:

  - `NoiseSuppressor.ts`: Implementação do motor DSP Clássico e cadeia de filtros Web Audio.

  - `DeepFilterProcessor.ts`, `deepFilterAssets.ts` e `deepFilterWorkletSrc.js`: DeepFilterNet3 com carregamento local do WASM e proteção contra falhas/sobrecarga.

  - `RnnoiseProcessor.ts`: Gerenciamento do ciclo de vida do worklet neural em WebAssembly.

  - `MicCalibrator.ts`: Medição acústica, cálculo de mediana de ruído e geração de amostras offline.

  - `audioBufferUtils.ts`: Codificação WAV PCM 16-bit, renderização offline e extração de waveforms.

  - `CallAudioIsolator.ts`: Isolamento de áudio de processos e prevenção de realimentação em chamadas.

  - `hardwareCodec.ts`: Suporte e negociação de aceleração por hardware (H.264/VP9/AV1).

- **Rede e Conectividade P2P (`src/p2p/`)**:

  - `PeerManager.ts`: Inicialização, heartbeat e coordenação de nós PeerJS.

  - `mediaCalls.ts`: Sinalização e negociação de canais WebRTC de áudio, vídeo e tela.

  - `messageHandlers.ts`: Protocolo binário/JSON de sincronização de estado, posições e eventos.

- **Serviços e Estado (`src/services/` e `src/store/`)**:

  - `idleManager.ts`: Rastreamento de inatividade e controle de ausência (AFK).

  - `trayManager.ts`: Integração com a bandeja do sistema no Electron.

  - `notificationService.ts`: Notificações nativas do Windows e síntese de áudio.

  - `useMapStore.ts`, `useChatStore.ts`, `useGameStore.ts`, `useCustomAssetsStore.ts`: Estado reativo centralizado via Zustand.

- **Interface e Primitivos de UI (`src/components/ui/` e `src/components/common/`)**:

  - Primitivos acessíveis sobre `@radix-ui/*` (`Dialog`, `Popover`, `PointMenu`, `DropdownMenu`, `CustomDropdown` via `@radix-ui/react-select`, `Tabs`, `Switch`, `Slider`/`ScalarSlider` e `Tooltip`) com portais seguros para SSR e tokens `lira-*`. Consulte [padrões e contratos de UI](docs/ui-primitives.md), [roteiro Onda 1](docs/refatoracao-bibliotecas.md) e [roteiro Onda 2](docs/refatoracao-bibliotecas-onda2.md).

- **Camada Nativa Desktop (`native/` e `electron/`)**:

  - `native/process-audio-capture/`: Módulo em C++ para captura WASAPI Loopback em nível de processo no Windows.

  - `electron/main.ts`: Janela principal, inicialização de binários nativos e manipulação de fontes de captura de tela.



---



## Tecnologias Utilizadas



| Camada / Domínio | Tecnologias Principais | Descrição e Finalidade |

| :--- | :--- | :--- |

| **Interface do Usuário (UI/UX)** | React 18.3, TypeScript 5.7, TailwindCSS 3.4, Radix UI (`@radix-ui/*`), Lucide Icons | Componentes declarativos e primitivos acessíveis (`Dialog`, `Popover`, `PointMenu`, `Select`, `Tabs`, `Switch`, `Slider`, `Tooltip`), gavetas redimensionáveis e temas responsivos |

| **Motor de Renderização 2D** | HTML5 Canvas 2D Engine | Pixel art fluido a 60 FPS com dynamic viewport culling, ordenação por profundidade Y, paredes direcionais e static layer cache |

| **Plataformas Desktop & Mobile** | Electron 42, Capacitor 7 (Android), Web | Suporte multiplataforma (Windows Desktop com tray/notificações, Android nativo e Web) |

| **Build, Bundler & Ferramentas** | Vite 6.4, `vite-plugin-electron`, Node.js 26, Python 3 | Empacotamento de alta performance, Hot Module Replacement (HMR) e automação de compilação |

| **Comunicação em Tempo Real** | WebRTC, PeerJS 1.5, WebSockets (`ws`) | Topologia híbrida descentralizada (estrela para estado/chat e malha direta P2P para mídia por zonas acústicas) |

| **Servidores & Relays de Rede** | Cloudflare TURN, Metered TURN, Servidor Render (`lira-signaling`) | Descoberta pública de salas, sinalização distribuída, emissão dinâmica de credenciais TURN e rota de reporte anônimo |

| **Processamento de Áudio & DSP** | Web Audio API (AudioWorklet), WebAssembly SIMD, C++ WASAPI | DeepFilterNet3 neural offline, RNNoise neural, DSP clássico adaptativo, auto noise gate e captura de processos sem eco |

| **IA Local & Transcrição** | Whisper local (`@huggingface/transformers 3.8.1`) | Transcrição e reconhecimento de voz executado localmente via pipeline offline |

| **Triagem & Resolução por IA** | Google Gemini (`gemini-3.8-flash`), DeepSeek V4.1 Flash, NVIDIA Nemotron 3 Ultra | Cascata inteligente em 3 camadas no GitHub Actions para diagnóstico, planejamento de arquitetura e triagem de issues |

| **Gerenciamento de Estado e Dados** | Zustand 5.0 (`persist`), Zod 4.6, `idb` | Stores atômicos com persistência compatível, validação estrutural de contratos/mensagens e acesso transacional ao IndexedDB |

| **Colaboração, Rede e Diagnóstico** | `@excalidraw/excalidraw`, `mqtt`, `fflate`, `semver`, `electron-log`, `@jridgewell/trace-mapping` | [Quadro colaborativo v2](docs/collaboration.md), descoberta MQTT, [armazenamento e recuperação](docs/armazenamento.md), [logs rotacionados, ZIP e source maps](docs/logs.md) |

| **Testes Automatizados & Qualidade** | Vitest 4.1, Playwright 1.64, Node Test Runner, Python unittest | **387 arquivos de teste**, mais de **3.550 testes automatizados**, testes E2E em Chromium, testes Electron e benchmarks acústicos (MS-SNSD) |



---



## Execução e Desenvolvimento



### Pré-requisitos

- Node.js 26, na versão registrada em `.node-version` (26.13.1). Atualize o Node antes de instalar as dependências; o jsdom 31 exige no mínimo 22.22.2, 24.15.0 ou 26.0.0 nas respectivas séries.

- Git instalado.

- Visual Studio C++ Build Tools (necessário apenas para compilar o módulo nativo de captura de áudio em ambiente Windows).



### 1. Obtenção do Código

```bash

git clone https://github.com/C1ean-dev/Lira.git

cd Lira

```



### 2. Instalação das Dependências

```bash

npm install

```



### 3. Modo Desenvolvimento



- **Interface Web (Navegador)**:

```bash

npm run dev

```



- **Aplicação Desktop (Electron)**:

```bash

npm run electron:dev

```



- **Sessão Dupla para Testes P2P (Dois clientes simultâneos)**:

```bash

npm run electron:dual

```



Abre duas janelas do Electron, com perfis separados. Os três modos de desenvolvimento usam a porta 5173; encerre o modo atual antes de iniciar outro.



### 4. Testes Automatizados

```bash

npx vitest run

```



Para executar em modo interativo contínuo:

```bash

npx vitest

```



### 5. Verificação de Tipos TypeScript

```bash

npx tsc --noEmit

```



### 6. Compilação de Produção



- **Instalador Windows para o GitHub Releases**:

```bash

npm run build

```



O comando compila o capturador nativo, verifica os tipos, gera os processos do Electron em `out/` e o instalador em `release/`. O fluxo de GitHub Actions executa esse mesmo comando e publica o instalador no GitHub Releases a cada envio para `main`, ou quando acionado manualmente. Executar o comando localmente gera os arquivos em `release/`.



### 7. Logs e Relatórios de Erro



O app grava em `logs/` (desenvolvimento) ou em `%APPDATA%\lira\logs` (instalado) a linha do tempo de cada execução e um relatório estruturado por erro, com a pilha, o estado do app e o que aconteceu antes. Para ver os erros do dia agrupados:

```bash

node scripts/error-reports.js

```



Quem usa o app envia os logs pelo botão **Gerar arquivo de logs** (configurações de áudio e tela de erro), que cria um `.zip` na pasta Downloads. Para ler o zip recebido:

```bash

node scripts/error-reports.js --dir caminho/do/Lira-logs.zip

```



Os arquivos, os campos de um relatório e como registrar a partir do código estão em [docs/logs.md](docs/logs.md).



---



## Créditos dos dados de áudio



O Lira utiliza o [Microsoft Scalable Noisy Speech Dataset (MS-SNSD)](https://github.com/microsoft/MS-SNSD) nos testes e avaliações dos supressores de ruído, comparando a redução do ruído de fundo com a preservação da voz. A metodologia, os resultados e as instruções de reprodução estão em [docs/noise-suppression.md](docs/noise-suppression.md).



Crédito ao trabalho de Chandan K. A. Reddy e colaboradores:



```bibtex

@article{reddy2019scalable,

  title={A Scalable Noisy Speech Dataset and Online Subjective Test Framework},

  author={Reddy, Chandan KA and Beyrami, Ebrahim and Pool, Jamie and Cutler, Ross and Srinivasan, Sriram and Gehrke, Johannes},

  journal={Proc. Interspeech 2019},

  pages={1816--1820},

  year={2019}

}

```



As amostras seguem as [licenças dos datasets de origem descritas pelo MS-SNSD](https://github.com/microsoft/MS-SNSD#dataset-licenses).



---



## Licença



Este projeto é distribuído sob os termos da licença **MIT**. Consulte o arquivo [LICENSE](LICENSE) para mais informações.



