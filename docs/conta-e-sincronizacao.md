# Conta e sincronização

Abra **Configurações → Conta** no Lira. Crie uma conta com e-mail e senha, confirme o código recebido e aguarde o status **Seus dados estão sincronizados**. Em outra instalação, entre com a mesma conta.

A conta guarda o perfil e seu identificador do Lira, os espaços salvos com mapas e códigos de entrada, as amizades, os Digimons (parceiros, Digidex, Bits, inventário e progresso), as notas privadas de perfil e as preferências de tema e visualização. A biblioteca de sprites importados, as configurações de dispositivos, as conversas e as chaves de criptografia ficam no armazenamento local.

O aplicativo continua funcionando offline. A sincronização retoma quando a conexão volta. Na primeira conexão, os itens que já existem na conta são restaurados e os demais são enviados. Se dois dispositivos editarem o mesmo mapa a partir de uma versão já sincronizada, o Lira guarda uma cópia da edição local e aplica a versão da conta ao espaço original. Perfis, preferências e contatos usam a última sincronização concluída para o item.

Cada perfil local do aplicativo se vincula a uma conta. Sair encerra a sessão de sincronização e mantém os arquivos locais disponíveis.

A sincronização de dados funciona em vários dispositivos. A presença online de amizades usa uma sessão do Lira por vez para cada perfil.

## Ativação no Supabase

1. Em um projeto novo, aplique [a migração SQL](../supabase/migrations/20261207120932_account_sync.sql). O projeto Supabase **Lira** já tem essa migração registrada.
2. Ative o provedor de e-mail e a confirmação de cadastro. Defina uma senha mínima de oito caracteres e configure SMTP para o envio de e-mails em produção.
3. Nos modelos **Confirm sign up** e **Reset password**, inclua `{{ .Token }}` no corpo para apresentar o código que o usuário digita no Lira.
4. No servidor `lira-signaling` (`https://p01--lira--tj9yvq5j5cgs.code.run`), configure `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`, nunca `sb_secret_…`) nas variáveis de ambiente do serviço. Os builds do Lira apontam por padrão para `https://p01--lira--tj9yvq5j5cgs.code.run/account` (compatível com a CSP do Electron e sem exigir chaves do Supabase no cliente ou no GitHub Actions). Para desenvolvimento local direto no Supabase, você ainda pode definir `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` em `.env.local`, ou sobrescrever o proxy via `VITE_ACCOUNT_SYNC_URL`.

Para testar a recuperação, crie um perfil, um mapa e uma amizade em uma instância. Aguarde a primeira sincronização, depois entre com a mesma conta em uma instância com armazenamento independente. Verifique a restauração e repita o teste com uma edição offline. Use duas contas de teste distintas para verificar o isolamento.
