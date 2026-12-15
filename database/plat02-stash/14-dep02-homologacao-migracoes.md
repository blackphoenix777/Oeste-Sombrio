# PLAT-02 • DEP-02 • Homologação operacional das migrações

**15/12/2026 · GO técnico para solicitar autorização específica da DEP-03.** Os [oito controles](14-matriz-operacional.md) passaram em laboratório local com a CLI 3.4.0 e as seis cópias operacionais do [mapa](14-mapa-migracoes.tsv). O envelope integral de A deixou DDL confirmado sem histórico. A aprovação exige a [transformação reversível comprovada](14-atomicidade.md). **NO-GO para usar as fontes integrais diretamente com este executor, implantar, publicar, ativar ou reabrir operações compartilhadas.** A etapa termina aqui.

Mantida a estratégia C aprovada pelo proprietário. Suspender escritores durante toda a janela e exigir compatibilidade antes da retomada. A contenção atual não garante esse requisito. Não há bloqueador de versões novo. O parecer para o próximo laboratório não certifica clientes instalados nem concede autorização para iniciá-lo.

[Resultados sanitizados](14-evidencias.json) · [Concorrência e paradas](14-concorrencia.md) · [Manifesto](14-manifesto-sha256.tsv) · [Roteiros](../../tests/plat02/dep02/)

## Base congelada e método

Worktree plat02-stash-backend/Oeste-Sombrio, branch feature/plat02-stash-backend, limpa na entrada. DEP-01 `55184a53f8616084119716e11e96fbebee24b03d`. HIST-02 `9a2b600a688b8b5c767605546a31b344ccc904b4`, árvore `f14ffa881696b4a103495aec329216c9ecee3380`. Main local `8a82f38fddc10b550ce53809fe8339ae7e0f6c51`. Dist `8951c9b285e6545872a37019480775ca6515942b`. Candidatas `3a50daf684b994be7cfd83fc19da56db7e91eb3c`. Oficiais `58cebb071ae983dd8aec703192e025487041c472`. Versão pública de referência 1.4.10. Sem alteração funcional.

A cadeia de referência inclui [HIST-01](11-hist01-captura-estrutural.md), [HIST-02](12-hist02-homologacao-historica.md), [plano](13-dep01-plano-implantacao.md), [inventário](13-inventario-implantacao.md), [compatibilidade](13-compatibilidade.md), [riscos](13-riscos.md), [contingência](13-contingencia.md), [gates](13-gates.md) e [manifesto 13](13-manifesto-sha256.tsv). Reconferimos os 396 blobs do manifesto 13, os 20 de 12, os manifestos 07–11, COM-22A 14–16 e o manifesto histórico PLAT-03 em sua revisão. As representações CRLF documentadas foram conferidas em memória. Ver `manifestos` e `compare.additional`. As DEC-PLAT02-01 a 15, [RET-01](09-retreino-representacao.md) e [PLAT-03](../plat03-atualizador/02-implementacao-plat03.md) permanecem vigentes.

**Ferramentas.** Sem supabase no PATH. No cache npm havia 3.2.0 e 3.4.0. Usamos @supabase/cli-windows-x64 3.4.0 sob _npx/aa8e5c70f9d8d161. Validamos SHA-512 do pacote contra package-lock e SHA-256 do executável extraído contra o binário local, `8a8c5c9f630881ac2dc943236e3aa905d7336bd0e4ed3a978bad08d3def8c7aa`. Versão e ajudas reais em `cli.help`. Sem instalação de CLI. Conferidos [release oficial 3.4.0](https://github.com/supabase/cli/releases/tag/v3.4.0), [referência de db push](https://supabase.com/docs/reference/cli/supabase-db-push), [advisors](https://supabase.com/docs/reference/cli/supabase-db-advisors) e [checklist](https://supabase.com/docs/guides/platform/going-into-prod). As garantias transacionais são experimentais.

O parâmetro `--remote=` recebeu exclusivamente URI PostgreSQL de loopback, banco postgres, usuário sintético do cluster, porta 56381 e sslmode=disable dentro do laboratório. A porta 56386 só encaminhou localmente o teste de perda de resposta. Workdir fixo em plan, sem link, perfil real ou variáveis de conexão herdadas. db push com --skip-vault e --yes, sem seeds, roles adicionais ou repair. Compatibilidade verificada na execução em PostgreSQL 17.12.

**Infraestrutura.** Docker Desktop precisou de abertura normal. Após respostas 500 transitórias o Engine 29.1.3 ficou disponível no contexto desktop-linux por named pipe local. Quatro CPUs, 4.048.084.992 bytes de RAM no Engine. No host, amostra de 514.940 KiB físicos e 7.676.396 KiB virtuais livres, aproximadamente 23,9 GB livres em C e 57,0 GB em F. Execuções em série. Uma conexão inicial se encerrou durante a partida do encaminhador. A prontidão foi reconferida antes do bootstrap. Sem migração nessa tentativa.

Um laboratório `plat02dep-7a6dfc12`, com reconstruções sucessivas em armazenamento temporário e credenciais novas. Imagens locais Supabase Postgres 17.12.0.000, GoTrue 2.199.0, PostgREST 14.18, Storage 1.98.7 e Realtime 2.177.1. Slot temporário wal2json confirmado. Rede interna, único encaminhador TCP com destinos fixos em segunda rede e portas 56381–56385 vinculadas a 127.0.0.1. Gateway de visitas 56999 local. Sem pull ou acesso ao projeto hospedado.

## Reconstrução e conciliação

O bootstrap usou somente o caminho boot de hist.cjs, com as dependências sintéticas documentadas em HIST-02. Os cinco corpos vieram de 11-estruturas.json. As duas reversões de cabeçalho, dez CRLF do cadastro, hashes de corpo e DDL, ACLs e vínculos foram confirmados. A sexta função entrou na unidade 6. Antes da CLI, schema_migrations não existia. A listagem tinha zero pares e a simulação 39 pendências.

O [mapa COM-22A](../com22a-privacidade-privilegios/18-migracoes-consolidadas.tsv) forneceu os nomes conciliados nas posições 20–28 apenas nas cópias. Em três construções, 39 aplicações individuais por CLI produziram os mesmos registros e catálogos. A, F1, F2 e B oficiais executaram 25, 5, 5 e 5 comandos. Os hashes por unidade no formato PostgreSQL coincidem com [F1](../com22a-privacidade-privilegios/15-implantacao-f1.md), [F2](../com22a-privacidade-privilegios/16-implantacao-f2.md) e [B](../com22a-privacidade-privilegios/17-implantacao-b.md). Seis assinaturas, namespace, ensure_rls, on_auth_user_created, 21 referências em 19 políticas, três de Storage, 28 → 18 → 15 concessões e nove relações ao final. Nenhuma guarda substituída.

**A igualdade do agregado histórico não é reivindicada.** Usando UTF-8 do texto PostgreSQL de jsonb_agg(jsonb_build_array(version,name,statements) order by version), obtivemos `56b7e04751b4c3dc00dc96a7c473f05251ea3f49b9c2a394b9df2b4e3afdf029` em 39. O documental é `cbc9d4556b06e86405adece5b121c8adab319371677fa71339da9030505aca6b`. A diferença precede a posição 36. A [reconciliação inicial](../implantacao-mesa-p0-xerife-p02/03-reconciliacao-historico.md) documenta um elemento por arquivo nas primeiras 16. A CLI atual dividiu o primeiro em cinco e o segundo em oito. As posições [20](../com09-com12-acoes-reacoes/MIGRATION-TRACEABILITY.md) e [21–28](../publicacao-com13-com14/13-7-publicacao-oficial-148.md) também têm outra origem de registro. As projeções em memória não reproduziram o agregado exato de 35. Não inferimos todas as diferenças individuais, nem importamos ou corrigimos registros. D02.2 exige histórico local genuíno, arquivos, pares, guardas e catálogo equivalentes. Não usar seu digest para substituir o de outro ambiente.

O TSV contém SHA-256 de to_jsonb(statements)::text e do JSON compacto de statements em UTF-8. O histórico por estágio usa JSON compacto do vetor ordenado de objetos version, name, n, sha, com o digest compacto em sha. `compare.agg` traz também os agregados no padrão PostgreSQL de 35 a 45. `clean` documenta as 45 unidades, `cycles` as duas reconstruções precedentes até 39 e `fault` o percurso com falhas. Os estágios 40–45 começaram sem adesões e terminaram sem adesões. Apenas depois dos testes da sequência limpa houve provisões funcionais explícitas nessa base.

Após as assinaturas, a fotografia global teve uma relação adicional em outra publicação, `supabase_realtime_messages_publication.realtime.messages`. Isolando apenas essa chave, o SHA-256 voltou exatamente ao de 45. As duas impressões permanecem em `compare`. Nenhuma ficha publicada. Os 28 informes do Advisor estão individualizados em `security.advisor`.

## Escritores e retomada

| Caminho | Resultado no laboratório | Consequência |
|---|---|---|
| PATCH de fichas pelo titular com CAS literal, sem provisão | Compatível para nome e nota nas formas simples, esparsa e marcada, mantendo o vetor | Permanece disponível a clientes antigos, inclusive após retorno de um dispositivo. |
| Substituição de dados marcados sem segundo d12 e selo | Recusa segura PT409 com releitura intacta inclusive fora do estoque | Uma nota pode ficar sem salvar. A proteção não ensina o cliente a calcular o nível 10. |
| Web 1.4.10 com provisão | Incompatível com o segundo slot. Nome recusado por divergência de equipamento, sem alteração de selo ou nove itens | Não atribuir esse 409 à guarda de perícia. |
| Web 1.4.10 sem provisão | Salvou o nome nas três formas e conservou nota, selo e par quando presentes. Não exibiu o segundo d12. O inventário não ficou idêntico | Mescla bem-sucedida é compatibilidade parcial. Insuficiente para liberar o escritor. |
| Cliente congelado, quatro regimes | Nome aceito e projeção 6B mantida quando ativa. Pausa manteve proteção | Protocolo especializado obrigatório para alterar o cilindro. |
| Perfil novo com dois 404/PGRST202 simulados | Entrou em unprotected apesar da proteção real. Servidor recusou apagar o inventário. Com cache atual reconheceu traditional e nove itens. Com marca prévia ficou unknown | Não reabrir por descoberta do cliente. Validar catálogo, caches e RPCs reais. |

Na massa sem provisão, o legado conservou ordem e IDs, mas materializou campos ausentes, inclusive ammoMax e ammoCurrent em dois itens, e normalizou textos vazios. Na ficha esparsa materializou lista vazia. Nos dois clientes, o item sintético eq, “Velas comuns”, deliberadamente marcado como equipado, passou a false fora da proteção. O [filtro de equipamentos](../../dist/js/inventoryUI.js) exclui esse grupo e lista. O controle provisionado atual manteve o campo. Ver `pairs.json` e `readback.json` dentro de observations. Não inferir perda de uma equipagem válida nem preservação integral de qualquer documento legado.

As 67 assinaturas SECURITY DEFINER públicas executáveis por authenticated no laboratório incluem leituras e operações históricas. Oito pertencem ao recorte novo. Entre os escritores indiretos há operar_equipamento, operar_oficio_mesa, operar_6b_individual, confirmar_entrega_item, gerenciar_combate, gerenciar_mira_combate, salvar_cena_6b e gerenciar_mapas. Conferir também edição direta de mesas, NPCs e cenas, salvamento por visita, restauração de rascunhos e arquivos avulsos. [Inventário B2](06-escritores.md) e [adendo E2E](10-escritores.md). A proteção RET-01 independe da adesão. Recibos e CAS não impedem cliente antigo de voltar. Retorno de versão em arquivos locais, todos os escritores externos e instaladores continuam sem prova nesta etapa.

**Deliberação necessária antes da reabertura.** Manter a janela fechada até conter escritores diretos e indiretos, inclusive sessões existentes e retornos tardios. Uma opção é intermediar mutações por contratos versionados no servidor, retirar rotas antigas de escrita e negar escrita direta fora desses contratos. Outra é exigir sessão de escrita renovável emitida após validação confiável do cliente e revogável no servidor, cobrindo também RPCs e vínculos já existentes. Ambas exigem desenho específico para preservar autenticação, leitura de recibos e conciliação, além de tratamento próprio de arquivos locais. Cabeçalho, declaração de versão e aviso de atualização não bastam. Nenhuma dessas opções foi implementada.

## Encerramento

A última conferência de integridade após os testes manteve histórico 45 e catálogo de aplicação. Ao fim de cada ciclo houve zero sessões e objetos do Storage. O [registro de parada](14-concorrencia.md) detalha a saída 255. Contêineres e redes descartáveis removidos por identidade. Inventário inicial e final idênticos, 2 contêineres, 4 redes, 45 volumes e 10 entradas de imagem. Docker Desktop permaneceu aberto. Às 20:00:54 UTC, pasta protegida com credenciais e perfis ausente, sem ouvintes nas sete portas ou processos identificados. Sem prune.

Roteiros locais `951cdf03104342dabb557ab01b61ab700d8768b1`. O commit das evidências é identificado no manifesto. O próprio fechamento pode ser localizado por `git log -1 -- database/plat02-stash/14-manifesto-sha256.tsv`. A [reprodução](14-dep02-homologacao-migracoes.md#reprodução) exige nova autorização. Nenhum acesso de projeto remoto, backup real, chave, instalador, alteração da main ou distribuição nesta etapa.

## Reprodução

Validação offline na raiz com `node tests/plat02/dep02/validate.cjs`. Para nova execução, usar PowerShell 7 em sessão isolada, Node 24, pg 8.16.3 no cache, Chrome e NODE_PATH apontando para playwright-core. Descartar variáveis SUPABASE, PG, DATABASE_URL, DOCKER_HOST, DOCKER_CONTEXT e proxies herdados. Definir NO_PROXY para 127.0.0.1,localhost. Desativar telemetria e consulta de atualização da CLI. Verificar imagens por digest, portas, árvore e pasta inédita. Os scripts fixam a identidade desta rodada. Trocar consistentemente o identificador em cópias para outra rodada. Não apontar para recursos existentes.

Os roteiros consolidam etapas da execução. A preparação e o inventário originais foram feitos separadamente. Na reprodução, usar diretório de exportação privado vazio fora do laboratório. Executar uma linha por vez, exigir saída zero e conferir prontidão. A exceção esperada dentro de atomic.cjs é a contraprova de A, tratada pelo próprio roteiro. Interromper em qualquer outro desvio e inspecionar o prefixo antes de nova tentativa.

```powershell
. ./tests/plat02/dep02/prepare.ps1
Set-Location -LiteralPath $lab
./cycle.ps1 initial
node names.cjs
node atomic.cjs
./cycle.ps1 probe
node format.cjs
node series.cjs fault
./cycle.ps1 fault
node series.cjs clean
node suite.cjs build
node cache.cjs
node security.cjs
node suite.cjs security12 objects12 privacy12 com2112 real boundary12 writers
node suite.cjs api-c:race api-c:api api-c:smoke run:aim run:reload2 run:positivo run:server09 run:attack09
node suite.cjs ret rev absent ui-cas ui-regimes ui-work ui-extra ui-old delayed
node "$env:PLAT02_ROOT/tests/plat03/safety.cjs" | Tee-Object -FilePath safety.log
node legacy.cjs
node suite.cjs legacy14
node diff.cjs
@"
const e=require('./env.cjs')
e.db().then(async x=>{
 try {
 const a=await x.query("select dados->>'nome' label, c.mesa is not null as protected, jsonb_array_length(dados->'inventoryItems') n, dados#>>'{inventoryItems,6,equipped}' equip, dados#>>'{inventoryItems,1,ammoMax}' normalized,dados#>>'{inventoryItems,6,id}' item from fichas f left join com13_integridade.stash_controle c on c.mesa=f.mesa_id where dados->>'nome' in ('regime','nome antigo') order by f.created_at")
 require('fs').writeFileSync('pairs.json',JSON.stringify(a.rows))
 }finally{await x.end()}
})
"@ | node
node compare.cjs
node history.cjs
node end.cjs
node inventory.cjs after
if ($LASTEXITCODE) { throw 'inventário' }
Set-Content matched.txt ([datetime]::UtcNow.ToString('o'))
node pack.cjs $destinoPrivado
```

pack.cjs não exporta as credenciais. Após conferir os resultados, sair da pasta, validar caminho absoluto, ausência de links, recursos anteriores, ouvintes e processos e excluir somente a pasta descartável criada. Acrescentar ao JSON a conferência final em cleanup e a deliberação por controle em verdict. Preservar somente material sanitizado.
