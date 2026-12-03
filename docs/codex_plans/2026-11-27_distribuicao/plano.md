# Primeira distribuição dos instaladores do Odisigner PDF

Publicar juntos no GitHub Releases o pacote Debian `amd64`, o instalador Windows x64 e o DMG universal para Macs Intel e Apple Silicon. O lançamento usa o fluxo de assinatura disponível no projeto. A primeira versão pode sair com o executável Windows sem assinatura de editor e o Mac com assinatura ad hoc.

## Preparação e provas de 27 de novembro de 2026

- [x] Acrescentar a instalação dos três arquivos aos respectivos jobs da tag. Cada job precisa abrir um PDF externo e localizar seu texto na janela da cópia instalada antes de enviar os artefatos.
- [x] Reproduzir a falha do pacote `1.16.1` em Ubuntu 24.04.5 mínimo. O APT concluía a instalação, mas o leitor encerrava com código 127 porque faltava `libasound.so.2`.
- [x] Empacotar a correção e instalar o novo `.deb` em outra VM limpa. O APT instalou `libasound2t64`, o assinador nativo respondeu e o leitor renderizou o PDF como usuário comum com o sandbox ativo. Com o mesmo nome de arquivo e outro conteúdo, o teste falhou na verificação do texto. O SHA-256 do pacote testado foi `21ba788e117376c77d9cf5ca691f5ecc43f1b2a4af28d39839d6d06e3ec33346`.
- [x] Instalar o mesmo arquivo em uma VM limpa de Debian 13.8 `amd64`. O APT resolveu a dependência de áudio, o assinador respondeu e a cópia instalada abriu o PDF externo. O processo de renderização executou com UID 1000, filtro seccomp ativo e namespace de PID.
- [x] Incluir no publicador a verificação da tag mais recente e do conteúdo completo dos três downloads sem autenticação. Os testes cobrem tag anterior, arquivo inacessível e arquivo com o mesmo tamanho e bytes diferentes.
- [x] Preparar as instruções de instalação e os links permanentes para aplicar depois da publicação.

## Dependências do empacotamento em 3 de dezembro

A CI detectou alertas em `cross-spawn`, `tar` e `minimatch`. A instalação limpa com as versões corrigidas passou na auditoria do npm. O teste de download do `node-gyp` reproduziu uma incompatibilidade com a interface de leitura do `tar` 8. Depois da adaptação, o `node-gyp` instalou os cabeçalhos oficiais do Node 22 e recusou o mesmo arquivo de teste quando seu SHA-256 divergiu. O pós-instalação também passou com `npm ci --omit=dev`. O empacotador gerou o `.deb` amd64 e o assinador desse pacote respondeu ao teste local.

O Xcode 26.6 empacotou o aplicativo universal e interpretou o caminho passado após `-verify_arch` como outra arquitetura. Com o caminho antes da opção, o teste com dois executáveis Mach-O aceitou o binário combinado e recusou cada arquitetura isolada. A CI e o fluxo da tag usam essa ordem. [Execução que identificou a falha no Mac](https://github.com/PedroHenriquePdR/odisigner-pdf/actions/runs/47151258946)

## Retomada e aceite

- [x] Confirmar a reativação do Actions. Em 3 de dezembro, o GitHub aceitou o disparo na `main` e iniciou os três jobs. Em 27 de novembro, a mesma operação retornava HTTP 422. [Execução após o desbloqueio](https://github.com/PedroHenriquePdR/odisigner-pdf/actions/runs/47148821815)
- [x] A CI passou em Windows, macOS e Linux na candidata, na revisão integrada à `main` e no commit de lançamento. [Candidata](https://github.com/PedroHenriquePdR/odisigner-pdf/actions/runs/47154093644) · [Integração](https://github.com/PedroHenriquePdR/odisigner-pdf/actions/runs/47155475999) · [Commit de lançamento](https://github.com/PedroHenriquePdR/odisigner-pdf/actions/runs/47156808500)
- [x] O comando `npm run release` em um checkout limpo gerou a tag `v1.16.3` e publicou os arquivos de todos os sistemas juntos. [Odisigner PDF 1.16.3](https://github.com/PedroHenriquePdR/odisigner-pdf/releases/tag/v1.16.3)
- [x] Os três jobs instalaram a respectiva distribuição e abriram um PDF externo. O job do Mac conferiu as duas arquiteturas. O publicador conferiu os arquivos de atualização e comparou os tamanhos e SHA-256 dos três downloads anônimos com os da tag. [Compilação e testes dos instaladores](https://github.com/PedroHenriquePdR/odisigner-pdf/actions/runs/47156808251)
- [x] Integrar ao README os links permanentes e as instruções de instalação, com referências nos guias de segurança e assinatura.
- [x] Os três links do README renderizado pelo GitHub responderam sem autenticação com HTTP 200 e com os tamanhos publicados na tag. [Downloads na página do repositório](https://github.com/PedroHenriquePdR/odisigner-pdf#downloads)
