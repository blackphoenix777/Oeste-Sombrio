# PLAT-02 · E2E-01 · Escritores

Este adendo mantém o alcance dos inventários 07–09 e altera somente a descrição do salvamento do jogador. Os demais contratos continuam vigentes.

| Escritor | Autoridade e versão | Resultado observado |
|---|---|---|
| `dist/js/mesaScreen.js` · `savePlayerInVisit` | Titular da ficha vinculada, visita corrente e CAS com o literal de `updated_at`. Para jogador com `originalChambers` e 6B confirmado na mesa, preserva na mesclagem as chaves do cilindro a partir da releitura remota, inclusive a ausência de chaves. | Nome aceito com e sem COM-18. Projeção SQL `campos_cilindro` idêntica. Alteração direta incompatível recusada pelo servidor. |
| Mesmo escritor sem adesão ao 6B | Sem mudança na rota anterior. As proteções de inventário, saldo e períodos continuam dependendo do regime. | Mesa sem provisionamento, tradicional protegida e pausa. Nome salvo. Tentativa de apagar inventário protegido recusada. |
| Protocolo especializado do 6B | Continua responsável pelas mudanças do cilindro. A alteração não altera a resolução de condições nem concede escrita. | Sem alteração de RPC, gatilho ou permissão. Provas funcionais anteriores mantidas no seu escopo. |

O formulário pode produzir valores padrão ao abrir um documento esparso. Uma gravação comum não deve materializar essas diferenças sobre o estado de 6B. Mudanças legítimas do cilindro continuam exigindo a operação específica. Se a foto de base divergir em campo livre, preservar o rascunho, reler e conciliar antes de salvar. Uma intenção sem comprovante continua bloqueando a atualização.
