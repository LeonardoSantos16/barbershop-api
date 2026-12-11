# Spec Delta

## Purpose

Permite que o balanceador e o orquestrador saibam se o processo da API está vivo (liveness), e que quem opera o sistema saiba se a API consegue acessar o banco de dados (readiness), sem que uma falha do banco provoque reinícios de container.

## ADDED Requirements

### Requirement: Endpoints de saúde públicos e sem tenant
A API SHALL expor `GET /v1/health/live` e `GET /v1/health/ready` sem autenticação e sem slug de tenant.

#### Scenario: Consulta sem credenciais
- **WHEN** um cliente chama qualquer um dos dois endpoints sem token e sem slug no caminho
- **THEN** a API responde sem exigir autenticação nem tenant

### Requirement: Liveness não depende de dependências externas
`GET /v1/health/live` SHALL responder `200` sempre que o processo da API estiver atendendo requisições HTTP, sem consultar o banco ou qualquer outra dependência externa. É o endpoint usado pelo health check do balanceador e do orquestrador.

#### Scenario: Processo de pé
- **WHEN** um cliente chama `GET /v1/health/live` com o processo atendendo requisições
- **THEN** a API responde `200` com status `ok`

#### Scenario: Banco indisponível não afeta a liveness
- **WHEN** um cliente chama `GET /v1/health/live` e o banco está fora do ar
- **THEN** a API responde `200` com status `ok`

### Requirement: Readiness informa o acesso ao banco
`GET /v1/health/ready` SHALL responder `200` com o status geral e o status do banco quando consegue executar uma consulta de verificação no banco dentro do tempo limite. Esse endpoint não é usado pelo health check do balanceador.

#### Scenario: Banco disponível
- **WHEN** um cliente chama `GET /v1/health/ready` e o banco responde à consulta de verificação
- **THEN** a API responde `200` com status geral `ok` e status do banco `ok`

### Requirement: Readiness indisponível sem expor detalhes
`GET /v1/health/ready` SHALL responder `503` quando a consulta ao banco falha ou excede o tempo limite, sem expor detalhes internos do erro.

#### Scenario: Banco fora do ar
- **WHEN** um cliente chama `GET /v1/health/ready` e o banco não responde dentro do tempo limite
- **THEN** a API responde `503` com status do banco `error`
- **AND** a resposta não contém mensagem de erro, host, usuário nem stack trace

### Requirement: Respostas conforme o contrato
As respostas dos dois endpoints SHALL seguir os schemas definidos no `openapi.yaml`.

#### Scenario: Validação contra o contrato
- **WHEN** os testes de integração chamam os dois endpoints com o banco disponível e indisponível
- **THEN** todas as respostas são válidas contra os schemas do contrato
