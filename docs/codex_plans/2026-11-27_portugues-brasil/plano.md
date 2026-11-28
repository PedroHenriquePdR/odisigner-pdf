# Português do Brasil como idioma padrão

O Odisigner PDF deve abrir em português do Brasil no desktop e no navegador, inclusive em sistemas configurados em inglês. A pessoa pode escolher inglês em **Configurações → Geral → Idioma**. O reconhecimento de texto começa em português quando ainda não existe uma escolha de OCR. Os modelos de português e inglês acompanham a aplicação.

## Implementação e verificação

- [x] Guardar a preferência no perfil do Electron ou no armazenamento local do navegador. Na ausência de armazenamento do navegador, aplicar a escolha durante a sessão. Os testes cobrem perfis novos, valores inválidos e preferências já salvas.
- [x] Traduzir a interface, os controles do PDF.js, os menus e os diálogos do aplicativo. O teste de navegador abre PDFs vazios e danificados, troca o idioma com um aviso aberto e confere que o nome original do arquivo continua legível. Os testes dos catálogos conferem os parâmetros das mensagens.
- [x] Aplicar a troca às abas abertas. O teste do Electron preenche um formulário, muda o idioma em outro PDF, volta à primeira aba e confere o valor na cópia exportada. Em seguida, reinicia com o mesmo perfil e verifica o idioma salvo.
- [x] Incluir o modelo de OCR `por` e manter o acesso aos resultados já reconhecidos em inglês. O teste de leitura usa uma página com a imagem de “São João recebe a informação” e bloqueia as requisições HTTP e HTTPS. O teste de exportação reabre a cópia com texto pesquisável e confere a acentuação.

## Validação por plataforma

A base `c90a9f1` passou nos 290 testes que já existiam. No Linux, passaram os 305 testes da aplicação, a checagem TypeScript, a compilação de produção, o teste de navegador e o smoke do Electron com impressão. O pacote Linux contém os dois idiomas do Electron, o catálogo Fluent do PDF.js e os modelos de OCR de português e inglês, conferidos pelos respectivos hashes SHA-256.

A matriz do repositório cobre também Windows e macOS. O usuário autorizou o envio do commit para a branch `ci/portugues-brasil` com a resposta “Sim, executar a CI nas três plataformas”.
