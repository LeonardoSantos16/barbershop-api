# ADR 0004 — Stack da API e ferramentas

- **Status:** Aceito
- **Data:** 2026-12-10
- **Relacionado:** ADR 0001 (compute), ADR 0002 (Terraform), ADR 0003 (multi-tenant)
- **Altera:** ADR 0003 (login e origem do tenant do admin), RNF02, RNF04, RNF13

## Contexto

Parte da stack já estava definida nos documentos (Fastify, TypeScript strict, pino, Testcontainers, React com Vite e geração de tipos a partir do contrato). Este ADR fecha o restante, considerando as exigências dos ADRs anteriores:

- **ADR 0003:** `SET LOCAL` dentro de cada transação, Row Level Security, exclusion constraint com `tstzrange` e `btree_gist`, FKs compostas, `GRANT`s para o `barbershop_app`.
- **ADR 0001:** o worker roda em Lambda, que só aceita runtimes publicados pela AWS.
- **RNF01/RNF03:** contract-first, com a API validando a partir do contrato e sem schemas duplicados.
- **RNF08/RNF09:** 100% de cobertura no domínio e ~80% no global, exigidos no CI.

## Decisões

### Runtime e ferramentas

| Item | Escolha | Motivo |
|---|---|---|
| Node | **24 LTS** (API e worker) | Runtime garantido na Lambda; mesma versão nos dois para evitar divergência |
| Gerenciador de pacotes | **pnpm** | Rápido e estrito com dependências não declaradas |
| Execução no desenvolvimento | **tsx** | Roda TypeScript direto, com watch |
| Build | **tsc** na API (imagem Docker); **esbuild** no worker | A Lambda precisa de um pacote pequeno e único |
| Lint e formatação | **ESLint + typescript-eslint + Prettier** | Padrão de mercado; regras com informação de tipos |

### API

| Item | Escolha | Motivo |
|---|---|---|
| Framework | **Fastify** | Já definido |
| Contrato → rotas | **`fastify-openapi-glue`** | O `openapi.yaml` é a tabela de rotas: um handler por `operationId`, validação vinda do contrato. Uma rota fora do contrato não existe. |
| Validação das respostas | **Ajv nos testes de integração**, contra os schemas do contrato | Confere o status e o formato da resposta enviada. Limitação aceita: ver Consequências |
| Logs | **pino** | Já definido (RNF29) |
| Redis | **ioredis** | Store aceito pelo `@fastify/rate-limit` |
| AWS | **SDK v3 modular** | Importa só o cliente necessário; a v2 está descontinuada |

### Banco de dados

| Item | Escolha | Motivo |
|---|---|---|
| Acesso | **Kysely** | Query builder tipado: coluna errada é erro de compilação (RNF12), e o SQL continua explícito para `SET LOCAL`, RLS e `tstzrange`. Um ORM esconderia exatamente o Postgres avançado que o projeto pratica. |
| Migrations | **Migrator do Kysely** + **`kysely-ctl`** | Uma ferramenta a menos; roda por código nos testes; SQL avançado via `sql\`...\`` |
| Seed | Script TypeScript com o próprio Kysely | RNF24 |

Alternativas descartadas: **Prisma** e **Drizzle** (policies, exclusion constraints e `SET LOCAL` exigiriam contornar a ferramenta); **Knex** (resultados pouco tipados, enfraquecendo o TypeScript strict na camada de dados); `node-pg-migrate` e `dbmate` (ferramentas extras).

### Testes

| Item | Escolha | Motivo |
|---|---|---|
| Framework | **Vitest** | TypeScript e ESM nativos; limites de cobertura por pasta (100% em `src/domain/**`, ~80% no global); `globalSetup` para subir os containers uma vez |
| Organização | Projetos separados do Vitest para **unitários** e **integração** | Rodar só os unitários durante o desenvolvimento |
| HTTP | **`app.inject()`** do Fastify | Dispensa `supertest` |
| Banco e Redis | **Testcontainers** | Já definido (RNF10); os testes conectam como `barbershop_app` (ADR 0003) |

### Autenticação: Amazon Cognito

Escolhido **para estudar o serviço**. Não economiza horas em relação a um login próprio (o projeto tem só o admin), mas traz de graça recuperação de senha e MFA.

- **Login** na tela gerenciada do Cognito; o front obtém o token pelo fluxo OIDC com PKCE.
- **Self sign-up desligado.** O admin é criado pelo seed ou pelo Terraform (`AdminCreateUser`).
- **Tenant no token:** atributo `custom:tenant_id`, **sem permissão de escrita para o app client**. Sem essa restrição, o próprio usuário poderia alterar o atributo e o RLS obedeceria ao token adulterado.
- **Validação na API:** assinatura pelas chaves públicas do user pool (JWKS), expiração, `iss` (o user pool), `client_id` (o app client) e `token_use`.
- **Não há superadmin.** Nenhum usuário enxerga mais de um tenant.

Descartados: **login próprio** com `@fastify/jwt` e argon2 (mais simples, mas sem o aprendizado de Cognito); **Keycloak** (seria outra aplicação para hospedar, com banco próprio e mais custo); **Auth0/Clerk** (fora da AWS e do emulador).

### Removidos: Spectral e Prism

- **Spectral (RNF02)** e o **mock do Prism (RNF04)** saem do projeto.
- **Motivo:** prazo, e o front de cada fatia passa a ser feito **depois** da API daquela fatia, contra a API real. As fatias continuam verticais.
- **Compensação parcial:** com o `fastify-openapi-glue`, o contrato é carregado e exercitado em toda execução, e as respostas são validadas contra ele nos testes de integração.
- **Perda aceita:** as convenções do contrato (Problem Details, plural, `/v1`, `/v1/shops/{slug}`) deixam de ser verificadas automaticamente e dependem de revisão.

### Front (já definido, registrado aqui)

React + Vite, com tipos e client gerados do contrato (`openapi-typescript` + `openapi-fetch`).

## Consequências

- O **ADR 0003 é alterado**: o login deixa de ser a rota `/v1/shops/{slug}/auth/login` e passa a acontecer no Cognito; o tenant do admin vem do atributo protegido `custom:tenant_id` do token.
- **argon2 e `@fastify/jwt` deixam de ser necessários**: o Cognito guarda as senhas e emite os tokens.
- Mais um serviço AWS no Terraform (user pool, app client, domínio da tela de login).
- A recuperação de senha (RF-F09) passa a vir pronta do Cognito, embora continue fora do escopo do MVP.
- **Limitação aceita na validação das respostas** (constatada na Fatia 0): o Ajv valida a resposta depois da serialização, e o serializador do Fastify monta o JSON a partir do schema do contrato. Campos extras devolvidos pelo handler são removidos e valores com `const` são escritos como o contrato manda, então essas divergências entre handler e contrato não são detectadas. Status fora do contrato, campos obrigatórios ausentes e tipos errados continuam detectados. Alternativa descartada por ora: `@fastify/response-validation`, que valida o valor do handler antes da serialização.

## Pendências

- **Biblioteca de datas e fuso (RN24):** Temporal com polyfill ou date-fns-tz. Decidir na fatia da disponibilidade (Fatia 1). Estudar também **de onde vem o "agora"**: o domínio recebe o horário atual (parâmetro ou interface `Clock`) ou usa *fake timers* do Vitest; e qual relógio vale quando API e Postgres discordam.
- **Biblioteca de validação do token do Cognito na API** (ex.: `aws-jwt-verify`, oficial da AWS, ou `jose`) e **cliente OIDC no front**: decidir na Fatia 2.
- **Quem roda as migrations na AWS e de onde** (o RDS fica em subnet privada): decidir na Fatia 0.
