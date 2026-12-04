from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from ninja import Schema

ProductType = Literal["course", "programme", "batch"]


class EnrolmentRequestIn(Schema):
    product_type: ProductType
    product_id: UUID


class EnrolmentRequestOut(Schema):
    id: UUID
    product_type: str
    product_id: UUID
    title: str
    price_paise: int
    status: str  # pending | paid | declined
    created_at: datetime
    decided_at: Optional[datetime] = None
    child_id: UUID
    child_name: str


class PayDemoIn(Schema):
    method: Literal["upi", "card", "netbanking"]


class OrderOut(Schema):
    id: UUID
    number: str
    title: str
    child_name: str
    amount_paise: int
    method: str
    provider: str
    status: str  # paid | refunded
    paid_at: datetime
    refunded_at: Optional[datetime] = None
