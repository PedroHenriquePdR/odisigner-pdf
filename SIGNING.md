# Assinatura dos instaladores

Estas instruções destinam-se ao mantenedor que distribui o aplicativo. Para assinar um **documento PDF** com seu A1, consulte o guia de uso. [Assinatura de PDFs com A1](docs/assinatura-icp-brasil.md)

O workflow de release deste repositório pode assinar os instaladores com as credenciais do próprio projeto. Configure os ambientes no GitHub, restrinja-os às tags `v*` e proteja as tags e os segredos com revisão independente. O arquivo de workflow em uma tag também pode ser alterado por quem tem acesso de escrita. [Workflow de release](.github/workflows/release-build.yml)

## macOS

Emita um certificado **Developer ID Application**, exporte-o em formato `.p12` e obtenha o Team ID e uma senha específica de app para a notarização pela Apple. No ambiente `release-macos`, configure `MAC_CERTIFICATE_P12_BASE64` (o conteúdo em base64), `MAC_CERTIFICATE_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` e `APPLE_TEAM_ID`. A compilação com credenciais informa o estado em `odisignerMacSigned`. Sem elas, usa assinatura ad hoc e oferece o download manual das atualizações disponíveis.

## Windows

Para assinar com Azure Trusted Signing, configure uma conta com validação de identidade, um perfil de certificado Public Trust e uma identidade com acesso para assinar com esse perfil. No ambiente `release-windows`, configure `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `AZURE_SIGNING_ENDPOINT`, `AZURE_SIGNING_ACCOUNT`, `AZURE_SIGNING_PROFILE` e `AZURE_SIGNING_PUBLISHER`. O último valor deve corresponder ao nome validado do publicador. Na ausência das credenciais, o workflow pode compilar instaladores sem assinatura de editor.

## Linux

O pacote Debian tem identidade própria. Para atualizar, instale o novo `.deb` publicado no GitHub Releases. O projeto não opera um repositório APT. Os arquivos de chave pública históricos do Folio só fazem parte do histórico do código. O pacote Odisigner PDF não os distribui nem cadastra uma fonte de pacotes. [Downloads e instruções de instalação](README.md#downloads)
