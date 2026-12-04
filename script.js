let extractedLedger = new Array();
let processedCount = 0;

function updateStats() {
  document.getElementById("stat-count").textContent = processedCount;
  const totalKES = extractedLedger.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  document.getElementById("stat-spend").textContent = "KES " + totalKES.toLocaleString("en-KE", { minimumFractionDigits: 2 });
}

function loadSampleExpense() {
  const samples = [
    "SL49K82P1Q Confirmed. Ksh3,850.00 paid to NAIROBI SPORTS HOUSE on 3/12/26 at 11:42 AM. New M-PESA balance is Ksh14,200.00.",
    "INV-8821: Kenya Power & Lighting Co. Prepaid Token Purchase. Amount: KES 2,500.00. Date: 2026-12-03.",
    "SM91J40X2B Confirmed. Ksh1,200.00 sent to TOTALENERGIES WESTLANDS for fuel on 3/12/26 at 4:10 PM."
  ];
  document.getElementById("expense-input").value = samples.at(Math.floor(Math.random() * samples.length));
}

function loadSampleInquiry() {
  const samples = [
    "Hi team, I paid via M-Pesa yesterday for 5 away jerseys (Order #ORD-712) for our weekend match, but my order status still says pending. Can you confirm if they will arrive by Friday?",
    "Good afternoon! Do you offer bulk discounts if we order 20 customized team kits with printed names and numbers?",
    "I was charged twice on my card for invoice #904 earlier today. Please refund the duplicate charge as soon as possible."
  ];
  document.getElementById("inquiry-input").value = samples.at(Math.floor(Math.random() * samples.length));
}

async function runExpenseWorkflow() {
  const input = document.getElementById("expense-input").value.trim();
  if (!input) return alert("Please enter or load a sample receipt/SMS first.");

  const btn = document.getElementById("btn-extract");
  btn.textContent = "Processing...";
  btn.disabled = true;

  try {
    const res = await fetch("/api/extract-expense", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: input })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Extraction failed");

    extractedLedger.push(data);
    processedCount++;
    updateStats();
    renderExpenseTable();
  } catch (err) {
    alert("Error: " + err.message);
  } finally {
    btn.textContent = "Run Extraction Workflow →";
    btn.disabled = false;
  }
}

function renderExpenseTable() {
  const tbody = document.getElementById("expense-table-body");
  tbody.innerHTML = extractedLedger.map(item =>
    '<tr>' +
      '<td style="font-family:monospace; color:#475569;">' + item.transaction_id + '</td>' +
      '<td style="font-weight:600; color:#0f172a;">' + item.vendor_or_recipient + '</td>' +
      '<td><span style="background:#eff6ff; color:#1d4ed8; padding:2px 6px; border-radius:4px;">' + item.category + '</span></td>' +
      '<td class="text-right" style="font-weight:700;">' + item.currency + ' ' + Number(item.amount).toLocaleString() + '</td>' +
    '</tr>'
  ).join("");
}

function exportExpensesCSV() {
  if (extractedLedger.length === 0) return alert("No extracted transactions to export yet.");
  const headers = ["Transaction ID", "Vendor", "Category", "Currency", "Amount", "Date"];
  const rows = extractedLedger.map(i =>
    ['"' + i.transaction_id + '"', '"' + i.vendor_or_recipient + '"', '"' + i.category + '"', '"' + i.currency + '"', i.amount, '"' + i.date + '"'].join(",")
  );
  const csvContent = headers.join(",") + "\n" + rows.join("\n");
  const blob = new Blob([csvContent], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "extracted_expenses.csv";
  a.click();
}

async function runTriageWorkflow() {
  const input = document.getElementById("inquiry-input").value.trim();
  if (!input) return alert("Please enter or load a sample customer inquiry first.");

  const btn = document.getElementById("btn-triage");
  btn.textContent = "Analyzing...";
  btn.disabled = true;

  try {
    const res = await fetch("/api/triage-inquiry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: input })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Triage failed");

    document.getElementById("out-category").textContent = data.category;
    document.getElementById("out-priority").textContent = data.priority + " (" + data.sentiment + ")";
    document.getElementById("out-route").textContent = data.routed_department;
    document.getElementById("out-reply").textContent = data.drafted_reply;

    processedCount++;
    updateStats();
  } catch (err) {
    alert("Error: " + err.message);
  } finally {
    btn.textContent = "Run Triage & Draft Reply →";
    btn.disabled = false;
  }
}

function copyDraftReply() {
  const replyText = document.getElementById("out-reply").textContent;
  navigator.clipboard.writeText(replyText);
  alert("Drafted reply copied to clipboard!");
}
