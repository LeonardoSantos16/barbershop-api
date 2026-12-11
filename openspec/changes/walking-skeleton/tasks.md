# Tasks

> Estimativas do `roadmap.md` (total ~18,5h). Anote as horas reais ao lado de cada grupo para perceber cedo um estouro: a folga do plano inteiro é de ~1,5h.

## 1. Repositório e qualidade (~1h - horas reais: 20 minutos)

- [x] 1.1 Configurar pnpm, Node 24, TypeScript strict, ESLint (typescript-eslint) e Prettier; verificar que `pnpm lint` e `pnpm typecheck` passam
- [x] 1.2 Configurar Vitest com projetos `unit` e `integration` e limites de cobertura (100% em `src/domain/**`, ~80% global); verificar que a cobertura abaixo do limite faz o comando falhar
- [x] 1.3 Criar o workflow de CI (lint, tipos, testes, cobertura); verificar com um PR de teste que uma falha de lint quebra o build

## 2. Contrato e API (~1h)

- [x] 2.1 Escrever o `openapi.yaml` com `GET /v1/health/live` (`200`) e `GET /v1/health/ready` (`200` e `503`); verificar que o Fastify carrega o contrato pelo `fastify-openapi-glue` ao iniciar
- [x] 2.2 Configurar pino com id de requisição; verificar que cada linha de log de uma requisição traz o mesmo id
- [x] 2.3 Implementar a liveness (sem dependências) e a readiness (consulta ao banco com tempo limite); verificar com testes de integração (`app.inject()` + Ajv contra o contrato) os cenários da spec `health-check`, incluindo a liveness respondendo `200` com o banco indisponível

## 3. Banco e testes de integração (~1h)

- [x] 3.1 Configurar Kysely, Migrator e `kysely-ctl`; verificar que `migrate latest` e `migrate down` funcionam num Postgres local
- [x] 3.2 Criar o bootstrap do banco (usuários `barbershop_owner` e `barbershop_app`, rodado pelo administrador do Postgres) e a primeira migration (extensão `btree_gist`, privilégios padrão para o `barbershop_app`, tabela `tenants` só leitura para ele); verificar que `barbershop_app` não consegue executar DDL
- [x] 3.3 Criar o seed com o tenant inicial; verificar que rodar o seed duas vezes não duplica dados
- [x] 3.4 Configurar o `globalSetup` do Testcontainers (migrations como owner, testes como `barbershop_app`); verificar que a suíte de integração sobe um único container

## 4. Base do multi-tenant (~2h)

- [x] 4.1 Implementar o contexto por requisição (`AsyncLocalStorage`) e o helper de transação que executa `SET LOCAL app.tenant_id`; verificar com teste que o valor é visível dentro da transação
- [x] 4.2 Verificar com teste de integração que uma conexão devolvida ao pool não carrega o tenant da requisição anterior (ADR 0003)

## 5. Emulador e base do Terraform (~3h)

- [x] 5.1 Subir o emulador e verificar a fidelidade do que esta fatia usa: ECS executando o container de verdade, `btree_gist` disponível no RDS, IAM aplicado; registrar divergências
- [x] 5.2 Decidir e registrar no ADR 0002 as pendências: state, configuração do provider (emulador × AWS real), organização dos arquivos e localização do código de infraestrutura
- [x] 5.3 Criar a base do Terraform (provider apontando para o emulador, variáveis); verificar que `terraform plan` roda sem erros

## 6. Rede (~2h)

- [ ] 6.1 Declarar VPC, subnets públicas e privadas, internet gateway e rotas; verificar com `terraform plan`/`apply` e listando os recursos no emulador
- [ ] 6.2 Declarar os security groups (ALB → task → RDS, nada além disso); verificar as regras de entrada listadas no emulador

## 7. RDS e migrations na AWS (~1,5h)

- [ ] 7.1 Declarar o RDS PostgreSQL em subnet privada; verificar que ele só aceita conexão do security group da task
- [ ] 7.2 Decidir e registrar no ADR 0004 quem roda as migrations na AWS e de onde; decidir e registrar no ADR 0002 como as senhas chegam ao Terraform e à task; decidir como o bootstrap (`db/bootstrap.sql`), as migrations e o seed rodariam numa AWS real; verificar que o RDS foi criado em subnet privada (no emulador, o RDS não executa as migrations: `docs/emulador-fidelidade.md`)

## 8. Container e ECS (~2,5h)

- [ ] 8.1 Escrever o Dockerfile (build com tsc, imagem final enxuta); verificar que a imagem sobe localmente e responde em `/v1/health/live`
- [ ] 8.2 Declarar ECR, cluster, task definition (ARM64, 0,25 vCPU / 0,5 GB, health check do container em `/v1/health/live`), roles IAM e service com período de carência; verificar que a task fica em `RUNNING` e saudável

## 9. ALB e logs (~1,5h)

- [ ] 9.1 Declarar ALB, target group com health check em `/v1/health/live` e listener; verificar que o target fica `healthy` e continua `healthy` com o RDS parado
- [ ] 9.2 Enviar os logs da task para o CloudWatch Logs; verificar que uma requisição aparece no grupo de logs com o id de requisição

## 10. Deploy e front (~1,5h)

- [ ] 10.1 Escrever o script de deploy (build, push no ECR, atualização do service); verificar que uma alteração no código chega à task sem derrubar o target
- [ ] 10.2 Criar o front com Vite chamando `/v1/health/ready` pelo client gerado (`openapi-typescript` + `openapi-fetch`); verificar que a tela mostra o status vindo da API

## 11. Verificação final (reserva de ~1,5h para depuração)

- [ ] 11.1 Executar `terraform destroy`, `terraform apply` e o script de deploy; verificar, sem nenhum passo manual, que pelo DNS do ALB `GET /v1/health/live` responde `200` e `GET /v1/health/ready` responde `503` (limitação do emulador)
- [ ] 11.2 Conferir os critérios de aceite do `proposal.md` e anotar as horas reais da fatia no `roadmap.md`

## Workflow follow-up

- Arquivar o change no OpenSpec, criando a spec consolidada `health-check`.
