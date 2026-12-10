# Mapa das funcionalidades do Lira

**Lira 1.1.218 (versão do `package.json` nesta revisão; releases publicadas podem estar à frente) · atualizado em 10 de dezembro de 2026**

O mapa acompanha as mudanças publicadas na [`main` em `4995744`](https://github.com/C1ean-dev/Lira/commit/499574477c2e9d8240e75898e732924fda50a30c) e foi conferido afirmação por afirmação contra o código dessa revisão. Os fluxogramas foram desenhados no **quadro branco colaborativo do próprio Lira**; ao lado de cada imagem fica o arquivo `.excalidraw` editável, que pode ser aberto no quadro pela opção **Abrir quadro**.

O Lira é um espaço virtual de colaboração. Os jogadores entram em um mapa compartilhado, conversam por texto, voz ou vídeo e podem transmitir a tela, tocar música e editar um quadro branco. Este mapa mostra o que acontece desde a ação do usuário até o resultado na tela de quem recebe.

## Visão geral

| O que circula | Tecnologia e caminho |
| --- | --- |
| Descoberta de salas públicas | O Hub publica anúncios assinados em dois brokers **MQTT** (EMQX e HiveMQ) e num relay **JSON/WebSocket** do próprio serviço do Lira; o lobby assina os três e lista as salas vivas. |
| Entrada de um jogador | A **sinalização** troca oferta, resposta e candidatos. O **ICE** testa rotas, e o **WebRTC** abre o canal de dados com o anfitrião. |
| Posição, mapa, chat de sala e quadro | **Topologia em estrela** com **WebRTC DataChannel**. O anfitrião coordena e encaminha o estado e os eventos. |
| Voz e câmera | **Malha WebRTC** entre jogadores elegíveis, com uma conexão de mídia por dupla (a live direta reaproveita essa conexão; ver seção 4). O microfone é processado localmente e a voz usa **Opus**. **TURN** pode retransmitir a mídia quando necessário. |
| Compartilhamento de tela | **Chromium** ou **GStreamer** captura o vídeo. **WebRTC** entrega a live por trilhas RTP ou, na rota ALM, por uma árvore de DataChannels. No Windows, **WASAPI** captura separadamente o áudio da fonte. |
| Conta e dados sincronizados | **Supabase Auth** identifica a conta. A sincronização envia e recupera itens selecionados no **Supabase**. |
| Transcrição e resumo | **Whisper** transcreve o áudio localmente. **OpenRouter** recebe o texto quando o usuário solicita o resumo. |

## 1. Entrar no espaço e conectar os jogadores

No lobby, o anfitrião cria ou abre um espaço salvo. Um convidado entra pelo código, por link ou pelo convite recebido de um amigo. O lobby também mostra salas publicadas no Hub (MQTT e relay do serviço).

A sinalização pode usar o serviço principal do Lira, o PeerJS público, o servidor embutido do anfitrião — alcançável pela rede local ou, com IPv6 global, pela internet, sem troca de resposta — ou uma oferta e resposta trocadas manualmente. O convite completo tenta, nesta ordem: a rota de sinalização do espaço, os endereços IPv6 do anfitrião e, por último, a oferta direta manual. A rota depende do convite, do modo escolhido e do que estiver alcançável. O **ICE** é o padrão usado pelo WebRTC para testar as rotas disponíveis. O Lira configura os servidores e a ordem das tentativas. STUN ajuda a descobrir endereços para a rota direta e TURN retransmite pacotes quando escolhido pelo ICE. Na política automática **do Lira** (não do PeerJS), uma conexão entre clientes compatíveis começa só com candidatos diretos/STUN por até **1,5 s**; sem conectar, o Lira reinicia o ICE na mesma conexão adicionando os servidores **TURN da Cloudflare** e, após mais **3,5 s** sem conectar, os do **Metered** — nos dois reinícios os caminhos diretos continuam permitidos (`iceTransportPolicy: 'all'`), ou seja, o TURN entra como alternativa, não como rota forçada. As credenciais TURN são temporárias e buscadas no serviço de sinalização. Clientes antigos, sem suporte a esse reinício, recebem direto os servidores Metered.

<p align="center">
  <img src="assets/mapa-do-sistema/01-entrada-conexao.svg" alt="Fluxograma desenhado no quadro branco do Lira: convidado abre código ou convite, a rota online/LAN passa pela sinalização e a manual troca oferta e resposta; o ICE escolhe rota direta ou relay TURN, ou informa falha; o anfitrião valida a entrada e sincroniza mapa, jogadores, canais e estado inicial." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/01-entrada-conexao.excalidraw">arquivo editável (.excalidraw)</a></em></p>

O **anfitrião é uma instância do Lira que coordena a sala** (o README o chama de Superpeer; não confundir com o módulo SuperPeer Voice Relay da seção 3, cujo transporte está desativado). Depois da entrada, ele distribui os dados iniciais e encaminha eventos como a posição dos jogadores. A continuidade da sala cobre a [queda do anfitrião](#quando-a-conexão-com-o-anfitrião-cai) e a [transferência a um sucessor escolhido](#quando-o-anfitrião-escolhe-um-sucessor).

Fontes · [PeerManager.ts](../src/p2p/PeerManager.ts) · [Serviço de salas públicas](../src/services/publicRoomsService.ts) · [Conexões autônomas](autonomous-connections.md) · [TURN](call-relays.md)

### Como os pares se conectam

Neste exemplo, A e B podem conversar porque estão na mesma zona. C e o anfitrião estão em outras zonas. Todos continuam recebendo o mapa e o estado da sala.

<p align="center">
  <img src="assets/mapa-do-sistema/02-pares-conectados.svg" alt="Diagrama desenhado no quadro branco do Lira: anfitrião Superpeer no centro ligado por dados da sala e sinalização aos jogadores A e B na Zona 1 e C na Zona 2; A e B também têm ligação direta de voz e vídeo WebRTC." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/02-pares-conectados.excalidraw">arquivo editável (.excalidraw)</a></em></p>

1. **Entrada na sala.** Cada convidado abre um canal de dados com o anfitrião. Uma atualização de posição de A percorre A → anfitrião → demais jogadores.
2. **Negociação da chamada.** A e B trocam oferta, resposta e candidatos ICE. Essas mensagens passam preferencialmente pelo anfitrião no canal de dados; o serviço de sinalização é o caminho alternativo quando esse roteamento não está disponível.
3. **Transmissão.** O WebRTC envia a mídia entre A e B pela rota selecionada, direta ou via TURN. Cada dupla elegível abre a própria conexão. Quatro jogadores elegíveis entre si podem ter seis conexões de mídia. Na [live ALM](#4-compartilhar-tela-ou-janela), a mídia se distribui por uma árvore de espectadores.

Fontes · [Sinalização entre pares](../src/p2p/directSignaling.ts) · [Conexões de mídia](../src/p2p/mediaCalls.ts) · [Árvore ALM](../src/p2p/almLive.ts)

### Quando a conexão com o anfitrião cai

O Lira detecta a perda pelo fechamento do canal de dados ou pela ausência de sinais periódicos de atividade (*heartbeat*). Durante a eleição, os convidados veem o estado **Reconectando**. O candidato de maior prioridade já pode tentar assumir enquanto os demais tentam se conectar ao identificador da sala.

<p align="center">
  <img src="assets/mapa-do-sistema/03-queda-anfitriao.svg" alt="Fluxograma desenhado no quadro branco do Lira: ao perder o canal do anfitrião, convite LAN tenta voltar ao endereço; nas outras rotas, sem candidatos verificados tenta reconectar ao anfitrião esperado, senão ordena candidatos, o prioritário tenta registrar o ID da sala, os demais tentam conectar, e rodadas expiradas repetem a tentativa em ordem escalonada até validar a identidade e retomar a sala." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/03-queda-anfitriao.excalidraw">arquivo editável (.excalidraw)</a></em></p>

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

Fontes · [Detecção e eleição](https://github.com/C1ean-dev/Lira/blob/499574477c2e9d8240e75898e732924fda50a30c/src/p2p/PeerManager.ts#L2887) · [Encerramento da sessão antiga](https://github.com/C1ean-dev/Lira/blob/499574477c2e9d8240e75898e732924fda50a30c/src/p2p/PeerManager.ts#L3062) · [Reconexão e novas rodadas](https://github.com/C1ean-dev/Lira/blob/499574477c2e9d8240e75898e732924fda50a30c/src/p2p/PeerManager.ts#L3204) · [Testes de recuperação](../src/__tests__/p2p/hostFailoverHeartbeat.test.ts)

### Quando o anfitrião escolhe um sucessor

No menu de um jogador conectado, o anfitrião atual usa **Tornar Host**. A opção não existe na sinalização da rede local/IPv6 — nesse modo, para trocar de anfitrião, gera-se um convite no computador que vai hospedar. A opção exige que os participantes conectados tenham uma sessão segura pronta. O aplicativo envia um plano assinado com a identidade do escolhido e os dados da sala. Os clientes validam o plano e informam que estão prontos. Essa confirmação é automática no cliente.

<p align="center">
  <img src="assets/mapa-do-sistema/04-transferir-anfitriao.svg" alt="Fluxograma desenhado no quadro branco do Lira: anfitrião escolhe Tornar Host, envia plano assinado, clientes confirmam prontidão ou a troca é cancelada no prazo; o anfitrião libera o ID e volta como membro, o escolhido assume com prioridade e a transferência é confirmada, ou a falha é informada e a recuperação continua." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/04-transferir-anfitriao.excalidraw">arquivo editável (.excalidraw)</a></em></p>

O código usa **5 segundos** para a etapa de preparação e **45 segundos** para confirmar a troca após o anfitrião liberar o identificador da sala. O plano assinado vale por **15 s**. Se a pessoa escolhida cair depois da liberação, os demais aguardam a janela de preferência de 45 s tentando conectar ao identificador da sala; só depois dela a eleição comum pode promover outro participante, e nesse caso a transferência solicitada não é confirmada. A interface só confirma a transferência solicitada quando o sucessor escolhido assume.

Fontes · [Opção Tornar Host](../src/components/OnlineUsersMenu.tsx#L626) · [Preparação, validação e confirmação da transferência](../src/p2p/PeerManager.ts) · [Testes de transferência e sucessão](../src/__tests__/p2p/hostTransferRoundTrip.test.ts)

## 2. Andar pelo mapa, entrar em zonas e usar portas

O usuário se move pelo teclado ou clica em um destino. O motor resolve o caminho, as colisões e o estado do jogador. No modo imersivo, o **PixiJS** desenha pisos, paredes, mobília, iluminação e avatares a partir desse estado; no modo simplificado, uma vista resumida substitui o mapa e o motor de movimento fica suspenso. A posição também segue pela conexão de dados para que os demais clientes atualizem o avatar remoto.

O motor identifica a zona ou o interior do jogador. A zona passa a ser usada na elegibilidade de chamadas, no chat da região e nos controles da porta. Numa zona trancada que aceita batidas, quem está fora pode bater à porta; só quem está dentro da zona vê o pedido, e a resposta só vale se vier de quem tem autoridade de moderação da zona (validada pelo anfitrião); aprovada, a entrada fica registrada para aquela identidade. O pedido expira em **2 minutos**.

<p align="center">
  <img src="assets/mapa-do-sistema/05-mapa-zonas.svg" alt="Fluxograma desenhado no quadro branco do Lira: teclado ou clique, motor calcula caminho e colisão, atualiza a posição local, o PixiJS redesenha, a posição é enviada aos participantes e, se mudou de zona, acesso, chat e chamadas são reavaliados." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/05-mapa-zonas.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [CanvasEngine.ts](../src/engine/CanvasEngine.ts) · [PixiWorldRenderer.ts](../src/engine/pixi/PixiWorldRenderer.ts) · [Controles da sala](../src/p2p/roomControl.ts)

## 3. Voz, microfone e câmera

O Lira abre chamadas automaticamente entre jogadores elegíveis. Estar na **mesma zona** é um dos critérios. No **corredor**, a chamada pode abrir a até **10 tiles** de distância e permanece elegível até **11 tiles**. Essa margem reduz aberturas e encerramentos repetidos quando alguém se move perto do limite.

O navegador ou o Electron fornece a trilha do microfone a partir de `getUserMedia`. A redução de ruído é local e usa **RNNoise Rust** (padrão) ou **RNNoise C**, conforme a preferência do usuário. O gate abre e fecha a passagem da voz combinando nível do microfone e probabilidade de fala do RNNoise (ou um limiar manual), com uma margem de permanência após a fala. Quando o Opus é negociado, o Lira ajusta seus parâmetros (FEC, DTX e pacotes de 20 ms). Se o processador escolhido falhar, o Lira pode tentar o outro ou usar a entrada original. A câmera fornece outra trilha à chamada.

<p align="center">
  <img src="assets/mapa-do-sistema/06-voz-camera.svg" alt="Fluxograma desenhado no quadro branco do Lira: mudança de zona ou aproximação avalia elegibilidade; se elegível, o PeerJS negocia mídia WebRTC com microfone processado por RNNoise, gate e volume em Opus e trilha de câmera; o receptor reproduz áudio e vídeo, e perder elegibilidade encerra a chamada." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/06-voz-camera.excalidraw">arquivo editável (.excalidraw)</a></em></p>

O receptor aplica o volume do participante e acompanha perda, atraso e jitter. O monitor de qualidade pode ajustar o buffer de reprodução e, após degradação sustentada da rota direta (perda acima de 6%, ou acima de 3% com jitter acima de 80 ms, em três amostras seguidas), tentar migrar a chamada para TURN, respeitando a preferência manual por rota direta. O transporte de mídia do **SuperPeer Voice Relay**, que retransmitiria voz pelo anfitrião, está desativado nesta revisão: nenhum cliente pede o relay e nenhum áudio real atravessa o anfitrião, embora o canal e as mensagens de controle do módulo continuem presentes nas conexões. A mídia usa a proteção do WebRTC e pode receber proteção adicional em SFrame entre pares compatíveis.

Fontes · [Regras de proximidade](../src/engine/proximityCall.ts) · [MediaManager.ts](../src/media/MediaManager.ts) · [Chamadas WebRTC](../src/p2p/mediaCalls.ts) · [Opus para voz](../src/p2p/opusVoiceSdp.ts) · [Monitor de qualidade](../src/services/DynamicBufferManager.ts) · [SuperPeer Voice Relay](../src/p2p/SuperPeerVoiceRelay.ts)

## 4. Compartilhar tela ou janela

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
  <img src="assets/mapa-do-sistema/07-live-video.svg" alt="Fluxograma desenhado no quadro branco do Lira: apresentador escolhe fonte e qualidade; captura nativa GStreamer codifica H.264 ou Chromium captura e o WebCodecs alimenta a árvore; espectador elegível solicita a live e, ao confirmar reprodução pelo ALM, o envio direto é suspenso e nós retransmitem quadros aos filhos, com volta ao direto se a árvore falhar." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/07-live-video.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Com dez espectadores na árvore, vídeo a 10 Mbps e três filhos diretos, o apresentador envia cerca de 30 Mbps de vídeo. Cada cópia direta simultânea acrescenta cerca de 10 Mbps nesse exemplo. Os valores excluem áudio e overhead de rede.

**Por onde vai o som da live**

- **Windows:** o Electron inicia o auxiliar `process-audio-capture.exe`, em **C++**, com o identificador da fonte. O auxiliar usa **WASAPI Loopback por processo**: para janela, captura a árvore do processo dono dela; para monitor, mistura os processos elegíveis com janela naquele monitor, acompanhando janelas que entram e saem. Nos dois casos exclui a árvore de processos do próprio Lira — se a janela escolhida for do Lira, a captura de áudio é recusada e a live segue só com vídeo. Ele envia PCM de 16 bits, estéreo e 48 kHz pela saída padrão. O Electron encaminha as amostras por IPC para criar a trilha da live. Se a fonte estiver sem áudio capturável, a live pode seguir só com vídeo.
- **Navegador:** quando o seletor entrega áudio da fonte, o Lira usa essa trilha. Se a tentativa com áudio falhar por motivo que não seja negação de permissão ou cancelamento, a captura é reaberta só com vídeo.
- **Envio:** o microfone do apresentador segue por uma chamada auxiliar separada, enquanto a chamada principal carrega o áudio da fonte (ou silêncio). O áudio da fonte segue como mídia da live, via Opus na árvore ALM quando aplicável ou pelas trilhas RTP. A escolha de fonte, a disponibilidade de áudio e a preferência do espectador determinam o que será reproduzido. Se a trilha capturada terminar no desktop Electron, o gerenciador tenta recapturar a mesma fonte algumas vezes e encerra a live se ela tiver fechado ou a recuperação falhar; no navegador, o fim da trilha encerra a live.

<p align="center">
  <img src="assets/mapa-do-sistema/08-live-audio.svg" alt="Fluxograma desenhado no quadro branco do Lira: áudio da fonte vem do WASAPI no desktop Windows ou do seletor no navegador, tem volume ajustado e segue por ALM ou RTP, enquanto o microfone processado segue em trilha separada; o receptor reproduz os dois fluxos." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/08-live-audio.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Na rota ALM, o apresentador codifica o áudio da fonte em blocos Opus de **20 ms**. Se um pacote se perder, o receptor espera até o prazo de reprodução daquele bloco e então usa a redundância do pacote seguinte (**FEC**), quando ela existe, ou preenche a lacuna com uma estimativa do codec (**PLC**), por no máximo três blocos seguidos. O agendamento mantém os blocos contíguos em condições normais e usa um relógio comum para sincronizar som e imagem. Perdas prolongadas podem acionar a volta à rota direta.

**Possível migração do auxiliar (proposta, sem protótipo nesta revisão).** Rust é uma opção para um futuro protótipo do executável WASAPI. A comparação com o C++ deve manter o mesmo contrato com o Electron e medir latência, estabilidade, CPU, memória e paridade na seleção de fontes. O build desta revisão empacota o auxiliar em C++.

Fontes · [Tela de compartilhamento](../src/components/ScreenShareModal.tsx) · [Captura e recuperação](../src/media/MediaManager.ts#L1031) · [GStreamer](../electron/gstreamerLive.ts) · [Captura WASAPI](../native/process-audio-capture/main.cpp) · [Build do auxiliar](../scripts/build-process-audio.ps1) · [Distribuição ALM na revisão de referência](https://github.com/C1ean-dev/Lira/blob/499574477c2e9d8240e75898e732924fda50a30c/docs/live-alm.md) · [Correção do playout Opus](https://github.com/C1ean-dev/Lira/pull/339)

## 5. Chat da sala, de zona e mensagens privadas

O chat registra a mensagem localmente e seleciona o transporte pelo tipo de conversa. Mensagens da sala podem chegar a todos os destinatários elegíveis; mensagens de zona são limitadas às pessoas autorizadas naquela região (bots de DJ ficam fora de qualquer escopo). Na rota segura, cada remetente distribui sua *sender key* do escopo (sala ou zona), cifrada pela sessão par-a-par, aos destinatários com sessão preparada, e envia o conteúdo cifrado com ela. O anfitrião encaminha pelo canal de dados da sala.

As mensagens privadas usam **cifragem entre os dois participantes** quando a sessão segura está pronta. Entre amigos sem sessão segura nem vínculo autenticado, a mensagem pode seguir sem E2EE pela rede de amizades; com vínculo autenticado ou fixado, o envio sem sessão é bloqueado. Para usuários da sala, o aplicativo pode usar uma conexão direta de dados ou encaminhar pelo anfitrião. Entre amigos, pode usar a rede P2P de amizades, inclusive enquanto estão em espaços diferentes.

<p align="center">
  <img src="assets/mapa-do-sistema/09-chat.svg" alt="Fluxograma desenhado no quadro branco do Lira: mensagem de sala ou zona seleciona destinatários e sender key do escopo e vai pelo canal de dados com encaminhamento do anfitrião; mensagem privada seleciona destinatário e sessão do par e vai pela rota da sala ou conexão P2P de amizade; o receptor valida, registra, exibe e pode notificar." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/09-chat.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Nas mensagens privadas, o status pode avançar de enviada para entregue e lida; no chat seguro de sala e zona não há recibos de entrega/leitura. O cliente sinaliza quando a sessão segura ainda está sendo estabelecida ou quando parte dos destinatários ficou sem entrega. Existe modo de compatibilidade sem E2EE, identificado na interface, apenas para mensagem privada a cliente antigo e para sala em que todos os destinatários são antigos; o chat de zona nunca usa esse modo. O histórico de mensagens privadas (últimas 300) é protegido no armazenamento local.

Fontes · [ChatDrawer.tsx](../src/components/ChatDrawer.tsx) · [Envio no PeerManager](../src/p2p/PeerManager.ts) · [Rede de amigos](../src/p2p/FriendsNetwork.ts) · [Estado do chat](../src/store/useChatStore.ts)

## 6. Presença, amizades, perfil e notificações

- **Presença e amizades.** Uma rede própria mantém a comunicação entre amigos, anuncia o estado do usuário e envia pedidos e convites. Quando um amigo pede para entrar no espaço atual, o pedido vai pelo vínculo autenticado; o outro lado confirma que continua na mesma sala e devolve um convite online, ou o erro correspondente.
- **Perfil e avatar.** A pessoa personaliza o perfil e o avatar com partes, efeitos, animações e companheiros. O motor usa essa configuração ao desenhar os jogadores no mapa. Os estados de presença (disponível, ocupado, focando, ausente, invisível), a inatividade e o estado de chamada alimentam os indicadores da interface.
- **Notificações.** O Lira decide quando avisar uma nova mensagem ou uma alteração de chamada. No desktop as notificações de mensagem passam pelo Electron (com fallback para a API de notificações do navegador); no Android, um plugin nativo cuida da notificação de chamada.

<p align="center">
  <img src="assets/mapa-do-sistema/10-presenca-amigos.svg" alt="Fluxograma desenhado no quadro branco do Lira: jogador publica estado na rede de amigos, amigos recebem presença e espaço atual; pedido de entrada solicita convite pelo vínculo seguro e, se o espaço continua disponível, recebe o convite e segue o fluxo da sala, senão vê o erro." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/10-presenca-amigos.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [Presença e convites entre amigos](../src/services/friendsPresenceService.ts) · [Personalização do avatar](../src/components/AvatarCustomizerModal.tsx) · [Notificações de chamada](../src/services/callNotificationService.ts)

## 7. Editar mapas e criar elementos visuais

No editor, é possível posicionar pisos, paredes, mobília, zonas e casas. As alterações atualizam o documento do mapa, entram no histórico de desfazer/refazer e são salvas com o espaço. Em um espaço conectado, o Lira distribui as atualizações permitidas pela sala.

O **Estúdio de Elementos** cria e edita imagens de mobília e outros elementos. Ele aceita desenho pixel a pixel, importação, recortes, composição por camadas, direções, animação, colisões e assentos. O catálogo guarda os metadados e referencia imagens identificadas pelo conteúdo. Durante a sincronização da biblioteca P2P, os clientes pedem os arquivos ausentes e conferem o SHA-256.

<p align="center">
  <img src="assets/mapa-do-sistema/11-editor-elementos.svg" alt="Fluxograma desenhado no quadro branco do Lira: no editor, alterar mapa atualiza histórico e documento do espaço e compartilha em espaço conectado; desenhar elemento visual atualiza catálogo e imagens individuais e envia metadados e imagens ausentes na biblioteca compartilhada." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/11-editor-elementos.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [Editor do espaço](../src/editor/AssetPalette.tsx) · [Estúdio de Elementos](asset-studio.md) · [Biblioteca de imagens individuais](individual-asset-library.md)

## 8. Spotify, DJ, texto falado e sons da interface

| Tipo de som | Origem e caminho |
| --- | --- |
| **Spotify e DJ** | No Windows, o Lira abre o Spotify oficial em um perfil dedicado do Chrome ou Edge. Após o login, o usuário seleciona a aba do Spotify no seletor de compartilhamento. O Lira valida a aba e captura seu áudio estéreo. A ponte de captura fornece PCM ao aplicativo, que publica uma trilha separada em Opus estéreo para os ouvintes da zona. |
| **Texto falado em chamada** | O Lira envia o texto à sala identificando a zona; só quem está nela sintetiza a voz no próprio dispositivo, respeitando volume e surdez locais. |
| **Sons e alertas da interface** | Entradas, notificações e outros efeitos são reproduzidos no próprio cliente. O tema e o volume dos efeitos vêm das preferências. |

<p align="center">
  <img src="assets/mapa-do-sistema/12-spotify-dj.svg" alt="Fluxograma desenhado no quadro branco do Lira: DJ abre o Spotify no navegador dedicado, entra e seleciona a aba; se a aba entrega áudio válido, captura estéreo e publica trilha Opus para a zona com painel de busca, pedidos e fila; se recusada, mostra o motivo e aguarda nova seleção." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/12-spotify-dj.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [Fluxo Spotify e DJ](spotify-dj.md) · [Controle da captura](../electron/spotifyTabAudio.ts) · [Texto falado](../src/services/callTts.ts) · [Efeitos sonoros](../src/utils/soundEffects.ts)

## 9. Quadro branco colaborativo

O painel carrega o **Excalidraw** para desenhar e importar materiais incorporados. Uma edição é convertida em operação e aplicada por revisão de objeto. O Lira envia pela sala as operações aceitas e grava o documento no IndexedDB por código de sala. A colaboração é no espaço todo, independentemente da zona.

<p align="center">
  <img src="assets/mapa-do-sistema/13-quadro-branco.svg" alt="Fluxograma desenhado no quadro branco do Lira: ao abrir o quadro, convidado sincronizando solicita ao anfitrião e recebe objetos e imagens ausentes em lotes; desenhar, editar ou importar aplica a revisão da operação, grava o documento local e envia operações aos participantes." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/13-quadro-branco.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [Colaboração](collaboration.md) · [Editor Excalidraw](../src/components/collaboration/ExcalidrawBoard.tsx) · [Rede do quadro](../src/services/whiteboardNetwork.ts)

## 10. Transcrição, histórico e resumo com IA

Quando alguém inicia a transcrição, o Lira prepara o runtime e o modelo **Whisper**. O primeiro uso pode baixar os arquivos. O processamento acompanha as trilhas de áudio e gera falas com identificação de quem falou. As reuniões recentes podem ser consultadas e exportadas em Markdown.

Após finalizar a transcrição, o usuário pode solicitar um resumo com sua chave **OpenRouter**. A ação envia o texto para o modelo `openrouter/free`, agrupando transcrições longas em blocos de 24 mil caracteres, resumidos e depois consolidados. Em caso de falha da IA, a transcrição segue disponível.

<p align="center">
  <img src="assets/mapa-do-sistema/14-transcricao-resumo.svg" alt="Fluxograma desenhado no quadro branco do Lira: iniciar transcrição usa runtime e modelo Whisper em cache ou baixa no primeiro uso, processa trilhas localmente, grava falas no histórico e, se solicitado, envia o texto à OpenRouter e salva o resumo, ou usa o histórico local para consulta e exportação." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/14-transcricao-resumo.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [Transcrição e colaboração](collaboration.md) · [Captura de falas](../src/media/callTranscription.ts) · [Serviço de resumo](../src/services/meetingSummary.ts)

## 11. Conta, sincronização e uso offline

A conta usa **Supabase Auth** para cadastro, login e recuperação. O cliente mantém os dados locais e, ao entrar na conta, compara os itens com suas versões remotas. Sincroniza perfil, amizades, mapas salvos, notas, progresso do Digibot e algumas preferências (por padrão, pelo proxy de conta do serviço de sinalização). Conversas, chaves privadas e biblioteca de sprites importados permanecem nos respectivos armazenamentos locais. Se o mesmo mapa mudou nos dois lados desde a última sincronização, o Lira preserva uma cópia local e restaura o mapa remoto no original (aguardando o espaço fechar, se estiver aberto; na primeira sincronização, o remoto é adotado sem cópia); nos demais itens, em conflito a versão local prevalece.

<p align="center">
  <img src="assets/mapa-do-sistema/15-conta-sincronizacao.svg" alt="Fluxograma desenhado no quadro branco do Lira: edição salva no dispositivo; com conta ativa e rede, compara item local e revisão da conta, mantendo pendências até rede e sessão voltarem; conflito no mesmo mapa preserva cópia local e restaura o remoto, senão envia ou recupera a versão adequada." width="760">
</p>

<p align="center"><em>Fluxograma desenhado no quadro branco do Lira · <a href="assets/mapa-do-sistema/15-conta-sincronizacao.excalidraw">arquivo editável (.excalidraw)</a></em></p>

Fontes · [Conta e sincronização](conta-e-sincronizacao.md) · [Reconciliação de itens](../src/services/accountSync/reconcile.ts) · [Migração SQL](../supabase/migrations/20261207120932_account_sync.sql)

## 12. Digibot, interações e manutenção do aplicativo

| Funcionalidade | Como funciona |
| --- | --- |
| **Digibot** | O jogador interage com comandos ou com a tela do parceiro. O motor interpreta a ação, aplica regras de batalha, inventário, XP e evolução, salva o estado por perfil e devolve a resposta à interface. O anfitrião ou dono pode gerenciar o bot do espaço. |
| **Companheiros, casas e mobília interativa** | O mapa associa comportamentos aos objetos e aos avatares. Isso permite ter um companheiro, entrar em interiores, sentar, aceitar interações em camas e consumir itens com mudanças visuais de estado. |
| **Atualizações** | O serviço verifica a versão publicada. No Windows, o Electron tenta a atualização incremental e, quando ela não é aplicável, usa o instalador completo. No Android, um plugin nativo trata o APK. |
| **Relatórios de problema** | Renderer e desktop registram eventos que podem ser exportados. O fluxo de reporte integra o GitHub e existe uma automação de triagem para issues. |

Fontes · [Motor do Digibot](../src/services/bots/digimonEngine.ts) · [Casas e interiores](../src/engine/houseInterior.ts) · [Atualização Windows](windows-selective-updates.md) · [Logs e relatórios](logs.md)

Os fluxos foram conferidos no código e na documentação dos módulos. A disponibilidade efetiva das rotas de rede, captura e mídia depende da plataforma, dos dispositivos, das capacidades dos participantes e da configuração dos serviços.

