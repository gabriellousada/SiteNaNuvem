# Sistema PDV Cantina Unifor — Full Stack (React + Node.js REST + SQLite + JWT/RBAC + Testes Formais)

Sistema de Ponto de Venda (PDV) para a **Cantina da Universidade de Fortaleza (Unifor)**, atendendo integralmente aos requisitos de Frontend, Backend, Controle de Acesso, SGBD, Controle de Versão e Testes Formais.

---

## 1. Requisitos Atendidos

| Requisito | Implementação no Projeto |
|---|---|
| **Frontend** | HTML5, CSS3, JavaScript (ES6+) e **React 18** com Vite (`index.html`, `src/App.jsx`, `src/styles.css`, `src/services/api.js`), pronto para deploy Full Stack na **Vercel**. |
| **Backend (Web Service REST & Rotas)** | **Node.js + Express** (`backend/src/app.js`, `backend/src/routes/authRoutes.js`, `backend/src/routes/cantinaRoutes.js`, entrypoint serverless `api/index.js` + `vercel.json`) com rotas REST completas (`GET`, `POST`, `PATCH`) e códigos HTTP padronizados (`200`, `201`, `400`, `401`, `403`, `404`, `409`). |
| **Controle de Acesso (Autenticação e Autorização)** | **Autenticação JWT** (`jsonwebtoken`) + senhas protegidas com hash **bcrypt** (`bcryptjs`) + **Autorização RBAC** (`ADMIN` e `OPERADOR`) via middlewares `authenticateToken` e `authorizeRoles` (`backend/src/middleware/auth.js`). |
| **SGBD Relacional** | **SQLite** (`backend/src/db/database.js`) com schema relacional (8 tabelas com chaves primárias, estrangeiras e transações SQL atômicas) persistido em `backend/database/cantina.sqlite`. |
| **6 Transações de Negócio** | T1 (Checkout/Venda PDV), T2 (Cadastro/Edição de Produto), T3 (Reposição/Baixa de Estoque), T4 (Cadastro de Aluno e Recarga de Carteira Unifor), T5 (Fila da Cozinha e Estorno de Venda) e T6 (Operações de Caixa e Turno). |
| **Testes Formais nos Serviços** | Suíte automatizada de **13 testes formais de integração HTTP** usando `node:test`, `node:assert` e **Supertest** contra banco SQLite isolado em memória (`backend/tests/api.test.js`). |
| **Controle de Versão** | **Git + GitHub** (`https://github.com/gabriellousada/SiteNaNuvem.git`). |

---

## 2. Controle de Acesso (Usuários Padrão & Matriz de Autorização)

| Perfil | E-mail | Senha | Permissões (RBAC) |
|---|---|---|---|
| **ADMIN (Gerente)** | `admin@unifor.br` | `admin123` | Acesso total a todas as rotas e transações (T1 a T6), estorno de vendas, sangria/fechamento de caixa, gestão de produtos/estoque e listagem de usuários. |
| **OPERADOR (Caixa)** | `caixa@unifor.br` | `caixa123` | Pode executar vendas (T1), recargas/cadastro de alunos (T4), avançar fila da cozinha (T5) e suprimento/abertura de caixa (T6). Recebe **HTTP 403 Forbidden** em T2, T3, Estorno (T5) e Sangria/Fechamento (T6). |

Também é possível criar novos usuários pela tela **Criar Conta** (`POST /api/auth/register`).

---

## 3. Mapa de Rotas do Web Service REST (`http://localhost:3001`)

| Método | Rota | Autenticação / Perfil | Descrição |
|---|---|---|---|
| `GET` | `/api/health` | Público | Health check do serviço REST e status do SQLite |
| `POST` | `/api/auth/login` | Público | Autentica usuário e emite token JWT |
| `POST` | `/api/auth/register` | Público | Cadastra novo usuário com hash bcrypt e emite JWT |
| `GET` | `/api/auth/me` | JWT (`ADMIN`, `OPERADOR`) | Retorna dados do usuário autenticado |
| `GET` | `/api/auth/users` | JWT (`ADMIN`) | Lista usuários cadastrados no banco |
| `GET` | `/api/state` | JWT (`ADMIN`, `OPERADOR`) | Retorna estado consolidado (produtos, clientes, pedidos, caixa) |
| `POST` | `/api/transactions/checkout` | JWT (`ADMIN`, `OPERADOR`) | **T1** — Efetua venda, abate estoque, debita Carteira Unifor e lança no caixa |
| `POST` | `/api/transactions/products` | JWT (`ADMIN`) | **T2** — Cadastra ou edita produto no cardápio |
| `POST` | `/api/transactions/stock-movements` | JWT (`ADMIN`) | **T3** — Registra entrada (reposição) ou saída (baixa) de estoque |
| `POST` | `/api/transactions/customers-wallet` | JWT (`ADMIN`, `OPERADOR`) | **T4** — Cadastra aluno/professor ou recarrega saldo da Carteira Unifor |
| `PATCH` | `/api/transactions/orders/:id/status` | JWT (`OPERADOR` fila / `ADMIN` estorno) | **T5** — Avança status na cozinha ou estorna venda devolvendo estoque e saldo |
| `POST` | `/api/transactions/cash-register` | JWT (`OPERADOR` abertura/suprimento / `ADMIN` sangria/fechamento) | **T6** — Registra abertura, suprimento, sangria ou fechamento de caixa |

---

## 4. Como Executar o Projeto Localmente

### 1. Instalar dependências (Frontend + Backend)
```bash
npm install
npm --prefix backend install
```

### 2. Executar o Backend Node.js REST + SQLite (Terminal 1)
```bash
npm run backend
```
O Web Service REST ficará disponível em `http://localhost:3001`.

### 3. Executar o Frontend React (Terminal 2)
```bash
npm run dev
```
Acesse `http://localhost:5173`. O proxy do Vite redireciona `/api` automaticamente para o backend Node.js na porta `3001`.

---

## 5. Como Executar os Testes Formais dos Serviços

```bash
npm run test:backend
```

A suíte (`backend/tests/api.test.js`) executa **13 testes formais automatizados**, validando:
- Disponibilidade do serviço (`/api/health`) e schema SQLite;
- Bloqueio sem token (`401 Unauthorized`), login inválido (`401`), login válido com JWT (`200`) e cadastro com proteção contra duplicidade (`201`/`409`);
- Autorização RBAC bloqueando `OPERADOR` em rotas exclusivas de `ADMIN` (`403 Forbidden`);
- Fluxo completo e regras de validação de todas as **6 transações (T1 a T6)** com integridade transacional no SQLite.

---

## 6. Deploy Full Stack na Vercel (Frontend React + Backend REST + SQLite)

O projeto já está configurado com `vercel.json` e a Vercel Function `api/index.js` (Fluid Compute Node.js), permitindo hospedar **o Frontend React e o Backend Express REST juntos na mesma URL** gratuitamente no plano Hobby da Vercel:

1. Acesse [vercel.com](https://vercel.com) e clique em **Add New → Project**.
2. Importe o repositório `gabriellousada/SiteNaNuvem`.
3. A Vercel detectará automaticamente o framework **Vite** e as rotas `/api/*` via `vercel.json` (opcionalmente defina a variável de ambiente `JWT_SECRET`).
4. Clique em **Deploy** — em ~1 minuto tanto o frontend quanto todas as rotas `/api/*` estarão no ar!

---

## 7. Testes End-to-End (E2E) com Selenium WebDriver

O projeto inclui uma suíte de **6 testes E2E automatizados no navegador** usando **Selenium WebDriver** (`tests/e2e/selenium.test.js`), que sobe automaticamente o frontend React compilado (`dist/`) junto com o backend Express + SQLite em memória e testa fluxos reais de ponta a ponta:

- **E2E-01**: Rejeição de login inválido e login válido como `Gerente (ADMIN)`;
- **E2E-02 (T1)**: Seleção de item no cardápio, checkout e emissão do modal de comprovante (`FICHA #...`);
- **E2E-03 (T2)**: Cadastro de novo produto pelo `ADMIN` e confirmação na tabela;
- **E2E-04 (T3)**: Reposição de estoque e conferência no histórico;
- **E2E-05 (T4 e T5)**: Consulta à Carteira Unifor e avanço de pedido para `Pronto para Retirada`;
- **E2E-06 (RBAC)**: Logout, login como `Caixa (OPERADOR)` e validação de aviso RBAC + bloqueio `HTTP 403` em T2.

### Como executar os testes Selenium

```powershell
# 1. Gere o build do frontend (caso ainda não tenha gerado)
npm run build

# 2. Execute em modo headless (padrão, Chrome)
npm run test:e2e

# 3. Execute abrindo o navegador visível (ideal para demonstração)
$env:HEADLESS='false'; npm run test:e2e

# 4. Opcional: usar Microsoft Edge ou testar direto na URL da Vercel
$env:SELENIUM_BROWSER='edge'; npm run test:e2e
$env:E2E_BASE_URL='https://seu-app.vercel.app'; npm run test:e2e
```

---

## 8. Protótipo no Figma e Gestão no Trello

### Protótipo de Interface (Figma)
Link do arquivo editável: [PDV Cantina Unifor no Figma](https://www.figma.com/design/44OMUh9AJEVjDGEFCi4x6N)

#### 01 — Login & Controle de Acesso (JWT + RBAC)
![Tela de Login no Figma](docs/images/figma-01-login.png)

#### 02 — Frente de Caixa (T1: Venda no PDV / Checkout)
![Tela de PDV no Figma](docs/images/figma-02-pdv.png)

#### 03 — Fila de Pedidos da Cozinha & Estorno (T5)
![Tela de Fila de Pedidos no Figma](docs/images/figma-03-fila-pedidos.png)

### Quadro Kanban (Trello — Equipe João Gabriel & Vinicius Lisboa)
Link do quadro: [PDV Cantina Unifor no Trello](https://trello.com/b/Y8qh7txc/pdv-cantina-unifor-jo%C3%A3o-gabriel-vinicius-lisboa)

![Quadro Trello da Equipe](docs/images/trello-kanban.png)
