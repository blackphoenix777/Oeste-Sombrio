# 18 · Privilégios e alcance

## Como auditar

1. Usar inventario.cjs no laboratório, depois de completar os dois catálogos. Ele reaplica o extrator de 17 em cópia temporária com os novos schemas, normaliza por tipo e assinatura, compara as chaves da linha reproduzida com o TSV histórico e exige nenhuma remoção de entrada. O corpo de db1.guarda é o único corpo anterior substituído no catálogo.
2. Ler 18-inventario-escritores.tsv por chave. direto e efetivo_transitivo são posteriores. direto_17 e efetivo_17 são anteriores. O delta usa a primeira categoria aplicável entre nova, corpo, ACL/alcance, dependência e mantida. Alterações na ordem de exibição também podem produzir diferenças textuais. A classificação de efeitos por fonte é conservadora, não resolve todo SQL dinâmico nem substitui a revisão humana individual.
3. Conferir post18.report em 18-evidencias.json. Cada linha traz assinatura, classe anterior e cinco booleanos de EXECUTE mais USAGE na ordem anon, authenticated, service_role, authenticator, db1_exec. post18.tables mede DML efetivo de tabela e de coluna. post18.leaks verifica uso de funções internas para os quatro primeiros papéis. delta18.roles documenta SET ROLE. Acesso de conexão privilegiada não se reduz a essa lista.
4. No TSV, positivo_previsto e negativo_previsto são requisitos. A coluna prova qualifica apenas a dimensão de parecer. APROVADO por ACL não é execução com parâmetros de negócio. Nos adaptadores, o par exercitado tem escopo limitado ao subcaso da matriz. Usar a matriz para diferenciar rejeição estrutural de recusa de autoridade. INCONCLUSIVO para análise de catálogo sem bateria individual.

## Revogações e concessões

| Alvo | Mudança | Justificativa e verificação |
|---|---|---|
| public | DML, TRUNCATE, REFERENCES, TRIGGER e criação restringidos para PUBLIC e papéis de aplicação | Evitar substituição direta. SELECT continua sob política histórica. Zero DML de tabela e coluna no recorte consultado |
| Funções públicas | 53 de 80 assinaturas antes disponíveis ao autenticado restringidas, 27 leituras preservadas por ACL | Lista explícita com sobrecargas no SQL. Um par de chamadas de plat02_acesso e um PATCH foram confrontados com SQL direto, todos 42501 no componente |
| db1api | Remoção de USAGE e EXECUTE do testemunho e das antigas entradas | A fachada nova usa a consulta histórica por corpo fixo. A leitura completa exige vínculo |
| db2 e db2api | Livros e passagens privados. Execução autenticada na fachada | 57 entradas. Funções definidoras com search_path vazio. Manter os donos administrativos das funções manuais como risco até reduzir e provar privilégios |
| db1_exec | Uso dos schemas necessários, adaptadores cmd_*, iniciar, concluir, SELECT de tokens, execução histórica e auxiliares 6B. Herança de authenticated sem SET nessa direção | Encadear funções invocadoras com política real. O cliente não recebe db1_exec. 43 das 53 assinaturas restritas continuam alcançáveis pelo executor. A herança precisa ser revista para cada alteração de grant |
| xerife_6b | Revogação de auxiliares de mutação por nome e resolução das assinaturas encontradas | Presença e rolagem exercitadas. Demais operações sem prova por sobrecarga |
| authenticator | Perfil db2api e perfil public para leituras e testes legados | O 406 PGRST106 do cliente 1.4.10 na fundação mede rota. A prova SQL 42501 independe do roteamento |
| Auth e Storage | Exceções de serviço por identidade de conexão, fase, gatilho e recurso | Cadastro e perfil derivado. Storage ainda precisa da validação de linha e reserva. Não há alteração física das políticas históricas F1/F2 |

## Passagem e dependências

A guarda requer sessão de ingresso authenticator, passagem DB1 e registro db2.execucao na mesma transação e ator, propósito terminal ou de mutação e correspondência da borda. Os 167 pares de comando e relação constam em post18.edges. Em gatilhos aninhados a verificação percorre db2.derivados. A tabela post18.audit agrega eventos da guarda por comando e relação. Ela conta instruções, inclusive as que afetam zero linhas. Não é um comprovante por linha. Recibos, leituras independentes e verificações de estado medem o resultado.

Há alvos que autorizam INSERT, UPDATE e DELETE quando o corpo histórico só exerce parte deles. A travessia recursiva comprova alcance possível a partir do comando, sem demonstrar a origem imediata de cada gatilho. Não há prova de mínimo privilégio em todas essas arestas. As notificações diferidas COM-22A são drenadas dentro da passagem e restauradas como diferidas. O operador supabase_admin é exceção explícita de instalação e de fixtures. O modelo não protege contra sua tomada, superusuário comprometido ou operador que controla credenciais de serviço.

F1/F2, as 39 migrações e as seis unidades do mapa 14 permanecem como na base. A conferência abrange owners, funções definidoras e invocadoras, ACLs padrão, sequências, herança, políticas, views, gatilhos, cascatas, serviços e publicação. O catálogo local não demonstrou capacidade hospedada, integradores externos, rotinas futuras nem todos os efeitos de um pool reciclado. Ver delta18.sched, views e roles. Não há revisão manual conclusiva das 1.008 entradas.

## Sinal e privacidade

As nove relações de domínio são eventos_mesa, itens_entregues_pendentes, mesa_6b_aberto, mesa_6b_instancia, mesa_combate_sinais, mesa_mapa_sinais, mesa_token_status, mesa_tokens e mesas. A publicação técnica de realtime.messages é separada. Fichas continuam ausentes. Em controle de disponibilidade o membro observou um evento contendo apenas mesa_id e revisao. O externo inscrito observou zero. Não se extrapola essa prova para as outras oito relações.
