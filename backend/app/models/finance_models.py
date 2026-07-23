"""
Modelos adicionais para:
- Contas / Carteiras (Account)
- Transferências entre contas (AccountTransfer)
- Contas da casa (HouseBill)
- Lista de compras (ShoppingList + ShoppingItem)
- Metas financeiras (FinancialGoal)
- Orçamento por categoria (Budget)
"""
from sqlalchemy import (
    Column, Integer, String, Boolean, Float, Text,
    DateTime, ForeignKey, Enum, Date, JSON
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum

from app.core.database import Base


# ── Enums ─────────────────────────────────────────────────────────────────────

class AccountType(str, enum.Enum):
    bank_checking   = "bank_checking"    # Conta à ordem / corrente
    bank_savings    = "bank_savings"     # Conta poupança
    cash_hand       = "cash_hand"        # Dinheiro em mão
    cash_home       = "cash_home"        # Cofre / dinheiro em casa
    mobile_money    = "mobile_money"     # Multicaixa Express, etc.
    investment      = "investment"       # Investimento / acções
    other           = "other"

class BillFrequency(str, enum.Enum):
    once        = "once"
    weekly      = "weekly"
    monthly     = "monthly"
    bimonthly   = "bimonthly"   # de 2 em 2 meses
    quarterly   = "quarterly"
    semiannual  = "semiannual"
    annual      = "annual"

class BillStatus(str, enum.Enum):
    pending  = "pending"
    paid     = "paid"
    overdue  = "overdue"
    skipped  = "skipped"

class GoalStatus(str, enum.Enum):
    active    = "active"
    completed = "completed"
    paused    = "paused"
    cancelled = "cancelled"


# ── Mixin ─────────────────────────────────────────────────────────────────────

class TS:
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


# ══════════════════════════════════════════════════════════════════════════════
# CONTAS / CARTEIRAS
# ══════════════════════════════════════════════════════════════════════════════

class Account(Base, TS):
    """
    Representa uma conta ou carteira do utilizador.
    Ex: Banco BFA, Conta Poupança, Dinheiro em Mão, Cofre em Casa.
    O saldo é calculado dinamicamente a partir das transacções
    ou pode ser definido manualmente como saldo inicial.
    """
    __tablename__ = "accounts"

    id              = Column(Integer, primary_key=True, index=True)
    user_id         = Column(Integer, ForeignKey("users.id"), nullable=False)
    name            = Column(String(120), nullable=False)
    type            = Column(Enum(AccountType), default=AccountType.bank_checking)
    currency        = Column(String(3), default="AOA")
    initial_balance = Column(Float, default=0.0)
    color           = Column(String(7), default="#C9A84C")
    icon            = Column(String(50), default="wallet")
    bank_name       = Column(String(120), nullable=True)   # nome do banco (se aplicável)
    account_number  = Column(String(50), nullable=True)    # últimos 4 dígitos
    is_active       = Column(Boolean, default=True)
    include_in_total = Column(Boolean, default=True)       # inclui no saldo geral?
    notes           = Column(Text, nullable=True)

    # Relationships
    transactions_from = relationship(
        "Transaction",
        foreign_keys="Transaction.account_id",
        back_populates="account",
    )
    transactions_to = relationship(
        "Transaction",
        foreign_keys="Transaction.destination_account_id",
        back_populates="destination_account",
    )
    transfers_from = relationship(
        "AccountTransfer",
        foreign_keys="AccountTransfer.from_account_id",
        back_populates="from_account",
        cascade="all, delete-orphan",
    )
    transfers_to = relationship(
        "AccountTransfer",
        foreign_keys="AccountTransfer.to_account_id",
        back_populates="to_account",
        cascade="all, delete-orphan",
    )


class AccountTransfer(Base, TS):
    """
    Transferência interna entre duas contas do mesmo utilizador.
    Ex: Mover 50.000 AOA da conta bancária para o cofre em casa.
    Não afecta o saldo total (é uma movimentação interna).
    """
    __tablename__ = "account_transfers"

    id                 = Column(Integer, primary_key=True, index=True)
    user_id            = Column(Integer, ForeignKey("users.id"), nullable=False)
    from_account_id    = Column(Integer, ForeignKey("accounts.id"), nullable=False)
    to_account_id      = Column(Integer, ForeignKey("accounts.id"), nullable=False)
    amount             = Column(Float, nullable=False)
    currency           = Column(String(3), default="AOA")
    date               = Column(Date, nullable=False)
    description        = Column(String(255), nullable=True)
    notes              = Column(Text, nullable=True)

    from_account = relationship("Account", foreign_keys=[from_account_id], back_populates="transfers_from")
    to_account   = relationship("Account", foreign_keys=[to_account_id],   back_populates="transfers_to")


# ══════════════════════════════════════════════════════════════════════════════
# CONTAS DA CASA (HouseBill)
# ══════════════════════════════════════════════════════════════════════════════

class HouseBill(Base, TS):
    """
    Contas periódicas da casa: energia, água, internet, condomínio, etc.
    Podem ser geradas automaticamente com base na frequência.
    """
    __tablename__ = "house_bills"

    id             = Column(Integer, primary_key=True, index=True)
    user_id        = Column(Integer, ForeignKey("users.id"), nullable=False)
    name           = Column(String(120), nullable=False)
    category       = Column(String(80), nullable=True)   # "energia", "água", "internet", etc.
    amount         = Column(Float, nullable=False)
    currency       = Column(String(3), default="AOA")
    frequency      = Column(Enum(BillFrequency), default=BillFrequency.monthly)
    due_day        = Column(Integer, default=10)         # dia do mês em que vence
    status         = Column(Enum(BillStatus), default=BillStatus.pending)
    due_date       = Column(Date, nullable=True)
    paid_date      = Column(Date, nullable=True)
    paid_amount    = Column(Float, nullable=True)
    account_id     = Column(Integer, ForeignKey("accounts.id"), nullable=True)  # pago de qual conta
    supplier       = Column(String(120), nullable=True)  # fornecedor (ex: ENDE, EPAL)
    reference_month = Column(String(7), nullable=True)   # "2026-05"
    auto_generate  = Column(Boolean, default=True)       # gerar próxima automaticamente
    notes          = Column(Text, nullable=True)
    reminder_days  = Column(Integer, default=3)          # dias antes de avisar
    icon           = Column(String(50), default="zap")
    color          = Column(String(7), default="#3B8BD4")

    parent_bill_id = Column(Integer, ForeignKey("house_bills.id"), nullable=True)  # template pai


# ══════════════════════════════════════════════════════════════════════════════
# LISTA DE COMPRAS
# ══════════════════════════════════════════════════════════════════════════════

class ShoppingList(Base, TS):
    """
    Agrupamento de itens de compras.
    Pode ser uma lista única ou recorrente (ex: "Compras semanais de segunda").
    """
    __tablename__ = "shopping_lists"

    id           = Column(Integer, primary_key=True, index=True)
    user_id      = Column(Integer, ForeignKey("users.id"), nullable=False)
    name         = Column(String(120), nullable=False)
    frequency    = Column(Enum(BillFrequency), nullable=True)  # None = lista única
    is_template  = Column(Boolean, default=False)  # se True, é um template recorrente
    is_completed = Column(Boolean, default=False)
    budget       = Column(Float, nullable=True)    # orçamento previsto
    spent        = Column(Float, default=0.0)      # valor gasto real
    account_id   = Column(Integer, ForeignKey("accounts.id"), nullable=True)
    notes        = Column(Text, nullable=True)
    planned_date = Column(Date, nullable=True)

    items = relationship("ShoppingItem", back_populates="shopping_list", cascade="all, delete-orphan")


class ShoppingItem(Base, TS):
    """
    Item individual de uma lista de compras.
    """
    __tablename__ = "shopping_items"

    id               = Column(Integer, primary_key=True, index=True)
    shopping_list_id = Column(Integer, ForeignKey("shopping_lists.id"), nullable=False)
    name             = Column(String(200), nullable=False)
    quantity         = Column(Float, default=1.0)
    unit             = Column(String(30), nullable=True)    # kg, litro, unidade, etc.
    estimated_price  = Column(Float, nullable=True)
    actual_price     = Column(Float, nullable=True)
    category         = Column(String(80), nullable=True)   # "alimentação", "limpeza", etc.
    is_purchased     = Column(Boolean, default=False)
    priority         = Column(Integer, default=2)          # 1=urgente, 2=normal, 3=pode esperar
    notes            = Column(Text, nullable=True)

    shopping_list = relationship("ShoppingList", back_populates="items")


# ══════════════════════════════════════════════════════════════════════════════
# METAS FINANCEIRAS
# ══════════════════════════════════════════════════════════════════════════════

class FinancialGoal(Base, TS):
    """
    Objectivo financeiro com prazo e progresso.
    Ex: Poupar 500.000 AOA para Dezembro.
    """
    __tablename__ = "financial_goals"

    id              = Column(Integer, primary_key=True, index=True)
    user_id         = Column(Integer, ForeignKey("users.id"), nullable=False)
    name            = Column(String(120), nullable=False)
    description     = Column(Text, nullable=True)
    target_amount   = Column(Float, nullable=False)
    current_amount  = Column(Float, default=0.0)
    currency        = Column(String(3), default="AOA")
    target_date     = Column(Date, nullable=True)
    status          = Column(Enum(GoalStatus), default=GoalStatus.active)
    account_id      = Column(Integer, ForeignKey("accounts.id"), nullable=True)  # conta associada
    color           = Column(String(7), default="#C9A84C")
    icon            = Column(String(50), default="target")
    monthly_contribution = Column(Float, nullable=True)   # quanto poupar por mês


# ══════════════════════════════════════════════════════════════════════════════
# ORÇAMENTO POR CATEGORIA
# ══════════════════════════════════════════════════════════════════════════════

class Budget(Base, TS):
    """
    Limite de orçamento mensal por categoria.
    Ex: máx 30.000 AOA em Alimentação em Maio.
    """
    __tablename__ = "budgets"

    id          = Column(Integer, primary_key=True, index=True)
    user_id     = Column(Integer, ForeignKey("users.id"), nullable=False)
    category_id = Column(Integer, ForeignKey("categories.id"), nullable=True)
    name        = Column(String(120), nullable=False)    # pode ser livre sem categoria
    month       = Column(Integer, nullable=False)        # 1-12
    year        = Column(Integer, nullable=False)
    amount      = Column(Float, nullable=False)
    currency    = Column(String(3), default="AOA")
    alert_at_pct = Column(Integer, default=80)           # alertar quando atingir 80%
    alerted     = Column(Boolean, default=False)


# ══════════════════════════════════════════════════════════════════════════════
# CONFIGURAÇÃO DE VERSÃO DA APP MOBILE
# ══════════════════════════════════════════════════════════════════════════════

class AppVersionConfig(Base):
    """Tabela de linha única (id=1) com a configuração de versão da app mobile."""
    __tablename__ = "app_version_config"

    id              = Column(Integer, primary_key=True, default=1)
    latest_version  = Column(String(20), nullable=False, default="1.0.0")
    min_version     = Column(String(20), nullable=False, default="1.0.0")
    download_url    = Column(Text, nullable=True)
    release_notes   = Column(Text, nullable=True)
    force_update    = Column(Boolean, nullable=False, default=False)
    updated_at      = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
