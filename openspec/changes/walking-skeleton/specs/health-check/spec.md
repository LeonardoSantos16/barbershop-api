# Spec Delta

## Purpose

Permite que o balanceador, o orquestrador de containers e quem opera o sistema saibam se a API está apta a atender requisições, incluindo o acesso ao banco de dados.

## ADDED Requirements

### Requirement: Health check público e sem tenant
A API SHALL expor `GET /v1/health` sem autenticação e sem slug de tenant, para que o balanceador consiga consultá-lo.

#### Scenario: Consulta sem credenciais
- **WHEN** um cliente faz `GET /v1/health` sem token e sem slug no caminho
- **THEN** a API responde sem exigir autenticação nem tenant

### Requirement: Saudável quando o banco responde
A API SHALL responder `200` com o status geral e o status do banco quando consegue executar uma consulta no banco.

#### Scenario: Banco disponível
- **WHEN** um cliente faz `GET /v1/health` e o banco responde à consulta de verificação
- **THEN** a API responde `200` com status geral `ok` e status do banco `ok`

### Requirement: Indisponível quando o banco não responde
A API SHALL responder `503` quando a consulta ao banco falha ou excede o tempo limite, sem expor detalhes internos do erro.

#### Scenario: Banco fora do ar
- **WHEN** um cliente faz `GET /v1/health` e o banco não responde dentro do tempo limite
- **THEN** a API responde `503` com status do banco `error`
- **AND** a resposta não contém mensagem de erro, host, usuário nem stack trace

### Requirement: Resposta conforme o contrato
A resposta de `GET /v1/health` SHALL seguir o schema definido no `openapi.yaml`, tanto no caso saudável quanto no indisponível.

#### Scenario: Validação contra o contrato
- **WHEN** os testes de integração chamam `GET /v1/health` com o banco disponível e indisponível
- **THEN** as duas respostas são válidas contra o schema do contrato
