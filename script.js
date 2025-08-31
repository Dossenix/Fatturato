/* =========
  Registro Fatturato RP
  - Statico: nessun backend.
  - Salvataggio: localStorage.
  - Valute: usa $ come stringa; calcoli in numero.
=========== */

// ---- Utils
const fmt = (n) => {
  if (isNaN(n)) return "$0";
  return "$" + n.toLocaleString("it-IT", { maximumFractionDigits: 0 });
};
const num = (v) => {
  if (v === null || v === undefined || v === "") return 0;
  const cleaned = String(v).replace(/[^\d.-]/g, "");
  return Number(cleaned) || 0;
};

// ---- Servizi & regole
// type:
// - fixed: prezzo e compenso fissi
// - input_amount_pct_fee: l'utente inserisce un importo base; prezzo = importo; compenso = pct * importo
// - trial_contumacia: processo con prezzo/compenso fissi e conteggio processo
// - trial_pct: processo in presenza; prezzo = multa inserita, compenso = pct * multa
// - fedina: pulizia fedina: prezzo = (somma multe + step%) + 10% del risultato; compenso = 10% del prezzo
const SERVICES = [
  // Assistenti/Legali comuni (fissi)
  { id: "denuncia", label: "Denuncia", type: "fixed", price: 0, fee: 10000, countsTrial: false },
  { id: "doc_tirocinante", label: "Documento lavorativo (Tirocinante, 7gg)", type: "fixed", price: 4000, fee: 4000, countsTrial: false },
  { id: "doc_dipendente", label: "Documento lavorativo (Dipendente, 30gg)", type: "fixed", price: 15000, fee: 6000, countsTrial: false },
  { id: "doc_direttore", label: "Documento lavorativo (Direttore, 6 mesi)", type: "fixed", price: 60000, fee: 6000, countsTrial: false },
  { id: "vendita_ambulante", label: "Documento Vendita Ambulante (1 mese)", type: "fixed", price: 10000, fee: 5000, countsTrial: false },
  { id: "vetri_osc", label: "Permesso Vetri Oscurati (1 mese)", type: "fixed", price: 50000, fee: 15000, countsTrial: false },
  { id: "info_precedenti", label: "Info precedenti penali (24h)", type: "fixed", price: 3000, fee: 3000, countsTrial: false },
  { id: "req_pulizia_fedina", label: "Richiesta Pulizia Fedina (7gg) - *Richiesta*", type: "fixed", price: 20000, fee: 6000, countsTrial: false },
  { id: "cert_matrimonio", label: "Certificato di matrimonio", type: "fixed", price: 15000, fee: 5000, countsTrial: false },
  { id: "cert_parentela", label: "Certificato di parentela", type: "fixed", price: 15000, fee: 5000, countsTrial: false },
  { id: "doc_divorzio", label: "Documento divorzio / revoca parentela", type: "fixed", price: 15000, fee: 5000, countsTrial: false },

  // Avvocato: Assistenza in cella (da 0 a 50k) -> 75% compenso
  { id: "assistenza_cella", label: "Assistenza in cella / legale (inserisci importo 0-50.000)", type: "input_amount_pct_fee", feePct: 0.75, countsTrial: false },

  // Avvocato: Processo
  { id: "proc_avv_cont", label: "Processo (Avvocato) — Contumacia", type: "trial_contumacia", price: 10000, fee: 10000, countsTrial: true },
  { id: "proc_avv_pres", label: "Processo (Avvocato) — In presenza (inserisci multa)", type: "trial_pct", pct: 0.10, countsTrial: true },

  // Procura
  { id: "perm_maschera_bi", label: "Permesso maschera — bisettimanale (2 sett.)", type: "fixed", price: 225000, fee: 15000, countsTrial: false },
  { id: "perm_maschera_mensile", label: "Permesso maschera — mensile (1 mese)", type: "fixed", price: 350000, fee: 25000, countsTrial: false },
  { id: "proc_proc_cont", label: "Processo (Procura) — Contumacia", type: "trial_contumacia", price: 20000, fee: 20000, countsTrial: true },
  { id: "proc_proc_pres", label: "Processo (Procura) — In presenza (inserisci multa)", type: "trial_pct", pct: 0.15, countsTrial: true },

  // Corte
  { id: "proc_corte_cont", label: "Processo (Corte) — Contumacia", type: "trial_contumacia", price: 30000, fee: 30000, countsTrial: true },
  { id: "proc_corte_pres", label: "Processo (Corte) — In presenza (inserisci multa)", type: "trial_pct", pct: 0.20, countsTrial: true },

  // Corte Suprema
  { id: "proc_cs_cont", label: "Processo (Corte Suprema) — Contumacia", type: "trial_contumacia", price: 30000, fee: 30000, countsTrial: true },
  { id: "proc_cs_pres", label: "Processo (Corte Suprema) — In presenza (inserisci multa)", type: "trial_pct", pct: 0.10, countsTrial: true },

  // Pulizia Fedina Penale (calcolo completo)
  { id: "pulizia_fedina", label: "Pulizia fedina penale (inserisci somma multe + numero pulizia 1-4)", type: "fedina", countsTrial: false },
];

// ---- Stato totali in localStorage
const STATE_KEY = "rp_legal_totals_v2";
const state = {
  totalFee: 0,
  invoices: 0,
  trials: 0,
};
const loadState = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STATE_KEY));
    if (saved) Object.assign(state, saved);
  } catch {}
};
const saveState = () => localStorage.setItem(STATE_KEY, JSON.stringify(state));

// ---- DOM
const selService = document.getElementById("service");
const dynamic = document.getElementById("dynamic-fields");
const priceEl = document.getElementById("price");
const feeEl = document.getElementById("fee");

const totalFeeEl = document.getElementById("totalFee");
const totalInvoicesEl = document.getElementById("totalInvoices");
const totalTrialsEl = document.getElementById("totalTrials");

const btnCalc = document.getElementById("calc");
const btnAdd = document.getElementById("add");
const btnCopy = document.getElementById("copy");
const btnReset = document.getElementById("reset");
const pricebookEl = document.getElementById("pricebook");

// ---- Init
function init() {
  // populate select
  SERVICES.forEach(s => {
    const opt = document.createElement("option");
    opt.value = s.id;
    opt.textContent = s.label;
    selService.appendChild(opt);
  });

  // render first set of dynamic fields
  renderDynamicInputs();

  // listeners
  selService.addEventListener("change", renderDynamicInputs);
  btnCalc.addEventListener("click", doCalc);
  btnAdd.addEventListener("click", addToTotals);
  btnCopy.addEventListener("click", copyModule);
  btnReset.addEventListener("click", resetTotals);

  // state load
  loadState();
  refreshTotalsUI();

  // pricebook
  renderPricebook();
}

function renderDynamicInputs() {
  dynamic.innerHTML = "";
  const svc = currentService();
  if (!svc) return;

  if (svc.type === "input_amount_pct_fee") {
    dynamic.appendChild(buildNumber("amountInput", "Importo fattura (0–50.000)"));
  }

  if (svc.type === "trial_pct") {
    dynamic.appendChild(buildNumber("multaInput", "Multa (importo)"));
  }

  if (svc.type === "fedina") {
    dynamic.appendChild(buildNumber("sumFinesInput", "Somma delle multe"));
    dynamic.appendChild(buildSelect("cleanNumInput", "Numero pulizia", [
      { value: "1", label: "1ª Pulizia (+25%)" },
      { value: "2", label: "2ª Pulizia (+50%)" },
      { value: "3", label: "3ª Pulizia (+75%)" },
      { value: "4", label: "4ª Pulizia (+100%)" },
    ]));
  }

  // auto-calc on input change
  dynamic.querySelectorAll("input, select").forEach(el => el.addEventListener("input", doCalc));

  // reset computed
  priceEl.value = "";
  feeEl.value = "";
}

function buildNumber(id, label) {
  const wrap = document.createElement("div");
  const lab = document.createElement("label");
  lab.setAttribute("for", id);
  lab.textContent = label;
  const inp = document.createElement("input");
  inp.type = "number";
  inp.id = id;
  inp.placeholder = "0";
  inp.min = "0";
  wrap.appendChild(lab);
  wrap.appendChild(inp);
  return wrap;
}

function buildSelect(id, label, options) {
  const wrap = document.createElement("div");
  const lab = document.createElement("label");
  lab.setAttribute("for", id);
  lab.textContent = label;
  const sel = document.createElement("select");
  sel.id = id;
  options.forEach(o => {
    const op = document.createElement("option");
    op.value = o.value;
    op.textContent = o.label;
    sel.appendChild(op);
  });
  wrap.appendChild(lab);
  wrap.appendChild(sel);
  return wrap;
}

function currentService() {
  const id = selService.value;
  return SERVICES.find(s => s.id === id);
}

function calcForCurrent() {
  const svc = currentService();
  if (!svc) return { price: 0, fee: 0 };

  if (svc.type === "fixed" || svc.type === "trial_contumacia") {
    return { price: svc.price, fee: svc.fee };
  }

  if (svc.type === "input_amount_pct_fee") {
    const val = num(document.getElementById("amountInput")?.value);
    const price = Math.max(0, val);
    const fee = price * (svc.feePct ?? 0);
    return { price, fee };
  }

  if (svc.type === "trial_pct") {
    const multa = num(document.getElementById("multaInput")?.value);
    const price = multa; // prezzo = multa inserita
    const fee = multa * (svc.pct ?? 0); // compenso = percentuale della multa
    return { price, fee };
  }

  if (svc.type === "fedina") {
    const sumFines = num(document.getElementById("sumFinesInput")?.value);
    const cleanNum = Number(document.getElementById("cleanNumInput")?.value || 1);
    const stepPct = { 1: 0.25, 2: 0.50, 3: 0.75, 4: 1.00 }[cleanNum] ?? 0.25;
    // step base: somma + percentuale
    const base = sumFines + sumFines * stepPct;
    // extra +10% SEMPRE sul risultato base
    const price = base + base * 0.10;
    // compenso = 10% del prezzo finale
    const fee = price * 0.10;
    return { price, fee };
  }

  return { price: 0, fee: 0 };
}

function doCalc() {
  const { price, fee } = calcForCurrent();
  priceEl.value = fmt(Math.round(price));
  feeEl.value = fmt(Math.round(fee));
}

function addToTotals() {
  const svc = currentService();
  const { price, fee } = calcForCurrent();

  // Validazioni base per servizi con input
  if (svc.type === "input_amount_pct_fee") {
    const v = num(document.getElementById("amountInput")?.value);
    if (v < 0 || v > 50000) {
      alert("Inserisci un importo tra 0 e 50.000 per Assistenza in cella.");
      return;
    }
  }
  if (svc.type === "trial_pct") {
    const m = num(document.getElementById("multaInput")?.value);
    if (m <= 0) {
      alert("Inserisci l'importo della multa.");
      return;
    }
  }
  if (svc.type === "fedina") {
    const s = num(document.getElementById("sumFinesInput")?.value);
    if (s <= 0) {
      alert("Inserisci la somma delle multe.");
      return;
    }
  }

  // aggiorna totali
  state.totalFee += Math.round(fee);
  state.invoices += 1;
  if (svc.countsTrial) state.trials += 1;

  saveState();
  refreshTotalsUI();

  // aggiorna campi form calcolati per chiarezza
  doCalc();

  // feedback
  alert("Registrato ✔️");
}

function refreshTotalsUI() {
  totalFeeEl.value = fmt(state.totalFee);
  totalInvoicesEl.value = String(state.invoices);
  totalTrialsEl.value = String(state.trials);
}

function copyModule() {
  const svc = currentService();
  const { price, fee } = calcForCurrent();

  const block = [
    `Servizio: ${svc ? svc.label : ""}`,
    `Prezzo: ${fmt(Math.round(price))}`,
    `Compenso totale: ${fmt(state.totalFee)}`,
    `Fatture totali: ${state.invoices}`,
    `Processi totali: ${state.trials}`,
  ].join("\n");

  navigator.clipboard.writeText(block).then(
    () => alert("Modulo copiato negli appunti 📋"),
    () => {
      // fallback
      const ta = document.createElement("textarea");
      ta.value = block;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      alert("Modulo copiato negli appunti 📋");
    }
  );
}

function resetTotals() {
  if (!confirm("Azzerare compenso totale, fatture e processi?")) return;
  state.totalFee = 0;
  state.invoices = 0;
  state.trials = 0;
  saveState();
  refreshTotalsUI();
}

// ---- Listino
function renderPricebook() {
  const items = [
    "**Denuncia** — Prezzo: $0 • Compenso: $10.000",
    "**Documento lavorativo (Tirocinante, 7gg)** — Prezzo: $4.000 • Compenso: $4.000",
    "**Documento lavorativo (Dipendente, 30gg)** — Prezzo: $15.000 • Compenso: $6.000",
    "**Documento lavorativo (Direttore, 6 mesi)** — Prezzo: $60.000 • Compenso: $6.000",
    "**Documento Vendita Ambulante (1 mese)** — Prezzo: $10.000 • Compenso: $5.000",
    "**Permesso Vetri Oscurati (1 mese)** — Prezzo: $50.000 • Compenso: $15.000",
    "**Info precedenti penali (24h)** — Prezzo: $3.000 • Compenso: $3.000",
    "**Richiesta Pulizia Fedina (7gg)** — Prezzo: $20.000 • Compenso: $6.000",
    "**Certificato di matrimonio** — Prezzo: $15.000 • Compenso: $5.000",
    "**Certificato di parentela** — Prezzo: $15.000 • Compenso: $5.000",
    "**Documento divorzio / revoca parentela** — Prezzo: $15.000 • Compenso: $5.000",
    "—",
    "**Assistenza in cella / legale** — Prezzo: importo inserito (0–50.000) • Compenso: 75% dell'importo",
    "—",
    "**Processo (Avvocato) Contumacia** — Prezzo: $10.000 • Compenso: $10.000",
    "**Processo (Avvocato) Presenza** — Prezzo: multa inserita • Compenso: 10% della multa",
    "**Processo (Procura) Contumacia** — Prezzo: $20.000 • Compenso: $20.000",
    "**Processo (Procura) Presenza** — Prezzo: multa inserita • Compenso: 15% della multa",
    "**Processo (Corte) Contumacia** — Prezzo: $30.000 • Compenso: $30.000",
    "**Processo (Corte) Presenza** — Prezzo: multa inserita • Compenso: 20% della multa",
    "**Processo (Corte Suprema) Contumacia** — Prezzo: $30.000 • Compenso: $30.000",
    "**Processo (Corte Suprema) Presenza** — Prezzo: multa inserita • Compenso: 10% della multa",
    "—",
    "**Pulizia fedina penale** — Prezzo: (somma multe + 25/50/75/100%) + 10% del risultato • Compenso: 10% del prezzo",
  ];

  pricebookEl.innerHTML = "<ul>" + items.map(i => `<li>${i}</li>`).join("") + "</ul>";
}

// go!
init();
