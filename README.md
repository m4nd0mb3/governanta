# 🏠 Governanta — Sistema de Gestão Pessoal & Financeira

Sistema completo de gestão pessoal com módulos de agenda, finanças, contratos de arrendamento, dívidas, imóveis, documentos, treino e notificações. Multi-utilizador com controlo de acesso por papéis.

## Stack Tecnológica

| Camada | Tecnologia |
|--------|-----------|
| Backend API | FastAPI (Python 3.11+) |
| Base de dados | PostgreSQL 15 + SQLAlchemy |
| Cache / Filas | Redis + Celery |
| Auth | JWT (access + refresh tokens) |
| Frontend Web | React 18 + TypeScript + Vite |
| Estado global | Zustand |
| Estilo | Tailwind CSS + shadcn/ui |
| Mobile | React Native (Expo) |
| Notificações push | Expo Push Notifications |
| Notificações email | SMTP / Resend |
| Relatórios PDF | WeasyPrint |
| Containerização | Docker + Docker Compose |

## Módulos

1. **Dashboard** — visão geral, KPIs, actividade recente
2. **Agenda** — eventos, lembretes, calendário
3. **Finanças** — receitas, despesas, categorias, relatórios
4. **Contratos** — arrendamentos, cobranças, histórico
5. **Dívidas** — a receber e a pagar, follow-up
6. **Imóveis** — propriedades, fotos, inquilinos, manutenções
7. **Documentos** — upload, organização, pesquisa de PDFs
8. **Treino** — plano ultra, sessões, peso, progresso
9. **Notificações** — alertas, push, email, regras automáticas
10. **Utilizadores** — multi-user, papéis, permissões

## Início rápido

```bash
# 1. Clonar e entrar
git clone <repo>
cd governanta

# 2. Backend
cd backend
cp .env.example .env          # editar variáveis
docker-compose up -d          # sobe postgres + redis
pip install -r requirements.txt
alembic upgrade head          # migrações
uvicorn app.main:app --reload

# 3. Frontend
cd ../frontend
npm install
npm run dev

# 4. Mobile
cd ../mobile
npm install
npx expo start
```

## Estrutura do projecto

```
governanta/
├── backend/              # FastAPI
│   ├── app/
│   │   ├── api/v1/       # routers por módulo
│   │   ├── core/         # config, segurança, deps
│   │   ├── db/           # sessão, base
│   │   ├── models/       # SQLAlchemy ORM
│   │   ├── schemas/      # Pydantic schemas
│   │   ├── services/     # lógica de negócio
│   │   └── utils/        # PDF, email, notifs
│   ├── alembic/          # migrações
│   └── docker-compose.yml
├── frontend/             # React Web
│   └── src/
│       ├── components/   # UI + módulos
│       ├── pages/        # rotas
│       ├── store/        # Zustand
│       └── services/     # chamadas API
├── mobile/               # React Native
│   └── src/
│       ├── screens/      # ecrãs
│       ├── navigation/   # Stack + Tab
│       └── services/     # API + push
└── docs/                 # documentação técnica
```
