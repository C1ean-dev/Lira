# Conta e sincronização

Abra **Configurações → Conta** no Lira. Crie uma conta com e-mail e senha, confirme o código recebido e aguarde o status **Seus dados estão sincronizados**. Em outra instalação, entre com a mesma conta.

A sincronização funciona em modo híbrido por conta e por dispositivo:

- **Compartilhados em toda a conta**: perfil e identificador do Lira, espaços salvos com mapas e códigos de entrada, amizades, Digimons (parceiros, Digidex, Bits, inventário e progresso) e notas privadas de perfil.
- **Separados em um save por dispositivo (apenas para aquela conta)**: tema, modo de visualização do mapa, zoom da câmera, configurações gráficas e preferências portáveis de áudio/transmissão (volumes, sensibilidade, modo de supressão, efeitos sonoros e qualidade de live). Os IDs físicos de microfone/câmera/saída de áudio, a biblioteca de sprites importados, as conversas e as chaves de criptografia continuam apenas no armazenamento local.

Ao entrar com a mesma conta em um dispositivo novo (ou após reinstalar), se a conta já tiver saves de dispositivo salvos, o Lira pergunta se você deseja **criar um novo save para este dispositivo** ou **continuar usando um save existente** da conta. Os saves de dispositivo ficam vinculados exclusivamente àquela conta (`owner_id`) e podem ser renomeados, trocados ou excluídos em **Configurações → Conta**.

O aplicativo continua funcionando offline. A sincronização retoma quando a conexão volta. Na primeira conexão de um dispositivo, os itens compartilhados que já existem na conta são restaurados e os demais são enviados. Se dois dispositivos editarem o mesmo mapa a partir de uma versão já sincronizada, o Lira guarda uma cópia da edição local e aplica a versão da conta ao espaço original. Perfis, preferências do save ativo e contatos usam a última sincronização concluída para o item.

Cada perfil local do aplicativo se vincula a uma conta. Sair encerra a sessão de sincronização e mantém os arquivos locais disponíveis.

A sincronização de dados funciona em vários dispositivos. A presença online de amizades usa uma sessão do Lira por vez para cada perfil.

## Autenticação de dois fatores (2FA)

Após entrar, em **Configurações → Conta**, a seção de segurança permite ativar opcionalmente o 2FA. Escaneie o QR Code (ou use a chave manual) em um aplicativo autenticador TOTP e confirme o código de seis dígitos. A proteção só é ativada após a confirmação no servidor.

Em novos logins, contas com 2FA ativo devem informar o código do autenticador antes da sincronização, do acesso ao mercado e da conclusão da recuperação de senha. Contas que não ativaram o recurso continuam usando o login normal. A desativação também exige um código válido. Mantenha um backup seguro do aplicativo autenticador; o Lira não emite códigos de recuperação nesta versão.

O recurso protege a conta online, não os arquivos locais de um perfil já salvo. A ativação depende da migration e das rotas MFA no `lira-signaling` ([PR do backend](https://github.com/C1ean-dev/lira-signaling/pull/24)) e de TOTP Enrollment/Verification habilitados no Supabase. O cliente verifica a disponibilidade da política do servidor antes de permitir a ativação. Clientes antigos não conseguem concluir o acesso à conta online se o usuário ativar 2FA em um cliente novo.

## Ativação no Supabase

1. Em um projeto novo, aplique [a migração SQL](https://github.com/C1ean-dev/lira-signaling/blob/main/supabase/migrations/20261207120932_account_sync.sql). O projeto Supabase **Lira** já tem essa migração registrada.
2. Ative o provedor de e-mail e a confirmação de cadastro. Defina uma senha mínima de oito caracteres e configure SMTP para o envio de e-mails em produção.
3. Nos modelos **Confirm sign up** e **Reset password**, inclua `{{ .Token }}` no corpo para apresentar o código que o usuário digita no Lira.
4. No servidor `lira-signaling` (`https://p01--lira--tj9yvq5j5cgs.code.run`), configure `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`, nunca `sb_secret_…`) nas variáveis de ambiente do serviço. Os builds do Lira apontam por padrão para `https://p01--lira--tj9yvq5j5cgs.code.run/account` (compatível com a CSP do Electron e sem exigir chaves do Supabase no cliente ou no GitHub Actions). Para desenvolvimento local direto no Supabase, você ainda pode definir `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` em `.env.local`, ou sobrescrever o proxy via `VITE_ACCOUNT_SYNC_URL`.
5. Para persistir **salas publicadas no servidor** (`/published-rooms`) no Supabase sem depender de disco efêmero no container, aplique [a migração SQL de salas publicadas](https://github.com/C1ean-dev/lira-signaling/blob/main/supabase/migrations/20261215120000_published_rooms.sql) e configure `SUPABASE_SECRET_KEY` (`sb_secret_…`, exclusivamente server-side em `lira-signaling`, usada apenas pelo endpoint `/published-rooms` após validação de assinatura P-256).

Para testar a recuperação, crie um perfil, um mapa e uma amizade em uma instância. Aguarde a primeira sincronização, depois entre com a mesma conta em uma instância com armazenamento independente. Verifique a restauração e repita o teste com uma edição offline. Use duas contas de teste distintas para verificar o isolamento.
