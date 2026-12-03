# Assinar um PDF com seu certificado A1

O Odisigner PDF para desktop usa um A1 ICP-Brasil já instalado para gerar uma cópia assinada do PDF. Você importa o arquivo `.pfx` ou `.p12` com a chave privada uma vez. O Odisigner PDF usa o repositório de certificados do computador a cada assinatura.

## Onde instalar

| Sistema | Repositório lido pelo Odisigner PDF |
| --- | --- |
| Windows | **Pessoal** do **Usuário Atual**. Ao importar o PFX, escolha esse usuário e esse repositório. |
| Ubuntu e outras distribuições Linux | Banco NSS compartilhado usado pelo Chromium. Se a pasta `~/.pki/nssdb` existir, ela tem precedência. Nas instalações mais recentes, o caminho é `$XDG_DATA_HOME/pki/nssdb` ou `~/.local/share/pki/nssdb`. Um perfil exclusivo do Firefox pode usar outro banco. |
| macOS | Chaveiro do usuário. Importe o arquivo no Acesso às Chaves e confira se o certificado aparece em **Meus Certificados** com a chave privada associada. |

## Como assinar

1. Abra um PDF no Odisigner PDF para desktop e escolha **Mais → Assinar com certificado**.
2. Se o banco NSS pedir a senha, informe a senha desse banco. Selecione o certificado pelo titular, emissor e vencimento.
3. Se aparecer **Campo de assinatura**, escolha o campo reservado ao seu papel no documento. A lista informa o nome e a página. Para criar um campo próprio, escolha **Criar um campo de assinatura** quando essa opção estiver disponível. Em um campo reservado, o selo ocupa a posição definida pelo autor do PDF. Em um campo novo, escolha a página e clique na prévia para posicioná-lo. Para assinar sem acrescentar um selo, desmarque **Adicionar um selo visível**.
4. Clique em **Assinar cópia**. Confira o documento e o certificado na confirmação do sistema. Ela mostra a página escolhida ou informa que a assinatura ficará sem selo. Ao confirmar, o Odisigner PDF gera uma cópia com o sufixo `(assinado).pdf`.

O selo de um campo criado pelo Odisigner aparece no PDF e na impressão. Em um campo reservado, a impressão segue a configuração definida pelo autor. O selo exibe o nome do titular e o horário da assinatura com o fuso. Se o A1 identificar o documento do titular de forma inequívoca, o selo também exibirá o CPF completo da pessoa física ou o CNPJ completo da empresa. Esse dado ficará visível para quem receber a cópia. A aparência faz parte do conteúdo protegido pela assinatura digital. Se a fonte do selo não contiver um caractere do nome, o Odisigner PDF permite prosseguir com a opção de assinatura sem selo.

## Assinar depois de outra pessoa

Abra o PDF assinado que você recebeu, inclusive quando a primeira pessoa usou outro aplicativo. O diálogo mostra quantas assinaturas digitais encontrou. Ao confirmar, o Odisigner mantém os bytes do arquivo recebido e acrescenta uma revisão com a sua assinatura. Você pode enviar a cópia resultante ao próximo signatário. Cada assinatura protege o documento até a revisão em que foi feita.

Se houver edições locais pendentes, o diálogo pedirá sua confirmação para assinar a versão recebida. A prévia e a cópia assinada usarão essa versão. As edições continuarão no leitor. Se o leitor pedir para reabrir o original, use o arquivo assinado que recebeu.

O autor pode certificar o PDF e limitar as alterações posteriores. Quando a certificação permite outras assinaturas, o Odisigner oferece os campos compatíveis e, quando permitido, um novo campo invisível. Se a aparência do campo precisar ser preservada ou a área disponível for pequena demais para o selo, é possível assiná-lo sem acrescentar a marca. Quando a certificação proíbe qualquer alteração, solicite ao remetente uma versão que admita outras assinaturas.

O assinador informa quando encontra uma revisão inconsistente ou um requisito de assinatura que não consegue cumprir. Documentos criptografados, PDF/A-1 e formulários XFA continuam fora do fluxo. Para assinar pela primeira vez um documento cujo conteúdo você editou ou cujas páginas reorganizou, use **Salvar uma cópia** e reabra a cópia.

Uma primeira assinatura feita pelo Odisigner permite outras assinaturas. Se o documento já tiver campos reservados, os próximos titulares poderão escolhê-los. Em um PDF assinado pelo Odisigner sem campos livres, o próximo titular poderá acrescentar sua assinatura sem selo.

## Conferência pelo titular

Para conferir os certificados e o resultado de cada assinatura ICP-Brasil, envie **somente a cópia final assinada** ao VALIDAR. O Odisigner inspeciona a estrutura e as permissões do PDF localmente. A análise da cadeia de confiança e da revogação dos certificados anteriores cabe ao serviço de validação escolhido pelo titular. O arquivo PFX e as senhas ficam com você. [VALIDAR do ITI](https://validar.iti.gov.br/)

O formato implementado é PAdES ICP-Brasil com a política AD-RB v1.3. Nos testes automatizados o OpenSSL confere a assinatura com um certificado fictício e detecta uma alteração posterior nos bytes assinados. A confirmação de conformidade no ITI depende de um documento assinado com um certificado real da cadeia ICP-Brasil. [Guia de orientações aos desenvolvedores do ITI](https://validar.iti.gov.br/guia-desenvolvedor.html)

## Executar pelo código-fonte

Para executar a versão disponível na branch `main`, use Node.js 22, Go 1.26.11 e um compilador C compatível com o sistema. No macOS o build usa as ferramentas de linha de comando do Xcode. No Windows o build nativo usa MinGW. No Linux o sistema precisa ter a biblioteca NSS softokn.

```sh
git clone https://github.com/PedroHenriquePdR/odisigner-pdf.git
cd odisigner-pdf
npm ci
npm run app
```

O assinador nativo é compilado junto com o aplicativo de desenvolvimento. Nos instaladores de Linux, Windows e macOS, ele já acompanha o leitor. [Baixar o Odisigner PDF](../README.md#downloads)
