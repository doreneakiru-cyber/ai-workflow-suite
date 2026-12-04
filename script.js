---

### 2. Replace `script.js` (Fixed Array Brackets & File Indexing)
Notice in the earlier `script.js` a few `[0]` and `[]` brackets were stripped by the formatter. Select all inside **`script.js`** (**Ctrl + A**), paste this fixed code, and press **Ctrl + S**:

```javascript
let extractedLedger = JSON.parse(localStorage.getItem("opsflow_ledger") || "[]");
let triagedCount = Number(localStorage.getItem("opsflow_tickets") || "0");
let selectedImageBase64 = null;
let selectedImageMime = "image/jpeg";

function showBanner(msg, type = "ok") {
  const el = document.getElementById("status-banner");
  el.textContent = msg;
  el.className = `alert ${type}`;
  setTimeout(() => { el.className = "alert"; }, 4500);
}

function saveState() {
  localStorage.setItem("opsflow_ledger", JSON.stringify(extractedLedger));
  localStorage.setItem("opsflow_tickets", String(triagedCount));
}

function updateStats() {
  document.getElementById("stat-receipts").textContent = extractedLedger.length;
  document.getElementById("stat-tickets").textContent = triagedCount;
  const totalKES = extractedLedger.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  document.getElementById("stat-spend").textContent = `KES ${totalKES.toLocaleString("en-KE", { minimumFractionDigits: 2 })}`;

  if (extractedLedger.length > 0) {
    const totals = {};
    extractedLedger.forEach(i => { totals[i.category] = (totals[i.category] || 0) + (Number(i.amount) || 0); });
    const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    document.getElementById("stat-top-cat").textContent = sorted[0][0];
  } else {
    document.getElementById("stat-top-cat").textContent = "—";
  }
}

function handleFileSelect(event) {
  const file = event.target.files[0];
  if (!file) return;
  selectedImageMime = file.type || "image/jpeg";
  document.getElementById("file-label").textContent = file.name;
  const reader = new FileReader();
  reader.onload = () => {
    selectedImageBase64 = reader.result.split(",")[1];
  };
  reader.readAsDataURL(file);
}

function loadSampleExpense() {
  const samples = [
    "SL49K82P1Q Confirmed. Ksh3,850.00 paid to NAIROBI SPORTS HOUSE on 3/12/26 at 11:42 AM. New M-PESA balance is Ksh14,200.00.",
    "INV-8821: Kenya Power & Lighting Co. Prepaid Token Purchase. Amount: KES 2,500.00. Date: 2026-12-03.",
    "SM91J40X2B Confirmed. Ksh1,200.00 sent to TOTALENERGIES WESTLANDS for fuel on 3/12/26 at 4:10 PM."
  ];
  document.getElementById("expense-input").value = samples[Math.floor(Math.random() * samples.length)];
}

function loadSampleInquiry() {
  const samples = [
    "Hi team, I paid via M-Pesa yesterday for 5 away jerseys (Order #ORD-712) for our weekend match, but my order status still says pending. Can you confirm if they will arrive by Friday?",
    "Good afternoon! Do you offer bulk discounts if we order 20 customized team kits with printed names and numbers?",
    "I was charged twice on my card for invoice #904 earlier today. Please refund the duplicate charge as soon as possible."
  ];
  document.getElementById("inquiry-input").value = samples[Math.floor(Math.random() * samples.length)];
}

async function runExpenseWorkflow() {
  const text = document.getElementById("expense-input").value.trim();
  if (!text && !selectedImageBase64) {
    return showBanner("Please paste receipt text or select a receipt image first.", "err");
  }

  const btn = document.getElementById("btn-extract");
  btn.textContent = "Extracting...";
  btn.disabled = true;

  try {
    const res = await fetch("/api/extract-expense", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, image_base64: selectedImageBase64, mime_type: selectedImageMime })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Extraction failed");

    extractedLedger.unshift(data);
    saveState();
    updateStats();
    renderExpenseTable();

    document.getElementById("expense-input").value = "";
    document.getElementById("receipt-file").value = "";
    document.getElementById("file-label").textContent = "None selected";
    selectedImageBase64 = null;
    showBanner(`Logged ${data.currency} ${data.amount} for ${data.vendor_or_recipient}.`, "ok");
  } catch (err) {
    showBanner(err.message, "err");
  } finally {
    btn.textContent = "Extract & Log Expense →";
    btn.disabled = false;
  }
}

function deleteLedgerRow(idx) {
  extractedLedger.splice(idx, 1);
  saveState();
  updateStats();
  renderExpenseTable();
}

function renderExpenseTable() {
  const tbody = document.getElementById("expense-table-body");
  if (extractedLedger.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:18px;">No expenses logged yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = extractedLedger.map((item, idx) => `
    <tr>
      <td style="font-family:monospace;color:#475569;">${item.transaction_id}</td>
      <td style="font-weight:600;">${item.vendor_or_recipient}</td>
      <td><span class="pill">${item.category}</span></td>
      <td style="text-align:right;font-weight:700;">${item.currency} ${Number(item.amount).toLocaleString()}</td>
      <td style="text-align:right;"><button onclick="deleteLedgerRow(${idx})" style="background:none;border:none;color:#94a3b8;padding:2px 6px;">×</button></td>
    </tr>
  `).join("");
}

function exportExpensesCSV() {
  if (extractedLedger.length === 0) return showBanner("No expenses logged to export yet.", "err");
  const headers = ["Transaction ID", "Vendor", "Category", "Currency", "Amount", "Date"];
  const rows = extractedLedger.map(i => [`"${i.transaction_id}"`, `"${i.vendor_or_recipient}"`, `"${i.category}"`, `"${i.currency}"`, i.amount, `"${i.date}"`].join(","));
  const blob = new Blob([[headers.join(","), ...rows].join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `expenses_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

async function runTriageWorkflow() {
  const text = document.getElementById("inquiry-input").value.trim();
  if (!text) return showBanner("Please enter or load a customer inquiry first.", "err");

  const btn = document.getElementById("btn-triage");
  btn.textContent = "Routing & Drafting...";
  btn.disabled = true;

  try {
    const res = await fetch("/api/triage-inquiry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Triage failed");

    document.getElementById("out-category").textContent = data.category;
    document.getElementById("out-priority").textContent = `${data.priority} (${data.sentiment})`;
    document.getElementById("out-route").textContent = data.routed_department;
    document.getElementById("out-reply").textContent = data.drafted_reply;
    document.getElementById("prio-badge").className = `badge prio-${data.priority}`;

    triagedCount++;
    saveState();
    updateStats();
    showBanner(`Inquiry routed to ${data.routed_department}.`, "ok");
  } catch (err) {
    showBanner(err.message, "err");
  } finally {
    btn.textContent = "Classify, Route & Draft Reply →";
    btn.disabled = false;
  }
}

function copyDraftReply() {
  navigator.clipboard.writeText(document.getElementById("out-reply").textContent);
  showBanner("Drafted response copied to clipboard.", "ok");
}

function clearAllWorkspaceData() {
  if (!confirm("Clear all saved expenses and reset counters?")) return;
  extractedLedger = [];
  triagedCount = 0;
  saveState();
  updateStats();
  renderExpenseTable();
  showBanner("Workspace session reset.", "ok");
}

updateStats();
renderExpenseTable();
