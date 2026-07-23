from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Optional, List, Any
from datetime import datetime, date
from app.models.models import (
    UserRole, TransactionType, ContractStatus, DebtDirection,
    DebtStatus, EventType, NotificationType, NotificationStatus,
    PropertyType, TrainingPhase
)


# ── Base ──────────────────────────────────────────────────────────────────────

class BaseResponse(BaseModel):
    model_config = {"from_attributes": True}


# ── Auth ──────────────────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: "UserResponse"

class RefreshRequest(BaseModel):
    refresh_token: str

class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=6)

class ChangeEmailRequest(BaseModel):
    new_email: EmailStr
    current_password: str


# ── User ──────────────────────────────────────────────────────────────────────

class UserCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6)
    role: UserRole = UserRole.viewer

class UserUpdate(BaseModel):
    name: Optional[str] = None
    avatar_url: Optional[str] = None
    timezone: Optional[str] = None
    expo_push_token: Optional[str] = None
    notification_prefs: Optional[dict] = None

class UserResponse(BaseResponse):
    id: int
    name: str
    email: str
    role: UserRole
    is_active: bool
    avatar_url: Optional[str]
    timezone: str
    created_at: datetime


# ── Category ──────────────────────────────────────────────────────────────────

class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    type: TransactionType
    color: str = "#C9A84C"
    icon: str = "tag"

class CategoryResponse(BaseResponse):
    id: int
    name: str
    type: TransactionType
    color: str
    icon: str


# ── Transaction ───────────────────────────────────────────────────────────────

class TransactionCreate(BaseModel):
    type: TransactionType
    amount: float = Field(..., gt=0)
    currency: str = "AOA"
    description: str = Field(..., min_length=1, max_length=255)
    notes: Optional[str] = None
    date: date
    category_id: Optional[int] = None
    contract_id: Optional[int] = None
    account_id: Optional[int] = None
    is_recurring: bool = False
    recurrence_rule: Optional[str] = None

class TransactionUpdate(BaseModel):
    amount: Optional[float] = Field(None, gt=0)
    description: Optional[str] = None
    notes: Optional[str] = None
    date: Optional[date] = None
    category_id: Optional[int] = None

class TransactionResponse(BaseResponse):
    id: int
    type: TransactionType
    amount: float
    currency: str
    description: str
    notes: Optional[str]
    account_id: Optional[int] = None
    date: date
    is_recurring: bool
    category: Optional[CategoryResponse]
    created_at: datetime

class FinancialSummary(BaseModel):
    total_income: float
    total_expense: float
    net: float
    income_by_category: List[dict]
    expense_by_category: List[dict]
    monthly_trend: List[dict]


# ── Property ──────────────────────────────────────────────────────────────────

class PropertyCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    type: PropertyType = PropertyType.apartment
    address: str
    area_m2: Optional[float] = None
    market_value: Optional[float] = None
    purchase_value: Optional[float] = None
    purchase_date: Optional[date] = None
    notes: Optional[str] = None

class PropertyUpdate(PropertyCreate):
    name: Optional[str] = None
    address: Optional[str] = None

class MaintenanceCreate(BaseModel):
    description: str
    cost: Optional[float] = None
    date: date
    performed_by: Optional[str] = None
    notes: Optional[str] = None

class MaintenanceResponse(BaseResponse):
    id: int
    description: str
    cost: Optional[float]
    date: date
    performed_by: Optional[str]
    notes: Optional[str]
    created_at: datetime

class PropertyResponse(BaseResponse):
    id: int
    name: str
    type: PropertyType
    address: str
    area_m2: Optional[float]
    market_value: Optional[float]
    purchase_value: Optional[float]
    purchase_date: Optional[date]
    notes: Optional[str]
    photos: List[str]
    maintenances: List[MaintenanceResponse] = []
    created_at: datetime


# ── Contract ──────────────────────────────────────────────────────────────────

class ContractCreate(BaseModel):
    property_id: Optional[int] = None
    tenant_name: str
    tenant_phone: Optional[str] = None
    tenant_email: Optional[EmailStr] = None

    @field_validator("tenant_email", mode="before")
    @classmethod
    def blank_email_to_none(cls, v):
        return v or None
    tenant_id_number: Optional[str] = None
    monthly_amount: float = Field(..., gt=0)
    currency: str = "AOA"
    start_date: date
    end_date: Optional[date] = None
    due_day: int = Field(1, ge=1, le=28)
    deposit_amount: Optional[float] = None
    notes: Optional[str] = None
    auto_renew: bool = False

class ContractUpdate(BaseModel):
    tenant_name: Optional[str] = None
    tenant_phone: Optional[str] = None
    monthly_amount: Optional[float] = None
    end_date: Optional[date] = None
    status: Optional[ContractStatus] = None
    notes: Optional[str] = None
    auto_renew: Optional[bool] = None

class RentPaymentCreate(BaseModel):
    reference_month: str  # "2026-05"
    paid_date: date
    amount_paid: float
    account_id: Optional[int] = None
    notes: Optional[str] = None

class RentPaymentResponse(BaseResponse):
    id: int
    reference_month: str
    due_date: date
    paid_date: Optional[date]
    amount_due: float
    amount_paid: Optional[float]
    is_paid: bool
    notes: Optional[str]

class ContractResponse(BaseResponse):
    id: int
    tenant_name: str
    tenant_phone: Optional[str]
    tenant_email: Optional[str]
    monthly_amount: float
    currency: str
    start_date: date
    end_date: Optional[date]
    due_day: int
    status: ContractStatus
    deposit_amount: Optional[float]
    notes: Optional[str]
    auto_renew: bool
    property: Optional[PropertyResponse]
    rent_payments: List[RentPaymentResponse] = []
    created_at: datetime


# ── Debt ──────────────────────────────────────────────────────────────────────

class DebtCreate(BaseModel):
    direction: DebtDirection
    counterpart_name: str
    counterpart_phone: Optional[str] = None
    description: str
    total_amount: float = Field(..., gt=0)
    currency: str = "AOA"
    due_date: Optional[date] = None
    notes: Optional[str] = None

class DebtPaymentCreate(BaseModel):
    amount: float = Field(..., gt=0)
    date: date
    account_id: Optional[int] = None
    notes: Optional[str] = None

class DebtPaymentResponse(BaseResponse):
    id: int
    amount: float
    date: date
    notes: Optional[str]

class DebtResponse(BaseResponse):
    id: int
    direction: DebtDirection
    counterpart_name: str
    counterpart_phone: Optional[str]
    description: str
    total_amount: float
    paid_amount: float
    currency: str
    due_date: Optional[date]
    status: DebtStatus
    notes: Optional[str]
    payments: List[DebtPaymentResponse] = []
    created_at: datetime


# ── Event ─────────────────────────────────────────────────────────────────────

class EventCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = None
    type: EventType = EventType.personal
    start_datetime: datetime
    end_datetime: Optional[datetime] = None
    all_day: bool = False
    location: Optional[str] = None
    color: str = "#C9A84C"
    is_recurring: bool = False
    recurrence_rule: Optional[str] = None
    reminder_minutes: int = 30

class EventUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    start_datetime: Optional[datetime] = None
    end_datetime: Optional[datetime] = None
    is_completed: Optional[bool] = None
    location: Optional[str] = None

class EventResponse(BaseResponse):
    id: int
    title: str
    description: Optional[str]
    type: EventType
    start_datetime: datetime
    end_datetime: Optional[datetime]
    all_day: bool
    location: Optional[str]
    color: str
    is_recurring: bool
    reminder_minutes: int
    is_completed: bool
    created_at: datetime


# ── Document ──────────────────────────────────────────────────────────────────

class DocumentCreate(BaseModel):
    name: str
    category: Optional[str] = None
    tags: List[str] = []
    notes: Optional[str] = None

class DocumentResponse(BaseResponse):
    id: int
    name: str
    original_filename: str
    file_path: str
    file_size: Optional[int]
    mime_type: Optional[str]
    category: Optional[str]
    tags: List[str]
    notes: Optional[str]
    created_at: datetime


# ── Training ──────────────────────────────────────────────────────────────────

class TrainingSessionCreate(BaseModel):
    phase: TrainingPhase = TrainingPhase.phase1
    date: date
    type: str
    title: str
    planned_distance_km: Optional[float] = None
    actual_distance_km: Optional[float] = None
    duration_minutes: Optional[int] = None
    avg_pace: Optional[str] = None
    heart_rate_avg: Optional[int] = None
    notes: Optional[str] = None
    is_completed: bool = False
    rpe: Optional[int] = Field(None, ge=1, le=10)

class WeightLogCreate(BaseModel):
    date: date
    weight_kg: float = Field(..., gt=0, lt=300)
    body_fat_pct: Optional[float] = None
    notes: Optional[str] = None

class WeightLogResponse(BaseResponse):
    id: int
    date: date
    weight_kg: float
    body_fat_pct: Optional[float]
    notes: Optional[str]

class TrainingSessionResponse(BaseResponse):
    id: int
    phase: TrainingPhase
    date: date
    type: str
    title: str
    planned_distance_km: Optional[float]
    actual_distance_km: Optional[float]
    duration_minutes: Optional[int]
    avg_pace: Optional[str]
    is_completed: bool
    rpe: Optional[int]
    notes: Optional[str]
    created_at: datetime

class TrainingStats(BaseModel):
    weekly_km: float
    monthly_km: float
    sessions_this_week: int
    sessions_planned_week: int
    longest_run_km: float
    current_weight: Optional[float]
    weight_goal: float = 80.0
    phase: TrainingPhase


# ── Notification ──────────────────────────────────────────────────────────────

class NotificationResponse(BaseResponse):
    id: int
    type: NotificationType
    status: NotificationStatus
    title: str
    body: str
    data: dict
    read_at: Optional[datetime]
    sent_at: Optional[datetime]
    created_at: datetime

class NotificationRuleCreate(BaseModel):
    name: str
    trigger: str
    days_before: int = 7
    channels: List[str] = ["in_app", "push"]

class PushTokenUpdate(BaseModel):
    expo_push_token: str


# ── Dashboard ─────────────────────────────────────────────────────────────────

class DashboardStats(BaseModel):
    total_balance: float
    monthly_income: float
    monthly_expense: float
    pending_rents: float
    active_debts: float
    active_contracts: int
    upcoming_events: List[EventResponse]
    recent_transactions: List[TransactionResponse]
    unread_notifications: int
    training_this_week_km: float
