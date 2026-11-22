# Projeto independente Odisigner PDF

## Escopo aprovado

Criar um repositório público próprio com a história do nome e o histórico Git do Folio. A base é o commit `2d3df11`, que contém a assinatura ICP-Brasil A1 e o selo visual. A entrega inicial é pelo código-fonte, em uma nova pasta, na branch `main`. A instalação no sistema e a publicação de binários ficam para outra etapa.

## Critérios de aceite

- O nome Odisigner PDF aparece no aplicativo, nos executáveis e no empacotamento. As instalações e perfis são independentes.
- Os links de distribuição, o publicador e os workflows apontam para o novo repositório. O pacote Debian não administra fontes ou chaves APT do Folio.
- A documentação em português credita o Folio e explica como executar, assinar e conferir o PDF. A licença e a autoria existentes são preservadas.
- No Ubuntu, compilar e testar a interface e o backend, assinar um PDF com um A1 fictício, reabrir a cópia e conferir a assinatura com OpenSSL. A validação no ITI com um certificado real cabe ao titular.
- Conferir no GitHub a visibilidade pública, o tipo independente do repositório, a branch padrão e o commit publicado.

## Execução e evidências

- [x] Base com 153 commits alcançáveis a partir de `2d3df11`, incluindo a implementação A1 e o selo posicional. Licença MIT original preservada.
- [x] Interface em inglês, selo em português, nova origem interna, bancos e preferências locais separados. Testes com preferências homônimas do Folio conferem o isolamento. As notas de versão herdadas são identificadas como Folio.
- [x] Associação de PDF e Word oferecida no Windows sem substituir o leitor padrão. No macOS, o aplicativo declara o papel de leitor alternativo. No Linux, o empacotamento usa seu próprio executável, sem configurar fonte ou chave APT.
- [x] TypeScript, compilação de produção, suíte Vitest (280 testes), testes Go e 29 testes de assinatura, inclusive os que usam NSS e OpenSSL. O assinador para Windows x64 também foi compilado de forma cruzada no Linux. O NSIS compilou o executável de teste das associações e da atualização. A execução desses dois binários no Windows é verificada pela CI quando há um runner disponível.
- [x] No Ubuntu, o smoke do leitor e da impressão passou em um display virtual. Em uma execução independente com o assinador nativo, um A1 fictício assinou a página 2 de um PDF de duas páginas. A confirmação passou pelo diálogo do sistema. A cópia reabriu no leitor e preservou os bytes do documento original e a posição do selo. O OpenSSL verificou a assinatura e o qpdf verificou a estrutura.
- [x] O GitHub confirmou um repositório público regular, com a branch padrão `main` e o canal privado de relatos de segurança ativo. O verificador de distribuição reconheceu a ausência da primeira release.
- [x] A leitura pública, sem autenticação, retornou o mesmo README do checkout e confirmou a ausência de tags e releases. O histórico publicado na `main` contém os commits de origem e a implementação independente.
- [ ] Execução nativa em Windows e macOS. O workflow está ativo no repositório, mas o GitHub recusou o disparo com HTTP 422 porque o Actions está desativado para a conta.
- [ ] Conferência no VALIDAR com um A1 real da cadeia ICP-Brasil. As provas locais usam certificados fictícios.
