from sqlalchemy import (
    Column, Integer, String, Boolean, Float, Text, DateTime,
    ForeignKey, Enum, JSON, Date, BigInteger
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from datetime import datetime
import enum

from app.core.database import Base


# ── Enums ─────────────────────────────────────────────────────────────────────

class UserRole(str, enum.Enum):
    admin = "admin"
    manager = "manager"
    viewer = "viewer"

class TransactionType(str, enum.Enum):
    income = "income"
    expense = "expense"

class ContractStatus(str, enum.Enum):
    active = "active"
    expired = "expired"
    cancelled = "cancelled"
    pending = "pending"

class DebtDirection(str, enum.Enum):
    receivable = "receivable"   # alguém me deve
    payable = "payable"         # eu devo

class DebtStatus(str, enum.Enum):
    pending = "pending"
    partial = "partial"
    paid = "paid"
    overdue = "overdue"

class EventType(str, enum.Enum):
    personal = "personal"
    training = "training"
    financial = "financial"
    contract = "contract"
    meeting = "meeting"
    reminder = "reminder"

class NotificationType(str, enum.Enum):
    push = "push"
    email = "email"
    in_app = "in_app"

class NotificationStatus(str, enum.Enum):
    pending = "pending"
    sent = "sent"
    failed = "failed"
    read = "read"

class PropertyType(str, enum.Enum):
    apartment = "apartment"
    house = "house"
    office = "office"
    land = "land"
    other = "other"

class TrainingPhase(str, enum.Enum):
    phase1 = "phase1"
    phase2 = "phase2"
    phase3 = "phase3"
    phase4 = "phase4"


# ── Mixin ─────────────────────────────────────────────────────────────────────

class TimestampMixin:
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


# ── Models ────────────────────────────────────────────────────────────────────

class User(Base, TimestampMixin):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(Enum(UserRole), default=UserRole.viewer, nullable=False)
    is_active = Column(Boolean, default=True)
    avatar_url = Column(String(500), nullable=True)
    timezone = Column(String(50), default="Africa/Luanda")
    expo_push_token = Column(String(255), nullable=True)  # React Native push
    notification_prefs = Column(JSON, default=lambda: {
        "email": True, "push": True, "in_app": True,
        "contract_expiry_days": 7, "rent_overdue": True,
        "debt_overdue": True, "training_reminder": True,
    })

    # Relationships
    transactions = relationship("Transaction", back_populates="user", cascade="all, delete-orphan")
    contracts = relationship("Contract", back_populates="user", cascade="all, delete-orphan")
    debts = relationship("Debt", back_populates="user", cascade="all, delete-orphan")
    events = relationship("Event", back_populates="user", cascade="all, delete-orphan")
    documents = relationship("Document", back_populates="user", cascade="all, delete-orphan")
    properties = relationship("Property", back_populates="user", cascade="all, delete-orphan")
    training_sessions = relationship("TrainingSession", back_populates="user", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")
    weight_logs = relationship("WeightLog", back_populates="user", cascade="all, delete-orphan")


class Category(Base, TimestampMixin):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String(80), nullable=False)
    type = Column(Enum(TransactionType), nullable=False)
    color = Column(String(7), default="#C9A84C")
    icon = Column(String(50), default="tag")

    transactions = relationship("Transaction", back_populates="category")


class Transaction(Base, TimestampMixin):
    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    category_id = Column(Integer, ForeignKey("categories.id"), nullable=True)
    type = Column(Enum(TransactionType), nullable=False)
    amount = Column(Float, nullable=False)
    currency = Column(String(3), default="AOA")
    description = Column(String(255), nullable=False)
    notes = Column(Text, nullable=True)
    date = Column(Date, nullable=False)
    is_recurring = Column(Boolean, default=False)
    recurrence_rule = Column(String(50), nullable=True)  # "monthly", "weekly", etc.
    contract_id = Column(Integer, ForeignKey("contracts.id"), nullable=True)
    document_id = Column(Integer, ForeignKey("documents.id"), nullable=True)
    account_id = Column(Integer, ForeignKey("accounts.id"), nullable=True)
    destination_account_id = Column(Integer, ForeignKey("accounts.id"), nullable=True)

    user = relationship("User", back_populates="transactions")
    category = relationship("Category", back_populates="transactions")
    contract = relationship("Contract", back_populates="transactions")
    account = relationship("Account", foreign_keys=[account_id], back_populates="transactions_from")
    destination_account = relationship("Account", foreign_keys=[destination_account_id], back_populates="transactions_to")


class Property(Base, TimestampMixin):
    __tablename__ = "properties"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String(120), nullable=False)
    type = Column(Enum(PropertyType), default=PropertyType.apartment)
    address = Column(String(255), nullable=False)
    area_m2 = Column(Float, nullable=True)
    market_value = Column(Float, nullable=True)
    purchase_value = Column(Float, nullable=True)
    purchase_date = Column(Date, nullable=True)
    notes = Column(Text, nullable=True)
    photos = Column(JSON, default=list)  # lista de URLs

    user = relationship("User", back_populates="properties")
    contracts = relationship("Contract", back_populates="property")
    maintenances = relationship("Maintenance", back_populates="property", cascade="all, delete-orphan")


class Maintenance(Base, TimestampMixin):
    __tablename__ = "maintenances"

    id = Column(Integer, primary_key=True, index=True)
    property_id = Column(Integer, ForeignKey("properties.id"), nullable=False)
    description = Column(String(255), nullable=False)
    cost = Column(Float, nullable=True)
    date = Column(Date, nullable=False)
    performed_by = Column(String(120), nullable=True)
    notes = Column(Text, nullable=True)
    photos = Column(JSON, default=list)

    property = relationship("Property", back_populates="maintenances")


class Contract(Base, TimestampMixin):
    __tablename__ = "contracts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    property_id = Column(Integer, ForeignKey("properties.id"), nullable=True)
    tenant_name = Column(String(120), nullable=False)
    tenant_phone = Column(String(30), nullable=True)
    tenant_email = Column(String(255), nullable=True)
    tenant_id_number = Column(String(50), nullable=True)
    monthly_amount = Column(Float, nullable=False)
    currency = Column(String(3), default="AOA")
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=True)
    due_day = Column(Integer, default=1)  # dia do mês para cobrar
    status = Column(Enum(ContractStatus), default=ContractStatus.active)
    deposit_amount = Column(Float, nullable=True)
    notes = Column(Text, nullable=True)
    document_id = Column(Integer, ForeignKey("documents.id"), nullable=True)
    auto_renew = Column(Boolean, default=False)

    user = relationship("User", back_populates="contracts")
    property = relationship("Property", back_populates="contracts")
    transactions = relationship("Transaction", back_populates="contract")
    rent_payments = relationship("RentPayment", back_populates="contract", cascade="all, delete-orphan")


class RentPayment(Base, TimestampMixin):
    __tablename__ = "rent_payments"

    id = Column(Integer, primary_key=True, index=True)
    contract_id = Column(Integer, ForeignKey("contracts.id"), nullable=False)
    reference_month = Column(String(7), nullable=False)  # "2026-05"
    due_date = Column(Date, nullable=False)
    paid_date = Column(Date, nullable=True)
    amount_due = Column(Float, nullable=False)
    amount_paid = Column(Float, nullable=True)
    is_paid = Column(Boolean, default=False)
    notes = Column(Text, nullable=True)

    contract = relationship("Contract", back_populates="rent_payments")


class Debt(Base, TimestampMixin):
    __tablename__ = "debts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    direction = Column(Enum(DebtDirection), nullable=False)
    counterpart_name = Column(String(120), nullable=False)  # quem deve / a quem devo
    counterpart_phone = Column(String(30), nullable=True)
    description = Column(String(255), nullable=False)
    total_amount = Column(Float, nullable=False)
    paid_amount = Column(Float, default=0.0)
    currency = Column(String(3), default="AOA")
    due_date = Column(Date, nullable=True)
    status = Column(Enum(DebtStatus), default=DebtStatus.pending)
    notes = Column(Text, nullable=True)
    document_id = Column(Integer, ForeignKey("documents.id"), nullable=True)

    user = relationship("User", back_populates="debts")
    payments = relationship("DebtPayment", back_populates="debt", cascade="all, delete-orphan")


class DebtPayment(Base, TimestampMixin):
    __tablename__ = "debt_payments"

    id = Column(Integer, primary_key=True, index=True)
    debt_id = Column(Integer, ForeignKey("debts.id"), nullable=False)
    amount = Column(Float, nullable=False)
    date = Column(Date, nullable=False)
    notes = Column(Text, nullable=True)

    debt = relationship("Debt", back_populates="payments")


class Event(Base, TimestampMixin):
    __tablename__ = "events"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    type = Column(Enum(EventType), default=EventType.personal)
    start_datetime = Column(DateTime(timezone=True), nullable=False)
    end_datetime = Column(DateTime(timezone=True), nullable=True)
    all_day = Column(Boolean, default=False)
    location = Column(String(255), nullable=True)
    color = Column(String(7), default="#C9A84C")
    is_recurring = Column(Boolean, default=False)
    recurrence_rule = Column(String(100), nullable=True)
    reminder_minutes = Column(Integer, default=30)  # minutos antes do evento
    is_completed = Column(Boolean, default=False)

    user = relationship("User", back_populates="events")


class Document(Base, TimestampMixin):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String(255), nullable=False)
    original_filename = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_size = Column(BigInteger, nullable=True)
    mime_type = Column(String(100), nullable=True)
    category = Column(String(80), nullable=True)  # "contrato", "recibo", "fatura", etc.
    tags = Column(JSON, default=list)
    notes = Column(Text, nullable=True)

    user = relationship("User", back_populates="documents")


class TrainingSession(Base, TimestampMixin):
    __tablename__ = "training_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    phase = Column(Enum(TrainingPhase), default=TrainingPhase.phase1)
    date = Column(Date, nullable=False)
    type = Column(String(80), nullable=False)   # "run", "strength", "walk", "rest"
    title = Column(String(200), nullable=False)
    planned_distance_km = Column(Float, nullable=True)
    actual_distance_km = Column(Float, nullable=True)
    duration_minutes = Column(Integer, nullable=True)
    avg_pace = Column(String(10), nullable=True)  # "5:30/km"
    heart_rate_avg = Column(Integer, nullable=True)
    notes = Column(Text, nullable=True)
    is_completed = Column(Boolean, default=False)
    rpe = Column(Integer, nullable=True)  # Rate of Perceived Exertion 1-10

    user = relationship("User", back_populates="training_sessions")


class WeightLog(Base, TimestampMixin):
    __tablename__ = "weight_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    date = Column(Date, nullable=False)
    weight_kg = Column(Float, nullable=False)
    body_fat_pct = Column(Float, nullable=True)
    notes = Column(Text, nullable=True)

    user = relationship("User", back_populates="weight_logs")


class Notification(Base, TimestampMixin):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    type = Column(Enum(NotificationType), nullable=False)
    status = Column(Enum(NotificationStatus), default=NotificationStatus.pending)
    title = Column(String(200), nullable=False)
    body = Column(Text, nullable=False)
    data = Column(JSON, default=dict)    # payload extra (ex: {"contract_id": 5})
    read_at = Column(DateTime(timezone=True), nullable=True)
    sent_at = Column(DateTime(timezone=True), nullable=True)
    scheduled_for = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="notifications")


class NotificationRule(Base, TimestampMixin):
    __tablename__ = "notification_rules"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String(120), nullable=False)
    trigger = Column(String(80), nullable=False)  # "contract_expiry", "rent_due", etc.
    days_before = Column(Integer, default=7)
    channels = Column(JSON, default=lambda: ["in_app", "push"])
    is_active = Column(Boolean, default=True)
