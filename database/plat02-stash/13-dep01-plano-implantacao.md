# PLAT-02 • DEP-01 • Planejamento e congelamento da implantação

**15/12/2026 • GO para solicitar DEP-02 em laboratório. NO-GO para implantação, distribuição e ativação.**

Recomendo **transição coordenada**, com janela de manutenção, todos os escritores compatíveis antes da retomada e estoque ainda sem adesões. O corte deve ser adiado se não houver como conter clientes antigos e sessões em curso. A decisão de exigir essa transição cabe ao proprietário. A proposta não inclui bloqueador de versões, atualização compulsória implementada ou mudança de autorização.

O problema decisivo é independente da abertura do estoque. RET-01 altera o contrato de escrita de fichas, NPCs e cenas em toda a aplicação. Uma versão antiga pode perder informação em arquivo local ou ser impedida de salvar no servidor. Inverter a ordem também deixa o formato novo sem proteção no banco antigo. A [matriz de compatibilidade](13-compatibilidade.md) separa esses casos.

## Revisão congelada

| Objeto local | Identidade |
|---|---|
| Localização | plat02-stash-backend/Oeste-Sombrio em feature/plat02-stash-backend, limpa na entrada |
| Instantâneo documental HIST-02 | `9a2b600a688b8b5c767605546a31b344ccc904b4` |
| Árvore do instantâneo | `f14ffa881696b4a103495aec329216c9ecee3380` |
| Roteiros HIST-02, pai direto | `7e96c020d704fabc78d07bbe4ea2d19f5144d4fb` |
| Última alteração funcional, E2E-D01 | `d83387f4fbb6d4e0b07b16b1a5aaeb38ce5c7d6c` |
| dist, igual em D01 e HIST-02 | `8951c9b285e6545872a37019480775ca6515942b` |
| Seis candidatas, iguais em D01 e HIST-02 | `3a50daf684b994be7cfd83fc19da56db7e91eb3c` |
| Main e ancestral comum | `8a82f38fddc10b550ce53809fe8339ae7e0f6c51` |
| Árvore das 39 unidades, igual em main e HIST-02 | `58cebb071ae983dd8aec703192e025487041c472` |
| Tag local v1.4.10, destino | `b2dbc5a477c01cb8d430b6358686b8b4e7700048` |
| dist da 1.4.10 e main | `bd8b936b1e07abf0c3d80b4713038306dc621ab7` |
| src-tauri, igual nas três referências | `aefc54c6e8d0dcd90729f2a28272937421e0c365` |

Usar o objeto completo da HIST-02 como referência imutável e o [manifesto de blobs](13-manifesto-sha256.tsv) para conferir o recorte. O commit DEP-01 é o que introduz este arquivo, localizável por `git log -1 -- database/plat02-stash/13-dep01-plano-implantacao.md`. Não define uma versão de distribuição. Qualquer delta futuro de código, DDL, lockfile, configuração ou metadado de versão pede nova referência, justificativa e regressão proporcional.

### Cadeia de evidência

Cada manifesto foi lido e confrontado com os blobs da revisão em que foi emitido. A última coluna indica evolução posterior até HIST-02, não falhas nos manifestos de origem.

| Relatório | Revisão conferida | Entradas conferidas | Diferenças posteriores entre seus arquivos |
|---|---|---:|---|
| [07](07-manifesto-sha256.tsv) | `0ea604f528b8cc281b7deb32aaccc198f0f0e9ce` | 46/46 | dist/js/cylinder.js, dist/js/mesaScreen.js |
| [08](08-manifesto-sha256.tsv) | `73b67ce43a202b91bbf0ef5ae2343b1f9f2ce034` | 67/67 | dist/js/cylinder.js, dist/js/mesaScreen.js, dist/js/rules/skill-progression.js |
| [09](09-manifesto-sha256.tsv) | `2b376df8303cc77ef42126a6564e98e05232322c` | 95/95 | dist/js/mesaScreen.js |
| [10](10-manifesto-sha256.tsv) | `dcaccb3a75617f020cb0cd21be749b695b742112` | 119/119 | Nenhuma |
| [11](11-manifesto-sha256.tsv) | `cb7cca840dc5f11247d46aee0f9e2c9fcaf43a95` | 5/5 | Nenhuma |
| [12](12-manifesto-sha256.tsv) | `9a2b600a688b8b5c767605546a31b344ccc904b4` | 20/20 | Nenhuma |

- [07](07-homologacao-integrada.md) e [08](08-homologacao-complementar.md) identificaram limites históricos e de representação. [09](09-retreino-representacao.md) corrigiu o nível 10. [10](10-homologacao-e2e.md) levou a matriz a 90 aprovações e preservou a projeção 6B no salvamento.
- [11](11-hist01-captura-estrutural.md) recuperou a pré-história. [12](12-hist02-homologacao-historica.md) comprovou as guardas genuínas, completou os quatro critérios e preservou o alcance dos 90 anteriores. A [matriz funcional de 94/94](12-matriz.md) permanece fechada. Os [controles DEP](13-gates.md) são independentes.
- O [mapa oficial](../com22a-privacidade-privilegios/18-migracoes-consolidadas.tsv) conferiu em todas as 39 posições, nomes locais, tamanhos, SHA-256 e IDs de blob. Hash do mapa `da6cd3164292c9318d1925a21868f6d01395bb78e05e1c4be345937692be2698`. O agregado **histórico documental** das entradas é `cbc9d4556b06e86405adece5b121c8adab319371677fa71339da9030505aca6b`. O segundo valor vem do [encerramento COM-22A](../com22a-privacidade-privilegios/18-encerramento-com22a.md). Não houve consulta atual ao destino.
- Foram examinados os relatórios, contratos, inventários de escritores e decisões de A a HIST-02, contratos da PLAT-03, os fluxos de publicação locais e os arquivos discriminados no [inventário](13-inventario-implantacao.md). Apenas leitura local, metadados de ferramentas, comparação de hashes e documentação. Nenhum SQL, banco, laboratório, teste funcional, build, instalação, acesso a backup, serviço remoto ou ato de distribuição.

## Comparação de estratégias

| Aspecto | A • Backend antes, com tráfego | B • Cliente antes, com tráfego | C • Janela coordenada |
|---|---|---|---|
| Benefício | Guardas e API prontas para quem atualizar depois. | Permite distribuir os leitores antes de depender das novas RPCs. | Evita que clientes gravem enquanto os contratos estão incompletos. |
| Pré-condições | Provar continuidade de todos os escritores antigos ou contê-los. | Provar descoberta, salvamento e impossibilidade de misturar formatos sem guarda. | Pacote pronto, restauração comprovada, contenção verificável, conciliação prévia e suporte por canal. |
| Sessões e legados | Visitas e caches podem cruzar commits. Mesmo sem provisão, o RET-01 pode recusar mudanças e o legado não lê 2d12. | RPCs ausentes, cache parcial e servidor antigo sem RET-01. Uma versão nova pode salvar dados que a antiga descarta. | Resolver rascunhos e UUIDs antes de suspender. Fechar visitas, atualizar e exigir reentrada e releitura. Não confiar apenas em aviso. |
| Indisponibilidade e risco | Possíveis bloqueios DDL e interrupção de escrita por tempo indeterminado. | Escrita pode parecer disponível apesar de perda futura. Arquivos locais mudam antes do corte. | Indisponibilidade planejada, dependente do tempo das seis etapas, propagação, instalação e recuperação. Não há garantia de duração. |
| Recuperação | Após commit, corrigir o prefixo ou restaurar com prova de preservação. | Recolher a oferta não converte arquivos já gravados. | Antes da reabertura, estado contido e comparável. Após distribuição, recuperação conjunta do cliente e banco. |
| Prova faltante | Binário antigo, campos livres e gatilhos em todos os regimes e prefixos. | Visita completa à base anterior e gravação concorrente de versões diferentes. | Corte completo com falha, perfil bloqueado, instalação, retorno de sessão antiga e recuperação medida. |

**Descartar A e B abertas ao tráfego.** Em C a ordem interna proposta é aplicar banco sob contenção, conferir as seis etapas e só então disponibilizar o cliente preparado. O diferencial é impedir uso entre etapas e por escritores incompatíveis depois. A janela sozinha não resolve um computador que volte mais tarde. Hoje não há evidência de mecanismo geral que garanta essa contenção. Sem prova aceitável em DEP-02/03 ou solução autorizada em separado, DEP-05 fica bloqueada.

## Etapas propostas, todas futuras

1. **DEP-02, banco local.** Reconstruir as 39 unidades, comprovar o mecanismo da CLI, seis novas unidades em área descartável e todos os prefixos com falha de histórico. Exercitar contratos antigos e novos, Auth, Storage, PostgREST e Realtime reais. [Matriz operacional](13-gates.md).
2. **DEP-03, cliente e distribuição em laboratório.** Produzir builds rastreáveis, testar NSIS limpo e atualização de origem e de saída, identidade, dados, assinatura, barreira, convivência e falhas. Não usar o canal público nem a instalação do proprietário. A distribuição de laboratório não decide a próxima versão pública.
3. **DEP-04, prontidão de recuperação.** Ensaiar [contingência](13-contingencia.md), medir indisponibilidade e perda e provar preservação do progresso posterior. Aprovar metas, janela, responsáveis e estratégia para instalações não atendidas pelo canal.
4. **DEP-05, transição sob autorização específica.** Separar autorizações para banco e distribuição. Antes da janela, confirmar revisão, destinos e cobertura de escritores, pacote assinado e rota de retorno. Comunicar horários, preservar arquivos, resolver pendências com o serviço disponível e suspender novas operações. Confirmar ausência de sessões escritoras incompatíveis e DDL concorrente, capturar e verificar o backup final. Qualquer bloqueio interrompe a sequência.
5. Ainda em DEP-05, conferir base e simulação, promover as unidades uma a uma, conferir histórico e catálogo após cada commit. Confirmar zero adesões novas, cache e sinais. Validar recursos de controle autorizados, retirar apenas esses recursos e comparar totais. Após autorização de distribuição, conferir rascunho, canal e hashes. Manter a restrição de escrita até confirmar clientes compatíveis, dados locais, perfil, sincronização e reentrada. Se o canal depender de acesso ao menu ou autenticação, provar antes da janela que a contenção permite a atualização. Registrar a situação de cada canal e decisão de reabertura. Não selecionar mesa neste corte.
6. **DEP-06, adesão gradual.** Uma mesa apenas após decisão posterior, com [roteiro de piloto e indicadores](13-gates.md). Pausa ou bloqueio não remove o RET-01. Expansão exige nova decisão.

## Deliberações do proprietário

- Aprovar ou rejeitar a exigência de cliente compatível para escrita e definir como tratar clientes ausentes, integrações externas, MSI e tipos desconhecidos. Não há evidência de adoção integral.
- Deliberar sobre eventual mecanismo adicional de contenção se a operação atual não bastar. Não implementar uma solução tácita no SQL de promoção.
- Fixar duração máxima da janela, metas de recuperação, tolerância a perdas, retenção, custódia de backups e responsáveis por interromper ou retomar.
- Posteriormente definir versão, distribuição autorizada, tratamento de assinaturas, janela, elegibilidade da mesa e condição de expansão. A exclusão de mesa provisionada permanece fora dos contratos atuais.

**Próxima autorização solicitada** · DEP-02, somente ensaio operacional sintético local da promoção. Sem implantação, código de produto, publicação ou ativação real.
