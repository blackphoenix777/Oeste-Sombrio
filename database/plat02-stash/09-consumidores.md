# RET-01 • Inventário de consumidores

Levantamento anterior às mudanças, base 73b67ce e catálogo sintético após C. A referência é a sequência de levelToDice(0…10). A soma de diceToLevel sozinha não distingue combinações diferentes de mesmo peso.

| Local | Contrato encontrado | Intervenção necessária |
|---|---|---|
| rules/skill-progression, config | 18 gerais, três de combate. d12 + resto nos níveis 6–9 e d12 + d12 em 10 | Identificar a segunda ocorrência sem outro total gravado |
| skills, dice, main | Construção de linhas e seleção por valor de cada controle marcado. Eventos por prefixo | Manter valor d12 com chave própria, proteger combinações contraditórias |
| cylinder, modal | setSkillLevelByKey, retrainSkill, seleção inicial, confirmação de pontos iniciais e de evolução | Impedir colisão, validar ambos os lados antes de gastar a semana, preservar a base d4 |
| cylinder, inventoryUI, magiasUI | Profissão, fabricação, testes locais com modificadores, rolagem de equipamento e Misticismo | Manter a lista inteira de getSelectedDice e a atualização pelos eventos de mudança |
| rules/restRules, initiativeRules, reactionRules | Descanso, REM, Atletismo, iniciativa e reações passivas | Eliminar leituras limitadas a cinco faces e deduplicação da reação |
| attackPreparation, attackPreparationUI, mesaScreen | Prévia, bestiário, ataques de criaturas e dados naturais explícitos | Separar perfil múltiplo de dado fixo. Preservar precedência natural |
| storage, characterManager, homeScreen, Tauri save_character/load_character | collectState, applyState, clearForm, rascunho, envelope data, arquivos JSON e armazenamento local | Validar antes de hidratar e persistir. Evitar herança de controles na troca |
| mesaScreen, individual6B, stash, updateSafety | Mescla do jogador por campo com CAS de updated_at, gravações do Xerife e projeções protegidas, barreira PLAT-03 | Evitar mescla de dois vetores conflitantes. Não trocar confirmação por tentativa |
| rules/own6BRules, COM-18 | Contagens do cilindro têm contrato próprio, independente da perícia | Não incluir um dado de perícia no cilindro |
| calcular_orcamento_inicial_combate, defesa_jogador, resolver_ataque | Contagem de dados de Atletismo e melhor rolagem da perícia de combate | Contar ocorrências. Manter perfis fixos e a fórmula de carga histórica |
| operar_oficio_mesa, regra_oficio_vigente, teste_oficio | Captura de perfil, comparação posterior e rolagem de cada lado | Mesma lista ordenada nas duas etapas |
| plat02_pessoal, plat02b_profissao, plat02b_ficha, plat02c_retreino | Rendimento e troca de um ponto por semana | Incluir a segunda ocorrência em ambos os instantâneos. Não autorizar troca por soma equivalente |
| Escritas diretas e RPCs sobre fichas | Substituição total ou concatenação de dados, inclusive sem stash | Validar na tabela, inclusive quando o cliente desconhece o novo controle |

A aplicação não pode impor uma política de escrita a um binário antigo operando sozinho sobre uma cópia avulsa. Manter o original e usar um cliente compatível para edição. A garantia compartilhada exige o complemento no servidor.
