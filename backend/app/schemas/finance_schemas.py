from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import date, datetime
from app.models.finance_models import (
    AccountType, BillFrequency, BillStatus, GoalStatus
)


class BaseResponse(BaseModel):
    model_config = {"from_attributes": True}


# ── Account / Carteira ────────────────────────────────────────────────────────

class AccountCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    type: AccountType = AccountType.bank_checking
    currency: str = "AOA"
    initial_balance: float = 0.0
    color: str = "#C9A84C"
    icon: str = "wallet"
    bank_name: Optional[str] = None
    account_number: Optional[str] = None
    include_in_total: bool = True
    notes: Optional[str] = None

class AccountUpdate(BaseModel):
    name: Optional[str] = None
    color: Optional[str] = None
    icon: Optional[str] = None
    bank_name: Optional[str] = None
    account_number: Optional[str] = None
    include_in_total: Optional[bool] = None
    is_active: Optional[bool] = None
    notes: Optional[str] = None

class AccountResponse(BaseResponse):
    id: int
    name: str
    type: AccountType
    currency: str
    initial_balance: float
    color: str
    icon: str
    bank_name: Optional[str]
    account_number: Optional[str]
    include_in_total: bool
    is_active: bool
    notes: Optional[str]
    current_balance: Optional[float] = None    # calculado dinamicamente
    created_at: datetime

class AccountTransferCreate(BaseModel):
    from_account_id: int
    to_account_id: int
    amount: float = Field(..., gt=0)
    currency: str = "AOA"
    date: date
    description: Optional[str] = None
    notes: Optional[str] = None

class AccountTransferResponse(BaseResponse):
    id: int
    from_account_id: int
    to_account_id: int
    amount: float
    currency: str
    date: date
    description: Optional[str]
    notes: Optional[str]
    created_at: datetime

class WalletSummary(BaseModel):
    total_balance: float
    accounts: List[AccountResponse]
    income_this_month: float
    expense_this_month: float


# ── House Bills ───────────────────────────────────────────────────────────────

class HouseBillCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    category: Optional[str] = None
    amount: float = Field(..., gt=0)
    currency: str = "AOA"
    frequency: BillFrequency = BillFrequency.monthly
    due_day: int = Field(10, ge=1, le=28)
    due_date: Optional[date] = None
    supplier: Optional[str] = None
    account_id: Optional[int] = None
    auto_generate: bool = True
    notes: Optional[str] = None
    reminder_days: int = 3
    icon: str = "zap"
    color: str = "#3B8BD4"

class HouseBillUpdate(BaseModel):
    name: Optional[str] = None
    amount: Optional[float] = None
    status: Optional[BillStatus] = None
    paid_date: Optional[date] = None
    paid_amount: Optional[float] = None
    account_id: Optional[int] = None
    notes: Optional[str] = None

class HouseBillPayCreate(BaseModel):
    paid_date: date
    paid_amount: float = Field(..., gt=0)
    account_id: Optional[int] = None
    notes: Optional[str] = None

class HouseBillResponse(BaseResponse):
    id: int
    name: str
    category: Optional[str]
    amount: float
    currency: str
    frequency: BillFrequency
    due_day: int
    status: BillStatus
    due_date: Optional[date]
    paid_date: Optional[date]
    paid_amount: Optional[float]
    supplier: Optional[str]
    account_id: Optional[int]
    auto_generate: bool
    notes: Optional[str]
    reminder_days: int
    icon: str
    color: str
    created_at: datetime

class HouseSummary(BaseModel):
    pending_count: int
    pending_total: float
    paid_this_month: float
    overdue_count: int
    bills: List[HouseBillResponse]


# ── Shopping List ─────────────────────────────────────────────────────────────

class ShoppingItemCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    quantity: float = 1.0
    unit: Optional[str] = None
    estimated_price: Optional[float] = None
    category: Optional[str] = None
    priority: int = Field(2, ge=1, le=3)
    notes: Optional[str] = None

class ShoppingItemUpdate(BaseModel):
    name: Optional[str] = None
    quantity: Optional[float] = None
    actual_price: Optional[float] = None
    is_purchased: Optional[bool] = None
    notes: Optional[str] = None

class ShoppingItemResponse(BaseResponse):
    id: int
    name: str
    quantity: float
    unit: Optional[str]
    estimated_price: Optional[float]
    actual_price: Optional[float]
    category: Optional[str]
    is_purchased: bool
    priority: int
    notes: Optional[str]

class ShoppingListCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    frequency: Optional[BillFrequency] = None
    is_template: bool = False
    budget: Optional[float] = None
    account_id: Optional[int] = None
    planned_date: Optional[date] = None
    notes: Optional[str] = None
    items: List[ShoppingItemCreate] = []

class ShoppingListUpdate(BaseModel):
    name: Optional[str] = None
    budget: Optional[float] = None
    is_completed: Optional[bool] = None
    spent: Optional[float] = None
    notes: Optional[str] = None

class ShoppingListResponse(BaseResponse):
    id: int
    name: str
    frequency: Optional[BillFrequency]
    is_template: bool
    is_completed: bool
    budget: Optional[float]
    spent: float
    account_id: Optional[int]
    planned_date: Optional[date]
    notes: Optional[str]
    items: List[ShoppingItemResponse] = []
    items_count: Optional[int] = None
    items_done: Optional[int] = None
    created_at: datetime


# ── Financial Goals ───────────────────────────────────────────────────────────

class FinancialGoalCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    description: Optional[str] = None
    target_amount: float = Field(..., gt=0)
    currency: str = "AOA"
    target_date: Optional[date] = None
    account_id: Optional[int] = None
    color: str = "#C9A84C"
    icon: str = "target"
    monthly_contribution: Optional[float] = None

class GoalContributionCreate(BaseModel):
    amount: float = Field(..., gt=0)
    date: date
    account_id: Optional[int] = None
    notes: Optional[str] = None

class FinancialGoalResponse(BaseResponse):
    id: int
    name: str
    description: Optional[str]
    target_amount: float
    current_amount: float
    currency: str
    target_date: Optional[date]
    status: GoalStatus
    account_id: Optional[int]
    color: str
    icon: str
    monthly_contribution: Optional[float]
    progress_pct: Optional[float] = None
    months_remaining: Optional[int] = None
    created_at: datetime


# ── Budget ────────────────────────────────────────────────────────────────────

class BudgetCreate(BaseModel):
    name: str = Field(..., min_length=1)
    category_id: Optional[int] = None
    month: int = Field(..., ge=1, le=12)
    year: int = Field(..., ge=2020)
    amount: float = Field(..., gt=0)
    currency: str = "AOA"
    alert_at_pct: int = Field(80, ge=10, le=100)

class BudgetResponse(BaseResponse):
    id: int
    name: str
    category_id: Optional[int]
    month: int
    year: int
    amount: float
    currency: str
    alert_at_pct: int
    spent: Optional[float] = None
    pct_used: Optional[float] = None
    created_at: datetime
