# Conexão direta e servidores TURN

Todos os peers (salas, amigos, chamadas, DJ e transmissão de tela) usam a ordem
automática **P2P → Cloudflare → Metered**. A preferência é aplicada por conexão:

1. Durante os primeiros 1,5 segundos, apenas candidatos diretos e STUN do Google
   e Twilio são usados. Uma conexão direta estabelecida permanece em uso.
2. Sem conexão, o cliente busca credenciais temporárias no backend e reinicia ICE
   na mesma conexão, habilitando Cloudflare. Caminhos diretos continuam permitidos.
3. Se Cloudflare não conectar em mais 3,5 segundos, ICE é reiniciado com Metered.
   Se a emissão de credenciais Cloudflare falhar, o cliente passa para Metered.

Os prazos contam após a negociação anterior terminar. O pedido de credenciais tem
limite de quatro segundos. Uma conexão estabelecida cancela as próximas tentativas.
O suporte a reinício ICE do PeerJS 1.5 fica isolado em
`src/p2p/rtcTransportPriority.ts`: ofertas de reinício são respondidas pelo peer
existente, sem criar outra chamada.

Clientes atualizados anunciam esse suporte pela sinalização. Ao conversar com
versões antigas, o aplicativo preserva a negociação anterior e os relays Metered
que essas versões já conhecem; a prioridade completa exige atualizar os dois lados.

## Cloudflare: credenciais somente no backend

O aplicativo TURN `lirasvg` emite credenciais válidas por 24 horas. O servidor
`lira-signaling` expõe `GET /turn/credentials`, chama a API oficial da Cloudflare e
retorna apenas `{ iceServers, expiresAt }`. As respostas usam `Cache-Control: no-store`,
e a emissão é limitada a dez pedidos por minuto por endereço IP.

Configure **no serviço Render do backend**, como variáveis secretas:

```dotenv
CLOUDFLARE_TURN_KEY_ID=ID_DO_TOKEN_TURN
CLOUDFLARE_TURN_API_TOKEN=TOKEN_DA_API_CLOUDFLARE
```

Use os valores do aplicativo `lirasvg` e publique a versão do backend que contém
`turnCredentials.js`. O endpoint retorna HTTP 503 enquanto essas variáveis não
estiverem configuradas. Os mesmos nomes podem ser guardados como Secrets no
repositório GitHub `C1ean-dev/lira-signaling`; Secrets do GitHub não são enviados
automaticamente ao ambiente de execução do Render.

No cliente, somente o endereço público do serviço é configurável:

```dotenv
VITE_TURN_CREDENTIALS_URL=https://p01--lira--tj9yvq5j5cgs.code.run/turn/credentials
```

Esse endereço é o padrão quando a variável está vazia. Para outro backend,
configure `.env.local` e o Secret `VITE_TURN_CREDENTIALS_URL` do repositório Lira.
Os workflows Windows e Android recebem esse endereço durante o build. O token
administrativo da Cloudflare nunca entra em variáveis `VITE_`, no pacote ou em
arquivos versionados. O cliente mantém credenciais temporárias somente em memória,
compartilha pedidos simultâneos e renova o cache um minuto antes do vencimento.

Documentação: https://developers.cloudflare.com/realtime/turn/generate-credentials/

## Metered: credenciais temporárias no backend

Assim como na Cloudflare, nenhuma credencial TURN do Metered deve entrar no build
do cliente ou em variáveis `VITE_`. O servidor `lira-signaling` expõe
`GET /turn/metered-credentials`, gera credenciais temporárias com a API do Metered
no backend e retorna apenas `{ iceServers, expiresAt }` com `Cache-Control: no-store`.

Configure **no servidor de sinalização**, como variáveis secretas de runtime:

```dotenv
METERED_APP_NAME=seu-subdominio-metered
METERED_SECRET_KEY=SUA_CHAVE_SECRETA_METERED
```

Opcionalmente, no cliente, somente o endereço público do endpoint é configurável:

```dotenv
VITE_METERED_TURN_CREDENTIALS_URL=https://p01--lira--tj9yvq5j5cgs.code.run/turn/metered-credentials
```

Esse endereço é o padrão quando a variável está vazia. Para outro backend,
configure `.env.local` e o Secret `VITE_METERED_TURN_CREDENTIALS_URL` do repositório Lira.

Sem Cloudflare disponível e sem Metered configurado no backend, apenas conexões
diretas podem ser estabelecidas. O relay anônimo antigo `openrelay.metered.ca`
continua desabilitado.
