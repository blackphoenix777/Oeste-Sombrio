# COM-22A · Auditoria focalizada de privacidade e privilégios

13/12/2026 · análise local · DEC-08 e DEC-09 vigentes

## Alcance e procedência

Base `main` em `4d06e0281d3aacbbbd592df13e23c294f922583b`. O commit de `v1.4.9` é `08a41c59e8e204c970d435bc16b8a535fe9ef7d0`. Não há diferenças de `dist` ou `src-tauri` entre esses dois pontos. O commit de `v1.4.8` é `cc11a182e1e154d9a8141c094dae6c1abf3593b4`. Referências históricas de Produção para `jxxhdqoyblykqiiyptsp`, sem conexão nesta etapa.

- [COM-22](../com22-sincronizacao-privacidade/01-implementacao-com22.md) descreve a releitura por sinais. [COM-24](../com24-homologacao-integrada/02-validacao-integrada-com24.md) registra invalidação de contexto e a decisão de impedir transferência entre contas. Essas evidências não homologam a mudança atual.
- As cópias locais em `.worktrees/com15/database/preparacao-149/` dos relatórios `08-conciliacao-historico-producao.md`, `09-validacao-privacidade-fichas.md`, `12-implantacao-efetiva-producao.md` e `13-validacao-complementar-producao.md` sustentam o histórico, a reprodução, as 35 migrações e os 13 critérios anteriores. Usei também a projeção de catálogo de 13 e a consulta que a gerou. Não foram trazidos arquivos de evidência privada.
- O relatório 05 em `.worktrees/plat03/database/plat03-atualizador/` delimita o escopo NSIS. A [implementação](03-implementacao-com22a.md) registra a conferência do manifesto e os pontos compartilhados.

## O que se comprovou

Em 09, PostgreSQL 17.12 e Realtime 2.177.1 em laboratório entregaram UUID da PK e metadados do DELETE a assinantes sem leitura da ficha, inclusive `anon` sem sessão no canal sem filtro. O evento não trouxe nome, titular, mesa ou documento privado. Não se demonstrou divulgação integral nem alteração indevida em Produção. O laboratório não reproduziu integralmente o serviço gerenciado.

A fotografia histórica inclui `public.fichas` com dez colunas, PK `id`, identidade de réplica DEFAULT e sem filtro em `supabase_realtime`, entre dez relações. RLS ativa sem FORCE. O [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) documenta a limitação de RLS em DELETE. Mesmo uma PK já é informação. Filtros, interface e alteração de identidade de réplica não isolam esse fluxo. A proposta retira somente essa relação, preserva DELETE nas demais e não altera o esquema interno `realtime`. Ver [ALTER PUBLICATION](https://www.postgresql.org/docs/current/sql-alterpublication.html).

## Consumidores e mutações

| Origem | Achado no fonte e consequência |
|---|---|
| 1.4.8, `mesaScreen.js`, linhas 3793 em diante | UPDATE filtrado por mesa. Aplica `new.dados` à ficha própria e atualiza a linha já presente para o Xerife. O sinal de combate recarrega combate. Não localizei inscrição de INSERT ou DELETE de fichas nesse cliente. |
| 1.4.9, `subscribeMesaRealtimeChannel` | Na tag examinada, o laço registra INSERT e UPDATE de `mesa_mapa_sinais` e `mesa_combate_sinais`. Nenhuma inscrição em `fichas` nos fontes distribuídos. Os auxiliares em `mesaDeliveries.js` e `mesaTokenStatus.js` citam entregas e status, respectivamente. A dependência direta informada para 1.4.9 não se confirmou. O ensaio 13 reproduziu callbacks históricos, não uma inscrição nativa da 1.4.9. |
| 1.4.9, `sync` | Revalida mesa e papel, consulta só o ID da ficha do jogador e, sob condição do combate, pede recibo. Xerife relê lista. Abertura, reconexão e guarda de 30 s ajudam, mas não garantem atualização de todo formulário. |
| Criação, edição, remoção | `homeScreen.js` cria ou completa a ficha, lista as próprias e exclui arquivo local. `mesaScreen.js` carrega por titular/mesa, salva com comparação, trata NPC avulso, alterações legadas e desvinculação. Não identifiquei botão que execute diretamente DELETE em `fichas`. Há política de exclusão própria, comandos administrativos e cascatas. Manter esse direito até decisão explícita. |
| Mesa e titular | `deleteMesa` exclui a mesa. A FK de mesa faz SET NULL e a de usuário faz CASCADE. A coluna relacional governa o acesso, não a cópia em JSON. `vinculo_6b` também admite ficha sem mesa com token unívoco do titular participante, para operações específicas. Isso não concede leitura geral ao Xerife. |
| Escritas indiretas | Nova sessão, 6B, intervenções, entregas, recursos e equipamento usam RPCs ou salvamento confirmado. `processMesaDeliveries` consulta pendências e confirma depois da gravação. Os gatilhos de 20261110105257 e 20261212013825 sinalizam combate, certos tokens, movimentos, eventos públicos, autoridade e status sob condições. Não cobrem toda ficha ou participação. |
| Outros consumidores | Os ensaios 09/13 usaram inscrições de controle. Não apareceu outro consumidor direto no código de aplicação examinado. Versões mais antigas, forks, extensões, integrações externas e sua adoção não são observáveis pelo Git. Inventariar antes de B. |

## Permissões e RLS

ACL de `fichas` no catálogo 13, proprietário `postgres`. `arwdDxtm` corresponde às oito ações na tabela abaixo. O inventário anterior de sete ações não esgota o PostgreSQL 17. [Privilégios na API](https://supabase.com/docs/guides/api/securing-your-api) e [limites de RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) fundamentam a remoção explícita, em especial para TRUNCATE e REFERENCES. O gatilho de TRUNCATE da COM-13 protege combates ativos, sem substituir a ACL.

| Ação | anon antes → A | authenticated antes → A | Motivo |
|---|---|---|---|
| SELECT | sim → não | sim → sim | Leitura por titular ou Xerife atual, inclusive retorno da atualização |
| INSERT | sim → não | sim → sim | Ficha própria e NPC |
| UPDATE | sim → não | sim → sim | Edição e vínculo autorizados |
| DELETE | sim → não | sim → sim | Exclusão própria prevista em política |
| TRUNCATE | sim → não | sim → não | Manutenção em massa |
| REFERENCES | sim → não | sim → não | Criação de FK |
| TRIGGER | sim → não | sim → não | Criação de gatilho |
| MAINTAIN | sim → não | sim → não | Manutenção administrativa |

`PUBLIC` não tem concessão direta observada nessa tabela. A remove eventuais direitos diretos desse grupo. `postgres` e `service_role` têm as oito ações e permanecem inalterados. Nenhum segredo ou papel interno é necessário no cliente. Outras capacidades de proprietário, BYPASSRLS, herança, SET ROLE, ACL de colunas e padrões por criador precisam de medição no destino. O bloco D inspeciona esses caminhos. Revogar na tabela não elimina permissões herdadas. A aborta em caso de resíduos em vez de alterar papéis compartilhados.

O [changelog](https://supabase.com/changelog.md) e o [aviso sobre novas tabelas](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically) não garantem a correção de ACLs históricas. Não se alteram privilégios padrão globais. As novas funções recebem revogação na própria transação.

As quatro políticas observadas são para `authenticated`. SELECT permite o titular ou `is_mestre_da_mesa(mesa_id)`. INSERT valida o titular, DELETE restringe ao titular e UPDATE exige o mesmo titular em USING e WITH CHECK. [Documentação RLS](https://supabase.com/docs/guides/database/postgres/row-level-security). A COM-13 em `20261124200000` já rejeita troca de id ou titular, protege combate e verifica destino em mudança. O ramo de INSERT retorna antes dessa verificação de destino. A cobre vínculo novo, sem permitir transferências ou escrita direta do Xerife em ficha de terceiro. COM-16 e COM-21 continuam podendo recusar vínculo por recibo, combate ou recursos.

`listar_mesas_acessiveis` exige identidade e mestre atual ou participação. A política de sinais exige mestre ou membro. Após remoção, o titular conserva a leitura da própria ficha, sem recuperar por isso a autoridade da mesa. Um antigo Xerife pode continuar como jogador. As políticas de consulta/exclusão de `membros_mesa` dirigidas a PUBLIC chamam o helper. Para anônimo uma recusa explícita pode substituir resultado vazio após F. Validar S03/S16. Nenhuma política foi reescrita.

## Funções e dependências

Em 13, 227 rotinas nos esquemas public, xerife_6b, com13_integridade e com14. 86 executáveis por authenticated, sendo 73 SECURITY DEFINER e 13 invoker. Cinco executáveis por anon, todas em public, DEFINER, proprietário postgres e ACL explícita também para PUBLIC, authenticated e service_role. EXECUTE em função de gatilho não implica RPC comum invocável. O catálogo contém hashes de `prosrc` e da definição, não os corpos históricos completos. [Funções do Supabase](https://supabase.com/docs/guides/database/functions) recomenda caminho restrito e qualificação explícita.

| Assinatura pública | Caminho observado | Tratamento proposto em F |
|---|---|---|
| `handle_new_user() → trigger` | sem configuração local | Preservar OID, gatilho de cadastro e perfil. Fixar caminho confiável e retirar execução dos clientes. Confirmar vínculo em auth.users, campos, metadados e dependências antes de F. |
| `rls_auto_enable() → event_trigger` | pg_catalog | Manter DDL interno e retirar execução dos clientes. |
| `is_mestre_da_mesa(uuid) → boolean` | vazio | Manter authenticated para RLS, armazenamento e RPCs. Exigir conferência de `mesas.mestre_id` contra `auth.uid()`. |
| `iniciar_nova_sessao_mesa(uuid) → jsonb` | public, pg_temp | Usada nas duas versões. Exigir mestre atual no servidor, restringir caminho e manter authenticated. O botão não comprova autorização. |
| `entrar_mesa_por_codigo(text) → jsonb` | vazio | Sem uso encontrado nos dois clientes. Retirar dos clientes só após descartar consumidores externos. |
| `entrar_na_mesa_por_codigo(text) → uuid` | vazio | Contrato distinto em 20261109171323. Valida identidade e convite e inclui apenas o próprio jogador. Preservar. |

As 11 rotinas executáveis de `xerife_6b` têm USAGE no esquema para authenticated e caminho vazio. Revalidar chamadas internas, inclusive por SQL direto, antes de restringir. Não ampliar exposição da API. As sobrecargas de `rolar_6b_xerife` e `renovar_6b_xerife` têm 3/4 parâmetros, `consumir_6b_xerife` 4/5, `listar_consequencias_ataque` 1/4 e `adquirir_arma_catalogo` 10/11. Nenhuma revogação por nome genérico. D enumera assinaturas e dependências catalogadas. Chamadas dinâmicas e externas exigem revisão adicional.

**Limite da evidência.** Sem corpos completos e ensaio direto não se pode confirmar ausência de contorno por RPC, segurança do cadastro, ACL efetiva atual ou ausência de vazamento indireto. A decisão DEC-09 continua vigente.
