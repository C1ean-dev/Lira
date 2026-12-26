# Atualizações pelo servidor de cache

O Electron (Windows), o Android e a versão web consultam primeiro
`https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/latest`. A resposta usa os
campos das releases (`tag_name`, `name`, `body`, `html_url`, `assets`, incluindo
`id`, `name`, `size` e `digest` SHA-256), com os endereços dos instaladores
apontando para `/updates/lira/assets/:assetId` no mesmo servidor. O tamanho e o
`digest` do instalador Windows continuam sendo usados na validação da atualização.
A instalação e a recuperação permanecem no fluxo atual.

Cada consulta do aplicativo faz o servidor buscar a última release estável de
`C1ean-dev/Lira` no GitHub e atualizar os metadados em cache. Pedidos simultâneos
compartilham a mesma consulta. A rotina diária em segundo plano continua como
antecipação do cache, sem limitar os pedidos dos aplicativos. Releases publicadas
manualmente funcionam sem reativar workflows. Para não consumir banda de saída do
servidor com binários, o endpoint `/updates/lira/assets/:assetId` redireciona
(`302`) diretamente para o download oficial da release no GitHub.

No Windows (Electron), tanto a consulta ao servidor quanto o fallback para o
GitHub usam pinning TLS e rejeitam redirecionamentos nos metadados. Quando o
servidor confirma uma versão mais nova com `digest` SHA-256 válido, o Electron
normaliza a URL de download para o asset oficial da release no GitHub, autentica
a release contra `lira-win-x64-release.json` assinado com Ed25519 e baixa o
instalador (ou delta incremental) diretamente do GitHub.

Uma consulta que falhe preserva a última versão válida no servidor e marca a
resposta como `stale: true`. Se o servidor estiver indisponível, não responder,
retornar esse cache antigo, omitir o `digest` exigido no Windows ou devolver
metadados inválidos, o aplicativo consulta diretamente
`https://api.github.com/repos/C1ean-dev/Lira/releases/latest` e usa o instalador
da release oficial para sua plataforma. Nas duas fontes, só oferece atualização
quando a versão é mais nova que a instalada.

A consulta ao servidor tem limite padrão de 65 segundos para permitir a
inicialização de um serviço ocioso e a atualização do cache; a alternativa no
GitHub tem limite padrão de 15 segundos (na inicialização interativa do Windows,
o orçamento de tempo é dividido entre as duas fontes para não atrasar a abertura).
Se ambas falharem, a verificação informa falha para permitir uma nova tentativa,
sem indicar que a versão está atualizada.

Para manter o cache de metadados entre reinícios e publicações do servidor,
configure `LIRA_UPDATE_CACHE_DIR` dentro de um volume persistente. Sem disco
persistente, o cache e o horário da consulta podem ser perdidos em um reinício,
exigindo uma nova busca.

O endpoint é implementado no repositório
[lira-signaling](https://github.com/C1ean-dev/lira-signaling), no módulo
`liraUpdates.mjs`. Os endpoints anteriores de sinalização, convites e
atualização do `lira-clean` continuam independentes.
