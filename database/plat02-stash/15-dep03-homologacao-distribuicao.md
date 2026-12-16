# PLAT-02 • DEP-03 • Homologação isolada de instalação, distribuição e atualização

**NO-GO.** Um dos oito controles foi aprovado, dois foram reprovados e cinco permanecem inconclusivos. Não houve controle totalmente sem execução. As provas de instalação e atualização NSIS têm valor operacional local. A recusa de escritas específicas não demonstra contenção universal.

A decisão de maior impacto é a impossibilidade de tratar os clientes antigos como seguros por padrão. No backend 39 a reconstrução 1.4.8 apagou o segundo d12 e o selo ao regravar o nome. O estado 45 impediu essa redução. Ainda aceitou substituição integral da lista de uma ficha própria sem proteção e permitiu retorno de sessões antigas. Na reconstrução 1.4.10 em 45, três visitas posteriores à COM-18 não confirmaram o ID de ficha pretendido. Isso impede concluir que o salvamento atingiu o contexto correto. O canal experimental aceitou outro endereço local e redirecionamento com conteúdo assinado. Nenhum pacote adulterado foi aprovado.

## Escopo e referência

Execução local Windows x64 em 15/12/2026, sem distribuição externa. Branch feature/plat02-stash-backend na worktree plat02-stash-backend/Oeste-Sombrio, limpa à entrada. Antes das alterações foram lidos HIST-02, DEP-01, os gates originais e os sete arquivos DEP-02, incluindo evidências e mapa completos. Os manifestos 12, 13 e 14 conferiram em 20, 396 e 26 entradas. As três referências de fechamento eram 951cdf03104342dabb557ab01b61ab700d8768b1, c3cffc1d5db3e3f0e7f8714b57cb77ce36c2b6a4 e ec11e15e00d4ece4f172ffb0f7365145a20d1a38. O validador DEP-02 passou. Mantêm-se HIST-02 94/94 e DEP-02 8/8. Não se demonstrou regressão de um contrato aprovado daquelas matrizes. A coexistência sem contenção e as lacunas de canal bloqueiam a passagem.

| Objeto | Referência preservada |
|---|---|
| main | 8a82f38fddc10b550ce53809fe8339ae7e0f6c51 |
| Árvore oficial de 39 | 58cebb071ae983dd8aec703192e025487041c472 |
| Referência funcional | 9a2b600a688b8b5c767605546a31b344ccc904b4 |
| dist | 8951c9b285e6545872a37019480775ca6515942b |
| Seis candidatas | 3a50daf684b994be7cfd83fc19da56db7e91eb3c |
| v1.4.8 → 91.3.8 | cc11a182e1e154d9a8141c094dae6c1abf3593b4 |
| v1.4.9 → 91.3.9 | 08a41c59e8e204c970d435bc16b8a535fe9ef7d0 |
| v1.4.10 → 91.3.10 | b2dbc5a477c01cb8d430b6358686b8b4e7700048 |
| Candidata e segundo salto | 91.3.11 e 91.3.12, ambos da mesma referência funcional |

A distribuição pública 1.4.10 corresponde à tag e ao manifesto registrados localmente. A instalação existente no computador era 1.4.9, como nas evidências PLAT-03. SHA-256 do arquivo de programa `d83f50214fa0d76fb10d3541470690b5c3c7a0d0831825b1fc4c870aea487a61`. Conferência de versão, registro e hash apenas. A identidade real não foi executada, atualizada ou desinstalada. Não foram encontrados instaladores históricos autenticáveis nos locais consultados, incluindo bundles e diretórios usuais de download. Não houve download público. Não se atribui às reconstruções equivalência integral com os instaladores distribuídos. Não foi definida versão comercial futura.

## Compilações e ambiente

Windows 10 Pro 19045, quatro processadores lógicos, cerca de 8 GB de RAM e 1,3 GiB livres na preparação. Aproximadamente 23,8 GB livres no C e 57,2 GB no F. Sem Windows Sandbox disponível ou acesso a VM Hyper-V comprovada. O NSIS currentUser usou identidade, caminhos e HKCU exclusivos, sob o usuário atual. A proteção se baseou em identidade separada e controles de comunicação, não em VM ou novo SID. O MSI foi gerado e inspecionado sem instalação por máquina. Não houve bypass de segurança do Windows nem mudança de certificado do sistema.

Node 24.12.0, npm 11.21.2, rustc/Cargo 1.95.0, CLI Tauri 2.11.2, Tauri 2.12.5, plugin updater 2.14.1, MSVC 19.44.35227.0, NSIS 3.11, WiX 3.14.1.8722, Chrome 159.0.8154.107, Playwright Core 1.62.1. A [proveniência](15-proveniencia.json) discrimina entradas, artefatos e configurações. Ver também log.toolchain nas [evidências](15-evidencias.json). Cargo offline, locked, release com opt-level 0, sem debug ou incremental, dois jobs. Aviso de descontinuação STATIC_VCRUNTIME. WebView2 pré-instalado, bootstrapper omitido. A primeira tentativa no F foi interrompida para aliviar E/S. As duas preparações completas usaram diretórios Cargo diferentes e fontes extraídas independentemente. Mesma máquina, caches de fontes e chave de laboratório.

O frontend é estático. Os 188 arquivos de cada extração candidata tiveram hashes conferidos. Apenas supabaseConfig.js, Cargo.toml, Cargo.lock e tauri.conf.json divergiram da origem. Os deltas de Cargo mudam somente a versão do pacote raiz. package.json e package-lock.json permanecem iguais à referência. O plugin recebeu externamente a raiz local em dois pontos HTTP. Ver [isolamento e segurança](15-seguranca-distribuicao.md). Permissões da candidata limitadas a core:default e check, download e install do updater. As tags a e b usavam updater:default. Nenhuma alteração dessas capacidades.

| Preparação | SHA-256 do NSIS | SHA-256 do PE extraído |
|---|---|---|
| candidate | 0918f8686a45183a3f86b1f94aba2f44c9b0dc4f6523197651404eb4b02c7163 | 980eea7c6086122a51b6d83d74fc998a099f8bb0ab2e3a4d13ae46bc559bc278 |
| repeat | 226f969bea776871a7247429b27ab5bc1693948441182d7ad0789b7ae1aaf80a | 847c1cc2ca1ca70f371fe845943be7a44b4e11f296e2c21bc9a998c670aab945 |

Não há reprodução binária exata. Em 23281152 bytes do executável sem marca, mudam dois bytes em cada timestamp nos offsets 256, 18661300, 18661328 e 18661356 e 16 do GUID CodeView após RSDS no offset 18663220. Código, dados mutáveis, recursos e realocações coincidem. A extração de cada NSIS difere da respectiva cópia bruta em três bytes, UNK → NSS. Os payloads diferentes, a compressão, os ProductCode distintos do MSI e as assinaturas sobre bytes diferentes impedem intercâmbio de hashes. Não se afirma decomposição de cada byte dos contêineres. A identidade da instalação foi comparada com o PE extraído em memória pelo 7-Zip.

## Banco e incidentes operacionais

Docker Desktop 29.1.3 sobre WSL2, imagens locais e serviços isolados. CLI 3.4.0 verificada por SRI e SHA-256 `8a8c5c9f630881ac2dc943236e3aa905d7336bd0e4ed3a978bad08d3def8c7aa`. Foram testadas as 39 posições e depois os seis operacionais do mapa 14, sem renomear arquivos nem entregar as candidatas integrais à CLI. O roteiro reconstrói somente as duas remoções definidas no mapa e exige os bytes e o hash operacional antes de cada uso. O histórico 45 foi `cbf2a601472b108a3d633c30ccefd4fbffdc35c4b63cb301d2b3f29df7431d64`. As 45 saídas finais foram zero. Oito funções públicas esperadas, sem execução anônima nas verificadas. Em 40–44 somente instrumentação e sem visitas.

O Engine retornou 500 durante inicialização. Houve pressão de paginação no F, falha inicial de conexão e timeout na quarta posição. Nas duas retomadas a posição e o catálogo permaneceram iguais aos anteriores. A cópia local da CLI no C manteve o mesmo hash. Na posição 40 o teste de base vazia da DEP-02 detectou as seis fixtures 6B e COM-18 criadas em 39. O histórico conferiu. A adaptação do roteiro comparou o estado anterior dessas tabelas e exigiu zero stash. Não se reaplicou a posição 40. A auditoria final foi repetida após timeout sem nova migração. Houve ainda 504 no Auth e expiração de visita. Mantivemos as primeiras observações salvas e repetimos as visitas completas. A avaliação de sessão registra a ressalva específica da candidata.

## Encerramento e rastreabilidade

Recursos temporários exclusivos da execução f0c736, todos incluídos na conferência final.

* Diretórios F:\oeste-dep03-f0c736 e F:\dep03db-f0c736, dois destinos de compilação sob Temp\oeste-dep03-f0c736 no C, dados local e roaming de org.oestelab.dep03f0c736, instalação e atalhos OesteDEP03f0c736 e chaves de registro exclusivas do publicador de teste. Chaves de atualização, CA e TLS e logs de criação descartados. A exclusão foi lógica, sem promessa de sobrescrita física.
* HTTPS 18493 e 18496, gateway 18494, inspeção da WebView em loopback 18495, gateway web 56999 e portas de backend 56381–56385, com 56386 reservada. Rede interna dep03db-f0c736 e rede de porta dep03db-f0c736-front. Seis serviços em run.clean com imagem, digest e horário de saída. Docker Desktop e WSL2 são componentes preexistentes do host, não serviços exclusivos da DEP-03.
* Zero sessões e objetos antes da remoção. O GET de esquema na verificação extra de encerramento retornou 500/57014 por timeout. Foi usado clean.cjs da HIST-02, com validação de labels, IDs não preexistentes, redes, mounts e contagens. O Realtime demorou a sair. Houve pedido de KILL após 158 s e código final 0, sem atribuir causalidade. Storage e REST terminaram com 137 após parada com limite, Auth, proxy e PostgreSQL com 0. Não atribuir o 137 a OOM com base apenas nesse código. A comparação integral por inventory.cjs after coincidiu com o inventário anterior de dois contêineres, quatro redes, 45 volumes e dez entradas de imagem. Nenhum recurso preexistente foi removido.
* A instância do Docker Desktop iniciada no laboratório reteve o diretório vazio como pasta de trabalho. Após confirmar zero contêineres ativos e os dois preexistentes já parados havia semanas, pedimos encerramento normal. O comando expirou. Depois que interface e backend saíram, dois auxiliares órfãos dessa execução (com.docker.build e o cliente WSL ligado a docker-desktop) foram encerrados por identificação individual de caminho ou comando, PID, pai e horário. Os descendentes liberaram a pasta. Sem desligamento global do WSL. A última verificação confirmou ausência dos cinco diretórios e preservação da instalação original.
* A confirmação pós-limpeza está em cleanup das evidências. O validador final verifica os manifestos e a limitação do diff. Os hashes de arquivos em 15-manifesto-sha256.tsv referenciam o commit de conteúdo. O manifesto fica no commit seguinte para evitar autorreferência.

## Decisão

Ver [matriz operacional](15-matriz-operacional.md), [oito combinações](15-matriz-compatibilidade.md), [persistência e recuperação](15-persistencia-e-recuperacao.md), [segurança](15-seguranca-distribuicao.md), [roteiros](../../tests/plat02/dep03/README.md) e [manifesto](15-manifesto-sha256.tsv).

Manter a estratégia C condicionada. Deliberar sobre contenção de escrita que ainda permita atualizar e conciliar pelo autor, canal e suporte para instalações sem NSIS, política de destino do atualizador, tratamento da 1.4.9 e prova com pacotes autênticos em ambiente descartável. Exigir novo ensaio para as lacunas antes de considerar avanço. Downgrade inseguro. Não houve alteração funcional, autorização de publicação, implantação, ativação ou reabertura, nem início de DEP-04, DEP-05 ou DEP-06.
