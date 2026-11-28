# Primeira distribuição dos instaladores do Odisigner PDF

Publicar juntos no GitHub Releases o pacote Debian `amd64`, o instalador Windows x64 e o DMG universal para Macs Intel e Apple Silicon. O lançamento usa o fluxo de assinatura disponível no projeto. A primeira versão pode sair com o executável Windows sem assinatura de editor e o Mac com assinatura ad hoc.

## Preparação e provas de 27 de novembro de 2026

- [x] Acrescentar a instalação dos três arquivos aos respectivos jobs da tag. Cada job precisa abrir um PDF externo e localizar seu texto na janela da cópia instalada antes de enviar os artefatos.
- [x] Reproduzir a falha do pacote `1.16.1` em Ubuntu 24.04.5 mínimo. O APT concluía a instalação, mas o leitor encerrava com código 127 porque faltava `libasound.so.2`.
- [x] Empacotar a correção e instalar o novo `.deb` em outra VM limpa. O APT instalou `libasound2t64`, o assinador nativo respondeu e o leitor renderizou o PDF como usuário comum com o sandbox ativo. Com o mesmo nome de arquivo e outro conteúdo, o teste falhou na verificação do texto. O SHA-256 do pacote testado foi `21ba788e117376c77d9cf5ca691f5ecc43f1b2a4af28d39839d6d06e3ec33346`.
- [x] Instalar o mesmo arquivo em uma VM limpa de Debian 13.8 `amd64`. O APT resolveu a dependência de áudio, o assinador respondeu e a cópia instalada abriu o PDF externo. O processo de renderização executou com UID 1000, filtro seccomp ativo e namespace de PID.
- [x] Incluir no publicador a verificação da tag mais recente e do conteúdo completo dos três downloads sem autenticação. Os testes cobrem tag anterior, arquivo inacessível e arquivo com o mesmo tamanho e bytes diferentes.
- [x] Preparar as instruções de instalação e os links permanentes para aplicar depois da publicação.

## Retomada e aceite

- [ ] Restabelecer o Actions da conta proprietária. Em 27 de novembro, o GitHub recusou os disparos da CI na `main` e na candidata `ci/instaladores-odisigner` com HTTP 422 e a mensagem “Actions has been disabled for this user”. O repositório tem a opção habilitada.
- [ ] Executar a CI da candidata e conferir os três sistemas. Após integrar a preparação à `main`, confirmar que a CI passou para essa revisão.
- [ ] Em uma cópia limpa e atualizada da `main`, executar `npm run release`. Partindo de `1.16.1`, a tag prevista é `v1.16.2`. Se um job falhar por causa transitória, repetir os jobs da execução original da tag e retomar com `npm run release -- --publish-only`. Uma correção de código exige nova versão e nova tag.
- [ ] Conferir os resultados dos testes nativos de instalação em Windows e macOS e do pacote Debian no job da tag. Repetir a verificação pública, se necessário, com `node scripts/check-release.mjs v1.16.2 --public-downloads`, usando a tag efetiva.
- [ ] Com os três downloads confirmados, integrar o texto de instalação ao README e aos guias de segurança e assinatura. Conferir os links a partir do README público.
