# Segurança do Odisigner PDF

## Comunicar uma vulnerabilidade

Use o formulário privado de segurança do próprio repositório. Informe a versão ou o commit, o sistema operacional, o impacto e os passos para reproduzir com um documento de exemplo que possa compartilhar. A página **About Odisigner PDF** mostra a versão. [Relato privado no GitHub](https://github.com/PedroHenriquePdR/odisigner-pdf/security/advisories/new)

As versões com correções são publicadas no GitHub Releases. Quem instalou o pacote Debian, usa o Windows portátil ou recebeu um aviso de atualização manual no Mac deve baixar a nova versão. Quem compila a branch `main` pode atualizar o código e as dependências em um checkout limpo. [Downloads e instruções de instalação](README.md#downloads) · [Executar pelo código-fonte](README.md#executar-no-computador)

## Abrir documentos

- O pdf.js interpreta os PDFs. O leitor desativa JavaScript de documentos e formulários XFA. A interface usa um renderer isolado do Electron, sem acesso direto a Node.js e com uma política de segurança de conteúdo. O processo principal só aceita as operações autorizadas dos frames do leitor.
- Antes de abrir um link no navegador do sistema, o aplicativo pede confirmação do destino. Os dois endereços de ajuda de provedores de IA expressamente autorizados no aplicativo abrem diretamente. Para importar um URL, o processo principal verifica cada destino e seus endereços. Um proxy temporário limita as conexões aos endereços aprovados e o Chromium verifica o nome no HTTPS. Redirecionamentos e subrecursos passam pelos mesmos controles. O acesso a um endereço local exige confirmação da origem e dos endereços. O importador recusa certificados TLS de cliente.
- A captura de uma página web ocorre em sessão temporária separada, sem preload nem acesso a Node.js, com tempo de execução limitado. Somente o PDF resultante chega ao leitor.
- Microsoft Word ou LibreOffice podem converter documentos com as permissões do usuário. A automação do Word desativa macros e atualização de vínculos ao abrir e imprimir. O LibreOffice usa um perfil temporário que bloqueia macros e links de origens não confiáveis. Ambos os conversores podem ter acesso à rede. O conversor interno de `.docx` usa processo separado, limites de memória e expansão, e uma janela isolada com rede e JavaScript desativados para imprimir o resultado. O limite de entrada é 300 MiB.
- Os pacotes do Electron desativam a execução como Node e as opções de depuração e carregam o código de entrada do arquivo `app.asar`. Windows e macOS também verificam a integridade desse arquivo. A impressão do PDF usa o Chromium. [Fuses do Electron](https://www.electronjs.org/docs/latest/tutorial/fuses)

## Assinatura A1 e dados locais

A chave privada do A1 é utilizada através do repositório de certificados do usuário. Antes de assinar, o aplicativo mostra o titular e o documento na confirmação do sistema. A confirmação identifica o campo reservado, quando escolhido, e informa se a cópia receberá um novo selo. A aparência opcional pode incluir o CPF ou CNPJ completo do titular. O titular decide se envia a cópia assinada ao VALIDAR. [Guia de assinatura](docs/assinatura-icp-brasil.md)

Recentes, posições de leitura e imagens de assinaturas manuscritas lembradas são dados locais do perfil do aplicativo, sem criptografia própria. O Odisigner PDF usa um perfil independente do Folio.

## Serviços opcionais de IA

O processo principal controla a comunicação com o provedor escolhido. O acesso ao ChatGPT usa OAuth com PKCE e verificações de estado, nonce e token. O aplicativo usa a proteção de credenciais do sistema quando disponível. Em Linux sem chaveiro compatível, a sessão do ChatGPT dura enquanto o aplicativo está aberto. A integração com Claude Code usa o programa do usuário em um diretório temporário privado e desativa suas ferramentas. A chave do OpenRouter é verificada no processo principal e não retorna ao leitor. O conteúdo do documento é enviado ao provedor quando o usuário faz uma pergunta. O OpenRouter pode encaminhá-lo ao provedor que executa o modelo selecionado.

## Distribuição

Os instaladores e arquivos de atualização são publicados juntos na página de releases deste repositório. O fluxo de publicação confere a versão e os downloads públicos e aceita credenciais próprias de assinatura para Windows e macOS. O pacote Debian é atualizado manualmente. [Releases do projeto](https://github.com/PedroHenriquePdR/odisigner-pdf/releases) · [Detalhes sobre a assinatura de instaladores](SIGNING.md)
