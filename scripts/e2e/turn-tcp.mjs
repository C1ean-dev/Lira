// Substituído pelo harness da main (PR #358): scripts/e2e/turn-server.mjs é o
// relay TURN/TCP local sempre ligado do local-system.mjs. Este arquivo era o
// TURN opt-in (LIRA_E2E_TURN_TCP=1) da branch test/e2e-telas e ficou órfão no
// sync com a main; pode ser deletado (o push via snapshot não deleta arquivos).
export {}
