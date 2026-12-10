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
- **Compatibilidade com o emulador:** depende do suporte do emulador oficial ao provider `aws` com endpoints customizados (a verificar).

## Pendências (decidir na Fatia 0)

- **State:** local no emulador ou remoto? Se for remoto, onde ficaria e como seria o *lock*?
- **Provider:** como apontar para o emulador e alternar para a AWS real sem duplicar código (variáveis, `.tfvars`).
- **Organização:** arquivo único, arquivos por assunto ou módulos.
- **Localização:** pasta `infra/` neste repositório ou repositório separado.
- **Segredos:** como a senha do banco e as credenciais do Gmail chegam ao Terraform sem aparecerem no repositório.
