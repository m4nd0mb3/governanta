# Governanta — Documentação Técnica

## Arquitectura Geral

```
┌─────────────────────────────────────────────────────────────┐
│                        CLIENTES                              │
│   React Web (Vite)          React Native (Expo)             │
│   localhost:5173            iOS / Android                    │
└─────────────┬───────────────────────────┬───────────────────┘
              │ HTTP/REST + JWT            │ HTTP/REST + Push
              ▼                           ▼
┌─────────────────────────────────────────────────────────────┐
│                  FastAPI (Python 3.11)                       │
│   /api/v1/auth           /api/v1/transactions               │
│   /api/v1/dashboard      /api/v1/contracts                  │
│   /api/v1/events         /api/v1/debts                      │
│   /api/v1/properties     /api/v1/documents                  │
│   /api/v1/training       /api/v1/notifications              │
│   /api/v1/users          /api/v1/categories                 │
└──────────┬──────────────────────┬──────────────────────────┘
           │ SQLAlchemy async     │ Celery tasks
           ▼                     ▼
┌──────────────────┐   ┌─────────────────────────────────────┐
│   PostgreSQL 15  │   │  Redis + Celery Workers + Beat       │
│   (dados)        │   │  - check_expiring_contracts (08h)   │
└──────────────────┘   │  - check_overdue_rents (09h)        │
                       │  - check_overdue_debts (09h30)      │
                       │  - training_reminders (06h)         │
                       │  - monthly_report (fim do mês 20h)  │
                       └─────────────┬───────────────────────┘
                                     │
                          ┌──────────┴──────────┐
                          │   Resend (email)     │
                          │   Expo Push API      │
                          └─────────────────────┘
```

## Módulos e Endpoints

### Auth
| Método | Endpoint           | Descrição                    |
|--------|--------------------|------------------------------|
| POST   | /auth/login        | Login com email + senha      |
| POST   | /auth/register     | Registo de novo utilizador   |
| POST   | /auth/refresh      | Renovar access token         |
| GET    | /auth/me           | Perfil do utilizador actual  |

### Finanças
| Método | Endpoint                    | Descrição                   |
|--------|-----------------------------|-----------------------------|
| GET    | /transactions               | Listar com filtros          |
| POST   | /transactions               | Criar receita/despesa       |
| PUT    | /transactions/{id}          | Editar                      |
| DELETE | /transactions/{id}          | Remover                     |
| GET    | /transactions/summary       | Resumo mensal               |
| GET/POST/DELETE | /categories        | Gestão de categorias        |

### Contratos & Arrendamentos
| Método | Endpoint                      | Descrição                 |
|--------|-------------------------------|---------------------------|
| GET    | /contracts                    | Listar contratos          |
| POST   | /contracts                    | Criar contrato            |
| GET    | /contracts/{id}               | Detalhe do contrato       |
| PUT    | /contracts/{id}               | Editar contrato           |
| DELETE | /contracts/{id}               | Remover contrato          |
| GET    | /contracts/{id}/payments      | Histórico de pagamentos   |
| POST   | /contracts/{id}/payments      | Registar pagamento        |

### Dívidas
| Método | Endpoint                      | Descrição                 |
|--------|-------------------------------|---------------------------|
| GET    | /debts                        | Listar dívidas            |
| POST   | /debts                        | Criar dívida              |
| PUT    | /debts/{id}                   | Editar                    |
| DELETE | /debts/{id}                   | Remover                   |
| POST   | /debts/{id}/payments          | Registar pagamento        |

### Agenda
| Método | Endpoint                      | Descrição                 |
|--------|-------------------------------|---------------------------|
| GET    | /events                       | Listar eventos            |
| POST   | /events                       | Criar evento              |
| PUT    | /events/{id}                  | Editar                    |
| DELETE | /events/{id}                  | Remover                   |
| POST   | /events/{id}/complete         | Marcar como concluído     |

### Imóveis
| Método | Endpoint                            | Descrição               |
|--------|-------------------------------------|-------------------------|
| GET/POST | /properties                       | Listar / Criar          |
| GET/PUT/DELETE | /properties/{id}            | Detalhe / Editar / Remover |
| POST   | /properties/{id}/maintenances       | Adicionar manutenção    |
| POST   | /properties/{id}/photos             | Upload de fotos         |

### Documentos
| Método | Endpoint                      | Descrição                 |
|--------|-------------------------------|---------------------------|
| GET    | /documents                    | Listar documentos         |
| POST   | /documents                    | Upload (multipart/form)   |
| DELETE | /documents/{id}               | Remover                   |
| GET    | /documents/{id}/download      | Download do ficheiro      |

### Treino
| Método | Endpoint                            | Descrição               |
|--------|-------------------------------------|-------------------------|
| GET/POST | /training/sessions                | Sessões de treino       |
| PUT    | /training/sessions/{id}             | Editar sessão           |
| POST   | /training/sessions/{id}/complete    | Concluir sessão         |
| GET    | /training/stats                     | Estatísticas            |
| GET/POST | /training/weight-logs             | Registo de peso         |

### Notificações
| Método | Endpoint                      | Descrição                 |
|--------|-------------------------------|---------------------------|
| GET    | /notifications                | Listar notificações       |
| GET    | /notifications/unread-count   | Contador não lidas        |
| POST   | /notifications/{id}/read      | Marcar como lida          |
| POST   | /notifications/mark-all-read  | Marcar todas como lidas   |
| POST   | /notifications/push-token     | Registar token Expo       |

## Base de Dados — Diagrama ERD simplificado

```
users
  ├── categories (1:N)
  ├── transactions (1:N) ──→ categories, contracts, documents
  ├── properties (1:N)
  │     └── maintenances (1:N)
  ├── contracts (1:N) ──→ properties, documents
  │     └── rent_payments (1:N)
  ├── debts (1:N) ──→ documents
  │     └── debt_payments (1:N)
  ├── events (1:N)
  ├── documents (1:N)
  ├── training_sessions (1:N)
  ├── weight_logs (1:N)
  ├── notifications (1:N)
  └── notification_rules (1:N)
```

## Roles e Permissões

| Módulo       | Admin | Gestor | Visualizador |
|-------------|-------|--------|--------------|
| Dashboard   | ✅    | ✅     | ✅            |
| Agenda      | ✅    | ✅     | ✅            |
| Finanças    | ✅    | ✅     | ❌            |
| Contratos   | ✅    | ✅     | ✅ (só leitura) |
| Dívidas     | ✅    | ✅ (leitura) | ❌      |
| Imóveis     | ✅    | ✅     | ✅ (só leitura) |
| Documentos  | ✅    | ✅     | ✅ (só leitura) |
| Treino      | ✅    | ✅     | ✅            |
| Utilizadores| ✅    | ❌     | ❌            |

## Sistema de Notificações — Fluxo

```
Celery Beat (cron)
       │
       ▼
Tarefa agendada (ex: check_overdue_rents)
       │
       ├──→ Cria Notification (in_app) no PostgreSQL
       │
       ├──→ Envia push via Expo API (se expo_push_token)
       │
       └──→ Envia email via Resend (se configurado)

Tipos de trigger automático:
  • contract_expiry   → 14, 7, 1 dias antes
  • rent_overdue      → 1, 3, 7, 14, 30 dias em atraso
  • debt_overdue      → quando vencimento é ultrapassado
  • training_reminder → 06h nos dias com sessão planeada
  • monthly_report    → último dia do mês às 20h
```

## Como Adicionar um Novo Módulo

1. Criar modelo em `backend/app/models/models.py`
2. Criar schemas em `backend/app/schemas/schemas.py`
3. Criar endpoint em `backend/app/api/v1/endpoints/<modulo>.py`
4. Registar router em `backend/app/api/v1/router.py`
5. Criar migração: `alembic revision --autogenerate -m "add <modulo>"`
6. Criar página React em `frontend/src/pages/<Modulo>.tsx`
7. Adicionar rota em `frontend/src/App.tsx`
8. Adicionar item no sidebar em `frontend/src/components/layout/Layout.tsx`
9. Criar ecrã React Native em `mobile/src/screens/<Modulo>Screen.tsx`
10. Adicionar tab em `mobile/App.tsx`
