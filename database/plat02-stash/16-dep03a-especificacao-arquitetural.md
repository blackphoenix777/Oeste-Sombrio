# PLAT-02 • DEP-03A • Especificação arquitetural de contenção e compatibilidade

**15/12/2026 · GO exclusivamente para deliberação sobre uma futura implementação.** A arquitetura delimita autoridades, estados, sequenciamento e testes. Sua eficácia continua pendente de implementação e rehomologação sob autorizações próprias. **DEP-03 permanece NO-GO. Estratégia C condicionada. Produção, publicação, distribuição, implantação, ativação e reabertura continuam NO-GO.**

## Parecer

Recomenda-se impedir no servidor a substituição incompatível de dados, inclusive por uma conta legítima que declare uma versão falsa. Fechar todas as entradas de escrita antes da primeira alteração. Depois da janela, manter fechadas as entradas antigas de mutação e aceitar somente efeitos definidos, autorizados e validados sobre o estado atual. Preservar consulta segura, conciliação pelo autor e assistência aos dispositivos sem atualização. Para avulsas e instaladores são necessárias garantias locais específicas.

A razão decisiva é transversal. A ausência de adesão ao estoque não protege uma ficha marcada. A reconstrução 1.4.8 perdeu uma ocorrência ao salvar o nome em 39. A posição 45 recusou essa perda nas sondas, mas permitiu substituir a lista de equipamento sem provisão. A detecção por ausência de RPC falhou, sessões antigas atravessaram a mudança e a validação de pacote admitiu outro destino. Resolver somente um desses pontos deixa os demais intactos.

## Leitura dos entregáveis

| Seção | Especificação e pergunta de aceite |
|---|---|
| DEP-03A.1 | [Contenção de escritores](16-contencao-escritores.md) · alguma entrada direta, indireta ou privilegiada ainda consegue modificar dados fora do contrato? |
| DEP-03A.2 | [Descoberta de regime](16-descoberta-regime.md) · o serviço e a mesa foram identificados por evidência positiva e atual? |
| DEP-03A.3 e .4 | [Continuidade RET-01 e PLAT-03](16-continuidade-ret01-plat03.md) · é possível provar a intenção, preservar a ocorrência e resolver o UUID sem duplicação? |
| DEP-03A.5 | [Distribuição](16-seguranca-distribuicao.md) · o iniciador valida destino, alvo, bytes, versão e instalação? |
| DEP-03A.6 e .7 | [Atendimento e transição](16-estrategia-transicao.md) · há cobertura antes da posição 40 e para quem retornar depois da janela? |
| DEP-03A.8 | [Plano em 12 blocos](16-plano-implementacao.md) e [matriz de rehomologação](16-matriz-rehomologacao.md) · quais testes devem demonstrar cada propriedade? |
| Deliberação | [Riscos e decisões](16-riscos-e-decisoes.md) · quais contratos seguem vigentes e quais escolhas pertencem ao proprietário? |
| Integridade | [Manifesto SHA-256](16-manifesto-sha256.tsv) dos nove documentos |

## Limites de confiança propostos

1. **Sessão** identifica o ator. O serviço reconhece o contexto de escrita da época atual e revalida autoridade sobre cada recurso. Sessão anterior ou renovação isolada não confere o direito novo.
2. **Descoberta** informa capacidades e estado, sem conceder permissão. Desconhecido preserva rascunho e impede escrita compartilhada. Uma leitura correta pode ficar obsoleta antes do envio.
3. **Mutação** recebe intenção limitada e revisões, verifica fase, ator, escopo e invariantes sob trava, conserva recibo e gera sinal mínimo. A mudança de regime concorre na mesma ordem. A resposta perdida remete à conciliação.
4. **Persistência local** separa originais, rascunhos, documentos convertidos, comprovantes e expectativa de instalação. O banco não impede um programa externo de modificar um arquivo local.
5. **Atualização** aceita somente canal, formato, versão e bytes comprovados. Entre download e instalação exige repouso e confirmação. A assinatura do pacote não autentica o processo que depois chama a API.

A separação entre observação histórica, inferência estática, proposta e decisão pendente aplica-se a todo o conjunto. Os nomes de blocos, estados e testes são referências desta especificação, sem criar contratos aprovados.

## Base de leitura e integridade

Worktree existente plat02-stash-backend/Oeste-Sombrio, branch feature/plat02-stash-backend, limpa na entrada. Relatórios DEP-03 em `b5c7c8e0167dd2fa2373d3ba23d3bbc95dc6cb14`, pai direto do fechamento `e422faf2101419ef8f4443625bb0f5c9ac9a6a35`. Leitura integral dos relatórios 13–15, mapas e evidências locais, revisão das decisões e contratos, inspeção estática de fontes, tags e interfaces das dependências fixadas. Validação offline de integridade na referência de entrada.

| Manifesto | Entradas conferidas | SHA-256 |
|---|---:|---|
| [12](12-manifesto-sha256.tsv) | 20 | `6ab23d67e58c334e507c612ad64bbd1d6a28861abb47cdc64613d052d2910a94` |
| [13](13-manifesto-sha256.tsv) | 396 | `7bf6b6bfff37bf67273f06d2e6163843b874083c9d2d519e73180088d088fd66` |
| [14](14-manifesto-sha256.tsv) | 26 | `cd90661968ee0f5dd3349885a14e3d313977877290805d2af5230ec487c777af` |
| [15](15-manifesto-sha256.tsv) | 36 | `4e7384a6cf41c30ca42d85175a2e876627198d26ded52c4ff07672fd76498c3f` |

| Referência preservada | Objeto Git |
|---|---|
| main | `8a82f38fddc10b550ce53809fe8339ae7e0f6c51` |
| HIST-02 | `9a2b600a688b8b5c767605546a31b344ccc904b4` |
| dist | `8951c9b285e6545872a37019480775ca6515942b` |
| src-tauri | `aefc54c6e8d0dcd90729f2a28272937421e0c365` |
| supabase/migrations | `58cebb071ae983dd8aec703192e025487041c472` |
| Seis candidatas | `3a50daf684b994be7cfd83fc19da56db7e91eb3c` |
| v1.4.10 | `b2dbc5a477c01cb8d430b6358686b8b4e7700048` |

[HIST-02](12-matriz.md) permanece **94/94** funcional histórico. [DEP-02](14-matriz-operacional.md) permanece **8/8** no laboratório e nas cópias operacionais do mapa 14, com a transformação reversível, sem validar aplicação direta do envelope original. [DEP-03](15-matriz-operacional.md) mantém **1 aprovado, 2 reprovados e 5 inconclusivos**. D03.5 e D03.7 bloqueiam a passagem, assim como as provas faltantes. A revisão não reexecutou esses ensaios.

O validador histórico DEP-03 limita seu diff ao escopo 15 e deve ser interpretado na revisão de fechamento daquela etapa. Para 16, comparar o único commit ao pai indicado e os nove blobs pelo TSV, com bytes UTF-8 LF e caminhos relativos à raiz. O manifesto exclui a si próprio. Seu digest e o identificador do commit único ficam no relatório de entrega para evitar autorreferência.

Sem alteração de produto, SQL, configurações, dependências, versões ou bases históricas. Sem laboratório, compilação, instalação, serviços remotos, credenciais oficiais, backups ou publicação. Encerrar nesta especificação e aguardar autorização expressa.
