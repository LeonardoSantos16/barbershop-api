# Fidelidade do emulador AWS

- **Data:** 2026-12-11
- **Emulador:** `aws-emulator` 1.0.1193 (release 2026.12.11), em container, porta 9297, autenticação SigV4 ligada
- **Método:** chamadas com o AWS SDK v3 (Node) e testes de comportamento, não só de API: conexão ao banco, requisições HTTP pelo ALB, tasks que gravam o resultado no CloudWatch Logs. Os recursos de teste foram removidos ao final.
- **Escopo:** o que a Fatia 0 usa (task 5.1). SQS → Lambda e ElastiCache só tiveram a API conferida; o comportamento fica para as fatias 6 e 7.

## Resumo

| Item | Resultado |
|---|---|
| APIs usadas na fatia (EC2, RDS, ECS, ECR, ELBv2, CloudWatch Logs, IAM, STS, Secrets Manager) | ✅ respondem |
| ECS executa o container de verdade | ✅ com ressalvas |
| ALB encaminha para a task e faz health check | ✅ |
| CloudWatch Logs recebe os logs da task (`awslogs`) | ✅ |
| IAM aplicado | ✅ nas roles de serviço (testado na execution role) |
| `btree_gist` no RDS | ❌ aceito, mas não existe |
| RDS é um PostgreSQL de verdade | ❌ é uma fachada do protocolo |
| Task alcança o RDS (ou qualquer outra coisa) pela rede | ❌ sem rede de saída |

## O que é fiel

- **ECS:** a imagem é baixada do registry público e o processo roda. O health check do container executa, e o código de saída do container chega à task (`exit 3` → `STOPPED`, `EssentialContainerExited`). Sem IP público, a task não baixa a imagem (`CannotPullContainerError` por timeout), como numa subnet sem rota para a internet.
- **ALB:** listener, target group do tipo `ip`, health check (`initial` → `healthy`) e encaminhamento real: a requisição pelo endpoint do ALB devolveu a página do nginx rodando na task, e um path inexistente devolveu 404.
- **CloudWatch Logs:** a saída da task chega ao log group configurado.
- **IAM:** com uma execution role sem permissão, a task falhou ao criar o log stream (`AccessDeniedException`); com a `AmazonECSTaskExecutionRolePolicy`, funcionou. O ECS também exige a execution role para usar `awslogs` no Fargate, como na AWS.
- **RDS (API):** ciclo de vida, versões do PostgreSQL até a 18.3, endpoint e interface de rede na VPC. A conexão sem TLS é recusada, como no RDS com `rds.force_ssl` (padrão a partir do PostgreSQL 15).

## Divergências

1. **O RDS não é um PostgreSQL.** Ele fala o protocolo e se apresenta como "PostgreSQL 17.6", mas o motor é outro (as mensagens de erro são do SQLite, como `no such function: set_config`). Não existem:
   - `btree_gist` (`create extension` responde `CREATE`, mas a extensão não aparece em `pg_extension`), `tstzrange` e exclusion constraint;
   - Row Level Security, policies, `set_config` e `ALTER DEFAULT PRIVILEGES`;
   - regex em `CHECK` (`~`) e `now()` como valor padrão de coluna.

   **Impacto:** nenhuma migration do projeto roda nele, e o ADR 0003 (RLS, `SET LOCAL`) e a RN07 (exclusion constraint) não podem ser exercitados nele.
2. **A task não tem rede de saída.** De dentro da task, todos os alvos ficaram inalcançáveis: o endpoint anunciado do RDS (`127.0.0.1:9299`, que é o endereço visto da máquina), o IP privado do RDS na VPC (com o security group liberado), outra task, o IP privado do ALB, a máquina hospedeira e a internet. Só a entrada pelo ALB funciona.

   **Impacto:** a API rodando no ECS não alcança banco nenhum, então a readiness pelo ALB responde sempre `503`. A liveness funciona.
3. **Security group inexistente no RDS.** Criada sem security group, a instância informa um id que não existe no EC2. Na AWS, ela receberia o security group padrão da VPC. Contorno: informar `VpcSecurityGroupIds`, o que o Terraform fará de qualquer forma.
4. **ECS:**
   - uma imagem inexistente com IP público deixou a task em `RUNNING` (na AWS, `CannotPullContainerError`);
   - tasks cujo comando terminou com código 0 continuaram em `RUNNING`.
5. **O RDS fica disponível mais rápido que na AWS:** em segundos pela API e em 1min20s pelo Terraform na task 7.1 (na AWS, vários minutos). Isso esconde problemas de espera e de tempo limite no Terraform e no deploy.
6. **Endpoints em `127.0.0.1` com portas próprias** (ALB e RDS em portas de 9298 a 9317, sem DNS). Na AWS são nomes DNS na porta padrão.

   **Impacto no Terraform:** o atributo `port` do RDS volta com a porta do emulador (ex.: `9298`). Declarar `port = 5432` gera uma mudança a cada `plan`. Contorno (task 7.1): não declarar `port` e usar o padrão do PostgreSQL, que na AWS já é `5432`.
7. **Erro errado para security group inexistente.** O `DescribeSecurityGroups` responde `InvalidGroupId.Malformed`; a AWS responde `InvalidGroup.NotFound`, que o Terraform entende como "o recurso foi apagado". Com o state apontando para SGs que não existem mais, o `plan` falha em vez de planejar a recriação. Contorno: `terraform state rm` dos SGs e das regras.
8. **O estado não sobrevive ao container.** Com `--rm` (`infra/emulator-up.sh`), parar o container apaga todos os recursos, mas o state local continua dizendo que eles existem. Depois de reiniciar o emulador, rode `plan` antes de qualquer coisa: VPC, subnets e rotas aparecem como "has been deleted" e são recriadas; os SGs exigem o contorno do item 7.

## Não verificado

- **Push para o ECR do emulador:** os testes usaram imagens públicas. Fica para a task 8.2.
- **Aplicação de security groups:** como a task não tem rede de saída, não foi possível ver um bloqueio que viesse do security group, e não da falta de rede.

## Decisão

**2026-12-11:** o projeto continua **só no emulador** (sem conta AWS real).

- A infraestrutura inteira continua declarada em Terraform, RDS incluído, porque o objetivo é praticar IaC e a mesma configuração serviria numa conta real.
- No emulador, a API no ECS é provada pela **liveness via ALB** (`200`). A **readiness responde `503`**, e isso é esperado, porque a task não alcança o banco.
- O acesso ao banco (migrations, RLS, `SET LOCAL`, readiness `200`) é provado pelos **testes de integração com Testcontainers**, que rodam no CI.
- Atualizados: critério de aceite 1 do `proposal.md`, tasks 7.2 e 11.1 e pendências do ADR 0001.
