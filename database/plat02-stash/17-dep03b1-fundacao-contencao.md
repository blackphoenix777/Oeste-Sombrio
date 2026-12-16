# PLAT-02 • DEP-03B.1 • Fundação da contenção

**Parecer favorável exclusivamente para solicitar DEP-03B.2.** Os dez controles da [matriz local](17-matriz-operacional.md) passaram no recorte B01–B03. Não há autorização para executar a etapa seguinte. Produção, implantação, publicação, distribuição, ativação e reabertura continuam **NO-GO**.

Em 16/12/2026 UTC, a escrita aceita em 39 terminou antes da confirmação do corte. As seis migrações seguintes passaram sem ingresso de aplicação. Sob a fronteira final, duas intenções distintas admitidas transferiram uma unidade cada. A quantidade pessoal caiu de 7 para 5, a soma permaneceu 31 e nenhum ensaio negativo produziu alteração de domínio observada. A última leitura indicou época 14, fase fechada e nenhuma passagem ativa. O clone foi destruído.

## Base conferida antes e depois

Worktree existente `plat02-stash-backend/Oeste-Sombrio`, branch `feature/plat02-stash-backend`. Histórico documental e técnico em [HIST-02](12-hist02-homologacao-historica.md), [DEP-01](13-dep01-plano-implantacao.md), [DEP-02](14-dep02-homologacao-migracoes.md), [DEP-03](15-dep03-homologacao-distribuicao.md) e [DEP-03A](16-dep03a-especificacao-arquitetural.md). Permanecem as decisões DEC-PLAT02-01 a 15 e os contratos COM-18, COM-21, COM-22A, RET-01 e PLAT-03.

| Referência preservada | Identificador |
|---|---|
| DEP-03A | `277c456edc34656770fdbf860daa364492ac32a9` |
| SHA-256 do manifesto 16 | `6d28dd8e35fae64dc19762166fe4bc8f7a23f48af59e60d33a2f782993b47ca1` |
| main | `8a82f38fddc10b550ce53809fe8339ae7e0f6c51` |
| 39 oficiais | `58cebb071ae983dd8aec703192e025487041c472` |
| Seis candidatas originais | `3a50daf684b994be7cfd83fc19da56db7e91eb3c` |
| dist | `8951c9b285e6545872a37019480775ca6515942b` |
| Tag local v1.4.10 | `b2dbc5a477c01cb8d430b6358686b8b4e7700048` |

Os manifestos 12–16 cobrem 20 + 396 + 26 + 36 + 9 = 487 entradas. Conferência de tamanho e SHA-256 nos blobs de referência, com 12 e 13 na base `55184a53f8616084119716e11e96fbebee24b03d` e 14 e 15 por revisão de linha. Para 16, recomposição integral em LF. Os cinco hashes estão em `manifestos` nas [evidências](17-evidencias.json).

## Execução e alcance

P1 orientou a validação do efeito e do protocolo. P2 foi exercitada com um único comando já existente. P3 orientou o isolamento anterior à primeira mudança. P4 preserva originais e separa cópias compatíveis. P5 mantém a barreira de incerteza. P6 mantém NSIS por usuário prioritário e MSI sem oferta automática. P7 mantém a [matriz R01–R19](16-matriz-rehomologacao.md) pendente de novas execuções. Nenhum trabalho de instalador, conversão de arquivos ou nova versão integra este ciclo.

- [Inventário](17-inventario-escritores.tsv) e [contratos](17-contratos-contencao.md) descrevem 933 entradas e as diferenças de catálogo.
- [Fases e sessões](17-fases-e-sessoes.md) localiza o instante de corte, a manutenção, os relógios e as transações concorrentes.
- [Conciliação](17-conciliacao-independente.md) distingue consulta, pendência, terminal e efeito novo.
- [Riscos](17-riscos-e-pendencias.md) separa o que foi provado no clone do que depende de capacidade hospedada.
- [Reprodução](../../tests/plat02/dep03b1/README.md) inclui verificação offline. O [manifesto](17-manifesto-sha256.tsv) cobre os dois SQL, os 22 arquivos de teste e os oito demais entregáveis por tamanho, SHA-256 e commit local. Exclui o próprio manifesto para evitar autorreferência.

## Ambiente e destino dos dados

Windows, PowerShell 7.7.0, Node 24.12.0, pg 8.16.3, playwright-core 1.62.1 e Chrome sem interface. Docker Engine 29.1.3 local, PostgreSQL 17.12, Auth v2.199.0, Storage v1.98.7, PostgREST v14.18 e Realtime v2.177.1. Imagens já disponíveis, digests em `clean.state`. CLI 3.4.0 em cache, SRI conferida, SHA-256 `8a8c5c9f630881ac2dc943236e3aa905d7336bd0e4ed3a978bad08d3def8c7aa`. Não houve instalação nem build do produto.

Somente dados e credenciais sintéticos. Rede interna, intermediário em duas redes, portas de serviço 56381–56385 em loopback, falhas em 56386 e gateway web em 56999. Sem acesso a ambientes hospedados, cópias reais, segredos oficiais ou mesa real. O roteiro reteve apenas resultados selecionados, contagens, identificadores técnicos e hashes. O diretório privado, catálogos brutos e credenciais descartáveis foram removidos após a conferência das cópias. Nenhum arquivo do produto mudou.

HIST-02 94/94 e DEP-02 8/8 são referências históricas. [DEP-03](15-matriz-operacional.md) segue com 1 aprovado, 2 reprovados e 5 inconclusivos. Este parecer não altera esses resultados.
