# PLAT-02 · DEP-03B.2 · Mediação e contenção

**NO-GO para avanço.** A experiência demonstra comandos legítimos e negativas reais na fronteira instalada. A ausência de equivalência para operações obrigatórias e de pares para parte das assinaturas impede a homologação. Nenhum gate histórico foi substituído. Mantém-se o parecer da DEP-03, com um controle aprovado, dois reprovados e cinco inconclusivos. R01–R19 não foram reclassificados.

## Escopo e proveniência

Worktree plat02-stash-backend/Oeste-Sombrio, branch feature/plat02-stash-backend, origem local a05b77a0eba627693f26ead780a999966f39fc0f. O manifesto de 17 tem SHA-256 52aa9b447b485b0e413b3a28b4bff29a7210a2192f2612a07190645ee781939a. A conferência de 12 a 17 usa 519 registros, seguindo a revisão de cada blob. Aplicar o validador de 17 que exige escopo fechado apenas na revisão de 17. O verificador novo considera exclusivamente o delta da etapa 18.

| Referência preservada | Objeto Git |
|---|---|
| main | 8a82f38fddc10b550ce53809fe8339ae7e0f6c51 |
| supabase/migrations | 58cebb071ae983dd8aec703192e025487041c472 |
| migracoes-candidatas | 3a50daf684b994be7cfd83fc19da56db7e91eb3c |
| dist | 8951c9b285e6545872a37019480775ca6515942b |
| src-tauri | aefc54c6e8d0dcd90729f2a28272937421e0c365 |
| v1.4.10 | b2dbc5a477c01cb8d430b6358686b8b4e7700048 |

Os relatórios 13–17, o mapa 14, DEC-PLAT02-01–15, as decisões P1–P7 e os contratos RET-01, COM-18, COM-21, COM-22A e PLAT-03 continuam como referências. P1 rege compatibilidade por efeito e protocolo. P2 rege o inventário e os privilégios. P3 limita o corte ao ambiente isolado. P4–P7 não autorizam trabalho de perfil local, salto do atualizador, distribuição ou novo gate.

## Separação de evidências

* **Histórica**. Os relatórios anteriores permanecem intactos. A homologação anterior de cada migração não qualifica novos comandos.
* **Qualificação nova**. Reconstrução de DB1 e seus dez controles no primeiro clone. Duas retomadas antes do encerramento, documentadas em 18-riscos-e-pendencias.md. A renovação pode retornar JWT idêntico no mesmo segundo com rotação da credencial de renovação. O ensaio compara tempos, sujeito e SID sem reter tokens. A mudança de JWT após 1250 ms não confere licença. O cliente legado viu PGRST106 por perfil de rota.
* **Componentes**. Clone separado para correções, diagnósticos e pares. O estado acumulado não é referência de quantidade inicial do replay. A fotografia após 45 contém a fundação pré-40 e a fronteira de 17 instalada após a última unidade.
* **Catálogo**. 933 entradas de origem, 75 novas. Comparação programática de todas as chaves. 53 restrições de EXECUTE em 80 assinaturas públicas antes disponíveis ao autenticado e 27 leituras mantidas. DML público verificado por tabela e coluna. Não se confunde o acesso efetivo calculado com o ensaio individual de cada assinatura.
* **Fronteira DB2**. 57 entradas autenticadas, com par no recorte de 28. As outras 29 estão explicitamente marcadas. Um par de formato inválido não prova negativa de autoridade. Consultar a matriz operacional.

## Resultado do replay limpo

Uma tentativa anterior foi interrompida no prefixo 3, descartada e integralmente refeita. No clone final, a prontidão do gatilho Realtime antecedeu a primeira aplicação. Corte confirmado em 2026-12-16T21:34:42.712Z. As seis unidades seguintes passaram com quatro serviços parados e dois ativos. O tempo acumulado de aplicação medido pela CLI foi 53.894 ms em 45 posições. Os dez controles da qualificação foram novamente conferidos. As seis candidatas de 18 foram aplicadas como complemento experimental.

A fronteira final produziu 68 registros em checks18 e 15 em extra18. São registros de ensaio, com várias asserções por registro. A matriz classifica 14 controles e 68 subcasos, com quadro separado de 57 entradas. Houve um controle aprovado, quatro reprovados e nove inconclusivos. Nos subcasos, 44 aprovados, quatro reprovados, cinco inconclusivos e 15 não executados. A reprodução integral dos roteiros disponíveis não cobre a totalidade da especificação.

| Controle | Tema | Parecer |
|---|---|---|
| DB2.1 | Integridade e reconstrução da fundação | APROVADO |
| DB2.2 | Fichas e RET-01 | INCONCLUSIVO |
| DB2.3 | Modelos, mesas e relações | REPROVADO |
| DB2.4 | Auth, Storage e privacidade | REPROVADO |
| DB2.5 | Inventário pessoal e coletivo | REPROVADO |
| DB2.6 | Economia, reservas e períodos | INCONCLUSIVO |
| DB2.7 | Combate, 6B, COM-18 e COM-21 | INCONCLUSIVO |
| DB2.8 | Conciliação, UUID e idempotência | INCONCLUSIVO |
| DB2.9 | Concorrência, CAS, fase e autoridade | INCONCLUSIVO |
| DB2.10 | Descoberta de regime | REPROVADO |
| DB2.11 | Privilégios e rotas antigas | INCONCLUSIVO |
| DB2.12 | Vazamento e sinais Realtime | INCONCLUSIVO |
| DB2.13 | Regressões da fundação e contratos | INCONCLUSIVO |
| DB2.14 | Reprodução, recuperação e limpeza | INCONCLUSIVO |

No HTTP e no SQL, PATCH e a chamada direta antiga de disponibilidade foram recusados por 42501. Na edição concorrente, uma escrita venceu e a outra recebeu PT409. A reserva obstou o depósito. A repetição preservou a custódia total de 31 unidades e o débito único no ensaio pessoal. A resolução COM-18 preservou os dois candidatos e o sinal de controle chegou só ao membro no par observado.

A auditoria agrupou 161 combinações de comando, alvo e evento. Das 167 bordas diretas permitidas, 51 pares distintos de comando e alvo apareceram na auditoria. Cem combinações de comando, alvo e evento não correspondiam a pares diretos. O uso observado admite gatilhos derivados. Esse retrato não justifica automaticamente cada permissão remanescente. Não foram visíveis grants de DML público nos quatro papéis consultados nem concessões efetivas das funções internas nos schemas verificados.

O último estado aferido foi fechado, época 17, histórico 45, passagens DB1 e DB2 zeradas. Nenhum objeto, arquivo ou sessão remanescente. Seis contêineres e duas redes do ensaio retirados. As portas foram liberadas, a pasta privada foi descartada e o inventário anterior foi preservado com dois contêineres, quatro redes, 45 volumes e dez imagens. A saída 255 do REST na parada consta no registro de limpeza. Não houve indicação de OOM no replay.

## Reprodução independente

Usar somente a worktree indicada e PowerShell 7 novo. O ambiente de 17 requer Docker Desktop local no contexto desktop-linux por pipe, imagens pré-carregadas com os digests do registro clean, CLI em cache com hash e integridade verificados, Node 24, pg 8.16.3 e dependências históricas já disponíveis. Reservar F:\plat02db1-74d9a1 inexistente e as portas locais 56381–56386 e 56999 livres. O ambiente de 17 limita permissões da pasta e limpa variáveis de conexão. Não reutilizar projeto real.

```powershell
node tests/plat02/dep03b2/proveniencia.cjs
node tests/plat02/dep03b2/conferir.cjs --manifesto
& ./tests/plat02/dep03b2/run.ps1
```

As duas primeiras chamadas verificam artefatos existentes sem laboratório. O roteiro faz uma execução nova. inicio.ps1 espera o gatilho do Realtime na cópia de laboratório. preparar.ps1 reconstrói a linha histórica, instala a barreira pré-40, aplica as seis posições e verifica os controles disponíveis de 17, com o décimo após limpeza. Não há mudança nas unidades. A instalação de DB2 ocorre em transação separada após a posição 45, primeiro em rollback e depois em commit. A exposição do perfil é reiniciada apenas no contêiner de teste. Não se alteram registros de migração.

As comparações antes e depois usam post.cjs, completeInventory, inventario.cjs e finish17. Os serviços são encerrados por identidade, com conferência de recursos prévios. Conferir resumo18.json, inventory18.tsv e out17.json no diretório restrito. Não copiar os demais arquivos. Após preservar os resultados saneados, na raiz da worktree executar `& ./tests/plat02/dep03b1/discard.ps1`. O descarte exige provas de limpeza e portas livres. Se uma asserção falhar, preservar o incidente, revalidar proprietário e estado antes de qualquer ação. Não reparar a história, omitir a posição nem sintetizar um certificado de término.

Os hashes do manifesto são de blobs Git. O manifesto exclui a si mesmo e registra a última revisão de cada arquivo. Os tempos, geração do serviço, identificadores descartáveis e hashes de estado de novas execuções podem variar. Reproduzir as invariantes, os 45 prefixos e o resultado das asserções. O relatório de 18 não é gravado automaticamente pelo ensaio.

## Leitura dos anexos

* [Fichas e mesas](18-mediacao-fichas-mesas.md), [domínio](18-mediacao-dominio.md) e [conciliação](18-conciliacao-ampliada.md) descrevem contratos e limites.
* [Descoberta](18-descoberta-regime.md), [privilégios](18-privilegios-e-fronteiras.md) e [inventário](18-inventario-escritores.tsv) separam autoridade, rota e efeitos.
* [Matriz](18-matriz-operacional.md), [evidências](18-evidencias.json), [incidentes e riscos](18-riscos-e-pendencias.md) e [manifesto](18-manifesto-sha256.tsv) sustentam o parecer.

**Deliberação recomendada** — manter o fechamento. Avaliar exclusivamente uma complementação da DEP-03B.2 para resolver as lacunas funcionais e repetir o conjunto obrigatório, condicionada a nova autorização. Não iniciar B07–B12, DEP-03C ou DEP-04–06. Produção, publicação, distribuição, implantação, ativação e reabertura permanecem NO-GO.
