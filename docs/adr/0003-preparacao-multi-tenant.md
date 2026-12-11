# ADR 0003 — Preparação para multi-tenant (modelo pool com `tenant_id` e RLS)

- **Status:** Aceito
- **Data:** 2026-12-10
- **Resolve:** Q5 de `regras-de-negocio.md` e a seção 7 de `visao.md`

## Contexto

O MVP atende uma única barbearia. Implementar multi-tenant (várias barbearias) está fora do escopo do MVP (RF-F04), mas o RNF22 pede que o sistema seja preparado para isso. A decisão afeta o schema, por isso é tomada antes da Fatia 1.

É **improvável** que o multi-tenant seja implementado depois do MVP: o mais provável é começar outro projeto. A preparação tem como objetivo principal o **aprendizado**: praticar um modelo de isolamento entre tenants que nunca foi implementado.

### Modelos de isolamento considerados

| Modelo | Separação | Custo por tenant | Risco principal |
|---|---|---|---|
| Silo | Uma infraestrutura inteira por tenant | Alto (~US$ 64/mês pelo ADR 0001) | Operar N ambientes |
| Bridge | Um schema do Postgres por tenant (`search_path`) | Baixo | Conexão reaproveitada com o schema errado; migrations multiplicadas |
| Pool | Tabelas compartilhadas com `tenant_id` | Quase zero | Consulta sem filtro vaza dados de outro tenant |

### Opções de preparação

- **A — `tenant_id` desde já (modelo pool)**, com um tenant fixo criado pelo seed.
- **B — sem `tenant_id`**, com o acesso a dados isolado em repositórios que recebem um contexto. Mantém silo e bridge possíveis sem mudar as queries.

## Decisão

Adotar a **opção A: modelo pool com `tenant_id` desde o início**, implementado a sério, não apenas com a coluna:

1. **Isolamento em duas camadas.**
   - Os repositórios sempre filtram por `tenant_id`, que vem de um contexto por requisição (`AsyncLocalStorage`).
   - Row Level Security (RLS) no Postgres é a garantia. A aplicação define o tenant em cada transação com `SET LOCAL app.tenant_id = ...`, nunca com `SET`, que ficaria gravado na conexão reaproveitada pelo pool.
   - Na implementação, o `SET LOCAL` é feito com `select set_config('app.tenant_id', $1, true)`: o `true` tem o mesmo efeito do `SET LOCAL` (vale até o fim da transação), e o valor vai como parâmetro, porque o `SET` não aceita parâmetros e exigiria montar o SQL com o valor. O helper lê o tenant do contexto e falha se não houver um. *(Fatia 0.)*
2. **Identificação do tenant.**
   - **Admin:** o tenant vem do token assinado. Nunca de um dado controlado pelo cliente. *(Alterado pelo ADR 0004: o token é emitido pelo Cognito e o tenant vem do atributo `custom:tenant_id`, sem permissão de escrita para o app client.)*
   - **Rotas públicas:** slug no caminho (`/v1/shops/{slug}/...`), explícito no contrato OpenAPI.
   - **Cancelamento por token** também leva o slug no caminho. Assim, nenhuma consulta acontece antes de o tenant ser conhecido, e o RLS não precisa de exceção.
   - ~~O login do admin também leva o slug no caminho.~~ *(Alterado pelo ADR 0004: o login acontece no Cognito, fora da API.)*
3. **Dois usuários no banco.**
   - `barbershop_owner`: dono das tabelas; roda as migrations.
   - `barbershop_app`: usado pela API; só tem `SELECT/INSERT/UPDATE/DELETE` e nenhum privilégio especial. Não é dono das tabelas nem tem `BYPASSRLS`, portanto está sujeito ao RLS.
   - Os dois usuários são criados por um **bootstrap** (`db/bootstrap.sql`), rodado uma vez pelo administrador do Postgres, fora das migrations: usuários pertencem ao servidor, não ao banco, e as senhas não podem ficar no repositório. *(Fatia 0.)*
   - O `barbershop_app` recebe `SELECT/INSERT/UPDATE/DELETE` por **privilégios padrão** (`ALTER DEFAULT PRIVILEGES`) em toda tabela criada pelo `barbershop_owner`. Tabelas que precisam de menos (ex.: `tenants`, só leitura) recebem um `REVOKE` na própria migration que as cria. *(Fatia 0.)*
   - Os testes de integração conectam como `barbershop_app`, igual à produção.
4. **Constraints sempre incluem o `tenant_id`.** Em tabela de tenant, constraint sem `tenant_id` é bug.
   - Chaves estrangeiras compostas entre tabelas de tenant (ex.: `appointments(tenant_id, service_id) → services(tenant_id, id)`, com `UNIQUE (tenant_id, id)` em `services`). A verificação de FK do Postgres ignora o RLS, então a FK simples aceitaria referência a outro tenant.
   - Unicidade por tenant: `UNIQUE (tenant_id, ...)` (ex.: e-mail do admin, ajuste por data).
   - Exclusion constraint da RN07: `EXCLUDE USING gist (tenant_id WITH =, <ocupação> WITH &&)`, com a extensão `btree_gist`.

## Justificativa

- **Aprendizado:** o modelo pool com RLS exercita policies, contexto por requisição, `SET LOCAL` com pool de conexões, separação de usuários no banco e constraints compostas. A opção B deixaria o multi-tenant apenas como intenção.
- **Garantia no banco:** a mesma filosofia da RN07. O banco impede o vazamento entre tenants mesmo se uma query do código esquecer o filtro.
- **Slug no caminho em vez de subdomínio:** escolhido por simplicidade e por ficar visível no contrato. **Numa aplicação real, o ideal seria subdomínio** (`joao.barbershop.app`), ao custo de DNS curinga e regras por host no ALB, sem ganho de aprendizado sobre multi-tenant.

## Consequências

**Positivas**
- Vazamento entre tenants é impedido pelo banco, não só pela disciplina do código.
- Integridade entre tenants garantida pelas FKs compostas.
- A API não consegue alterar o schema (menor privilégio).

**Negativas / riscos**
- **Complexidade sem uso real:** o `tenant_id` aparece em toda tabela, query, constraint e teste, para um sistema com uma barbearia. Custo aceito em troca do aprendizado.
- **Contrato:** todas as rotas públicas e o cancelamento ganham `{slug}` no caminho. Os links de cancelamento nos e-mails também precisam do slug.
- **A tabela `tenants` fica fora do RLS** (somente leitura para `barbershop_app`), porque é ela que traduz o slug em `tenant_id` antes de o contexto existir.
- **Prazo:** usuários, policies, contexto por requisição e testes de isolamento acrescentam horas às fatias 0 e 1.
- **Segredos:** a senha do `barbershop_app` precisa ser criada e distribuída sem aparecer no repositório (pendência do ADR 0002).

**Testes obrigatórios**
- Uma consulta **sem** `WHERE tenant_id` executada como `barbershop_app` devolve apenas as linhas do tenant definido na transação. Isso prova que o RLS segura sozinho.
- Inserir um agendamento referenciando um serviço de outro tenant falha pela FK composta.
- Agendamentos de tenants diferentes no mesmo horário são aceitos, porque a exclusion constraint considera o tenant.
- Uma conexão devolvida ao pool não carrega o tenant da requisição anterior.

## Alternativa registrada para o futuro

Se surgir uma consulta que realmente não tenha como saber o tenant antes (ex.: login unificado em `app.barbershop.app`), a saída é uma função `SECURITY DEFINER` que roda sem RLS e devolve **apenas** o `tenant_id` correspondente (ao e-mail ou ao token). Com ele em mãos, a aplicação define o contexto e segue sob o RLS. Exige revisão cuidadosa: uma função dessas mal escrita vira um vazamento.
