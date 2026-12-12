# Oeste Sombrio 1.4.9 | Preparação local

11/12/2026, horário de Brasília. **Preparada parcialmente, com pendências.** [Parecer e critérios](05-parecer-tecnico.md).

## Ponto de partida

- Worktree `.worktrees/com15`, branch `feature/com15-com17-attack-preparation`, HEAD `668235697f21dff30572e97cf9dbe2d5ad5fc4e5`. A candidata inclui trabalho local anterior. O commit isolado não a reproduz. [Estado inicial](evidencias/status-inicial.txt) e [inventário](evidencias/preflight.json).
- A [lista original de 53 entradas](evidencias/manifesto-53-original.tsv) e os quatro manifestos anteriores foram conferidos arquivo por arquivo. São 88 + 110 + 144 + 142 = 484 evidências prévias preservadas. A [lista ampliada](../com21-operacoes-transacionais/manifesto-sha256.tsv) mantém as primeiras sete posições dedicadas às propostas, sem duplicar sua execução.
- Fundamentação anterior em [COM-21](../com21-operacoes-transacionais/01-implementacao-com21.md), [validação COM-24](../com24-homologacao-integrada/02-validacao-integrada-com24.md) e [fechamento B7](../com24-homologacao-integrada/03-fechamento-b7.md). BL-COM-05 validado, COM-24 homologada, B7 aprovado. A compatibilidade entre mapas conserva o alcance então demonstrado. Preservadas as decisões DEC-01 a DEC-08 e as funcionalidades anteriores. Sem repetição da homologação geral, desenvolvimento da COM-25 ou mudança de regras e titularidade.

## Alterações efetivas desta preparação

| Caminhos relativos à worktree | Alteração |
|---|---|
| `package.json`, `package-lock.json` | Versão do aplicativo e da raiz do lock. Duas ocorrências no lock. |
| `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` | Somente a versão do aplicativo. Somadas aos arquivos npm, seis substituições de 1.4.8 por 1.4.9. |
| `supabase/migrations/` | [Sete arquivos novos](02-equivalencia-migracoes.md), sem editar os 28 anteriores nem os originais homologados. |
| `supabase/.gitattributes` | Fixa LF apenas nos sete nomes novos. O ensaio identificou sensibilidade a CRLF no histórico. Verificação de atributos e do conteúdo após filtros em [conferência](evidencias/conferencia.txt). |
| `database/preparacao-149/` | Relatórios 01 a 05, [notas](notas-de-lancamento.md), manifestos, evidências e artefatos locais. O arquivo .gitignore deste diretório exclui apenas a pasta de binários e metadados locais do versionamento incidental. |
| `database/com21-operacoes-transacionais/manifesto-sha256.tsv` | Extensão do manifesto pelos arquivos desta preparação, incluindo os dois índices SHA-256. |

A identificação visual usa a versão fornecida pelo Tauri. A configuração de distribuição inteira, exceto a versão, compara igual à da tag local v1.4.8. Identificador, armazenamento, endpoint, chave pública, scripts, workflow e dependências foram mantidos. [Compilação e ensaios](03-validacao-distribuicao.md). Os 179 arquivos de entrada foram reconferidos após os testes. Os pacotes são os produzidos por esse build, sem promessa de reprodução bit a bit de futuras assinaturas ou empacotamentos.

## Isolamento e encerramento

Laboratório `bl03-149fa27c` com rede interna, volume e seis contêineres etiquetados. PostgreSQL 17.12 com WAL lógico, Auth, dois PostgREST, Realtime e cliente/proxy. Sem publicação de portas Docker. Contas e estados sintéticos. O cliente adaptado acessou apenas loopback, com encaminhamento para os serviços descartáveis. Não houve acesso a Produção ou Homologação remota, implantação, publicação, push, merge, tag, ativação de mesas reais ou alteração da instalação pública.

- [Docker antes](evidencias/docker-inicial.json), [depois](evidencias/docker-final.json) e [comparação](evidencias/limpeza-docker.log). Inventários externos idênticos, com dois contêineres, quatro redes e 45 volumes. Remoção apenas após conferência da etiqueta.
- [Processos e perfis](evidencias/limpeza-perfis-publica.json). De 214 para 208 processos gerais, 16 diferenças de identidade, zero processos residuais do laboratório. Removidos os perfis Local e Roaming exclusivos e a [árvore descartável](evidencias/limpeza-workspace.json), inclusive cache de compilação, WebView e credenciais temporárias. Nenhuma instalação feita no Windows. Sem limpeza global ou encerramento do WSL.
- A instalação pública permaneceu em 1.4.8 com SHA-256 `0CC029A647B6C95AE91269D16BB4350263215F82FA8254450EE9B93B0F913605` antes e depois. Seu executável não foi iniciado.

[Índice das evidências](manifesto-evidencias-sha256.tsv) e [índice dos artefatos](manifesto-artefatos-sha256.tsv). Caminhos de cada índice relativos ao respectivo subdiretório. Os roteiros documentam a execução em diretório efêmero, sem as credenciais ou o contexto para repetição automática. Não executar em lote. A autorização desta execução se encerra com a entrega e a limpeza.
