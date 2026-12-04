import os
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from pydantic import BaseModel, Field
from google import genai
from google.genai import types

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
app = Flask(__name__, static_folder=BASE_DIR)
CORS(app)

def get_client():
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY is missing in Vercel Environment Variables.")
    return genai.Client(api_key=api_key)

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

@app.route("/")
def serve_index():
    return send_from_directory(BASE_DIR, "index.html")

@app.route("/script.js")
def serve_script():
    return send_from_directory(BASE_DIR, "script.js")

@app.route("/api/extract-expense", methods=["POST"])
def extract_expense():
    data = request.get_json(silent=True) or {}
    text = (data.get("text") or "").strip()
    if not text:
        return jsonify({"detail": "Input text cannot be empty."}), 400
    try:
        client = get_client()
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=f"Extract structured expense details from this receipt or M-Pesa SMS:\n\n{text}",
            config=types.GenerateContentConfig(
                system_instruction="You are an automated financial data extraction pipeline. Extract exact figures and categorize accurately.",
                response_mime_type="application/json",
                response_schema=ExpenseExtraction,
                temperature=0.1,
            ),
        )
        return jsonify(response.parsed.model_dump())
    except Exception as e:
        return jsonify({"detail": str(e)}), 500

@app.route("/api/triage-inquiry", methods=["POST"])
def triage_inquiry():
    data = request.get_json(silent=True) or {}
    text = (data.get("text") or "").strip()
    if not text:
        return jsonify({"detail": "Input text cannot be empty."}), 400
    try:
        client = get_client()
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=f"Analyze, route, and draft a reply for this customer inquiry:\n\n{text}",
            config=types.GenerateContentConfig(
                system_instruction="You are an automated customer support triage workflow. Classify urgency accurately and write concise, helpful replies.",
                response_mime_type="application/json",
                response_schema=TriageResult,
                temperature=0.3,
            ),
        )
        return jsonify(response.parsed.model_dump())
    except Exception as e:
        return jsonify({"detail": str(e)}), 500
