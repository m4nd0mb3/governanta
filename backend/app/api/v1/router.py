from fastapi import APIRouter
from app.api.v1.endpoints import (
    auth, users, transactions, categories,
    contracts, debts, events, documents,
    properties, training, notifications, dashboard,
    accounts, house_bills, shopping, app_version
)

api_router = APIRouter()

api_router.include_router(auth.router,          prefix="/auth",          tags=["Auth"])
api_router.include_router(users.router,         prefix="/users",         tags=["Utilizadores"])
api_router.include_router(dashboard.router,     prefix="/dashboard",     tags=["Dashboard"])
api_router.include_router(transactions.router,  prefix="/transactions",  tags=["Finanças"])
api_router.include_router(categories.router,    prefix="/categories",    tags=["Categorias"])
api_router.include_router(accounts.router,      prefix="/accounts",      tags=["Contas/Carteiras"])
api_router.include_router(contracts.router,     prefix="/contracts",     tags=["Contratos"])
api_router.include_router(debts.router,         prefix="/debts",         tags=["Dívidas"])
api_router.include_router(events.router,        prefix="/events",        tags=["Agenda"])
api_router.include_router(documents.router,     prefix="/documents",     tags=["Documentos"])
api_router.include_router(properties.router,    prefix="/properties",    tags=["Imóveis"])
api_router.include_router(training.router,      prefix="/training",      tags=["Treino"])
api_router.include_router(notifications.router, prefix="/notifications", tags=["Notificações"])
api_router.include_router(house_bills.router,   prefix="/house/bills",   tags=["Gestão Casa"])
api_router.include_router(shopping.router,      prefix="/house/shopping",tags=["Lista Compras"])
api_router.include_router(app_version.router,   prefix="/app",           tags=["App"])
