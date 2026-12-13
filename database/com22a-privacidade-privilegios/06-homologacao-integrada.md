# COM-22A · Homologação integrada de segurança e privacidade

13/12/2026 · Windows · horários de Brasília · execução local 526dfb

**COM-22A — HOMOLOGADA PARCIALMENTE**

**S20 aprovado no laboratório. S19 reprovado para coexistência irrestrita.** A retirada eliminou os eventos de `public.fichas` nas conexões ensaiadas. A 1.4.8 continuou exibindo estado ao vivo apesar de erro da extensão Postgres Changes. A 1.4.9 continuou sem atualizar todo o formulário. A candidata sincronizou nos dois cenários com os sinais novos. **NO-GO para o corte em Produção. DEC-09 vigente.** DEC-08 preservada.

[Proposta efetivamente ensaiada](02-proposta-migracao.sql) · [Diagnósticos e controles sanitizados](evidencias-526dfb.json) · [Plano original](05-plano-homologacao.md) · [Manifesto](manifesto-sha256.tsv)

## Parecer por fase

| Fase | Resultado e aptidão para uma futura implantação |
|---|---|
| D | APROVADO no laboratório. Repetir em modo somente leitura no destino mediante nova autorização. |
| A | APROVADO após correções. Apta para planejamento de implantação separada, com conferência de D, aprovação dos fluxos de vínculo e monitoramento de conflitos. Mantém a publicação original e o risco residual. |
| F | APROVADO para os seis contratos reproduzidos. Tecnicamente apta sob condição de confirmar os hashes, a confiança no esquema public e a inexistência de consumidor externo legítimo da entrada antiga. Se houver dependência, separar essa revogação. Não aplicar F automaticamente. |
| B | APROVADO no recorte de privacidade. **Não apta para corte imediato** enquanto houver dependência da 1.4.8 ou falta de decisão explícita sobre legado e adoção. Nenhum corte real autorizado. |

## Proteção, origem e isolamento

- Branch `feature/com22a-privacy-least-privilege`, base `4d06e0281d3aacbbbd592df13e23c294f922583b`. A revisão local inclui os cinco JS do manifesto inicial, sem alteração nesta rodada. SHA-256 do manifesto anterior `fd5dc9a86c2d9c1673cad30168ebd09936e4c29170c1b76c47dad4f5ec964712`. SQL inicial `052075774c44a70b3773c82e5a3ecb7ac3256c248adf9261b836aeae8fe5a9d7`. SQL corrigido `bdd33ee5d266fbefd95a16401e37c6edc102f37348e2e46862c195c8997f7d5a`. Sem commit, push, merge em branch, tag ou release.
- Core i5-7400, 4 processadores lógicos, 18% na leitura inicial. RAM visível 8.273.864 KiB, livre 1.978.316 KiB. Paginação 7.936 MiB, uso 832 MiB. Espaço inicial livre C 10.609.291.264 bytes e F 68.051.947.520 bytes. Com o Docker iniciado houve leitura de apenas 447.384 KiB de RAM livre e 5.552.232 KiB virtuais livres. Usados limites de memória dos contêineres, clientes por etapas e nenhum build nativo. Não se encerrou programa particular.
- Aplicativo e WebView oficial fechados, sem processo com salvamento em andamento. O conteúdo não foi aberto pelo aplicativo. A verificação externa cobre estado persistido e ausência de processos, sem afirmar que jamais houve escrita interrompida. Registro HKCU e instalação por usuário em `%USERPROFILE%\Nova pasta\Dark West Character Sheet`. Perfil Local e Roaming `com.stefano.darkwest`.
- Cópias `cliente-149-plat03-fba70c` em `%LOCALAPPDATA%\OesteSombrio\backups` e `F:\`. ACL protegida para usuário e SYSTEM, decifragem DPAPI CurrentUser e validação de tamanho e SHA-256 de 644 blocos por cópia, inclusive registro e índice. 729 entradas, 642 arquivos e 87 diretórios. A primeira comparação tratou pares tipo/valor do registro como texto simples. Corrigido o leitor antes de iniciar o laboratório, ambos os campos e as contagens coincidiram. Nenhum backup substituído ou restaurado.
- Docker Desktop 29.1.3 local, sem portas publicadas, rede interna exclusiva, armazenamento PostgreSQL em tmpfs. PostgreSQL 17.12 com WAL lógico, GoTrue 2.199.0, PostgREST 14.18, Realtime 2.177.1, Node 26.13.1 em imagem storage-api 1.98.7 usada apenas como ambiente de execução. PostgreSQL iniciado às 12h16min26s, serviços e cliente ativos até a coleta às 12h34min12s. Digests e UTC no JSON. Proxy de loopback no contêiner de clientes, SDK distribuído com o projeto, sessões individuais e chave temporária de laboratório. Não se usou service_role no cliente. Sem conexão de teste a ambientes remotos.
- Backup estrutural local anterior à 1.4.9, `db.dpapi` de `prod-pre149-20261212-4c60b6`, SHA-256 cifrado `19f0176175cfa578d0b2cce9f9c559741766087df219c3133c94acc579b2df25`. Decifrado em memória. Só o catálogo seguiu ao reconstrutor. Não se enviaram linhas privadas, histórico de sessões, arquivos do Storage ou credenciais ao laboratório.
- Estrutura anterior equivalente ao recorte das 28 primeiras migrações mais composição local das sete definições estruturais de 20261212 em transação de criação do laboratório. Sem executor de migrações, escrita no histórico ou modificação dos 35 arquivos oficiais. Auth inicializou o próprio esquema vazio. Recriados os objetos de aplicação, papéis e vínculos pertinentes à autorização, funções Auth necessárias, políticas, grants, defaults, gatilho de perfil e evento ensure_rls. Não se clonaram poderes administrativos do provedor, extensões não utilizadas ou infraestrutura gerenciada. A estrutura inicial tinha zero usuários de aplicação e zero fichas. Foram cadastradas nove contas sintéticas e outra após F.
- Referências conferidas no [changelog](https://supabase.com/changelog.md) e nas orientações sobre [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [funções](https://supabase.com/docs/guides/database/functions) e [privilégios da API](https://supabase.com/docs/guides/api/securing-your-api). Os resultados abaixo são medições locais.

## D, A e F

D executado em READ ONLY. Foram registradas 227 rotinas nos quatro esquemas de aplicação, quatro políticas de fichas, RLS habilitada sem FORCE, proprietário postgres e identidade de réplica DEFAULT. Dez relações de aplicação em supabase_realtime. Para a prova de transporte acrescentou-se apenas no laboratório uma tabela sem dados privados, `lab_transport(n)`, também integrante de uma segunda publicação de controle. O JSON contém o recorte inicial, permissões, funções, relações, colunas, filtros e hashes dos diagnósticos. As chaves base, A, F, AF e B indicam base, primeira A, F sobre A, A corrigida com F e corte. A prova foi executada nessa ordem na mesma base, sem atribuir a F o resultado de B.

**Privilégios.** Inicialmente anon e authenticated tinham as oito ações de tabela, sem grant direto a PUBLIC. Depois de A, anon ficou sem ações e authenticated conservou SELECT, INSERT, UPDATE e DELETE sem opção de concessão. Nenhuma ACL de coluna ou caminho herdado/assumível residual para esses clientes. Uma concessão sintética de TRUNCATE via papel com SET e sem INHERIT fez a verificação abortar. Preservados os acessos internos. Não se alteraram defaults globais, RLS ou compartilhamento.

| Controle em transação revertida | anon | authenticated | postgres |
|---|---|---|---|
| TRUNCATE fichas CASCADE | 42501 fichas | 42501 fichas | executou |
| FK em esquema de ensaio com CREATE autorizado | 42501 fichas | 42501 fichas | executou |
| TRIGGER com função de ensaio executável | 42501 fichas | 42501 fichas | executou |
| REINDEX TABLE fichas, verificação de MAINTAIN | 42501 fichas | 42501 fichas | executou |

TRUNCATE por usuários parou em fichas. Por mesas parou em interrupcoes, portanto não conta como prova específica da ACL de fichas. O primeiro roteiro auxiliar teve erro de delimitador antes de executar as asserções. Só se considerou a repetição corrigida. LOCK exclusivo, permitido a authenticated, não foi usado como substituto de MAINTAIN.

**F.** As seis definições e os seis corpos reproduzidos coincidiram com os SHA-256 do catálogo 13, antes de F. As assinaturas, hashes e grants estão no JSON. O diagnóstico posterior mostrou seis corpos intactos e duas definições alteradas pelo caminho de busca. A fotografia de privilégios do esquema public admitia CREATE apenas de responsáveis de confiança. No destino será indispensável reconferir o namespace.

| Função | Revisão e resultado |
|---|---|
| handle_new_user() | Usa NEW.id, nome e e-mail para inserir em public.usuarios. Não deriva titular nem privilégio dos metadados. Fixado pg_catalog, public, pg_temp. Cadastro posterior com ID falso e papel declarado nos metadados resultou no perfil do ID do Auth. Renovação, logout e novo login funcionaram. EXECUTE dos dois clientes negado. |
| rls_auto_enable() | Mantido pg_catalog. SQL dinâmico para tabelas public com identificadores escapados por %I. ensure_rls habilitou RLS em tabela sintética após F. EXECUTE dos clientes negado. |
| is_mestre_da_mesa(uuid) | Caminho vazio. Consulta public.mesas e auth.uid(). Resultado falso para o ex-Xerife, verdadeiro para o novo. Preservado para authenticated e políticas. |
| iniciar_nova_sessao_mesa(uuid) | Valida helper, bloqueia fichas, altera dados e registra evento. Caminho fixado com pg_catalog primeiro. Um registro atualizado pelo Xerife. Jogador, externo, anônimo e antigo Xerife receberam 42501. |
| entrar_mesa_por_codigo(text) | Legada, devolve JSON com dados do convite e cria participação. Sem dependência identificada nos fontes avaliados. EXECUTE negado a clientes após F. |
| entrar_na_mesa_por_codigo(text) | Assinatura de convite usada pelos clientes. Caminho vazio, valida identidade e convite, insere o próprio jogador e retorna UUID. Reentrada confirmada. |

As cinco famílias de duas sobrecargas da auditoria mantiveram authenticated e não concederam EXECUTE a anon. Validação focal dos contratos e operações exercidos, sem extrapolar para toda combinação de parâmetros das 227 rotinas ou integrações desconhecidas.

## S18 · Concorrência, correções e retestes

As únicas correções da implementação nesta etapa estão em `02-proposta-migracao.sql`. O primeiro desenho foi reproduzido e substituído dentro do banco descartável. As funções de negócio e o motor de combate ficaram intactos.

| Ensaio | Primeiro resultado | Reteste final |
|---|---|---|
| SAVEPOINT, incremento do produtor anterior, RELEASE e duas edições com trigger diferido | xmin 1116 e XID principal 1115. Duas revisões | Uma revisão, inclusive com xmin 1735 e XID 1734 |
| SET CONSTRAINTS ALL IMMEDIATE, duas edições e incremento histórico | Duas revisões | Uma |
| UPDATE idêntico e transação revertida | Zero e zero | Zero e zero |
| Ficha bloqueada → mesa contra mesa → ficha | Deadlock 40P01 | Conflito imediato 55P03 na mesa e concorrente liberado |
| Participação bloqueada contra mudança do vínculo | Deadlock 40P01 | Conflito imediato 55P03 na participação e concorrente liberado |
| Alteração de mestre em paralelo à edição de ficha | Duas sessões chegaram ao rollback | Mesmo resultado sem deadlock |
| Movimento simultâneo M → N e N → M | Testado após correção | Um commit e um PT409 histórico. Após conferência e repetição controlada, dois destinos corretos |

- `com22a_sinal` deixou de confiar em xmin. `com22a_agrupar` registra o xid8 principal em `com13_integridade.com22a_ultima_revisao`, com RLS, ACL privada, uma linha por mesa e FK com cascata. `com22a_primeira_revisao` registra INSERT efetivo. `com22a_agrupar_revisao` suprime novo incremento unitário no mesmo contexto transacional, inclusive se o produtor anterior vier por último. Verificado que os produtores atuais não requerem RETURNING da atualização descartada. Zero marcas órfãs e zero publicações da tabela privada. Reavaliar se novos produtores passarem a depender da contagem de linhas.
- `com22a_identidade` e `com22a_sinal` evitam esperar por bloqueios de ordem inversa com NOWAIT, preservando a ordem por UUID. Não se aumentaram timeouts. Uma operação pode precisar ser repetida após releitura. 55P03 é uma falha de gravação a tratar, nunca uma confirmação. Os testes reproduziram intercalamentos específicos, sem garantia contra todo deadlock possível.
- Sete cenários com savepoints extraídos da suíte COM-21, executados após a correção e novamente depois de B. Reconhecimento, oferta, aceite repetido, saldo 0 e 3 do equipamento sintético, tentativa de restaurar origem obsoleta, falha de destino com reversão e operação financeira com saldo final 16,50. Adicionalmente, entrega duplicada com mesmo recibo, confirmação prematura negada, uma entrada persistida e confirmação idempotente. Sem alterar dados reais.

## S19 · Matriz de compatibilidade medida

Controladores JavaScript extraídos dos commits `cc11a182e1e154d9a8141c094dae6c1abf3593b4` e `08a41c59e8e204c970d435bc16b8a535fe9ef7d0` e da candidata local. Sessões independentes de titular e Xerife com SDK, Auth, REST e Realtime reais. Funções de tela substituídas por observadores dos valores passados ao formulário e ao visor. Leitura de mapa e combate medida nas RPCs, feed na consulta do módulo. Não houve compilação, teste gráfico integral, movimentação interativa no mapa nem equivalência binária. Sem adesão automática de mesa. Na mesma ficha, outra conexão alterou o nome e o cliente tentou gravar esse campo novamente depois de 1,8 s, antes do polling.

| Cliente | Banco inicial | Após A | Após B, com A corrigida e F |
|---|---|---|---|
| 1.4.8 | Canal OK, atualizou titular e lista, não o visor aberto. Salvou. | Mesmo resultado | **Erro de Postgres Changes apesar de live e rejoin.** Nenhuma das três projeções atualizou. A escrita ainda foi aceita. Incompatível com o corte. |
| 1.4.9 | Canal OK. Nenhuma das três projeções atualizou na janela. Conflito ao salvar. | Lista atualizou. Formulário e visor não. Conflito ao salvar. | Canal OK. Lista atualizou. Persistem limitações de formulário, visor e conflito. |
| COM-22A | Canal OK. Sem produtor geral, nenhuma projeção atualizou na janela. Gravação conflitante recusada. | Formulário, lista e visor atualizados. Gravação e releitura confirmadas. | Formulário, lista e visor atualizados. Gravação e releitura confirmadas. |

A rodada adicional com A corrigida e F, antes de B, reproduziu os resultados da coluna A. Nas nove células, ambas as contas entraram, mapa e combate retornaram HTTP 200, o feed foi lido e a reinscrição chegou a joined. A consulta do participante foi negada após a remoção e a reentrada autorizada por convite funcionou. Joined não comprova a confirmação da extensão. O conflito da 1.4.9 se refere ao campo modificado em paralelo, sem inferir falha de todo salvamento.

## B e S20 · Evidência decisiva

T titular, X Xerife original, J jogador depois removido, E externo, Y novo Xerife e A anônimo. Antes da transição de autoridade Y era externo. Para cada papel, canais explícitos de fichas, DELETE filtrado, esquema amplo e controle separado, com verificação de socket, inscrição e extensão. As letras após cada chave do bloco `s20` do JSON indicam quem recebeu eventos, com repetições. Os campos da chave indicam grupo, canal, relação, ação, etiquetas sintéticas reconhecidas, marcador de conteúdo e nomes de colunas. Não foram conservados valores de linha.

1. **Base.** Os seis papéis receberam a PK de DELETE na inscrição sem filtro e na ampla. Apenas T e X liam a ficha. O transporte de controle alcançou os seis. O controle histórico reproduz a DEC-09 sem atribuir exposição do documento ou abuso em Produção.
2. **A e F antes do corte.** T, X, J, E e Y ainda receberam o ID no DELETE. A recebeu evento sem colunas de linha após a restrição de ACL. A isolada é insuficiente.
3. **B.** A lista de relações, filtros, colunas e opções foi comparada com o conjunto anterior menos fichas. Dez relações originais passaram a nove, além do controle. DELETE global permaneceu ativo. Inalteradas as opções das publicações alheias e a identidade DEFAULT. O SQL também bloqueia o corte se faltar proteção de revisão ou se existir outra publicação de fichas.
4. **Depois do corte efetivo.** Conexões antigas mantidas, novas conexões abertas, sessões autenticadas renovadas e segundo grupo desconectado e conectado de novo. As subscrições específicas da relação retirada não tiveram confirmação válida. Canais de esquema e transporte continuaram operantes. Zero eventos de fichas observados após o corte nos grupos ensaiados. T e Y leram a ficha após troca de Xerife. X, J e E não a leram. A recebeu 42501.
5. **Prova final.** INSERT e DELETE de controle alcançaram os seis papéis nos dois grupos e dois tipos de canal, totalizando 48 entregas positivas. Houve remoção autorizada direta, exclusão de conta com cascata e exclusão revertida após forçar os gatilhos. Nenhum marcador privado de ficha e nenhuma chave de ficha no conjunto final. Os sinais de atualização com dados continham apenas mesa e revisão. Uma tentativa de controle excluiu a linha antes da verificação assíncrona do INSERT. A amostra foi descartada e repetida com barreira de observação entre as operações.
6. **Limite residual.** O DELETE de `itens_entregues_pendentes` revelou o ID da própria entrega aos cinco autenticados, inclusive ao externo, sem ficha_id ou conteúdo. A exclusão de mesa também expôs chaves próprias de mesa e sinais. São riscos em relações históricas distintas. Não se constatou transporte do UUID de ficha pela cascata ensaiada. Registrar para decisão de privacidade separada, sem remover essas relações neste escopo. O teste não mediu o instante exato de propagação entre commit do DDL e atualização da configuração interna do serviço gerenciado.

## Matriz S01–S20

Resultados no escopo medido, com limitações de interface e de ambiente descritas acima. 19 aprovados e uma reprovação de compatibilidade irrestrita.

| ID | Resultado | Evidência |
|---|---|---|
| S01 | APROVADO | T leu e gravou. Troca de id e titular devolveu 42501. J não recebeu linha nem modificou a ficha. |
| S02 | APROVADO | Xerife leu a ficha vinculada. UPDATE direto em ficha alheia afetou zero linhas. Nova sessão autorizada atualizou uma. |
| S03 | APROVADO | E não leu nem alterou ficha de terceiro. INSERT próprio vinculado sem participação e RPC de nova sessão negados. |
| S04 | APROVADO | Depois de B, anônimo com transporte comprovado e sem identificador de ficha. Leitura direta 42501. |
| S05 | APROVADO | Criação, preenchimento com timestamp nulo e preenchido, três retornos de tela em adaptador. Timestamp obsoleto recusado e modal de visita anterior descartado. |
| S06 | APROVADO | Um aviso simples produziu uma passagem. Nova invalidação durante consulta retida produziu duas passagens e prevaleceu o dado atual. Edição pendente impediu sobreposição. |
| S07 | APROVADO | Exclusões diretas e por conta, lista atualizada, nenhuma linha na caixa de entregas após cascata e nenhuma entrega de evento de fichas depois de B. |
| S08 | APROVADO | Vínculo e desvínculo, SET NULL na exclusão de mesa e nenhum sinal órfão. Token único reconhecido. Token ambíguo não satisfez a condição e titular incompatível foi barrado por COM-13. |
| S09 | APROVADO | Vínculo em M, mudança para N e desvínculo geraram duas revisões em cada mesa. Escrita pelo contexto antigo afetou zero linhas. Disputa inversa recuperada. |
| S10 | APROVADO | X manteve cargo textual mestre, mas perdeu leitura e RPC do Xerife. Y ganhou autoridade. O controlador chamou invalidação 2,256 s após início do observador. |
| S11 | APROVADO | J perdeu acesso de mesa com conexão aberta. Na primeira amostra o observador terminou antes do polling. Na repetição completa a quarta leitura chamou invalidação aos 30,059 s desde o início do observador. Mantém o direito à ficha própria. |
| S12 | APROVADO | Remoção real do canal, alteração durante interrupção, renovação Auth e reconexão pelo controlador. Uma inscrição final e formulário atualizado. Sem ensaio de pane física da rede. |
| S13 | APROVADO | Resposta de recibo HTTP 200 retida, lista de Xerife atrasada, geração de visita alterada, callback de modal e guarda de mapa inválidos descartados. A leitura nova funcionou. A guarda de mapa foi exercida por predicado no adaptador. |
| S14 | APROVADO | TRUNCATE negado por privilégio de fichas para os dois papéis e permitido ao administrador. Herança assumível detectada. |
| S15 | APROVADO | FK, TRIGGER e REINDEX recusados na relação alvo, com controles administrativos positivos e sem grant options de clientes. |
| S16 | APROVADO | Hashes, ACLs, negativas diretas de RPC, helper de autoridade e convite compatível. Cobertura das sobrecargas por catálogo e operações selecionadas. |
| S17 | APROVADO | Cadastro via Auth e perfil real, login, renovação, logout, novo login e controle de evento DDL. |
| S18 | APROVADO | Retestes corrigidos de concorrência e deduplicação, sete casos transacionais, recibos, recursos e rollbacks. Conflitos legítimos continuam possíveis. |
| S19 | REPROVADO | Coexistência irrestrita após B falha para 1.4.8. A 1.4.9 não garante formulário completo. A candidata passou com os novos sinais. |
| S20 | APROVADO | Ausência do fluxo de fichas com controles positivos e verificações de cascata. Não abrange sigilo de todos os demais identificadores do banco. |

## PLAT-03 e proteção final

A worktree da PLAT-03 permaneceu na base `4d06e02`. Manifesto `8aeffe9529d325f6f60efde58ced5341e3e486f1777136203ded20a609d3ed3c`, 29/29 tamanhos e hashes. Usei cópia temporária combinada por arquivo, sem branch adicional ou consolidação no Git. Resolvidos nela sete conflitos textuais, três em homeScreen, dois em mesaScreen e dois em storage. Mantidas as guardas da COM-22A e observação de promessas, retorno de confirmação, chave de cache e barreiras da PLAT-03. inventoryUI.js já era idêntico. O ensaio carregou individual6B também.

Os testes focalizados safety e persistence usaram API sintética de loopback, perfil separado de navegador headless e política de conexão local, sem configuração Supabase oficial. Passaram pendências, ordem inversa, erro e recuperação, marcador e cache, leitura estável e escrita desconhecida bloqueada. Também passaram 13 verificações de entrega antes do recibo, idempotência, conflito de inventário, confirmação de ficha, saída com debounce, retrato, Xerife, notas, cena, mapa e invalidação. A prova de criação com backend real foi feita na candidata. A cópia temporária não constitui versão integrada homologada. Preservar essas resoluções e repetir regressões na integração definitiva. Não houve repetição do atualizador ou do MSI.

| Item | Antes | Depois |
|---|---|---|
| Versão e executável oficial | 1.4.9, SHA-256 `d83f50214fa0d76fb10d3541470690b5c3c7a0d0831825b1fc4c870aea487a61` | Idênticos |
| Identidade, diretório e registro | com.stefano.darkwest, usuário atual, zero diferenças | Zero diferenças |
| Instalação, fichas, configurações, Local e Roaming | 729 entradas, zero divergências | 729 entradas, zero divergências |
| C e F | 644 blocos por cópia, lê e decifra | Mesmo resultado |

Índice decifrado `4d44846e011052a0a5210d2b261a777b06e9ce9ac39eb85fa82908f50d96be1a` e manifesto protegido de referência `f1d402303a8e6bf95ddaea070f8e30efee0eafa47621220406d3077e384291ae`, iguais em C e F nas duas conferências. Alcance restrito a esta máquina e usuário. Logout e encerramento dos observadores, remoção dos cinco contêineres e da rede por identidade e etiqueta. Nenhum recurso Docker da etiqueta restante. Descartados banco em memória, chaves, sessões, perfil sintético, cópia de integração e pasta temporária. Docker Desktop devolvido ao estado desligado. Backups preservados.

## Decisão de transição

| Alternativa | Benefício e custo |
|---|---|
| Corte antecipado comunicado | Encurta a exposição residual. A 1.4.8 pode parecer conectada enquanto perde eventos e permite salvamento sobre estado desatualizado. Exige suporte imediato aos afetados e aceite explícito desse impacto. |
| Coexistência com prazo limitado | A melhora a releitura e F restringe chamadas. O UUID de DELETE continuou observável por terceiros autenticados antes de B. Exige data final, responsável e decisão documentada para quem não atualizar. |
| Cliente compatível distribuído antes do corte | **Recomendada.** A candidata com A foi a única a atualizar formulário, lista e visor e confirmar a gravação concorrente nos cenários com sinais. Exige distribuição independente autorizada, evidência de uso e acompanhamento dos retardatários. O risco de DELETE permanece até B. |

Planejar A após D e validação administrativa. Separar F conforme consumidores. Disponibilizar cliente compatível mediante autorização própria. Medir adoção por evidências autorizadas, inventariar integrações, avisar usuários e submeter data, exceções e suporte ao proprietário. Downloads não comprovam adoção. Antes de B exigir os dois sinais ativos, testes positivos e negativos repetíveis, plano para clientes antigos e decisão do responsável. Após B conferir serviços, conexões anteriores e novas e eventos de controle no ambiente alvo. Em falha, interromper avanço, preservar evidência e corrigir leitura ou sinal mantendo a tabela fora da oferta. Não restaurar permissões amplas ou republicar fichas automaticamente.

Nenhuma janela iniciada, versão mínima definida ou trava remota criada. Sem alteração de Produção, Homologação remota, instalação oficial, canal automático ou automações reais. **DEC-09 continua vigente até implantação e validação em Produção.**
