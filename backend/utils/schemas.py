from pydantic import BaseModel
from typing import Optional

class TransactionInput(BaseModel):
    amount: float
    card1: Optional[int] = 12345
    card4: Optional[str] = "visa"
    card6: Optional[str] = "debit"
    addr1: Optional[float] = 299.0
    addr2: Optional[float] = 87.0
    dist1: Optional[float] = 0.0
    P_emaildomain: Optional[str] = "gmail.com"
    R_emaildomain: Optional[str] = "gmail.com"
    C1: Optional[float] = 1.0
    C2: Optional[float] = 1.0
    C3: Optional[float] = 0.0
    C4: Optional[float] = 0.0
    C5: Optional[float] = 0.0
    C6: Optional[float] = 1.0
    C7: Optional[float] = 0.0
    C8: Optional[float] = 1.0
    C9: Optional[float] = 1.0
    C10: Optional[float] = 0.0
    C11: Optional[float] = 1.0
    C12: Optional[float] = 0.0
    C13: Optional[float] = 1.0
    C14: Optional[float] = 1.0
    D1: Optional[float] = 14.0
    D2: Optional[float] = 14.0
    D3: Optional[float] = 0.0
    D4: Optional[float] = 0.0
    D10: Optional[float] = 14.0
    D15: Optional[float] = 120.0
    M1: Optional[str] = "T"
    M2: Optional[str] = "T"
    M3: Optional[str] = "T"
    M4: Optional[str] = "M2"
    M5: Optional[str] = "F"
    M6: Optional[str] = "T"
    M7: Optional[str] = "F"
    M8: Optional[str] = "F"
    M9: Optional[str] = "F"
    V1: Optional[float] = 1.0
    V2: Optional[float] = 1.0
    V3: Optional[float] = 1.0
    V4: Optional[float] = 1.0
    V5: Optional[float] = 1.0
    V6: Optional[float] = 1.0
    V7: Optional[float] = 1.0
    V8: Optional[float] = 1.0

class TextInput(BaseModel):
    text: str
    type: Optional[str] = "sms"

class PredictionResponse(BaseModel):
    risk_score: float
    verdict: str
    confidence: str
    explanation: dict
    ring_id: Optional[str] = None
    linked_accounts: Optional[list] = None