# Trabalhar no Odisigner PDF

O aplicativo compartilha o código entre Windows, macOS e Linux. Considere as três plataformas em cada mudança.

## Preparar uma alteração

- Use o estilo do código existente. Mostre atalhos com `keys()` em `src/platform.ts`. Caminhos, menus e atalhos variam conforme o sistema.
- Confira `electron/main.cjs` para comportamento da janela, abertura de arquivos, isolamento do perfil e atualizações. O empacotamento fica em `package.json`, `build/installer.nsh` e `build/linux/`.
- Antes do commit, execute `npx tsc --noEmit`, `npm run build` e `npm run smoke`. O smoke abre o Electron em segundo plano e preserva a área de transferência do usuário. Scripts de teste devem obter o binário de `scripts/electron-path.mjs`. Abra uma janela visível ou use `ODISIGNER_SMOKE_SHOW=1` apenas quando solicitado.
- A CI em `.github/workflows/ci.yml` verifica as três plataformas em pushes na `main` e em pull requests. Faça a revisão das três antes de lançar.

## Pull requests

Abra um pull request quando solicitado, com uma mudança por pedido. Use um título que descreva o efeito para o usuário e preencha o modelo do repositório. Vincule a issue ou aprovação, descreva as verificações por sistema e identifique o modelo e a ferramenta que executaram o trabalho. Anexe capturas de mudanças visíveis ao próprio pull request. Preserve a versão e as notas até o lançamento. Ao revisar, procure duplicatas, o escopo aprovado e as provas nas plataformas afetadas. [Guia de contribuição](CONTRIBUTING.md)

## Lançamento

1. Trabalhe na versão mais recente da `main` e em um checkout limpo. Coordene sessões concorrentes e faça um lançamento por vez.
2. Use exclusivamente `npm run release`. As opções incluem `-- minor`, `-- major` e `-- --notes "texto"`. O script atualiza versão e tag, aguarda a compilação das três plataformas, publica os arquivos em conjunto e verifica a distribuição com `scripts/check-release.mjs`.
3. Se houver uma falha transitória na compilação, repita os jobs da execução original da tag. Após o sucesso, retome com `npm run release -- --publish-only`. Uma correção de código na `main` exige nova versão e nova tag. A distribuição individual manual de instaladores não faz parte do procedimento.

## Atualizações

| Instalação | Quando houver releases do Odisigner PDF |
| --- | --- |
| Windows, instalador | O electron-updater usa `latest.yml`. |
| Windows, portátil | Baixe a nova cópia pela página de releases. |
| macOS | Usa `latest-mac.yml`. A instalação automática depende do Developer ID. A compilação ad hoc oferece o link. |
| Linux, AppImage | O electron-updater usa `latest-linux.yml`. |
| Linux, Debian | Atualização manual com o novo pacote. O projeto não configura um repositório APT. |

Os arquivos futuros serão publicados no mesmo repositório que o código. [Releases do Odisigner PDF](https://github.com/PedroHenriquePdR/odisigner-pdf/releases) · [Assinatura dos instaladores](SIGNING.md)
