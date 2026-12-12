# 1.4.9 | Distribuição e compatibilidade

## Build local de distribuição

Windows x86_64-pc-windows-msvc, rustc e Cargo 1.95.0, Node v24.12.0, Tauri CLI 2.11.2. [Ferramentas e hashes dos controles](evidencias/preflight.json). Cópia isolada de [179 entradas](evidencias/entradas-build.tsv), incluindo dist, fontes Rust, recursos, configuração e os dois lockfiles. Ferramentas já instaladas, sem instalação de dependências. Construção do mesmo alvo de `scripts/build-release.ps1` pela CLI local do Tauri, com `build --ci -- --offline --locked`, CARGO_NET_OFFLINE e chave existente referenciada localmente. [Log](evidencias/build.log), [códigos](evidencias/codigos.txt) e [trechos dos comandos](evidencias/roteiros/comandos.txt). Saída 0 em 11min41s na fase Rust otimizada. Aviso sobre depreciação de STATIC_VCRUNTIME mantido para revisão futura, sem troca de versão.

A guarda `database/com16-fadiga-dano/BLOQUEIO-PUBLICACAO` continuou presente. O script de release recusa publicação com a guarda ativa e admite SkipPublish. O workflow exige disparo manual e verifica a mesma guarda. O mecanismo local executado exige a guarda e contém apenas o build e a coleta local de arquivos. Sem invocar release, envio, alteração de referências Git ou workflow. Os três hashes foram reconferidos. A configuração de frontend usa chave publicável. As ocorrências de termos sensíveis eram comentário, validação defensiva e reconhecimento de prefixo pelo SDK. [Conferência](evidencias/conferencia.txt). O material privado de assinatura ficou fora da árvore de entrada e dos relatórios.

| Arquivo em artefatos/ | Bytes | SHA-256 |
|---|---:|---|
| DarkWest.exe | 15117824 | `5CCB348989EA35D7183B5A9AABDC11BB96E954F2B14E3B7DB903E14C15EF8C4C` |
| Dark.West.Character.Sheet_1.4.9_x64-setup.exe | 5662983 | `7654A6B4EFBC9AA5D28266FBAADEE7940BAA15CB8BBC71606CAE7A88ADF20515` |
| Dark.West.Character.Sheet_1.4.9_x64_en-US.msi | 7139328 | `9162C6947946D897166355442E28CBC6FE34B8F04EB58FD93DD061457C5244FA` |

[Índice completo](manifesto-artefatos-sha256.tsv) inclui ambos os .sig e o rascunho manifesto-proposto.json. Os espaços dos nomes dos pacotes foram convertidos em pontos na cópia, conservando os bytes. A data no rascunho identifica sua geração. A URL de destino é proposta e não foi acessada. Sem latest.json público. Verificar nome final, URL, data e hashes sob nova autorização antes de qualquer utilização.

## Assinatura, pacote e atualizador

- [Verificação criptográfica](evidencias/assinatura.log) de ambos os pacotes e dos comentários autenticados pela chave pública histórica. O [verificador](evidencias/roteiros/artefatos.cjs) validou Ed25519 sobre o resumo BLAKE2b e recusou mutação de um byte em memória. SHA-256 identifica o arquivo. O [estado Authenticode](evidencias/pacotes.jsonl) é **NotSigned** para os três binários. As assinaturas Tauri não conferem identidade de editor no Windows.
- Inspeção e extração com 7-Zip de [NSIS](evidencias/estrutura-nsis.txt) e [MSI](evidencias/estrutura-msi.txt). A comparação inicial entre o EXE avulso e o empacotado [divergiu](evidencias/diferenca-inicial.txt). [Verificação byte a byte](evidencias/pacotes.log) confirmou PE x64 e exatamente três diferenças, nos offsets 12214024 a 12214026. O marcador Tauri UNK do avulso passa a NSS ou MSI. A recomposição em memória coincidiu em cada caso. Sem edição dos artefatos.
- [MSI lido em modo somente leitura](evidencias/metadados-msi.txt) com ProductVersion 1.4.9 e ALLUSERS=1. O NSIS mantém o produto e identificador da instalação atual. Trocar a pasta não isola o registro do produto, associações de atualização e perfil. A execução dos instaladores e da etapa install do plugin poderia substituir a 1.4.8. Nenhuma delas foi feita. Não se iniciou o EXE de distribuição com os serviços oficiais configurados.
- [Contrato Tauri](https://v2.tauri.app/plugin/updater/). [Teste nativo](evidencias/roteiros/smoke.cjs) com servidor restrito a 127.0.0.1 na porta 52493. Sem oferta durante a inicialização. Em seguida, o plugin do [build histórico adaptado](evidencias/nativo1-smoke-old.log) leu a oferta 1.4.9 para windows-x86_64, com URL alterada só em memória para loopback. Chamadas check e download concluídas, 5.662.983 bytes e hash idêntico ao NSIS assinado. A aceitação pelo plugin cobre a verificação da assinatura durante o download. Não foi exercida a substituição do programa pelo instalador.

## Clientes e dados locais

Fontes da tag local v1.4.8 em `cc11a182e1e154d9a8141c094dae6c1abf3593b4` e entradas atuais da 1.4.9. Builds adicionais sem bundle, em modo offline e locked. [Histórico](evidencias/exe-old.json) e [novo](evidencias/exe-new.json) têm hashes próprios. A cópia recursiva da árvore nova falhou com EIO antes do build, inclusive na repetição. A leitura e cópia individual com SHA-256 conferido pelo inventário resolveu o preparo. [Roteiro final](evidencias/roteiros/local.cjs). Ambas as compilações terminaram com código 0.

As duas variantes usaram identificador descartável comum, WebViews separadas, janela oculta, banco via proxy local na porta 52494, credenciais sintéticas e endpoint HTTP restrito ao atualizador de teste. Exceção de transporte somente em [config-old](evidencias/config-old.json) e [config-new](evidencias/config-new.json). Chave pública original. As verificações via WebView2 cobriram versão, formulário inicial renderizado, autenticação e identidade, abertura da mesma mesa e ficha. A variante 1.4.8 gravou a avulsa. Na [inicialização separada da 1.4.9](evidencias/nativo1-smoke-new.log) a ficha reabriu com o mesmo nome, saldo 37 e duas unidades do item. Evidência de continuidade entre builds adaptados. Instalação limpa Windows, upgrade real, preservação através do instalador, inicialização pós-instalação e desinstalação continuam sem prova.

## Coexistência

[Matriz](evidencias/matriz-1.log) com a função real saveActivePlayerMesaSheet de cada versão, executada em contexto JavaScript controlado com SDK, Auth e PostgREST locais. O ensaio isolou a função de salvamento e observou o retorno e o aviso ao cliente. Usa contas de teste. Não representa quatro instalações nativas. O laboratório complementou o papel técnico esperado pela plataforma com [supabase_admin NOLOGIN sem superusuário](evidencias/service-fix.log) e recarregou o cache do PostgREST. Nenhuma alteração nas migrações.

| Cliente | 28 migrações | 35 migrações |
|---|---|---|
| Histórico | Salvamento comum e releitura corretos | Salvamento comum aceito. Saldo protegido recusado sem mudança. |
| 1.4.9 | Salvamento comum correto. Operação dependente de RPC ausente recusada. | Salvamento comum aceito. Saldo protegido recusado com aviso de erro. |

O trajeto nunca aderente foi exercitado em ambas as bases. Na de 35, a mesa aderente passou de ativa para drenando, suspensa e ativa. Mesmas proteções contra mudança arbitrária do saldo em todas as fases. As repetições devolveram os mesmos UUIDs e versões 1, 2 e 3, com [um registro por transição](evidencias/recibos-transicoes.log). Na de 28, ler_6b_individual devolveu 404. O [controlador real de 6B da candidata](evidencias/roteiros/ausente.cjs) recebeu PGRST202 no protocolo e no consumo. [Erro exibido, retorno nulo, zero pendências e estado local e persistido invariantes](evidencias/ausente-1.log). Por isso a implantação deverá disponibilizar o banco atualizado antes do cliente.
