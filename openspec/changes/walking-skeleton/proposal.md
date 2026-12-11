# Proposal

## Why

Nenhuma fatia de negócio pode ser entregue sem a base: repositório com qualidade garantida no CI, contrato carregado pela API, banco com migrations e a infraestrutura AWS (emulador) rodando a API de ponta a ponta. É a fatia de maior incerteza do roadmap (~18,5h, com ~1,5h de folga no plano), então precisa de critérios de pronto explícitos e de acompanhamento de horas.

As decisões técnicas já estão nos ADRs e não são repetidas aqui:
- ADR 0001: compute (Fargate + ALB, worker em Lambda) e rede.
- ADR 0002: Terraform.
- ADR 0003: multi-tenant (pool, RLS, dois usuários no banco).
- ADR 0004: stack (Kysely, `fastify-openapi-glue`, Vitest, Cognito).

## What Changes

- Repositório da API com TypeScript strict, ESLint + Prettier, Vitest (projetos de unitários e integração, limites de cobertura) e CI no GitHub Actions.
- `openapi.yaml` inicial com `GET /v1/health/live` (liveness, usado pelo ALB e pelo ECS) e `GET /v1/health/ready` (readiness, verifica o banco), carregado pelo `fastify-openapi-glue`.
- Banco: Kysely, primeira migration (extensão `btree_gist`, tabela `tenants`, usuários `barbershop_owner` e `barbershop_app`) e seed com o tenant inicial.
- Base do multi-tenant: contexto por requisição que define o tenant com `SET LOCAL` dentro da transação.
- Infraestrutura em Terraform no emulador: VPC, RDS, ECR, ECS Fargate, ALB e CloudWatch Logs.
- Script de deploy (build, push da imagem, atualização do service).
- Front (React + Vite) chamando `/v1/health` pelo client gerado.

### Fora de escopo

- Tabelas de negócio e policies de RLS sobre elas (Fatia 1).
- Cognito (Fatia 2), SQS e worker (Fatia 6), ElastiCache (Fatia 7).
- Hospedagem do front (a definir).

### Critérios de aceite

1. Pelo DNS do ALB no emulador, `GET /v1/health/live` responde `200` e `GET /v1/health/ready` responde `503` conforme a spec `health-check`. No emulador, a task não tem rede de saída e o RDS não é um PostgreSQL de verdade (`docs/emulador-fidelidade.md`), então a readiness com o banco disponível (`200`) é provada pelos testes de integração com Testcontainers.
2. `terraform destroy` seguido de `terraform apply` e do script de deploy recria o ambiente sem passos manuais.
3. O CI falha quando lint, tipos, testes ou limites de cobertura falham.
4. Os testes de integração rodam contra Postgres no Testcontainers, conectando como `barbershop_app`.
5. Uma conexão devolvida ao pool não carrega o tenant da requisição anterior (teste do ADR 0003).
6. As pendências da Fatia 0 nos ADRs 0002 e 0004 estão decididas e registradas: state do Terraform, configuração do provider, organização e localização do código de infraestrutura, segredos e quem roda as migrations na AWS.

## Capabilities

### New Capabilities

- `health-check`: liveness do processo (usada pelo health check do ALB e do ECS) e readiness com o acesso ao banco (para operação e monitoramento) (RNF28).

### Modified Capabilities

Nenhuma.

## Impact

- Novo código: API (Fastify), migrations, seed, `infra/` ou equivalente (Terraform), workflow de CI, front inicial.
- Novas dependências: ver ADR 0004.
- Infraestrutura criada no emulador: VPC, RDS, ECR, ECS, ALB, CloudWatch Logs.
