# FINAL-04C • Uma mesa, cerca de seis participantes

**Adiar o piloto. Já cabe pedir uma conferência somente de leitura dos dois ambientes.** A preparação foi local. Nenhuma etapa operacional abaixo está autorizada. A correção de cache está em `2cc99132aa8e5014666e37c114d8475b9c0083f2`. [Provas e alcance](../../../tests/plat02/final-04c/readme.md).

## Quem pode voltar a escrever

Preencher em ambiente privado, sem registrar identidades, arquivos ou credenciais no Git. **? = desconhecido** em todas as colunas. Repetir por dispositivo e incluir Xerife, ausentes, integrações e outros escritores do serviço no controle da janela, mesmo fora da mesa piloto.

| Pessoa | Versão inicial | Formato, origem e escopo | Perfil recuperado em cópia | Salvamentos relidos | Pendências conciliadas | Pacote verificado | Atualização e via | Reabertura e dados | Versão final |
|---|---|---|---|---|---|---|---|---|---|
| P01 | ? | ? | ? | ? | ? | ? | ? | ? | ? |
| P02 | ? | ? | ? | ? | ? | ? | ? | ? | ? |
| P03 | ? | ? | ? | ? | ? | ? | ? | ? | ? |
| P04 | ? | ? | ? | ? | ? | ? | ? | ? | ? |
| P05 | ? | ? | ? | ? | ? | ? | ? | ? | ? |
| P06 | ? | ? | ? | ? | ? | ? | ? | ? | ? |

**Primeira passagem.** 1.4.9 é uma observação antiga em uma máquina, sem atribuição a qualquer linha. As [referências Git verificadas](../../../tests/plat02/final-04c/audit.json) compartilham identificador, chave pública e instalação passiva do atualizador. Em `v1.4.9` há `downloadAndInstall` sem o módulo de segurança atual. Em `v1.4.10` há progresso, recibo e verificações gerais. No teste local com marcador do Depósito a 1.4.10 deixa prosseguir mesmo após logout ou troca de conta. Nenhuma das duas exige a versão autenticada como a candidata. A [assinatura histórica](../../../tests/plat02/final-03c-2/) da distribuição anterior não comprova a aceitação de um novo pacote. Ver também [1.4.9](../../preparacao-149/15-publicacao-oficial-149.md) e [1.4.10](../../com22a-privacidade-privilegios/12-publicacao-oficial-1410.md).

1. Identificar por evidências concordantes versão do binário, arquitetura, procedência, caminho, instalador, escopo, desinstalador, conflitos e perfil. Para cada origem encontrada, ensaiar antes em instalação isolada equivalente com dados sintéticos, o mesmo caminho de atualização, autenticação do pacote, restauração e reabertura. Sem ensaio válido, manter sem escrita.
2. Para NSIS x64 por usuário confirmado, preferir a primeira passagem assistida. Salvar, reler e conciliar no cliente de origem. Proteger também documentos avulsos e rascunhos. Com processos do perfil fechados, copiar Roaming, Local/WebView2 e arquivos externos necessários, inventariar e ensaiar restauração preservando original e permissões. Guardar fora da instalação, sob controle do titular. Cache genérico não comprova recuperação.
3. Sob manutenção, conferir versão, origem, hashes e assinatura com a chave oficial independente do manifesto. Usar o NSIS aprovado sobre o alvo compatível, uma vez, mesmo titular e caminho. Parar em elevação, conflito, destino diferente ou resultado incerto. Conferir processo, Registro, executável, versão, acesso e dados após reabrir. Distinguir abertura automática, oferecida e manual. Só então liberar escrita. Não reinstalar no escuro ou presumir downgrade de perfil.
4. MSI exige caminho próprio de migração e prova de preservação. Portátil exige localizar e exportar dados e ensaiar importação separada. Origem incerta fica isolada até classificação. Sem sobreposição NSIS nesses casos. A via automática antiga precisa de prova própria se escolhida.
5. Entre clientes corrigidos a [retomada 04B](../../../tests/plat02/final-04b-retomada/readme.md) demonstrou B1–B8 com assinatura QA, backup, bloqueio por pendência, entrega real ao NSIS e reabertura. 1.4.11 e 1.4.12 foram sintéticas. O código numérico ausente do intermediário B não exige repetição. A revisão nova exige renovar a prova dos bytes entregues.

## Banco e distância até o destino

| Referência | O que se sabe | O que falta |
|---|---|---|
| Homologação hospedada | [Bootstrap e histórico próprios](../../com09-com12-acoes-reacoes/03-validacao-postgresql17-e-preparacao-homologacao.md), depois [COM-14](../../com14-persistencia-mira/12-1-persistencia-interrupcao-mira.md) com versões gerenciadas próprias. | Estado atual desconhecido. Comparar objetos e diário. Tratar lacunas em plano próprio ensaiado em clone. Nunca impor o diário de Produção ou presumir que faltam os objetos de uma linha ausente. |
| Produção hospedada | [COM-22A B](../../com22a-privacidade-privilegios/17-implantacao-b.md) documentou 38 → 39 em 14/12, última `20261214112618_com22a_b`, nove relações Realtime, fichas fora. | Reconfirmar destino, todas as linhas, conteúdo e catálogo. Parar em divergência sem explicação, prefixo parcial ou objeto órfão. |
| Laboratório | [HIST-02](../12-hist02-homologacao-historica.md) consolidou 94 critérios com dependências anteriores à primeira unidade, cinco DDLs recuperados, ACL e guardas autênticas. Aplicação direta via pg, sem diário da CLI. [DEP-02](../14-dep02-homologacao-migracoes.md) exercitou a CLI 3.4.0 até 45. | A [conferência local](../../../tests/plat02/final-04c/audit.json) casa os blobs das 39 com os mapas 12, 14 e COM-22A 18. Os nomes conciliados 20–28 só entram na cópia operacional. A serialização do diário local difere da histórica já antes de 36. Não exigir o agregado do laboratório no destino. |

**Próxima leitura proposta.** Confirmar separadamente o projeto pretendido com o proprietário. Usar contexto somente leitura, consulta limitada e resultado sanitizado por ambiente. Sem RPC de negócio, dados de ficha, contas, tokens ou conteúdo dos objetos.

- Identidade do projeto, versão PostgreSQL e disponibilidade de recuperação pelo plano de controle. Em `supabase_migrations.schema_migrations` comparar em ordem versão, nome, quantidade e digest dos comandos na mesma serialização do histórico de cada destino. Investigar individualmente discrepâncias, inclusive 20–28. Comparar também o catálogo.
- Metadados filtrados de `pg_proc`, `pg_trigger`, `pg_event_trigger`, `pg_class`, `pg_policies`, `pg_attribute` e publicações. Conferir assinaturas e hashes das definições, donos, privilégios efetivos, search_path, RLS, COM-22A, gatilhos e sua ordem, JSONB, precisão de criação/revisão, objetos PLAT-02 preexistentes e sinais. Comparar com o [inventário](../13-inventario-implantacao.md).
- Somente agregados pertinentes, quando as relações existirem. Contar vínculos inválidos, pendências, combates, custódia divergente, controles existentes, volume de arquivos e sessões de escrita ou espera. Sem identificar usuários. Provar drenagem, suporte ao cabeçalho e restauração em etapa posterior. Uma leitura sem atividade não prova fechamento.

### Ordem testada e proposta de registro

O [mapa 14](../14-mapa-migracoes.tsv) fixa as entradas e suas transformações. Depois das 39, aplicar futuramente cada unidade operacional na ordem abaixo, sem tráfego entre elas. Na [contraprova](../14-atomicidade.md) A integral deixou 29 DDLs e histórico em 39. Nas seis cópias retirar apenas `begin;` e `commit;` externos, preservando LF, validar digest e inversão pelos offsets. Não editar fontes nem reutilizar timestamps de laboratório por conveniência.

| Ordem | Dependência e finalidade | Confirmação para avançar |
|---|---|---|
| 39 | Histórico conciliado e guardas COM-22A | Plano sem pendência histórica, catálogo da base e recuperação testada |
| 40 A | 39, custódia e estoque | Controle e RPCs definidos, zero adesão |
| 41 A2 | A, inventário pessoal | Projeções e titularidade coerentes |
| 42 B | A2, integração | Contratos e guardas de integração presentes |
| 43 B2 | B, continuidade | Escritores de domínio e consulta do autor conferidos |
| 44 C | B2, correções integradas | Âncoras e definições corrigidas |
| 45 RET-01 | C, perícias inclusive fora da mesa piloto | Par, selo e cálculo preservados, inclusive avulsas e sem depósito |
| Após 45 | [revisao.sql](../final-02/revisao.sql) seguido de [guarda.sql](../final-03a-1/guarda.sql) na mesma transação | Revisão crescente, identidade de criação e comparação de NPCs. Confirmar diário junto com DDL |

[FINAL-03A.2](../../../tests/plat02/final-03a-2/cases.cjs) e [03B Tauri](../../../tests/plat02/final-03b-tauri/cases.cjs) executaram a última dupla por SQL direto. Propor **uma unidade adicional atômica** com os dois fragmentos exatos em ordem e delimitador LF registrado. Vincular no manifesto os blobs e SHA-256 individuais de audit.json, revisões `9f62ca3` e `b6a16f2`, offsets, digest composto, versão gerada e hash dos comandos registrados. Nenhum prefixo novo foi criado. Gerar nomes futuros pela ferramenta aprovada em área separada, conferir unicidade crescente e congelar o conjunto qualificado. Excluir alternativas experimentais DEP-03B.

Em clone isolado antes de qualquer implantação, repetir a sequência operacional completa com os nomes definitivos. Injetar falha de guarda, entre fragmentos e no registro depois do DDL. Exigir catálogo e histórico idênticos ao último ponto confirmado. Em sucesso, uma entrada por unidade, plano vazio ao fim. Em **cada linha** comparar plano unitário, código, definição, permissões e diário por conexão independente. Se perder resposta, manter fechamento, reler ambos e só avançar do último ponto íntegro. Sem repetição cega, repair, alteração manual do diário ou reversão parcial por `reverter.sql`.

## Janela proposta, condicionada a aprovações separadas

| Etapa | Pré-condição e ação | Confirmação | Parada e recuperação |
|---|---|---|---|
| Qualificação | Ensaiar fechamento, retorno antigo, restauração cronometrada, migração e clientes em clone. Em seguida homologar separadamente no destino de teste autorizado. | Cenários de falha contidos, custo dentro da janela, perfis e banco recuperáveis | Descartar clone comprometido. Sem equivalência ou recuperação, adiar Produção |
| Preparação | Congelar pacote e escritores. Concluir salvamentos, entregas e conciliações nas contas autoras ainda no sistema antigo. Proteger perfis antes de atualizar | Checklist por dispositivo, sem resultado incerto | Preservar rascunho e evidência. Dar suporte ao autor antes do corte |
| Fechamento | Antes da primeira mudança, isolar API, Storage, acesso direto, pools, automações e sessões anteriores. Drenar filas e conexões. Manter só operadores autorizados | Tentativas antigas recusadas inclusive após renovação. Cópia consistente protegida do banco, Auth necessário e arquivos reais do Storage, inventário, hashes e restauração isolada conferidos | Se falhar antes de mudar, reabrir apenas a base anterior íntegra. Sem fechamento comprovado, redesenhar contenção |
| Banco | Reconfirmar o destino e executar a ordem acima na janela fechada | Diário, catálogo, cache de API renovado, testes de leitura e escrita autorizados em escopo controlado | Conter qualquer prefixo. Antes de novas escritas, restauração coerente do conjunto ou correção adiante ensaiada |
| Clientes | Atualizar sob fechamento e permitir acesso seletivo só a escritores comprovados. Testar também mesa sem Depósito | Perfil, JSON, rascunho, sessão, revisão e salvamento preservados. Antigo e dispositivo ausente continuam impedidos | Isolar o dispositivo, preservar cópias e diagnosticar. Se falhar contenção transversal, manter fechamento global |
| Uma mesa | Nova decisão. Administrador confere e provisiona somente a escolhida, fechada. Xerife libera depois de leitura independente | Controle único, estoque inicialmente vazio, inventários pessoais intactos, prova curta abaixo | Suspender operações, conferir recibos e reconciliar. Depois de novas escritas, preservar deltas e evitar restauração que perca confirmações |
| Retorno | Conferir outras mesas e abrir uso aos compatíveis, mantendo bloqueio de retorno antigo | Sem regressão de acesso, revisão, perícias, duplicação ou perda | Suspender no primeiro desvio, preservar fatos e requalificar antes da retomada |

**Por que fechar.** Na [estratégia C](../16-estrategia-transicao.md), antecipar um cliente escritor em 39 pode introduzir uma representação que um antigo apaga. Expor o banco primeiro admite prefixos incompatíveis. RET-01 atinge o segundo dado de perícia e o selo mesmo sem provisionamento. O servidor pode rejeitar uma gravação sem corrigir o cálculo do cliente. Aviso, versão declarada e bloqueio apenas na interface não contêm antigos. A cobertura técnica de todos os caminhos de escrita e do retorno tardio ainda precisa de demonstração. Se inviável, deliberar e requalificar uma contenção prévia antes de avançar. Proteger também edições avulsas contra alternância de versões.

Conferir na linha final RLS de mesas e fichas, leitura restrita por vínculo, `plat02_criacao_ficha`, `zzz_plat02_revisao`, `plat02_cas_npcs`, `plat02_saida` e `zz_plat02_projecao` ativos. Exigir `x-plat02-revision` no PATCH autenticado que altera inventário vinculado, inclusive via gateway e CORS. Testar conflito sem perda e nova criação com mesmo UUID. Conferir nove relações esperadas, fichas fora, `mesa_combate_sinais(mesa_id,revisao)` e releitura autorizada. Comparar outra mesa sem adesão, tradicional, 6B e COM-18 conforme o escopo real.

### Artefatos e autorização

- Hoje a candidata ainda declara 1.4.10, já usada. Escolher versão inédita e coerente em npm, Cargo, locks e configuração. Renovar prova QA de build limpo, assinatura automática, manifesto, hashes, atualização instalada e persistência do cache corrigido. A [FINAL-04A](../../../tests/plat02/final-04a/readme.md) qualifica o processo anterior. A assinatura do atualizador é distinta de Authenticode.
- Só depois de aprovação, integrar a revisão testada, criar tag `v<versão>` e conferir que aponta para o mesmo commit da main efetivamente compilada. O [workflow](../../../.github/workflows/release.yml) é manual no repositório oficial em main. O checkout não seleciona a tag pelo nome fornecido. A guarda COM-16 existe, o marcador local está ausente. Conferir de novo no commit autorizado.
- A assinatura oficial depende de autorização própria. `-SkipPublish` gera e valida com CLI 2.12.4 local e nativo fixado, plugin 2.14.1, chave da configuração, `requireSignedVersion`, `Update::verify`, versão autenticada e plataforma única `windows-x86_64-nsis`. Conferir nome e URL versionada do repositório, assinatura incorporada ao latest.json e SHA-256 dos três arquivos finais.
- `-WorkflowDraft` depende de sucesso e recibo com identidade e hashes. Reconfere antes de `gh release create --verify-tag --draft`, primeira transmissão dos ativos. A existência da tag não compara seu commit. Revisar o rascunho e validar os mesmos bytes antes de autorizar distribuição. A publicação pública pode atingir pessoas fora do piloto. Definir alcance e contenção antes de disponibilizar o pacote. Distribuição, provisionamento, liberação e expansão exigem decisões distintas.

### Prova futura de uma unidade

1. Sob autorização específica, conferir estado anterior e uma mesa testemunha. Sem combate, controle anterior, fonte concorrente, entrega, recarga ou luneta pendente. Conferir COM-18, membros, titulares, tokens, fichas, IDs, quantidades, vínculos e versões. Exigir mapa revisado idêntico à leitura atual e escritores homologados. `postgres` chama `plat02_provisionar` com referência única. Confirmar habilitado, liberado falso, versão de acesso 1 e zero transferência.
2. Xerife vigente libera por `plat02_acesso` com versão atual e UUID próprio. A e B releem. Usar item elegível, solto, único, quantidade 1, sem divisão nem fusão e desconto conciliado. A deposita pela interface, B só retira após confirmação. Usar UUID distinto por operação e versões recém-lidas.
3. Conferir A/estoque/B em **1/0/0 → 0/1/0 → 0/0/1**, mesmo ID, versão do item v → v+1 → v+2. Somar custódia uma vez, comparar projeções separadamente. Exigir dois movimentos, recibos dos autores, quantidades, destino, revisões e releitura após nova sessão. Nenhum controle, evento ou efeito novo na mesa testemunha.
4. Resposta perdida, conflito, duplicação ou divergência interrompe novas operações. Guardar UUID e marcador. Na conta autora consultar `plat02_recibo(mesa,op,false)` e reler custódia. Com autorização perdida, limitar a consulta ao estado opaco de `plat02_estado_autor`. Desconhecido exige conciliação, sem reenviar, apagar marcador ou trocar de ator. Encerramento formal é escrita separada. Se preciso, Xerife fecha acesso e administrador pausa com `plat02_disponibilidade`, referência própria e revisão atual. A pausa mantém a migração, custódia e movimentos confirmados. Reativação exige reconferência e nova liberação do Xerife.
