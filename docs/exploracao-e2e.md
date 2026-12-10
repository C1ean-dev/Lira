# Exploração E2E completa do Lira — cada botão, cada interação

> Documento vivo da exploração manual/automatizada do aplicativo inteiro,
> clicando em cada botão e fazendo cada interação que um usuário faria.
> Atualizado em incrementos nesta branch (`docs/exploracao-e2e-completa`)
> para não se perder entre trocas de VM. **Não abrir PR sem o Clean pedir.**

- **Início:** 2026-12-10 (America/Sao_Paulo)
- **Base explorada:** `main` em `8c96f8428a80e8a463680c60d712d7387ddaa3e4`
  (merge do PR #329). A branch desta exploração foi criada a partir da
  `main` em `a734c470918e3d4d89bf1cd8a4af4a19c428b402` (a main avançou
  durante o clone).
- **Checkout local:** `~/workspace/Lira-exploracao-e2e` (clone limpo, depth 1).
  Os checkouts `Lira`, `Lira-e2e` e `Lira-alm-audio` não foram tocados.
- **Segurança/escopo:** perfil e sala de teste locais; nenhuma interação com
  usuários reais, nenhuma sala de terceiros, nenhuma compra, nenhuma
  exclusão de conta/dados reais. Ações destrutivas/irreversíveis são
  documentadas pelo código/diálogo de confirmação e **não confirmadas**.
  Mic/câmera/tela com dispositivos falsos quando possível.

## Método

1. **Inventário pelo código** — telas/rotas/modais e todos os elementos
   interativos (botões, menus, toggles, sliders, inputs, atalhos, gestos)
   viram checklist de cobertura (seção 2).
2. **Exploração em runtime** — subir o app pelo harness E2E existente
   (`scripts/e2e/local-system.mjs`, Electron + Vite + PeerServer/relay
   locais, rede externa bloqueada) e exercitar cada item do checklist,
   com dois usuários de teste quando a função exige (proximidade, DM,
   host/convidado).
3. **Registro por interação** — tela/contexto, elemento, ação, esperado vs.
   observado, bugs com passos de reprodução e evidência. Itens não
   testáveis nesta VM marcados com o porquê.
4. **Fechamento** — matriz de cobertura, bugs por severidade e sugestões
   de testes E2E automatizados.

## Status

| Etapa | Estado |
|---|---|
| Checkout limpo da main | ✅ `8c96f84` |
| Branch remota criada | ✅ `docs/exploracao-e2e-completa` |
| Inventário pelo código | 🔄 em andamento |
| Exploração em runtime | ⏳ aguardando inventário |
| Matriz de cobertura + bugs | ⏳ |

## 1. Telas e fluxos (visão geral)

_(preencher a partir do inventário)_

## 2. Checklist de cobertura (inventário pelo código)

_(preencher)_

## 3. Registro de interações em runtime

_(preencher: uma linha por interação — contexto, elemento, ação,
esperado, observado, evidência)_

## 4. Bugs e comportamentos estranhos

_(preencher, por severidade, com passos de reprodução)_

## 5. Matriz de cobertura

| Área | Testado | Parcial | Bloqueado | Observações |
|---|---|---|---|---|
| _(preencher)_ | | | | |

## 6. Sugestões de testes E2E automatizados

_(preencher)_
