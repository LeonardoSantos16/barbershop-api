# ADR 0002 — Infraestrutura como código com Terraform

- **Status:** Aceito
- **Data:** 2026-12-10
- **Relacionado:** ADR 0001 (compute da API e do worker)

## Contexto

A infraestrutura do projeto roda na AWS, no emulador oficial (ADR 0001). Ela tem cerca de 30 recursos: VPC, subnets, rotas, security groups, RDS, ElastiCache, ECR, cluster e service do ECS, ALB, filas SQS, Lambda, roles IAM e grupos de log.

Problemas de criar esses recursos à mão (console ou scripts da CLI):

- **Recriação:** o emulador pode perder os recursos quando reinicia. Recriar à mão a cada reinício consome as horas reservadas para o projeto.
- **Sem histórico:** decisões de configuração (ex.: `maxReceiveCount` da DLQ, regras de security group) não ficam versionadas nem revisáveis.
- **Sem prévia:** não há como ver o que vai ser criado, alterado ou destruído antes de aplicar.
- **Não demonstrável:** o objetivo de portfólio "Infraestrutura na AWS" (`visao.md`) exige que a infraestrutura esteja visível no repositório.
- **Portabilidade:** o mesmo ambiente deve poder ir do emulador para uma conta real sem ser refeito.

## Opções consideradas

| Opção | Prós | Contras |
|---|---|---|
| Scripts da CLI (imperativo) | Nenhuma ferramenta nova | Não idempotente; sem prévia; destruir o ambiente exige outro script |
| CloudFormation | Nativo da AWS; state gerenciado pela própria AWS | Muito verboso em YAML/JSON |
| AWS CDK (TypeScript) | Mesma linguagem do projeto; construções de alto nível | As abstrações escondem os recursos criados (ex.: um construct cria ALB, target group e listener de uma vez), o que ensina menos sobre a estrutura; exige *bootstrap*; só AWS |
| **Terraform** | Mais pedido no mercado; declarativo; `plan` mostra a prévia; cada recurso é declarado explicitamente; vale para vários provedores | Linguagem nova (HCL); o state é responsabilidade do projeto |
| Pulumi (TypeScript) | Mesma linguagem do projeto | Menos comum no mercado |

## Decisão

Usar **Terraform** para declarar toda a infraestrutura AWS do projeto, no emulador e numa eventual conta real.

## Justificativa

- **Mercado:** é a ferramenta de IaC mais pedida nas vagas que o projeto mira.
- **Aprendizado da estrutura:** o Terraform obriga a declarar cada peça (subnet, rota, regra de security group, listener, target group). Esse é justamente o conhecimento de AWS que o projeto quer praticar. As abstrações do CDK entregariam mais rápido e ensinariam menos.
- **Prévia e idempotência:** `terraform plan` mostra o efeito antes de aplicar, e aplicar de novo sem mudanças não altera nada.

## Consequências

**Positivas**
- Recriar o ambiente após um reinício do emulador é um único `terraform apply`.
- A infraestrutura fica versionada e revisável no Git, junto com as decisões dos ADRs.
- O mesmo código serve para o emulador e para a AWS real, mudando apenas a configuração do provider.

**Negativas / riscos**
- **Curva de aprendizado:** HCL, ciclo `init`/`plan`/`apply` e o modelo de state. O tempo está incluído na estimativa da Fatia 0 (`roadmap.md`).
- **State:** o arquivo de state contém o que o Terraform acredita que existe, e pode conter dados sensíveis (ex.: senha do banco). Ele não pode ir para o repositório. Se o emulador perder os recursos e o state continuar dizendo que eles existem, haverá *drift*, a tratar com `plan` e recriação.
- **Licença:** o Terraform usa licença BSL desde 2023. Para este projeto não há impacto. O OpenTofu é um fork compatível, caso a licença vire um problema.
- **Compatibilidade com o emulador:** o provider `aws` aceita endpoints customizados por variável de ambiente e por perfil (`AWS_ENDPOINT_URL`, `endpoint_url`). A API do emulador responde às mesmas chamadas (`docs/emulador-fidelidade.md`). O `plan` contra o emulador é verificado na task 5.3.

## Decisões complementares (Fatia 0, task 5.2)

**2026-12-11**

### State

- **State local**, no arquivo `terraform.tfstate` da pasta do Terraform, fora do Git (`.gitignore`). O mesmo vale para `*.tfstate.backup` e a pasta `.terraform/`. O `.terraform.lock.hcl` vai para o Git, porque fixa as versões dos providers.
- **Motivo:** o projeto roda só no emulador e tem um único desenvolvedor. Um backend remoto exigiria criar o bucket antes do próprio Terraform, e o lock não protegeria contra nada.
- **Se o emulador perder os recursos ao reiniciar:** `terraform plan` mostra o *drift* e `terraform apply` recria. Se o state ficar inconsistente, ele é descartável, porque o ambiente inteiro é recriado com `apply`.
- **Evolução (não implementada):** numa conta real ou com mais pessoas aplicando, o state iria para um **backend S3** com lock nativo do S3 (`use_lockfile = true`, sem DynamoDB), em bucket com versionamento e criptografia, criado à parte do resto da infraestrutura.

### Provider: emulador × AWS real

- **O código não sabe para onde aponta.** O bloco `provider "aws"` declara só a região, igual ao de uma conta real. Nenhum endpoint, credencial ou certificado fica no `.tf`.
- O alvo é escolhido **fora do código**, por ambiente, com as configurações padrão da AWS que o provider já lê:

| Configuração | Emulador | AWS real |
|---|---|---|
| Endpoint | `AWS_ENDPOINT_URL` (ou `endpoint_url` no perfil) | não definido |
| Certificado | `AWS_CA_BUNDLE` com a CA do emulador | não definido |
| Credenciais | arquivo gerado pelo emulador (`AWS_SHARED_CREDENTIALS_FILE` ou um perfil) | perfil ou SSO da conta |

- **Motivo:** é o mesmo mecanismo usado para validar o emulador com o SDK na task 5.1. Trocar de alvo é trocar de perfil ou de variáveis, sem mudar o código e sem listar endpoint por serviço no bloco `endpoints`.
- **Cuidado:** com as variáveis do emulador esquecidas no terminal, o `plan` vai para o emulador. Sem elas, e com credenciais reais configuradas, vai para a conta real. Antes de aplicar, conferir o alvo com `aws sts get-caller-identity` (o emulador responde com a conta `000000000000`).

### Organização

- **Um único módulo raiz, com arquivos por assunto:** `versions.tf` (versões do Terraform e do provider), `providers.tf`, `variables.tf`, `outputs.tf`, `network.tf`, `security-groups.tf`, `database.tf`, `ecr.tf`, `ecs.tf`, `alb.tf` e `logs.tf`. Nas próximas fatias: `sqs.tf`, `lambda.tf` e `cache.tf`.
- **Motivo:** com cerca de 30 recursos e um único ambiente, módulos locais adicionariam passagem de variáveis entre módulos sem reuso real. Cada recurso continua visível no arquivo do seu assunto, que é o objetivo de aprendizado (ver Justificativa).
- **Quando mudar:** se surgir um segundo ambiente (ex.: `staging`), extrair módulos e usar uma pasta por ambiente.

### Localização

- **Pasta `infra/terraform/` neste repositório.** A infraestrutura e a aplicação mudam juntas na mesma fatia e no mesmo PR.
- Fora de `src/`, que é a raiz do TypeScript (`rootDir` do `tsc`, lint e cobertura).
- `infra/` comporta outros artefatos de infraestrutura, como o script de deploy (task 10.1).

## Pendências

- **Segredos:** como a senha do banco e as credenciais do Gmail chegam ao Terraform sem aparecerem no repositório. Será decidido na task 7.2.
