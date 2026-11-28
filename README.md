# Odisigner PDF

O Odisigner PDF é um leitor de PDFs para Windows, macOS e Linux que assina documentos com o certificado digital A1 ICP-Brasil já instalado no computador. Você escolhe o certificado, clica no ponto da página onde quer o selo e salva uma cópia assinada. Também pode assinar sem mostrar o selo. [Conheça o site do Odisigner PDF](https://pedrohenriquepdr.github.io/odisigner-pdf/)

## Novidades de novembro de 2026

- **Coassinatura.** Um segundo titular pode usar seu próprio A1 para assinar outra revisão do mesmo PDF. As assinaturas anteriores são preservadas na cópia. [Ver a mudança](https://github.com/PedroHenriquePdR/odisigner-pdf/commit/ac17fbe7218872f632944ea5350bc79db9740efd)
- **Português do Brasil.** O leitor abre em português e permite trocar para inglês nas configurações. Os modelos de OCR dos dois idiomas acompanham o aplicativo para reconhecer texto sem conexão. [Ver a mudança](https://github.com/PedroHenriquePdR/odisigner-pdf/commit/810a869f3454935c5bbe138d35dbbffdd8f40872)
- **Selo visível.** Escolha a página e o ponto onde o nome do titular e a data da assinatura devem aparecer. [Ver a mudança](https://github.com/PedroHenriquePdR/odisigner-pdf/commit/bb824e45fc9a6b2059ce8d5bd2aa8724510e1a07)

![Odisigner PDF em português com um acordo de colaboração aberto, duas miniaturas de páginas e um trecho destacado em amarelo.](docs/site-assets/leitor.webp)

## Downloads

Os instaladores de Windows, macOS e Linux são publicados juntos. Até o primeiro lançamento, você já pode baixar o código-fonte e executar o aplicativo no seu computador. [Consultar lançamentos](https://github.com/PedroHenriquePdR/odisigner-pdf/releases) · [Baixar o código-fonte (.zip)](https://github.com/PedroHenriquePdR/odisigner-pdf/archive/refs/heads/main.zip) · [Como executar](#executar-no-computador)

<details>
<summary>Ver links dos instaladores (ativos a partir do primeiro lançamento)</summary>

| Sistema | Download da versão mais recente |
| --- | --- |
| Windows de 64 bits (x64) | [Odisigner-PDF-Setup.exe](https://github.com/PedroHenriquePdR/odisigner-pdf/releases/latest/download/Odisigner-PDF-Setup.exe) |
| macOS (Intel e Apple Silicon) | [Odisigner-PDF-mac.dmg](https://github.com/PedroHenriquePdR/odisigner-pdf/releases/latest/download/Odisigner-PDF-mac.dmg) |
| Linux (Debian ou Ubuntu, amd64) | [Odisigner-PDF-linux-amd64.deb](https://github.com/PedroHenriquePdR/odisigner-pdf/releases/latest/download/Odisigner-PDF-linux-amd64.deb) |

</details>

## Como nasceu

O projeto começou com uma necessidade de quem já assinava documentos no Foxit. Depois de importar um certificado A1 de um arquivo `.pfx` ou `.p12`, seria bom poder usá-lo também em um leitor de PDF de código aberto. O ponto de partida foi o **Folio**, criado por **mberman84** e desenvolvido com a comunidade. A ideia foi apresentada ao projeto e ganhou uma implementação no fork de Pedro Henrique, primeiro com a assinatura pelo repositório de certificados do computador e, depois, com um selo que o usuário posiciona na página. [Folio original](https://github.com/Forward-Future/folio) · [Proposta de assinatura A1](https://github.com/Forward-Future/folio/issues/103)

**Odisigner PDF** reúne **Odi**, de **Odisseu**, e **signer**, “quem assina” em inglês. **PDF** identifica o documento que motivou o projeto. A partir dessa contribuição, o Odisigner PDF segue como projeto independente, com este repositório e manutenção próprios. O histórico Git preserva os commits e a autoria do Folio. [Implementação que deu origem ao projeto](https://github.com/PedroHenriquePdR/odisigner-pdf/commit/2d3df1129c84b40e3ba2e7db9f14277be1a4a245)

## Executar no computador

Para executar pelo código-fonte, instale Node.js 22, Go 1.26.11 e um compilador C. No Windows, use MinGW-w64, no macOS, as ferramentas de linha de comando do Xcode, e no Linux, um compilador como GCC e a biblioteca NSS softokn.

Se você baixou o ZIP, extraia os arquivos, abra o terminal na pasta que contém `package.json` e comece pelo comando `npm ci`. Se preferir clonar o repositório com o Git, execute a sequência completa.

```sh
git clone https://github.com/PedroHenriquePdR/odisigner-pdf.git
cd odisigner-pdf
npm ci
npm run app
```

O último comando compila o assinador nativo e abre o aplicativo. A interface começa em português do Brasil. Em **Configurações → Geral → Idioma**, escolha **English** para mudar para inglês. A preferência vale para as abas abertas e para a próxima execução. O selo do certificado A1 usa português.

Para usar o leitor no navegador durante o desenvolvimento, execute `npm run dev`. A assinatura com certificado exige o aplicativo desktop. No Ubuntu com restrição de namespaces, veja o ajuste para o Electron caso ele informe um erro de sandbox na primeira execução. [Execução no Ubuntu](CONTRIBUTING.md#sandbox-do-electron-no-ubuntu)

## Assinar um PDF

1. Importe o seu A1 no repositório do usuário. No Windows, use **Usuário Atual → Pessoal**. No Ubuntu, use o banco NSS compartilhado com o Chromium. No macOS, use o chaveiro do usuário.
2. Abra um PDF no aplicativo e escolha **Mais → Assinar com certificado**. Selecione o titular e confira o emissor e a validade.
3. Se o PDF já tiver assinaturas, o diálogo mostrará a quantidade encontrada. Escolha um campo de assinatura disponível ou crie outro quando as permissões do documento permitirem. Para posicionar um selo novo, escolha a página e clique na prévia. Também é possível assinar sem acrescentar um selo.
4. Clique em **Assinar cópia** e confirme no diálogo do sistema. O nome sugerido termina em `(assinado).pdf` na interface em português. O aplicativo preserva o arquivo de origem.

A cópia pode seguir para o próximo titular assinar. Cada assinatura ocupa uma revisão do mesmo PDF. O selo pode mostrar o CPF ou CNPJ completo quando o certificado identifica o titular de forma inequívoca. O comando **Assinar** da barra de ferramentas insere uma imagem da assinatura manuscrita. [Guia de assinatura, repositórios de certificados e limites](docs/assinatura-icp-brasil.md)

Para conferir uma assinatura ICP-Brasil, o titular pode enviar a cópia assinada ao serviço **VALIDAR**, do ITI. A verificação automatizada do projeto usa OpenSSL e certificados fictícios. A aceitação de um documento assinado com um A1 real no VALIDAR ainda está pendente. [VALIDAR do ITI](https://validar.iti.gov.br/)

## O que o leitor oferece

- Abertura de PDFs, documentos Word e links, com abas, arquivos recentes, miniaturas e marcadores de página.
- Busca, realce, notas, desenho, caixas de texto e edição de texto e imagens em PDFs compatíveis.
- Reconhecimento de texto em digitalizações, reorganização e exportação de páginas, salvamento de cópias e impressão avançada. [Guia de impressão](docs/printing.md)
- Perguntas sobre o documento com um provedor de IA escolhido pelo usuário. O envio de conteúdo ocorre quando você faz uma pergunta.

O reconhecimento de texto (OCR) começa em português e funciona sem conexão desde a primeira digitalização. O modelo de inglês também acompanha o aplicativo. Em **Configurações → Geral → Idiomas de OCR**, você pode combinar idiomas ou baixar modelos adicionais para usar sem conexão. A escolha do idioma da interface é independente dos idiomas de OCR. Preferências de OCR já salvas continuam em vigor.

O guia original em inglês detalha os atalhos, a edição, as anotações e outros recursos de leitura herdados do Folio. [Guia da versão de origem](https://github.com/PedroHenriquePdR/odisigner-pdf/blob/2d3df1129c84b40e3ba2e7db9f14277be1a4a245/README.md#read-and-navigate)

## Privacidade

A assinatura usa a chave privada no repositório de certificados do sistema. O aplicativo não exige uma conta para ler ou assinar e não envia automaticamente o PDF ao ITI. Documentos recentes, anotações e preferências ficam no perfil local do Odisigner PDF. O uso de links externos, modelos de OCR adicionais e serviços de IA pode envolver acesso à rede. [Política de segurança](SECURITY.md)

## Contribuir e verificar

Relate problemas ou proponha melhorias nas issues deste repositório. Para verificar a compilação, execute `npm run build`. Os comandos `npm test`, `npm run test:certsign` e `npm run smoke` cobrem a interface, o assinador e os fluxos de uso no desktop. [Como contribuir](CONTRIBUTING.md) · [Issues do Odisigner PDF](https://github.com/PedroHenriquePdR/odisigner-pdf/issues)

## Licença e créditos

O Odisigner PDF é distribuído sob a licença MIT. O aviso original **Copyright (c) 2026 mberman84** acompanha o projeto. As bibliotecas, fontes e demais componentes mantêm suas próprias licenças. [Licença MIT](LICENSE) · [Créditos e licenças de terceiros](THIRD_PARTY_NOTICES.md) · [Histórico herdado do Folio](CHANGELOG.md)
