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

- **Um único módulo raiz, com arquivos por assunto:** `versions.tf` (versões do Terraform e do provider), `providers.tf`, `variables.tf`, `outputs.tf`, `network.tf`, `security_groups.tf`, `database.tf`, `secrets.tf`, `ecr.tf`, `ecs.tf`, `alb.tf` e `logs.tf`. Nas próximas fatias: `sqs.tf`, `lambda.tf` e `cache.tf`.
- **Motivo:** com cerca de 30 recursos e um único ambiente, módulos locais adicionariam passagem de variáveis entre módulos sem reuso real. Cada recurso continua visível no arquivo do seu assunto, que é o objetivo de aprendizado (ver Justificativa).
- **Quando mudar:** se surgir um segundo ambiente (ex.: `staging`), extrair módulos e usar uma pasta por ambiente.

### Localização

- **Pasta `infra/terraform/` neste repositório.** A infraestrutura e a aplicação mudam juntas na mesma fatia e no mesmo PR.
- Fora de `src/`, que é a raiz do TypeScript (`rootDir` do `tsc`, lint e cobertura).
- `infra/` comporta outros artefatos de infraestrutura, como o script de deploy (task 10.1).

## Segredos (Fatia 0, task 7.2)

**2026-12-16**

### Quem gera e onde fica

| Senha | Quem gera | Onde fica | Quem lê |
|---|---|---|---|
| `barbershop_admin` (master do RDS) | O próprio RDS (`manage_master_user_password`) | Secrets Manager, segredo gerenciado pelo RDS, com rotação a cada 7 dias | Só a task de bootstrap (ADR 0004) |
| `barbershop_owner` | Terraform (`ephemeral "random_password"`) | Secrets Manager, `barbershop-api/db/owner` | Tasks de migrate e seed |
| `barbershop_app` | Terraform (`ephemeral "random_password"`) | Secrets Manager, `barbershop-api/db/app` | A API |

- **Nenhuma senha passa pelo state.** A senha nasce num recurso *ephemeral* e é gravada no segredo pelo argumento *write-only* `secret_string_wo` (Terraform 1.11 ou mais novo). No state ficam só o segredo, o ARN e `has_secret_string_wo = true`. Verificado na task 7.2.
- **Nenhum passo manual:** um `apply` a partir do zero cria as três senhas, o que a task 11.1 exige.
- **Formato:** 32 caracteres, só letras e números (~190 bits). Dispensa escapar caracteres em URL de conexão e em SQL.
- **Trocar a senha do owner ou do app:** subir `secret_string_wo_version` no `secrets.tf` e aplicar. O próximo deploy roda o bootstrap, que alinha a senha da role com o segredo, e as novas tasks já leem a senha nova. Tasks antigas que abrirem conexões novas depois do bootstrap falham até serem substituídas.

### Como chegam à task

- **Campo `secrets` da task definition:** o ECS lê o segredo pelo ARN e injeta o valor como variável de ambiente antes de o container subir. O código só lê `process.env`. No segredo do master, que é um JSON, o `valueFrom` aponta a chave: `<arn>:password::`.
- **O segredo guarda só a senha.** Host, porta, banco e usuário são variáveis comuns da task definition, vindas dos atributos do RDS no Terraform. Se o endpoint mudar, o segredo continua igual. O `config.ts` passa a aceitar as partes, mantendo `DATABASE_URL` para o ambiente local (implementação na task 8.2).
- **Permissão:** a *execution role* recebe `secretsmanager:GetSecretValue` só nos ARNs que cada task usa (task 8.2).
- **Rotação:** o valor é lido quando a task sobe. Uma senha trocada só chega às tasks que subirem depois.

### Exclusão

- `recovery_window_in_days = 0`: o segredo é apagado na hora no `destroy`. Com a janela padrão de 30 dias, o nome fica bloqueado e o `apply` seguinte da task 11.1 falharia. Mesmo motivo do `skip_final_snapshot` do RDS.
- **Evolução (não implementada):** numa conta real de produção, manter a janela de recuperação.

### Alternativas descartadas

- **`random_password` comum + `secret_string`:** mais simples, mas a senha fica em texto puro no state.
- **IAM database authentication:** sem senha, mas diverge do ambiente local e dos testes e muda o código de conexão.
- **Segredos criados à mão, fora do Terraform:** nada no state, mas é passo manual e quebra a task 11.1.
- **Ler o segredo pelo SDK em tempo de execução:** acopla o código à AWS e complica o ambiente local e os testes.
- **`DATABASE_URL` completa no segredo:** com *write-only*, o segredo só é regravado quando a versão sobe, e uma mudança de endpoint deixaria a URL velha.

## Pendências

- **Credenciais do Gmail:** decidir na fatia do envio de e-mail. Por coerência, o segredo seria declarado no Terraform, mas o valor (credencial do Google) não é gerado por ele.
