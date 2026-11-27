# Coassinatura de PDFs com A1

O titular pode acrescentar sua assinatura a um PDF recebido, escolher um campo reservado e entregar uma cópia ao próximo signatário. O assinador confere as permissões e o histórico estrutural. A validação de confiança e revogação dos certificados anteriores fica a cargo do verificador escolhido pelo titular.

## Implementação e verificação

- [x] Inspecionar as revisões no processo de PDF. Conferir a continuidade das assinaturas e o destino permitido antes de usar a chave. Os testes cobrem bloqueios no documento e nos campos, carimbos de tempo, referências cruzadas e assinaturas ocultadas por revisão posterior.
- [x] Gravar uma revisão incremental de aprovação. O teste nativo abre um PDF assinado pelo pyHanko e o coassina com dois A1 de teste distintos. O OpenSSL verifica todos os CMS extraídos da cópia final. O pyHanko confirma a cobertura de cada revisão e as alterações nos campos esperados. As provas incluem tabela clássica e stream com posições de oito bytes.
- [x] Exibir campos, opções de selo e confirmação da versão recebida quando houver edições locais. Os testes do diálogo exercitam consentimento, prévia, bloqueios e cancelamento. O smoke reabre a cópia assinada e adiciona outro certificado pelo menu do desktop.
- [x] Executar a regressão no Linux. Passaram 290 testes da aplicação, 45 testes do motor PDF e do serviço, a suíte nativa em Go, o ensaio com três signatários, a checagem TypeScript, o build e o smoke. A linha de base no início da alteração tinha 280 testes da aplicação e 28 do motor e do serviço.

## Decisões de compatibilidade

A comparação com um validador independente mostrou que um campo visível recém-criado após uma assinatura com DocMDP pode invalidar a classificação da revisão anterior. O aplicativo oferece os campos reservados compatíveis e a opção de criar um campo invisível. Quando o campo e sua anotação são objetos separados em um documento já assinado, o preenchimento preserva a aparência anterior. A coassinatura também preserva os sinalizadores originais do formulário e dos campos.

A instalação prepara a versão fixada da LibPDF para ler posições de até oito bytes com zeros à esquerda, mantendo o limite numérico preexistente. O teste de limite verifica uma recusa com o erro específico da biblioteca. As credenciais usadas nos testes são fictícias, geradas durante a execução.
