# 18 · B06 e a fotografia de regime

## Contrato experimental

POST rpc/fotografia no perfil db2api exige sessão real, protocolo 2, UUID de visita, mesa e ficha opcionais. A resposta de db2.contexto é produzida no banco. A identificação do laboratório é PLAT02-DB2-LAB. A tabela privada db2.servico fornece geração e segredo aleatórios por montagem. A resposta inclui um identificador novo de leitura, prazo de até 90 segundos limitado pela sessão e JWT e resumo SHA-256 do vetor JSONB com o segredo e a resposta. A construção é experimental. Não houve certificação criptográfica, atestação de binário ou custódia hospedada da chave.

| Evidência positiva | Como interpretar |
|---|---|
| servico, revisao, geracao, protocolos, ret, fase, epoca | A presença do bloco 03-DB2 e a leitura do estado antecedem a emissão. Época decimal em texto |
| ator, sessao, papel, autoridade, titular | JWT validado na admissão DB1. A autoridade combina pessoa, recurso, vínculo, papel, mestre e geração. Uma ficha indicada deve ser própria e pertencer ao escopo |
| mesa, ficha, revisaoFicha, atualizada, revMesa | UUIDs, resumo da linha, timestamp PostgreSQL textual e xmin local. Não passar por Date de milissegundos ou Number para CAS de bigint |
| provisao, custodia, coletivo, acesso, estoque | Ausência confirmada por consulta do controle. Pausa mantém provisão. Combate pode suspender a liberação. Nenhuma dessas consultas provisiona |
| individual6b, com18, automacao, revAutomacao, combate | Flags e revisão vêm de tabelas históricas e da função de combate. COM-18 sem 6B é recusado |
| capacidades, ate, visita, leitura, prova | A indicação de fase não equivale à concessão de licença. Terminal e efeito novo passam por admissões separadas |

O escritor comum valida prova, sujeito, sessão, validade, fase e época. Adquire a trava do UUID, relê o contexto com bloqueios e compara o conteúdo antes de aceitar efeito novo. O recibo existente passa primeiro pela validação de identidade, termos e papel. O terminal usa a época e a autorização corrente, sem a prova de fotografia do escritor comum. Consultas não renovam licença. Um cliente com versão falsa, 404, PGRST202, PGRST106, canal ativo ou cache antigo não ganha acesso por esses fatos.

## O que continua desconhecido

O teste confirmou recusa de protocolo 77, alteração do documento, sessão cruzada, falta de licença, revogação, época anterior, CAS vencido e mudança de disponibilidade. O resultado da consulta em mesa recém-criada mostra ausência, o da mesa pausada aponta pausa e o do combate sem estoque distingue COM-18 e 6B. Não foram injetados todos os atrasos, serviço parcialmente instalado ou transições de autoridade dentro da mesma janela.

A lista de capacidades é grosseira por fase. Não discrimina todas as famílias, especialmente COM-21. O valor catalogo depende do marcador da montagem. Não é uma prova contínua de cada dependência. xmin não é um contador de negócio persistente. Leituras de linhas ausentes, concorrência de criação de controle e refresco da fotografia exigem mais ensaios. Não existe um atestado funcional de base anterior para o consumidor. Tratar resposta desconhecida como impeditiva de escrita. Não inferir adesão a partir de ausência de rota ou resultado local.
