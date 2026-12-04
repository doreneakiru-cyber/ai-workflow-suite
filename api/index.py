import os
import base64
from typing import Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from google import genai
from google.genai import types

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

client = genai.Client()
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

@app.get("/")
async def serve_index():
    return FileResponse(os.path.join(BASE_DIR, "index.html"))

@app.get("/script.js")
async def serve_script():
    return FileResponse(os.path.join(BASE_DIR, "script.js"))

class ExpensePayload(BaseModel):
    text: Optional[str] = ""
    image_base64: Optional[str] = None
    mime_type: Optional[str] = "image/jpeg"

class TextPayload(BaseModel):
    text: str

class ExpenseExtraction(BaseModel):
    transaction_id: str = Field(description="Receipt number or M-Pesa code, or 'N/A'")
    vendor_or_recipient: str = Field(description="Business name, merchant, or person paid")
    amount: float = Field(description="Numeric total amount paid")
    currency: str = Field(description="Currency code e.g., KES, USD")
    category: str = Field(description="One of: Inventory, Utilities, Transport, Food & Supplies, Other")
    date: str = Field(description="Extracted date or 'Not specified'")

class TriageResult(BaseModel):
    category: str = Field(description="One of: Order Status, Billing & Refunds, Product Inquiry, Complaint")
    priority: str = Field(description="One of: High, Medium, Low")
    sentiment: str = Field(description="One of: Frustrated, Neutral, Positive")
    routed_department: str = Field(description="Target queue e.g., Logistics Team, Finance Desk, Customer Care")
    drafted_reply: str = Field(description="Polite, ready-to-send customer response")

@app.post("/api/extract-expense", response_model=ExpenseExtraction)
async def extract_expense(payload: ExpensePayload):
    has_text = bool(payload.text and payload.text.strip())
    has_image = bool(payload.image_base64)
    if not has_text and not has_image:
        raise HTTPException(status_code=400, detail="Provide receipt text or upload a receipt image.")

    contents = list()
    if has_image:
        raw_bytes = base64.b64decode(payload.image_base64)
        contents.append(types.Part.from_bytes(data=raw_bytes, mime_type=payload.mime_type or "image/jpeg"))
    prompt_text = f"Extract structured expense details from this receipt or M-Pesa SMS.\n{payload.text or ''}".strip()
    contents.append(prompt_text)

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction="You are an automated financial data extraction pipeline. Extract exact figures and categorize accurately.",
                response_mime_type="application/json",
                response_schema=ExpenseExtraction,
                temperature=0.1,
            ),
        )
        return response.parsed
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Extraction error: {str(e)}")

@app.post("/api/triage-inquiry", response_model=TriageResult)
async def triage_inquiry(payload: TextPayload):
    if not payload.text.strip():
        raise HTTPException(status_code=400, detail="Customer inquiry text cannot be empty.")
    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=f"Analyze, route, and draft a reply for this customer inquiry:\n\n{payload.text}",
            config=types.GenerateContentConfig(
                system_instruction="You are an automated customer support triage workflow. Classify urgency accurately and write concise, helpful replies.",
                response_mime_type="application/json",
                response_schema=TriageResult,
                temperature=0.3,
            ),
        )
        return response.parsed
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Triage error: {str(e)}")
