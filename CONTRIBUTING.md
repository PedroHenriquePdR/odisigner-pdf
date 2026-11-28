# Contribuir com o Odisigner PDF

Pesquise as issues e pull requests abertos antes de começar. Correções pequenas para um defeito evidente podem ir direto para um pull request. Para funcionalidades ou mudanças de comportamento, abra uma issue descrevendo a necessidade e combine o escopo com a manutenção. [Issues](https://github.com/PedroHenriquePdR/odisigner-pdf/issues)

## Relatar um problema

Inclua a versão mostrada em **About Odisigner PDF**, o sistema operacional, os passos para reproduzir, o resultado esperado e o observado. Se um arquivo for necessário, use um PDF de exemplo que possa ser compartilhado. Um relato sobre assinatura pode indicar o tipo de certificado e a mensagem apresentada. A chave privada e as senhas pertencem ao titular. Para uma vulnerabilidade, use o canal privado. [Segurança](SECURITY.md)

## Desenvolver e testar

Use Node.js 22, Go na versão fixada em `native/certsign/go.mod` e um compilador C para o sistema. Execute `npm ci` e `npm run app` para abrir o aplicativo desktop. O comando `npm run dev` inicia o leitor no navegador. Para trabalhar com o servidor de desenvolvimento no Electron, compile o assinador com `npm run build:certsign`, defina `ODISIGNER_DEV_URL` com o endereço local mostrado pelo Vite e execute `npx electron .`. [Instruções de compilação](README.md#executar-no-computador)

```sh
npx tsc --noEmit
npm test
npm run test:certsign
npm run build
npm run smoke
```

### Sandbox do Electron no Ubuntu

Se o Electron de desenvolvimento encerrar com “SUID sandbox helper binary was found, but is not configured correctly” e você tiver o Chrome estável instalado, o auxiliar de sandbox fornecido pelo Chrome pode ser usado pelo Electron. Confira com `stat -c '%U %a' /opt/google/chrome/chrome-sandbox` que o proprietário é `root` e o modo é `4755`. Depois de `npm ci`, aponte a cópia de desenvolvimento do Electron para esse auxiliar e inicie o aplicativo.

```sh
ln -sf /opt/google/chrome/chrome-sandbox node_modules/electron/dist/chrome-sandbox
npm run app
```

O link fica dentro de `node_modules` e pode ser recriado após reinstalar as dependências. Em uma instalação sem esse auxiliar, o administrador pode autorizar o binário de desenvolvimento em um perfil AppArmor específico. [Sandbox e AppArmor em builds de desenvolvimento do Chromium](https://chromium.googlesource.com/chromium/src/+/main/docs/security/apparmor-userns-restrictions.md)

## Enviar um pull request

Envie uma alteração por pull request. Descreva no título o que muda para a pessoa que usa o aplicativo. No corpo, explique o problema, a mudança e como a verificou, identifique os sistemas testados e vincule a issue ou aprovação pertinente. Para mudanças visíveis, anexe as capturas de antes e depois ao pull request. Se usou um agente de IA, identifique o modelo e a ferramenta. [Modelo de pull request](.github/pull_request_template.md)

A manutenção usa squash merge após revisão e verificações de CI nas três plataformas. A versão e as notas de lançamento são atualizadas no lançamento. Cada contribuição segue a licença MIT do projeto. [Licença](LICENSE)

## Publicar versões

O mantenedor responsável parte da `main` atualizada e usa `npm run release`, com a CLI do GitHub autenticada no repositório Odisigner PDF. A rotina cria a versão e a tag, aguarda os três builds, publica os artefatos em conjunto e verifica o resultado. Para retomar depois do build, use `npm run release -- --publish-only`. [Procedimento de lançamento](AGENTS.md) · [Credenciais de assinatura dos instaladores](SIGNING.md)

Após a publicação, a rotina baixa anonimamente o instalador do Windows, o DMG e o pacote Debian pelos links da versão mais recente. Ela compara o tamanho e o SHA-256 de cada download com o arquivo da tag publicada. Para repetir essa conferência, execute `node scripts/check-release.mjs vX.Y.Z --public-downloads`, substituindo `vX.Y.Z` pela tag esperada.
