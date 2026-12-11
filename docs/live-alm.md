# Distribuição da Live por árvore P2P

O apresentador coordena uma árvore ALM independente por Live, com até três filhos
por participante. A captura Chromium usa WebCodecs para codificar o vídeo da árvore.
Com GStreamer, o ALM reaproveita o H.264 já codificado por uma sessão WebRTC
loopback dedicada, mantendo a prévia local livre de `RTCRtpScriptTransform`.
Cada retransmissor
valida os blocos, encaminha os mesmos bytes comprimidos aos filhos e decodifica
somente para reprodução local. O canvas de reprodução gera uma trilha bruta;
essa trilha nunca alimenta o transporte nem outro encoder.

Os retransmissores guardam os buffers originais dos fragmentos válidos e só os
encaminham depois de completar e validar o quadro. Não recriam os pacotes para
cada salto. O buffer contínuo é alocado somente quando o decoder local lê os
dados, com uma única montagem por quadro. Camadas apenas encaminhadas e quadros
descartados pela fila de reprodução não geram essa cópia. A seleção da sequência
local mantém esse acesso adiado sem alterar os cabeçalhos encaminhados. Os
fragmentos pendentes, incluindo seus cabeçalhos, respeitam a reserva de 8 MiB
da remontagem.

Para 12 participantes compatíveis, são 11 arestas: o apresentador envia até três
cópias e os demais retransmitem. A redução de upload do apresentador depende da
adesão à árvore; clientes incompatíveis e clientes em recuperação recebem o
vídeo direto enquanto necessário. Com captura GStreamer, a sessão nativa é
encerrada por espectador após a confirmação de reprodução na árvore e pode ser
aberta novamente se o espectador sair do ALM. A voz permanece nas conexões existentes.
O áudio da Live é codificado uma vez em Opus e percorre a mesma árvore do vídeo.
Clientes sem suporte ao áudio sincronizado mantêm áudio e vídeo no RTP.

## Transporte e recuperação

- `AlmLive` usa sinalização confiável `LIVE_ALM` v3 pela sala. O host valida a origem
  antes de encaminhar; cada destinatário valida participantes da mesma zona,
  apresentador, sessão e aresta antes de aceitar sinalização ICE/SDP.
- Cada aresta usa `RTCDataChannel` nativo com `ordered: false` e
  `maxRetransmits: 0`. É SCTP/DTLS sobre ICE, com controle de congestionamento,
  e não UDP puro. STUN, Cloudflare e Metered configurados ficam disponíveis para
  ICE; estas conexões nativas não usam os prazos de escalonamento do PeerJS.
- Na captura Chromium, a raiz consulta o suporte WebCodecs antes de criar o encoder. Em cada tentativa,
  prefere H.264 High, depois Baseline e depois VP8. Com aceleração solicitada,
  testa primeiro os encoders de hardware e recorre aos de software se necessário.
  H.264 usa Annex B; os IDRs incluem os parâmetros necessários ao decoder.
  O encoder consulta os modos temporais L1T3, L1T2 e L1T1 em ordem de preferência.
- Quadros são fragmentados em mensagens de até 12.048 bytes. A remontagem tem
  limite de 4 MiB por quadro, 8 MiB no total e prazo de 180 ms. Quadros completos
  são reordenados em uma janela limitada antes da decodificação. Um temporizador
  vence no prazo de 180 ms, mesmo sem chegar outro pacote. Perdas pedem
  um IDR, com pedidos limitados a um por 500 ms; a raiz também gera IDR a cada
  segundo. Não há retransmissão dos blocos perdidos.
- Cada aresta limita a admissão de vídeo a um orçamento de aproximadamente
  200 ms da vazão entregue informada pelo filho. O orçamento varia entre
  32 KiB e 512 KiB, com reserva adicional de 8 KiB para áudio. Sem uma amostra
  recente (menos de 6 s), usa 8 Mbps como referência inicial, não como medição
  da capacidade da rede. Uma amostra recente de vazão zero usa o piso de 32 KiB.
  O limite é de admissão na fila do DataChannel, não uma garantia de latência
  total; os pisos e os quadros de recuperação também podem exceder 200 ms.
  A vazão entregue mede o tráfego que a própria fila admitiu, então o piso do
  orçamento nunca fica abaixo do último IDR enviado mais 128 KiB de margem:
  sem isso, um bloqueio derrubava a amostra para "só IDRs", o orçamento
  encolhia para 32 KiB e todo quadro P atrás de cada IDR de recuperação
  bloqueava para sempre — a live colapsava para 1 FPS mesmo após a rede se
  recuperar (#345/#347). Com o piso, os quadros atrás do IDR sondam o enlace
  e a vazão entregue volta a refletir a capacidade real. Os contadores da
  fila (`blocked`, `waitingKey`, `budgetBytes`, `keyframeBytes`) vão no
  `describe()` de cada aresta para identificar uma aresta faminta nos logs.
- A fonte nativa GStreamer é CBR (8 Mbps em 1080p60) e não muda de bitrate
  em runtime. Se as arestas entregam muito menos que isso com quadros
  bloqueados por três amostras consecutivas (~6 s), a sessão ALM reinicia
  sobre o encoder Chromium adaptativo no bitrate que o enlace demonstrou
  carregar, em vez de congelar uma vez por GOP (teste de campo v1.1.299:
  26,9 FPS / 1,66 Mbps com travamentos de vídeo e áudio). No modo adaptativo
  o bitrate recua quando há bloqueio e sonda para cima devagar quando a
  entrega acompanha, sem passar do teto original; um teto aprendido do
  último bitrate saudável evita a espiral de sondagem. A margem de sondagem
  da fila escala com a vazão entregue (200 ms, entre 16 KiB e 128 KiB) para
  não enfileirar mais de um segundo de vídeo num enlace lento.
- O áudio da Live usa um DataChannel próprio (`lira-alm-audio-v1`, também
  não ordenado e sem retransmissão) para os pacotes Opus não esperarem atrás
  de uma rajada de vídeo na fila SCTP. Pares antigos fecham o canal
  desconhecido e o áudio volta ao canal principal automaticamente.
- Camadas temporais adicionais usam metade do orçamento de vídeo, preservando
  espaço para a base. Um descarte suprime aquela camada e suas dependentes
  até enviar um IDR completo com sucesso, sem bloquear áudio ou outros filhos.
  Pedidos de recuperação são agrupados com intervalo mínimo de 500 ms.
- Um IDR maior que o orçamento normal pode entrar se houver até 8 KiB na fila
  e se a ocupação após o envio ficar em até 512 KiB. Isso preserva 8 KiB para
  áudio. O teto independe da vazão recente, que pode estar baixa em uma tela estática.
  Durante essa rajada, novos quadros de vídeo só entram quando cabem no
  orçamento normal. Esses valores não garantem entrega imediata do áudio,
  que compartilha o transporte, nem um prazo total de reprodução. Em um enlace
  lento, o prazo de remontagem pode vencer durante a rajada. Se o vídeo parar
  de ser exibido, o espectador volta à rota direta.
- Após um IDR acima do teto, a aresta pede outro IDR sem enviar fragmentos
  daquele quadro. Se três IDRs excederem o teto sem um envio bem-sucedido entre eles,
  o apresentador restaura RTP somente para o espectador afetado e reanexa seus
  filhos à árvore. Relatórios dos retransmissores são aceitos apenas para
  arestas ativas cujo pai é o remetente, na sessão atual; arestas antigas de
  uma troca de pai são ignoradas. O espectador permanece no RTP até a próxima
  sessão da Live, inclusive quando o cliente renovar a intenção de assistir.
  A volta ao RTP pode aumentar o upload do
  apresentador, mas preserva a recuperação sem reduzir a qualidade global
  do encoder compartilhado. Quadros não ficam retidos para envio posterior.
- Pacotes Opus usam uma sequência separada, com 20 ms de áudio por pacote.
  O apresentador configura a libopus pela taxa das amostras capturadas e
  reamostra para 48 kHz se a taxa de entrada não for aceita pelo codec.
  O encoder usa FEC in-band, com alvo de 96 kbps e estimativa de perda de 10%.
  O espectador espera até o prazo de reprodução dentro da margem de A/V existente.
  Se o pacote seguinte já estiver disponível, o decoder tenta recuperar o anterior
  com FEC. Quando a redundância falta, o Opus usa PLC para preencher a lacuna.
  A recuperação é limitada a 60 ms consecutivos para que uma interrupção longa
  continue visível para o mecanismo de retorno ao RTP.
- Falta de vídeo por 10 s, áudio indisponível na inicialização ou erro no decoder
  restaura RTP para aquele espectador. Após o início da reprodução pelo ALM com
  GStreamer, três segundos sem exibir vídeo disparam a recuperação. A abertura
  da sessão direta e a chegada do primeiro quadro ainda dependem da rede.
  Após um fallback na mesma sessão da Live, o cliente aplica espera progressiva
  (30 s, depois 120 s e, na terceira falha, permanece na rota direta até uma nova
  sessão da Live ou o espectador sair e reentrar na transmissão) para evitar
  alternâncias repetidas de rota e piscadas de tela preta. Trinta segundos de
  reprodução estável zeram o contador de recuo.
- Quando a live tem áudio ALM, três segundos sem agendar áudio após o início da
  reprodução disparam a volta para a rota direta na próxima verificação, que
  roda a cada dois segundos. Blocos silenciosos agendados contam como áudio ativo.
- Se a cópia dos quadros H.264 para o ALM falhar, a prévia continua recebendo os
  quadros originais e o apresentador volta à entrega direta.
- O vídeo RTP duplicado e o áudio original da Live só são substituídos após a
  confirmação de reprodução ALM. A voz auxiliar permanece independente.
  Clientes sem WebCodecs/captura de canvas usam RTP.
- No envio RTP direto, **Priorizar Qualidade** pede ao WebRTC para preservar a
  resolução e reduzir FPS sob sobrecarga. Em **Priorizar Fluidez**, duas amostras
  válidas de sobrecarga de CPU com FPS baixo e codificação lenta podem reduzir
  o teto do vídeo daquele espectador para 720p ou 540p. Voltar ao modo Qualidade
  remove esse teto de sobrecarga durante a transmissão.

## Sincronização de áudio e vídeo

As origens de timestamp das trilhas capturadas podem diferir. `AlmCaptureClock`
normaliza os timestamps para o relógio monotônico do apresentador, preservando
os intervalos das amostras. O receptor agenda áudio e vídeo pelo mesmo relógio,
com uma margem mínima de 120 ms para absorver diferenças de chegada. Se a saída
sonora exigir mais tempo (por exemplo, Bluetooth), a margem cresce para as duas
mídias juntas; o vídeo não continua adiantado em relação ao áudio.

O áudio é reproduzido diretamente no AudioContext sincronizado, com a conversão
entre tempo de saída do dispositivo e tempo de apresentação. Não passa por uma
segunda cadeia de MediaStream → AudioContext → elemento de áudio. `RemoteAudio`
continua controlando volume, mute e saída; múltiplas visualizações compartilham
a reprodução em vez de somar cópias do som. O canvas publicado contém somente
vídeo, evitando que o navegador acrescente outra fila de áudio independente.

Ao detectar uma linha temporal atrasada, o receptor cancela os agendamentos das
duas mídias e as realinha juntas. Quadros antigos são descartados. O diagnóstico
`audioVideoSkewMs` mede os prazos internos de reprodução; não mede fisicamente
o atraso de um monitor, caixa de som ou dispositivo Bluetooth.

O painel de estatísticas da ALM mede os FPS pelos quadros enviados ao canvas
de reprodução, conta as pausas entre quadros exibidos e registra os descartes
locais pelo decoder ou pela fila de reprodução. Os congelamentos são registrados
quando a reprodução retoma, usando o limiar de intervalo do WebRTC.

## Partial shedding

A árvore recebe contadores de bytes dos filhos a cada 2 s e calcula a vazão
entregue. Também observa filas, descartes e RTT do caminho ICE. Três amostras
consecutivas de pressão reduzem a capacidade anunciada do nó em um filho, com
intervalo mínimo de 10 s entre reduções. Cinco amostras saudáveis permitem
recuperar gradualmente uma vaga, respeitando o mesmo intervalo mínimo.

A vazão entregue é um limite inferior observado, não um teste de velocidade ou
uma medição garantida do upload máximo. Uma tela estática com pouco tráfego não
é classificada como falta de banda. A escolha de pais considera as medidas de
vazão/RTT entre candidatos com vaga, preservando os demais caminhos existentes.

Com `1 → [2,3,4]` e `2 → [5,6,7]`, a redução da capacidade de 2 para dois filhos
produz `2 → [5,6]` e `5 → [7]`. A escolha prefere um filho retido com vaga, exclui
descendentes do filho movido e respeita três filhos por nó. As demais arestas
mantêm seus identificadores e conexões.

Durante a mudança de pai, a aresta anterior permanece até a recepção e
decodificação de um IDR pelo novo caminho. Só então é fechada. Não são iniciadas
outras realocações enquanto houver uma troca pendente; trocas que excedem 12 s
retornam o espectador afetado ao RTP. Saídas reanexam os filhos sem reeleger toda
a árvore. Não há promoção de outro apresentador se a origem da captura sair.

## Qualidade e limites atuais

Além dos níveis da árvore, há SVC temporal quando o encoder o suporta. O mini
display (até 360 pixels de altura informada) solicita a camada temporal base;
tela cheia solicita todas as camadas. L1T3 permite, por exemplo, 15/30/60 FPS.
Não reduz a resolução espacial. Sem suporte a SVC, a representação permanece única.

Cada aresta transporta as camadas necessárias ao espectador e aos seus
descendentes. Um retransmissor com mini display pode receber todas as camadas
para atender um filho em tela cheia, decodificando localmente apenas a base.
Contadores por representação distinguem descarte intencional de camadas de perda
real de quadros. A alternância solicita IDR e mantém um único encoder de vídeo.
Na captura Chromium, mudanças efetivas de bitrate reconfiguram o encoder e
solicitam IDR. Repetir o mesmo bitrate preserva pedidos de recuperação pendentes.
Com GStreamer, a configuração da captura define o bitrate do pipeline. Trocar
a captura ou mudar suas dimensões/FPS cria uma nova sessão.

O relatório diagnóstico inclui `liveDistribution`, com topologia, codec, estado
das arestas, vazão entregue, RTT, SVC, sincronização e filas. Estatísticas RTP existentes não medem o vídeo dos
DataChannels. Eventos `alm-*` registram decisões e retornos ao RTP. Os contadores
`audioRecovery` registram tentativas de FEC e quadros preenchidos diretamente
com PLC. Uma tentativa de FEC também pode resultar em PLC quando o pacote
seguinte não contém redundância.

## Validação

Testes de árvore e pacotes:

```powershell
npx vitest run src/__tests__/p2p/almTree.test.ts src/__tests__/p2p/almPackets.test.ts src/__tests__/p2p/almCapacity.test.ts src/__tests__/media/almClock.test.ts
```

Testes de admissão, recuperação e reutilização dos buffers nos retransmissores,
com DataChannels simulados e sem abrir navegador:

```powershell
npx vitest run src/__tests__/p2p/almSendQueue.test.ts src/__tests__/p2p/almRelayPackets.test.ts src/__tests__/p2p/almLiveDelivery.test.ts src/__tests__/media/almVideoSource.test.ts
```

Teste local opt-in com WebRTC/WebCodecs reais e mídia sintética (sem microfone
ou captura da tela do usuário):

```powershell
$env:LIRA_RUN_BROWSER_TESTS = '1'
$env:LIRA_CHROMIUM_EXECUTABLE = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node --test scripts/alm-live.browser.test.mjs
```

O teste verifica 11 espectadores com um encoder de vídeo, canais não ordenados sem
retransmissão, filtragem SVC temporal, bipes/flashes com atrasos distintos por
salto, shedding de 7 para 5 preservando 5 e 6, e saída de retransmissor.
É um teste de loopback em um navegador, não uma medição em 12 máquinas ou redes WAN.

Referências: [WebCodecs](https://www.w3.org/TR/webcodecs/),
[H.264 Annex B](https://www.w3.org/TR/webcodecs-avc-codec-registration/),
[DataChannels](https://www.w3.org/TR/webrtc/#rtcdatachannel).
