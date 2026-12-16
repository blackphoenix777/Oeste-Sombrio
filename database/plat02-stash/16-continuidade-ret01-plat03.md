# DEP-03A.3 e .4 • Continuidade de RET-01 e PLAT-03

## RET-01 vigente e limites

[Representação](09-retreino-representacao.md), [consumidores](09-consumidores.md), [skill-progression.js](../../dist/js/rules/skill-progression.js) e [RET01-pericias.sql](migracoes-candidatas/RET01-pericias.sql) separam 18 perícias gerais e três de combate. A lista de ocorrências é a referência. Preservar também os leitores de evolução, reação, descanso, iniciativa, orçamento, defesa, ataque e ofício. O cilindro 6B é outra projeção.

| Nível | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Faces | nenhuma | d4 | d6 | d8 | d10 | d12 | d12+d4 | d12+d6 | d12+d8 | d12+d10 | d12+d12 |

A leitura conserva a multiplicidade. Um d12 antigo ou escalar inequívoco vale 5. Booleanos textuais históricos nas faces antigas e combinações não canônicas legíveis continuam distinguíveis. Não inferir segunda ocorrência ou converter por soma. Conflito entre escalar e face, tipo inválido ou dupla incompleta isola o documento. Não consumir semana nem recalcular silenciosamente. Não há como reconstituir uma ocorrência perdida sem evidência independente.

Em 45, ret01_guardar cobre inclusão e alteração de dados de fichas, mesmo sem stash. Em mesas procura a imagem anterior por mesaNpcId em npcs_mesa ou instanceId em cena_ativa. O laço percorre os itens **novos** em array e compara data. Ausência de uma linha, substituição do contêiner, identidade repetida e exclusão seguida de recriação não recebem por isso uma prova geral de intenção. ret01_validar condiciona parte das verificações à existência de slot ou selo. Uma redução formalmente bem representada não comprova a vontade do usuário.

### Proposta de alteração intencional

| Pedido | Condição e pós-imagem obrigatória |
|---|---|
| Nome, nota, imagem ou outro campo livre | Aceitar só caminhos enumerados, contra a revisão corrente. Construir o restante a partir do original, incluindo chaves desconhecidas, ausência versus null, itens, equipamento, munição, textos, vínculo, cilindro, vetor e selo. Não aceitar perícia nesse pedido |
| Evolução até 9 | Validar identidade da perícia, origem completa, regra de pontos e destino canônico. Preservar falso e selo de ocorrência já retirada. Não gravar total paralelo |
| Entrada em 10 | Comando específico com base e destino. Exatamente `-d12` e `-d12-2` booleanos verdadeiros, nenhuma outra face ativa, UUID v4 canônico em `-ret01` por ocorrência. Novo selo atribuído uma vez e recuperável por replay |
| Permanência em 10 | Mesmo par e selo, inclusive em leitura e nova gravação. Rejeitar remoção isolada, troca de selo, alias divergente ou representação textual do slot novo |
| Redução legítima | Ação deliberada com origem e alvo visíveis, autorização da regra, revisão e ocorrência atuais. Ao sair de 10 manter selo, segundo campo explicitamente falso e faces do alvo. Reentrada em 10 exige novo UUID. Rejeitar reuso da ocorrência retirada |
| Retreino | Conferir duas linhas completas, distintas, canônicas e elegíveis, base mínima, ponto transferido, teto e período. Comparar os dois vetores e a semana sob a mesma trava. Confirmar juntos ou preservar ambos e o período |
| Exclusão, ordem, cópia e recriação | Lista e IDs válidos, estáveis e únicos. Reordenação preserva conjunto e conteúdo. Exclusão nomeia ID e revisão, não se infere de omissão. Guardar geração removida contra replay. Cópia fiel preserva vetor e selo como origem, ganha nova identidade de documento sem duplicar custódia, direitos ou operações |

O selo não é credencial, UUID da operação nem versão da ficha. Conflito em qualquer componente impede mescla parcial. Releitura, rascunho separado e comparação antes de nova decisão. Aplicar as regras em ficha vinculada e sem vínculo, modelo personalizado, NPC, cena, transformações de cópia e todos os regimes, inclusive importações e gravações indiretas. A migração de escalar inequívoco só ocorre em edição explícita compatível. Documento esparso não adquire defaults por abrir e fechar.

### Avulsas e intercâmbio

Hoje [characterManager.js](../../dist/js/characterManager.js) 93–124 relê, desembrulha e valida, usa Web Locks se disponível. [lib.rs](../../src-tauri/src/lib.rs) 123–199 lê e escreve pelo IPC, inclusive escrita por fs::write. Há fallback localStorage com índice separado. Não há garantia demonstrada de CAS entre processos, troca atômica e recuperação de arquivo truncado. O ensaio T07 de JSON e cópia física não certifica um importador gráfico.

1. Propor área de trabalho compatível separada da área dos legados. Identificar formato, revisão, tamanho, digest e procedência local. Preservar original em outra cópia protegida e testar sua leitura antes de converter. Uma extensão nova ou aviso ao usuário sozinho não impede outro programa de sobrescrever arquivo acessível.
2. Abrir plano e envelope data sem alterar o original. Validar antes de hidratar, limpar controles herdados e validar dados aninhados. Tratar modelo, índice, itens e magias de gameData.js por esquema próprio. Isolar documento ambíguo ou de versão futura. Sem upload automático, recuperação por nome ou adoção de direitos contidos no JSON.
3. Salvar por identidade sob exclusão por arquivo na camada nativa, conferir caminho no diretório permitido, revisão e digest do original, escrever temporário vizinho, sincronizar, reler e validar, trocar atomicamente onde suportado e só então confirmar índice. Falta de garantia, concorrência ou disco cheio conserva última íntegra e rascunho em área separada. No navegador exigir operação transacional com índice ou cópias versionadas e ponteiro recuperável. Sem coordenação segura, só salvar nova cópia.
4. Exportar cópia fiel identificada, com verificação de reabertura e digest de bytes. Separar igualdade semântica de igualdade física. Excluir tokens, dados de terceiros, histórico restrito e marcadores operacionais. Se a autorização exigir projeção parcial, rotular como relatório não reimportável. Importar em área isolada, comparar antes/depois e pedir destino explícito. Vincular por novo comando autorizado, sem restaurar saldos ou instâncias por foto. Nunca testar retorno de versão no original.
5. Após queda verificar original, temporário e índice sem descartar versões divergentes. Proibir sincronização de foto incompatível. Arquivo externo entregue a cliente antigo permanece risco fora do banco. Se a separação não for demonstrável, reter edição do formato novo nesse perfil.

## PLAT-03 • Diferença entre envio, efeito e instalação

[Prova nativa](15-persistencia-e-recuperacao.md) e [registros](15-evidencias.json) em run e log. Na perda posterior à confirmação, o proxy viu cinco chamadas com um UUID, só uma encaminhada, quantidade 7 → 6. Reinício preservou a referência. A consulta fora da mesa com autoridade ainda vigente não a eliminou. Após visita a referência sumiu, sem arquivo observado nessa execução. Na perda antes do envio, consulta desconhecida manteve a referência e encerramento explícito terminou em encerrado e quantidade 6. A prova de arquivamento após revogação pertence a outro ensaio. Não inferir ausência de tentativas automáticas da unicidade do efeito.

### Contrato proposto durante contenção

Manter uma via de conciliação independente da permissão de novas mutações. Se a posição do catálogo não permitir servir a via com segurança, drenar antes ou adiar a janela. Nunca simular recibos em 39 ou em prefixo. Diferenciar o comprovante de negócio da expectativa nativa de instalação em update-expected.txt.

| Estado e autoridade | Operação disponível e evidência de saída |
|---|---|
| Antes de enviar | Persistir e reler marcador por serviço, conta, mesa, rota, ficha se aplicável e UUID. Falha de persistência impede envio. Hoje os termos completos estão em memória. Não reconstruir termos perdidos |
| Em voo, resposta perdida, timeout, réplica atrasada ou desconhecido | Bloquear nova intenção correlata e instalação. Consultar a origem autoritativa com o mesmo UUID. Não repetir automaticamente. Uma recusa de retry não resolve o primeiro envio |
| Autor com acesso atual | Preservar semântica de plat02_recibo com p_encerrar falso para movimento/acesso e plat02_pessoal consultar para pessoal. Fachada estrita só de consulta, sem possibilidade de trocar ação. Confirmar op, contexto, situação e releitura das projeções antes de retirar marcador |
| Confirmado, resolvido ou cancelado | Conciliar versões, recibo e efeito único. Se a confirmação existe e a releitura falha, manter referência de reconciliação, jamais debitar de novo |
| Pendente de parecer | Envio conhecido pode migrar para acompanhamento durável. Não dá crédito nem prova decisão. Manter reserva e rastreamento após atualização, sem autoaprovação. Se o corte depende do efeito, aguardar decisão antes |
| Ausente com autoridade | Só após consulta e escolha explícita, via terminal restrita equivalente a encerrar ou p_encerrar verdadeiro. Sob a trava do produtor reconferir ator, escopo, inexistência e UUID. Se chegou, devolver recibo permitido. Se ausente, gravar encerrado, impedir chegada tardia e preservar totais. Fora da fase autorizada, manter bloqueio |
| Autor revogado | plat02_estado_autor limitado a op e situacao nos casos previstos em B2 e C. Após confirmação humana, conferir sessão e referência inalteradas, persistir e verificar comprovante mínimo, só então retirar pendência. Sem estoque, recibo completo ou nova autoridade. Desconhecido sem vínculo fica bloqueado |
| Outra conta, acesso perdido sem prova ou resposta tardia | Não mostrar os dados nem remover marcador. A barreira do perfil segue ativa. Reautenticar autor legítimo ou escalar sem conceder papel artificial. Sem UUID de negócio, confrontar gravação por destino, revisão e prova própria |

Reconciliar também marcadores antigos de 6B, cena, equipamento, mira, intervenção, ferimento, ataque e painel segundo cada autoridade. reconciliar_equipamento pode inserir encerrado, reconciliar_6b_xerife insere em conjunto_operacoes e reconciliar_pedido_painel pode registrar ausência. Não expor essas rotas como consulta universal. Isolar os terminais em fase de conciliação, com escopo, auditoria e fotografia posterior. Durante congelamento estrito ficam adiados. Rejeitar duplicata com termos diferentes e demonstrar corrida chegada versus encerramento em ambas as ordens.

### Investigação estática da barreira após logout

- **Evidência** · log.after-logout mostra login-screen, manifesto e binário, depois “Há dados ou operações sem confirmação”. A inspeção posterior sem marcador não captura o instante da recusa. Abertura posterior bem-sucedida não comprova falso bloqueio.
- **Código** · [authUI.js](../../dist/js/authUI.js) 688–709 tenta descarregar notas, aguarda entrega, pode persistir arquivo e acionar saveToStorage antes de signOut. [authSession.js](../../dist/js/authSession.js) 13–40 e 76–95 limpa identidade e timer, invalida visita, reinicia stash em eventos e desmonta canal. Não zera os conjuntos privados de [updateSafety.js](../../dist/js/updateSafety.js). observeSave identifica destinos, admite falha por conclusão fora de ordem e exige confirmação posterior apropriada. observeFetch mantém operações até conclusão do corpo, com tratamento próprio para Auth, rejeições reconhecidas e quatro rotas PLAT-02 rastreadas.
- **Inferência limitada** · [updater.js](../../dist/js/updater.js) 81–148 usa a mesma mensagem nas fases saving e ready, inclusive erro ao registrar expectativa. Unknown transport tem mensagem específica. confirmSaves espera promessas até 30 s e chama assertSafe. Há outra verificação depois do recibo e antes de install. A tela inicial e o download não provam repouso na segunda verificação.
- **Hipóteses concorrentes** · falha por destino ou cache em memória, conclusão tardia, timer, notas, upsert, entrega, conflito de cena, arrasto/token, stash ocupado, outro prefixo ou outra conta, mira em sessionStorage, modal, mudança de visita, timeout ou falha nativa ao gravar expectativa. Nenhuma foi isolada.
- **Prova futura** · correlacionar em relógio monotônico logout, último salvamento, callback Auth, mudanças de visita, contagens por categoria e geração, resultado do recibo nativo e de cada predicado nas duas barreiras. Registrar somente códigos e IDs opacos. Repetir repouso limpo, uma causa por vez, inversão de callbacks, reentrada e troca de conta. Bloqueio legítimo tem predicado material ativo. Falso bloqueio exige prova independente de repouso, todos os destinos confirmados e recusa reproduzível por estado residual ou classificação errada. Sem correlação manter inconclusivo.

### Travessia entre versões

**Proposta para decisão do proprietário** · excluir do caminho normal a travessia de incerteza viva. Provar que o fluxo suportado impede a entrega ao instalador mesmo após download, entre verificações e em corrida com outra janela. Travar a admissão local de novos escritores, verificar diário durável e estado de repouso, vincular autorização de uso único à geração e ao pacote, revalidar na fronteira nativa e fechar caminhos IPC paralelos. Incluir assistência, segundo processo e MSI. A barreira JS atual sozinha não demonstra impossibilidade nativa. Não prometer controle sobre instalação externa forçada por administrador.

Medir zero chamadas efetivas de instalação, zero processo instalador, mesmo hash e perfil, marcador íntegro após reinício e sucesso controlado só depois de conciliar. Testar migração de comprovantes resolvidos e pedidos de parecer conhecidos. Para falha excepcional, usar fixture sintética de perfil pré-existente carregada pela versão de destino, sem burlar a barreira. Detectar referências antigas antes de autosave, entrar em recuperação, bloquear escrita e novo salto, autenticar o autor, consultar, reler e arquivar ou encerrar quando permitido. Marcador ilegível ou esquema futuro permanece preservado para suporte. Sem alteração do critério aprovada, D03.8 continua inconclusivo.
