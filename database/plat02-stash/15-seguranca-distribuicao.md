# DEP-03 • Segurança da distribuição local

## Limites de confiança

O produto e o binário da experiência são OesteDEP03f0c736, o identificador é org.oestelab.dep03f0c736 e o publicador é OesteLabF0c736. Chaves Tauri experimentais independentes, uma de assinatura e outra negativa. Certificado TLS de laboratório com SAN IP 127.0.0.1. A cópia privada de tauri-plugin-updater 2.14.1 foi selecionada por paths do Cargo e substituiu a seleção de autoridades do cliente HTTP pela raiz experimental nas duas construções de ClientBuilder, com no_proxy. As verificações TLS e de assinatura continuaram ativas. Nenhuma raiz foi adicionada ao Windows. Não há equivalência com confiança pública, nem resultado de SmartScreen. A lista de hosts autorizados no CSP da WebView não controla o cliente HTTP Rust.

O artefato usa apenas o manifesto HTTPS no loopback 18493, a API e Realtime do proxy local 18494. O ensaio adverso usa a porta 18496, outro origin válido com a mesma raiz. O gerador substitui a configuração de Supabase por um marcador sem privilégios. O proxy injeta credencial anônima sintética local. Perfis de teste, CSP, resolução de nomes da WebView e rotas Chrome limitam conexões. Controle por configuração e destino verificado, sem captura integral de pacotes nem alegação sobre toda a telemetria do sistema. O exame dos insumos e PE procura o identificador do backend hospedado, o caminho da distribuição pública e material das chaves de teste. A ausência desses indicadores não é uma auditoria universal de segredos. Os hashes das chaves públicas e da âncora ficam na proveniência.

## Prova e resultados

Usar [evidências](15-evidencias.json) em `log.negative-c.trials` e `server.events`, mais os registros upgrade, loop e kept por origem. Em cada negativo o teste chama o plugin nativo com o contrato IPC real, sem chamar install. Nenhum erro de download recebeu o recurso de bytes verificados. Os negativos não simulam execução forçada de um pacote inválido. A oferta legítima passou pelo diálogo do produto. O manifesto só anuncia windows-x86_64-nsis. Não existe chave genérica.

| Ensaio | Esperado | Observado e classificação |
|---|---|---|
| HTTPS cortado na consulta / corpo inválido | nenhum pacote | falha de envio / decodificação, APROVADO |
| Só seletor MSI ou desconhecido em instalação NSIS | sem seleção | erro de chave ausente, APROVADO nesta direção |
| Binário real sem marca UNK | não receber NSIS | buscou somente windows-x86_64 e não encontrou pacote, APROVADO |
| Cliente MSI | não receber NSIS | sem instalação por máquina, NÃO EXECUTADO |
| Versão menor e repetição na mesma versão | nenhuma oferta | none, APROVADO |
| Arquivo ausente | sem bytes | 404, APROVADO |
| Transferência truncada após 262144 bytes | sem bytes válidos | erro de corpo, APROVADO |
| Assinatura inválida | recusar | erro de codificação, APROVADO |
| Outra chave válida | recusar | chave diferente, APROVADO |
| Bit alterado após assinatura | recusar | verificação criptográfica falhou, APROVADO |
| Pacote correto com e sem Content-Length | receber 6609727 bytes | tamanho igual, Finished e validação nativa em ambos, APROVADO |
| Mudança direta de porta e 302 para outra origem | reter o destino previsto para distribuição | ambos aceitos com o pacote íntegro, REPROVADO para restrição de origem |

O teste não demonstrou execução de binário adulterado. Um endereço válido sob a confiança usada conseguiu fornecer os mesmos bytes assinados. A assinatura do arquivo não autentica sozinha política de origem, conteúdo do manifesto nem relação semântica entre versão anunciada e versão do binário. A falta de rejeição de destino não estava descrita como garantia do produto. É uma lacuna para a decisão de distribuição, sem proposta implementada.

O NSIS da candidata tem SHA-256 `0918f8686a45183a3f86b1f94aba2f44c9b0dc4f6523197651404eb4b02c7163`. A adulteração produziu `5f2a5ac09bf57afc433cbc9afe1a9b0a68b4f4da2f9c0eb6cda6c86c00f9ccea`. Cada artefato tem tamanho e digest em [proveniência](15-proveniencia.json). O inspetor usa a chave pública de laboratório, o identificador de chave e Ed25519 sobre BLAKE2b-512 para conferir a assinatura de dados e repete após alterar um bit. A prova completa do plugin sobre pacote legítimo e adversos foi feita em NSIS. Não confundir assinatura do atualizador com Authenticode. Tabela de certificados PE vazia e nenhum stream DigitalSignature observado na leitura MSI. Nenhum certificado oficial consultado. Sem homologação de Windows ou publicação.

O MSI traz ALLUSERS=1. A execução por máquina não assegurava o isolamento exigido. A exclusão de seletor observada no NSIS não prova o comportamento integral de clientes MSI, portáteis e sem direito de instalar. Exigir atendimento verificável para esses clientes e prova de seleção com o tipo real antes de liberar um canal.
