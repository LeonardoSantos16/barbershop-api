# Roadmap — Fatias Verticais

> Cada fatia entrega valor **de ponta a ponta** (contrato → API → banco → front → deploy) e vira **um change no OpenSpec**, criado só quando a fatia começar.
> Orçamento: ~90h (30 h/semana × 3 semanas). As estimativas incluem testes e, nas fatias de AWS, tempo de aprendizado e depuração.

## Fluxo de cada fatia

1. **Proposta OpenSpec** (`openspec/changes/<nome>`): objetivo, RF/RN cobertos, critérios de aceite.
2. **Contrato primeiro**: alterar `openapi.yaml`, passar no Spectral e revisar.
3. **Front contra o mock** (Prism) com client gerado, em paralelo à API.
4. **Testes de domínio** → implementação → testes de integração.
5. **Deploy** no ambiente AWS (emulador oficial) e verificação nesse ambiente.
6. **Arquivar o change** no OpenSpec, atualizando as specs consolidadas.

---

## Núcleo

### Fatia 0 — Esqueleto andando · ~18h
**Entrega:** os dois repositórios conversando, com a API rodando no ambiente AWS (emulador).
- Repositórios, TypeScript strict, lint e CI (Spectral, lint, tipos, testes, cobertura). *(~5h)*
- `openapi.yaml` inicial com `GET /v1/health`; validação pelo contrato no Fastify.
- Emulador rodando e cobertura verificada (ECS, ALB, RDS, ElastiCache, SQS→Lambda). *(~1,5h)*
- Base do Terraform: estrutura, provider apontando para o emulador e state. *(~1,5h)*
- Infraestrutura base em Terraform:
  - VPC com subnets públicas e privadas, rotas, internet gateway e security groups. *(~2h)*
  - RDS PostgreSQL. *(~1,5h, junto com as migrations)*
  - Dockerfile, ECR, cluster ECS, task definition, roles IAM e service. *(~2,5h)*
  - ALB com health check em `/health` e logs no CloudWatch. *(~1,5h)*
- Script de deploy: build, push da imagem e atualização do service. *(~1h)*
- Conexão com o RDS, ferramenta de migrations e Testcontainers funcionando.
- Front com Vite chamando `/health` via client gerado (hospedagem a definir).
- Reserva para depuração de rede. *(~1,5h)*
- **Pré-requisito:** ADR de multi-tenant (Q5), ADR de stack, ADR de IaC (Terraform) e verificação do suporte do emulador a ECS, ALB e RDS. O ADR de compute já existe (ADR 0001).
- **Cobre:** RNF01–RNF04, RNF12, RNF17, RNF19, RNF26–RNF30.

### Fatia 1 — Cliente agenda um horário · ~8h  ⭐ menor fatia de valor
**Entrega:** o cliente escolhe um serviço, vê horários livres e agenda. Serviços, horário semanal e configurações vêm do **seed** (sem tela de admin ainda).
- Listar serviços, calcular disponibilidade e criar agendamento com snapshot.
- Validações: passo de 15 min, cabe no período, sem sobreposição (em nível de aplicação), antecedências, telefone.
- Erros em Problem Details.
- **Decidir antes:** Q1, Q2.
- **Cobre:** RF01–RF03 · RN01–RN09, RN11, RN20, RN24.

### Fatia 2 — Barbeiro vê e cancela a agenda · ~6h
**Entrega:** o admin faz login, vê os agendamentos e cancela.
- Login (seed do admin, hash de senha, JWT); agenda por período; cancelamento com registro de quem e quando.
- **Cobre:** RF07, RF12, RF13 · RN18, RN19, RN25 · RNF13.

### Fatia 3 — Catálogo gerenciado pelo admin · ~4h
**Entrega:** o admin cria, edita e desativa serviços; o catálogo público reflete as mudanças.
- **Decidir antes:** Q3, Q4.
- **Cobre:** RF08 · RN03, RN15, RN16.

### Fatia 4 — Horário semanal e configurações · ~9h
**Entrega:** o admin define o horário semanal com pausas e as configurações; alterações em conflito são bloqueadas e os conflitos, listados.
- **Cobre:** RF09, RF11 · RN11, RN13, RN14.

### Fatia 5 — Ajustes por data e folgas · ~4h
**Entrega:** o admin ajusta dias específicos, marca folgas e remove ajustes, sempre respeitando o bloqueio por conflito.
- **Cobre:** RF10 · RN12, RN13.

### Fatia 6 — Cancelamento pelo cliente e e-mails · ~13h
**Entrega:** o cliente recebe o e-mail de confirmação com o link, cancela pelo link e é avisado quando o barbeiro cancela.
- Adaptador `EmailSender` com Gmail API (setup OAuth ~1h); token de uso único, armazenado como hash, que expira no início do agendamento; tela de cancelamento.
- Envio assíncrono: a API publica na fila SQS e o worker em Lambda (fora da VPC) consome e envia, com DLQ. *(~6h: fila e DLQ em Terraform, publicação pela API, worker com event source mapping e falha parcial de lote, IAM, segredo do Gmail, testes no emulador)*
- **Cobre:** RF04, RF05, RF15, RF16 · RN17, RN19, RN21 · RNF14, RNF21, RNF32.

### Fatia 7 — Proteções contra abuso · ~5h
**Entrega:** rate limit por IP e limite configurável de agendamentos ativos por telefone.
- ElastiCache provisionado em Terraform, em subnet privada, como contador compartilhado do rate limit. *(~3h: infraestrutura, store do rate limit no Redis e testes com Testcontainers)*
- **Cobre:** RN10 · RNF15.

**Subtotal do núcleo: ~67h.**

---

## Fatia de robustez — primeiro corte se o prazo apertar

### Fatia 8 — Dupla reserva impossível sob concorrência · ~3h
**Entrega:** exclusion constraint no Postgres (`tstzrange` da ocupação, somente agendamentos ativos), tradução da violação para `SLOT_UNAVAILABLE` e teste com N requisições simultâneas.
- **Cobre:** RN07 (sob concorrência) · RNF11.

---

## Extras do MVP (em ordem de prioridade)

| Fatia | Entrega | ~h | Cobre |
|---|---|---|---|
| 9 | "Meus próximos agendamentos" via localStorage, com botão de cancelar e cache no ElastiCache | 4 | RF06 · RNF33 |
| 10 | Aviso de novo agendamento em tempo real no painel (SSE ou polling) | 3 | RF14 · RN23 |
| 11 | Lembrete por e-mail 2h antes: job idempotente disparado por um agendador (mecanismo a definir em ADR) | 6 | RF17 · RN22 · RNF16, RNF31 |
| 12 | Testes de contrato com Schemathesis no CI | 3 | RNF07 |

**Total com todas as fatias: ~86h.** Sobram ~4h de folga no orçamento de ~90h. As fatias de AWS têm margem de erro maior (estimadas para quem faz essa infraestrutura pela primeira vez): se a Fatia 0 estourar, os extras são cortados de baixo para cima.

---

## Depois do MVP (futuro)

1. Histórico do cliente e contas de cliente (RF-F01, RF-F02)
2. Múltiplos barbeiros e separação de papéis (RF-F03)
3. Multi-tenant (RF-F04)
4. Status "concluído" e "não compareceu" e encaixe (RF-F05, RF-F06)
5. WhatsApp Cloud API e Web Push como novos adaptadores de notificação (RF-F07, RF-F08)
6. Recuperação de senha (RF-F09)
7. Pagamento/sinal (RF-F10)
