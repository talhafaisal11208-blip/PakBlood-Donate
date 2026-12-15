import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import {
  getFirestore,
  doc,
  setDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBXOf45cg2KcYn9GH3zmahiin7j2-kJ8ZA",
  authDomain: "pakblood-donate.firebaseapp.com",
  projectId: "pakblood-donate",
  storageBucket: "pakblood-donate.firebasestorage.app",
  messagingSenderId: "1051159686777",
  appId: "1:1051159686777:web:0730b42e1b91d7c72e6ea8",
  measurementId: "G-GFH2GPG9FZ"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const BOARD_DOC_REF = doc(db, "pakblood_boards", "twin_cities_main");

const STORAGE_KEY = "pakblood_hackathon_v5";
const SESSION_KEY = "pakblood_session_v1";
const COOLDOWN_DAYS = 90;

// !! CHANGE THIS before sharing. See note: front-end codes are NOT real security.
const HOSPITAL_PASSCODE = "PakBlood@2026";

/* =====================================================================
   ROLES & PERMISSIONS
   hospital : full admin control (everything)
   donor    : can write ONLY their own donor profile; everything else read-only
   receiver : can write ONLY blood appeals (post / cancel own); rest read-only
   ===================================================================== */
const PERMISSIONS = {
  hospital: [
    "stock:write",
    "appeal:create",
    "appeal:cancelOwn",
    "appeal:manage",
    "donor:register",
    "donor:manage",
    "hospital:network",
    "admin:tools"
  ],
  donor: ["donor:register"],
  receiver: ["appeal:create", "appeal:cancelOwn"]
};

const ROLE_META = {
  hospital: {
    label: "Hospital Admin",
    desc: "Full control: manage blood stock, donors, appeals, history, export and reset."
  },
  donor: {
    label: "Donor",
    desc: "Register and edit your own donor profile. All other sections are view-only."
  },
  receiver: {
    label: "Receiver",
    desc: "Post urgent blood appeals for your patient. All other sections are view-only."
  }
};

let session = loadSession();

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    const s = raw ? JSON.parse(raw) : null;
    return s && PERMISSIONS[s.role] ? s : null;
  } catch {
    return null;
  }
}

function saveSession(s) {
  session = s;
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
}

function can(permission) {
  return Boolean(session && PERMISSIONS[session.role]?.includes(permission));
}

function guard(permission) {
  if (can(permission)) return true;
  setNotice("Permission denied: your role cannot do this action.");
  return false;
}

// Recipient blood group -> medically compatible red-cell donor blood groups
const COMPATIBLE_DONORS = {
  "O-": ["O-"],
  "O+": ["O-", "O+"],
  "A-": ["O-", "A-"],
  "A+": ["O-", "O+", "A-", "A+"],
  "B-": ["O-", "B-"],
  "B+": ["O-", "O+", "B-", "B+"],
  "AB-": ["O-", "A-", "B-", "AB-"],
  "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"]
};

const $ = id => document.getElementById(id);

function daysAgoISO(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function formatTimeLabel(isoString) {
  const date = new Date(isoString);
  return date.toLocaleString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatUnlockDate(lastDonatedISO) {
  const unlock = new Date(lastDonatedISO);
  unlock.setDate(unlock.getDate() + COOLDOWN_DAYS);
  return unlock.toLocaleDateString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function escapeHTML(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizePhone(value) {
  return String(value ?? "").replace(/\D/g, "");
}

function maskPhone(phone) {
  const p = String(phone ?? "");
  if (p.length < 7) return "••••";
  return p.slice(0, 4) + "•••" + p.slice(-2);
}

/* ---------- Direct contact helpers (Call / WhatsApp) ---------- */
function phoneForWhatsApp(phone) {
  const d = normalizePhone(phone);
  if (d.startsWith("92")) return d;
  if (d.startsWith("0")) return "92" + d.slice(1);
  return d;
}

function contactButtonsHTML(phone, message, onclickJs = "") {
  const extra = onclickJs ? ` onclick="${escapeHTML(onclickJs)}"` : "";
  const telHref = escapeHTML("tel:" + normalizePhone(phone));
  const waHref = escapeHTML(
    `https://wa.me/${phoneForWhatsApp(phone)}?text=${encodeURIComponent(message)}`
  );
  return `
    <div class="contact-actions">
      <a class="btn btn-success btn-small" href="${telHref}"${extra}>📞 Call</a>
      <a class="btn btn-outline btn-small" href="${waHref}" target="_blank" rel="noopener"${extra}>💬 WhatsApp</a>
    </div>`;
}

const HOSPITAL_NAMES = [
  "PIMS Hospital (G-8)",
  "Holy Family Hospital",
  "CMH Rawalpindi",
  "Shifa International (H-8)",
  "I-12 / NUTECH Area",
  "Bahria Town Phase 7"
];

// DEMO blood-bank numbers only. Replace with the real ones here,
// or edit them live inside the app (hospital login -> "Edit number").
const DEMO_HOSPITAL_CONTACTS = {
  "PIMS Hospital (G-8)": "051-9000001",
  "Holy Family Hospital": "051-9000002",
  "CMH Rawalpindi": "051-9000003",
  "Shifa International (H-8)": "051-9000004",
  "I-12 / NUTECH Area": "051-9000005",
  "Bahria Town Phase 7": "051-9000006"
};

const DEFAULT_DATA = {
  stock: [
    { id: "s1", blood: "O-", units: 4, hospital: "PIMS Hospital (G-8)" },
    { id: "s2", blood: "O+", units: 11, hospital: "Holy Family Hospital" },
    { id: "s3", blood: "A+", units: 7, hospital: "Shifa International (H-8)" },
    { id: "s4", blood: "A-", units: 2, hospital: "Bahria Town Phase 7" },
    { id: "s5", blood: "B+", units: 8, hospital: "Holy Family Hospital" },
    { id: "s6", blood: "B-", units: 2, hospital: "CMH Rawalpindi" },
    { id: "s7", blood: "AB+", units: 5, hospital: "I-12 / NUTECH Area" },
    { id: "s8", blood: "AB-", units: 0, hospital: "CMH Rawalpindi" }
  ],
  donors: [
    { id: "d1", name: "Bilal Ahmed", blood: "O-", sector: "I-12 / NUTECH Area", phone: "0301-5123490", age: 27, weight: 72, lastDonatedISO: daysAgoISO(120) },
    { id: "d2", name: "Usman Farooq", blood: "B+", sector: "PIMS Hospital (G-8)", phone: "0333-8841209", age: 31, weight: 80, lastDonatedISO: daysAgoISO(105) },
    { id: "d3", name: "Ayesha Siddiqui", blood: "A+", sector: "Shifa International (H-8)", phone: "0321-4490123", age: 25, weight: 58, lastDonatedISO: daysAgoISO(22) },
    { id: "d4", name: "Zainab Raza", blood: "O+", sector: "Holy Family Hospital", phone: "0345-7712398", age: 29, weight: 60, lastDonatedISO: daysAgoISO(140) },
    { id: "d5", name: "Hamza Kamran", blood: "AB-", sector: "CMH Rawalpindi", phone: "0315-6091827", age: 34, weight: 77, lastDonatedISO: daysAgoISO(48) },
    { id: "d6", name: "Saad Mahmood", blood: "A-", sector: "Bahria Town Phase 7", phone: "0300-9182736", age: 26, weight: 68, lastDonatedISO: daysAgoISO(96) }
  ],
  appeals: [
    { id: "a1", patient: "Emergency Trauma ICU", blood: "AB-", units: 1, hospital: "CMH Rawalpindi", contact: "0300-5112233", fulfilled: false, promptDismissed: false },
    { id: "a2", patient: "Emergency Surgery Ward B", blood: "O-", units: 2, hospital: "PIMS Hospital (G-8)", contact: "0300-5112233", fulfilled: false, promptDismissed: false },
    { id: "a3", patient: "Thalassemia Day Care", blood: "B+", units: 3, hospital: "Holy Family Hospital", contact: "0312-9988776", fulfilled: false, promptDismissed: false }
  ],
  history: [
    {
      id: "h1",
      category: "STOCK",
      title: "Morning Blood Bank Audit",
      detail: "39 total units verified across Rawalpindi & Islamabad partner centers.",
      timestampISO: daysAgoISO(1)
    },
    {
      id: "h2",
      category: "DONATION",
      title: "Saad Mahmood (A-) completed donation",
      detail: "90-day medical cooldown activated at Bahria Town Phase 7.",
      timestampISO: daysAgoISO(96)
    },
    {
      id: "h3",
      category: "APPEAL",
      title: "Urgent Appeal: 1 unit AB- at CMH Rawalpindi",
      detail: "AB- stock is 0; compatible Rh-negative alternatives (B-, A-, O-) detected.",
      timestampISO: daysAgoISO(0.1)
    }
  ]
};

/* Cleans up data from older versions (wrong field names, missing titles, etc.) */
function normalizeState(raw) {
  const base = structuredClone(DEFAULT_DATA);
  const s = {
    stock: Array.isArray(raw?.stock) ? raw.stock : base.stock,
    donors: Array.isArray(raw?.donors) ? raw.donors : base.donors,
    appeals: Array.isArray(raw?.appeals) ? raw.appeals : base.appeals,
    history: Array.isArray(raw?.history) ? raw.history : base.history,
    hospitalRequests: Array.isArray(raw?.hospitalRequests) ? raw.hospitalRequests : [],
    hospitalContacts: {
      ...DEMO_HOSPITAL_CONTACTS,
      ...(raw?.hospitalContacts && typeof raw.hospitalContacts === "object" ? raw.hospitalContacts : {})
    }
  };

  s.donors = s.donors.map(d => ({
    id: d.id || "d" + Date.now() + Math.random().toString(36).slice(2, 5),
    name: d.name || "Unnamed donor",
    blood: d.blood || d.bloodGroup || "O+",
    sector: d.sector || d.hospital || "I-12 / NUTECH Area",
    phone: d.phone || "",
    age: d.age ?? null,
    weight: d.weight ?? null,
    lastDonatedISO: d.lastDonatedISO || d.lastDonationISO || null
  }));

  s.appeals = s.appeals.map(a => ({
    ...a,
    patient: a.patient || a.reason || "Urgent appeal"
  }));

  return s;
}

let activeHistoryFilter = "ALL";
let state = loadCachedState();
let undoSnapshot = null;
let editingDonorId = null;
let toastTimer = null;

function loadCachedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return normalizeState(raw ? JSON.parse(raw) : DEFAULT_DATA);
  } catch {
    return normalizeState(DEFAULT_DATA);
  }
}

async function saveState() {
  const clean = JSON.parse(JSON.stringify(state)); // strips undefined (Firestore rejects it)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  try {
    await setDoc(BOARD_DOC_REF, {
      ...clean,
      updatedAtISO: new Date().toISOString()
    });
  } catch (err) {
    console.error("Firestore sync error:", err);
    setNotice("Saved locally; could not reach cloud database right now.");
  }
}

function subscribeToLiveBoard() {
  onSnapshot(
    BOARD_DOC_REF,
    async (snap) => {
      if (snap.exists()) {
        state = normalizeState(snap.data());
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        if (session) renderAll();
      } else {
        await setDoc(BOARD_DOC_REF, {
          ...JSON.parse(JSON.stringify(state)),
          updatedAtISO: new Date().toISOString()
        });
      }
    },
    (err) => {
      console.error("Firestore listener error:", err);
    }
  );
}

function recordUndoPoint() {
  undoSnapshot = JSON.stringify(state);
  const undoBtn = $("undoBtn");
  if (undoBtn) undoBtn.disabled = false;
}

function setNotice(msg) {
  const toast = $("toast");
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), 5000);
}

function addHistoryEntry(category, title, detail) {
  state.history.unshift({
    id: "h" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    category,
    title,
    detail,
    timestampISO: new Date().toISOString()
  });
}

function getCooldownStatus(lastDonatedISO) {
  // Never donated -> eligible straight away
  if (!lastDonatedISO) {
    return { eligible: true, neverDonated: true, elapsed: null, remaining: 0, unlockDate: "—", progressPct: 100 };
  }
  const msPerDay = 1000 * 60 * 60 * 24;
  const elapsed = Math.floor((Date.now() - new Date(lastDonatedISO).getTime()) / msPerDay);
  const remaining = Math.max(0, COOLDOWN_DAYS - elapsed);
  return {
    eligible: remaining === 0,
    neverDonated: false,
    elapsed,
    remaining,
    unlockDate: formatUnlockDate(lastDonatedISO),
    progressPct: Math.min(100, Math.round((elapsed / COOLDOWN_DAYS) * 100))
  };
}

function getAvailableUnitsForBlood(blood) {
  return state.stock
    .filter(item => item.blood === blood)
    .reduce((sum, item) => sum + item.units, 0);
}

function getCompatibleStockOptions(neededBlood, requiredUnits) {
  const allowed = COMPATIBLE_DONORS[neededBlood] || [neededBlood];
  return allowed
    .filter(group => group !== neededBlood)
    .map(group => ({ blood: group, units: getAvailableUnitsForBlood(group) }))
    .filter(opt => opt.units >= requiredUnits);
}

function getCompatibleEligibleDonors(blood) {
  const allowed = COMPATIBLE_DONORS[blood] || [blood];
  return state.donors.filter(
    donor => allowed.includes(donor.blood) && getCooldownStatus(donor.lastDonatedISO).eligible
  );
}

function deductBloodUnits(bloodGroup, unitsNeeded, preferredHospital) {
  let remaining = unitsNeeded;
  const batches = state.stock.filter(s => s.blood === bloodGroup && s.units > 0);
  batches.sort((a, b) => (b.hospital === preferredHospital) - (a.hospital === preferredHospital));

  for (const batch of batches) {
    if (remaining <= 0) break;
    const take = Math.min(batch.units, remaining);
    batch.units -= take;
    remaining -= take;
  }
  return remaining === 0;
}

function getMyDonor() {
  if (!session || session.role !== "donor") return null;
  const mine = normalizePhone(session.phone);
  return state.donors.find(d => normalizePhone(d.phone) === mine) || null;
}

function isMyDonor(donor) {
  return session?.role === "donor" && normalizePhone(donor.phone) === normalizePhone(session.phone);
}

function isMyAppeal(appeal) {
  return (
    session?.role === "receiver" &&
    appeal.createdByPhone &&
    appeal.createdByPhone === normalizePhone(session.phone)
  );
}

/* =====================================================================
   RENDERING
   ===================================================================== */

function renderStats() {
  const eligibleCount = state.donors.filter(d => getCooldownStatus(d.lastDonatedISO).eligible).length;
  const totalStockUnits = state.stock.reduce((sum, s) => sum + s.units, 0);
  const openAppeals = state.appeals.filter(a => !a.fulfilled).length;
  const lastStatValue = can("admin:tools") ? state.history.length : state.donors.length;
  const lastStatLabel = can("admin:tools") ? "History Log Entries" : "Registered Donors";

  $("statsBar").innerHTML = `
    <div class="stat-card">
      <div class="stat-value" style="color:#fda4af">${totalStockUnits}</div>
      <div class="stat-label">Available Blood Units</div>
    </div>
    <div class="stat-card">
      <div class="stat-value" style="color:#6ee7b7">${eligibleCount}</div>
      <div class="stat-label">Eligible Donors Ready</div>
    </div>
    <div class="stat-card">
      <div class="stat-value" style="color:#fcd34d">${openAppeals}</div>
      <div class="stat-label">Active Hospital Appeals</div>
    </div>
    <div class="stat-card">
      <div class="stat-value" style="color:#7dd3fc">${lastStatValue}</div>
      <div class="stat-label">${lastStatLabel}</div>
    </div>
  `;
}

function renderStock() {
  const recipient = $("recipientBlood").value;
  const sector = $("sectorFilter").value;
  const compatibleSet = recipient === "ALL" ? null : COMPATIBLE_DONORS[recipient];
  const canEdit = can("stock:write");

  const filteredStock = state.stock.filter(item => {
    const compatOk = !compatibleSet || compatibleSet.includes(item.blood);
    const sectorOk = sector === "ALL" || item.hospital === sector;
    return compatOk && sectorOk;
  });

  const grid = $("stockGrid");
  if (!filteredStock.length) {
    grid.innerHTML = `<p class="hint">No blood stock batches match this hospital/blood filter.</p>`;
    return;
  }

  grid.innerHTML = filteredStock.map(item => {
    const isCritical = item.units <= 2;
    const isHighlighted = Boolean(compatibleSet && compatibleSet.includes(item.blood) && item.units > 0);
    const id = escapeHTML(item.id);
    return `
      <div class="stock-card ${isCritical ? "critical" : ""} ${isHighlighted ? "highlighted" : ""}">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
            <span class="blood-pill">${escapeHTML(item.blood)}</span>
            <span class="status-tag ${isCritical ? "status-locked" : "status-eligible"}">
              ${item.units === 0 ? "Out of Stock" : isCritical ? "Low Stock" : "Available"}
            </span>
          </div>
          <div class="stock-units">${item.units} <span class="hint" style="font-size:12px;font-weight:500">unit(s)</span></div>
          <div class="hint">${escapeHTML(item.hospital)}</div>
        </div>
        ${canEdit ? `
        <div class="stock-actions">
          <button class="btn btn-outline" onclick="adjustStock('${id}', -1)" ${item.units === 0 ? "disabled" : ""}>-1</button>
          <button class="btn btn-small" onclick="adjustStock('${id}', 1)">+1 Unit</button>
          <button class="btn btn-danger" title="Delete batch" onclick="deleteStock('${id}')">✕</button>
        </div>` : ""}
      </div>
    `;
  }).join("");
}

function appealCardHTML(appeal) {
  const availUnits = getAvailableUnitsForBlood(appeal.blood);
  const hasEnoughDirect = availUnits >= appeal.units;
  const isManager = can("appeal:manage");
  const mine = isMyAppeal(appeal);
  const id = escapeHTML(appeal.id);
  const role = session?.role;

  let compatibilityPromptHTML = "";
  let fallbackDonorsHTML = "";

  if (!appeal.fulfilled && !hasEnoughDirect) {
    if (isManager) {
      const stockOptions = getCompatibleStockOptions(appeal.blood, appeal.units);
      if (stockOptions.length > 0 && !appeal.promptDismissed) {
        const optionLabels = stockOptions
          .map(opt => `<strong>${escapeHTML(opt.blood)}</strong> (${opt.units} unit(s) available)`)
          .join(", ");
        const buttonsHTML = stockOptions
          .map(opt => `<button class="btn btn-success btn-small" onclick="fulfillWithCompatible('${id}', '${escapeHTML(opt.blood)}')">
                        Yes, Use ${escapeHTML(opt.blood)} Stock
                      </button>`)
          .join("");

        compatibilityPromptHTML = `
          <div class="compat-prompt-box">
            <div>
              <strong>Compatibility Alert:</strong> <strong>${escapeHTML(appeal.blood)}</strong> is finished (${availUnits}/${appeal.units} units),
              but compatible blood for <strong>${escapeHTML(appeal.blood)}</strong> is available: ${optionLabels}.
              <strong>Would you like to have it?</strong>
            </div>
            <div class="compat-prompt-actions">
              ${buttonsHTML}
              <button class="btn btn-outline btn-small" onclick="dismissCompatPrompt('${id}')">No, Keep Waiting</button>
            </div>
          </div>
        `;
      }
    }

    // Donors only see the appeal; hospital + receiver also see compatible donors to contact
    if (role !== "donor") {
      const compatibleDonors = getCompatibleEligibleDonors(appeal.blood);
      const donorSummary = compatibleDonors.length
        ? compatibleDonors
          .map(d => `${escapeHTML(d.name)} (${escapeHTML(d.blood)}, ${escapeHTML(d.phone)})`)
          .join(" • ")
        : "No eligible compatible donors currently free.";

      fallbackDonorsHTML = `
        <div class="fallback-banner">
          <strong>Compatible Donors (${(COMPATIBLE_DONORS[appeal.blood] || []).join(", ")}):</strong>
          ${donorSummary}
        </div>
      `;
    }
  }

  let statusOrAction = "";
  if (appeal.fulfilled) {
    statusOrAction = `<span class="status-tag status-eligible">Fulfilled (${escapeHTML(appeal.fulfilledWith || appeal.blood)})</span>`;
  } else if (isManager) {
    statusOrAction = `<button class="btn btn-success" onclick="markAppealFulfilled('${id}')">Mark Fulfilled</button>`;
  } else {
    statusOrAction = `<span class="status-tag status-locked">Open</span>`;
  }

  let removeBtn = "";
  if (isManager) {
    removeBtn = `<button class="btn btn-danger" onclick="deleteAppeal('${id}')">Delete</button>`;
  } else if (!appeal.fulfilled && mine && can("appeal:cancelOwn")) {
    removeBtn = `<button class="btn btn-danger" onclick="deleteAppeal('${id}')">Cancel Request</button>`;
  }

  return `
    <div class="appeal-card ${appeal.fulfilled ? "fulfilled" : ""}">
      <div>
        <div>
          <span class="blood-pill">${escapeHTML(appeal.blood)}</span>
          <strong>${escapeHTML(appeal.patient)}</strong> • ${appeal.units} unit(s) needed
          <span class="hint">(${availUnits} ${escapeHTML(appeal.blood)} unit(s) in bank stock)</span>
        </div>
        <div class="hint" style="margin-top:4px">
          ${escapeHTML(appeal.hospital)} • Contact: <strong>${escapeHTML(appeal.contact)}</strong>
          ${appeal.reason ? ` • ${escapeHTML(appeal.reason)}` : ""}
          ${appeal.createdBy ? ` • Posted by ${escapeHTML(appeal.createdBy)}` : ""}
        </div>
      </div>
      <div class="appeal-actions">
        <button class="btn btn-outline" onclick="copyAppealAlert('${id}')">Copy Alert</button>
        ${statusOrAction}
        ${removeBtn}
      </div>
      ${compatibilityPromptHTML}
      ${fallbackDonorsHTML}
      ${!appeal.fulfilled && appeal.lastError
      ? `<div class="error-banner">${escapeHTML(appeal.lastError)}</div>`
      : ""}
    </div>
  `;
}

function renderAppeals() {
  const container = $("appealsList");
  container.innerHTML = state.appeals.length
    ? state.appeals.map(appealCardHTML).join("")
    : `<p class="hint">No hospital appeals logged yet.</p>`;

  // Receiver: personal list
  const mineBox = $("myAppealsList");
  if (mineBox && session?.role === "receiver") {
    const mine = state.appeals.filter(isMyAppeal);
    mineBox.innerHTML = mine.length
      ? mine.map(appealCardHTML).join("")
      : `<p class="hint">You have not posted any appeals yet. Use the form on the left.</p>`;
  }
}

function renderDonors() {
  const recipient = $("recipientBlood").value;
  const sector = $("sectorFilter").value;
  const onlyEligible = $("onlyEligibleCheck").checked;
  const banner = $("compatibilityBanner");
  const isManager = can("donor:manage");

  if (recipient === "ALL") {
    banner.textContent = "Showing all blood groups. O- can donate to all 8 types; AB- receives all Rh-negative types (O-, A-, B-, AB-).";
  } else {
    const matchingStock = getAvailableUnitsForBlood(recipient);
    banner.innerHTML = `Recipient <strong>${escapeHTML(recipient)}</strong> can safely receive from: <strong>${(COMPATIBLE_DONORS[recipient] || []).join(", ")}</strong> • Direct <strong>${escapeHTML(recipient)}</strong> bank stock: <strong>${matchingStock} unit(s)</strong>`;
  }

  const filtered = state.donors.filter(donor => {
    const compatOk = recipient === "ALL" || (COMPATIBLE_DONORS[recipient] || []).includes(donor.blood);
    const sectorOk = sector === "ALL" || donor.sector === sector;
    const status = getCooldownStatus(donor.lastDonatedISO);
    const eligibleOk = !onlyEligible || status.eligible;
    return compatOk && sectorOk && eligibleOk;
  });

  const grid = $("donorsGrid");
  if (!filtered.length) {
    grid.innerHTML = `<p class="hint">No donors match the current filter combination.</p>`;
    return;
  }

  grid.innerHTML = filtered.map(donor => {
    const status = getCooldownStatus(donor.lastDonatedISO);
    const mine = isMyDonor(donor);
    const id = escapeHTML(donor.id);
    // Other donors' phone numbers are hidden from donors (privacy)
    const showPhone = session?.role !== "donor" || mine;
    const phoneText = showPhone ? donor.phone : maskPhone(donor.phone);

    let actions = "";
    if (isManager) {
      actions = `
        <div class="card-actions">
          ${status.eligible
          ? `<button class="btn btn-warn" onclick="logDonation('${id}')">Log Donation</button>`
          : `<button class="btn btn-outline" disabled>Locked (${status.elapsed}/90d)</button>`}
          <button class="btn btn-outline" onclick="openDonorForm('${id}')">Edit</button>
          <button class="btn btn-danger" onclick="deleteDonor('${id}')">Delete</button>
        </div>`;
    } else if (session?.role === "receiver" && status.eligible) {
      const msg =
        `Assalam o Alaikum ${donor.name}, I am ${session.name}. ` +
        `We urgently need blood for a patient and found you on PakBlood as a ${donor.blood} donor. ` +
        `Please contact me on ${session.phone}.`;
      actions = contactButtonsHTML(donor.phone, msg);
    } else if (mine && can("donor:register")) {
      actions = `<div class="card-actions"><button class="btn btn-outline" onclick="openDonorForm('${id}')">Edit my details</button></div>`;
    } else if (!status.eligible) {
      actions = `<div class="card-actions"><button class="btn btn-outline" disabled>Locked for Safety (${status.elapsed}/90d)</button></div>`;
    }

    return `
      <div class="donor-card ${status.eligible ? "" : "locked"} ${mine ? "mine" : ""}">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;flex-wrap:wrap">
            <span class="blood-pill">${escapeHTML(donor.blood)}</span>
            <span class="status-tag ${status.eligible ? "status-eligible" : "status-locked"}">
              ${status.eligible ? "Eligible Now" : `Cooldown: ${status.remaining}d left (until ${status.unlockDate})`}
            </span>
          </div>
          <strong>${escapeHTML(donor.name)}${mine ? " (You)" : ""}</strong>
          <div class="hint">${escapeHTML(donor.sector)}</div>
          <div class="hint">Phone: ${escapeHTML(phoneText)}</div>
          ${status.eligible
        ? ""
        : `<div class="cooldown-bar"><div class="cooldown-fill" style="width:${status.progressPct}%"></div></div>`}
        </div>
        ${actions}
      </div>
    `;
  }).join("");
}

function renderMyProfile() {
  const box = $("myProfileBody");
  if (!box || session?.role !== "donor") return;
  const me = getMyDonor();

  if (!me) {
    box.innerHTML = `
      <div class="profile-card">
        <p>Hi <strong>${escapeHTML(session.name)}</strong>, you are not registered as a donor yet.</p>
        <p class="hint">Registration includes a quick WHO safety screening (age, weight, health).</p>
        <button class="btn btn-primary" onclick="openDonorForm()">Register as Donor</button>
      </div>`;
    return;
  }

  const st = getCooldownStatus(me.lastDonatedISO);
  box.innerHTML = `
    <div class="profile-card">
      <div>
        <span class="blood-pill">${escapeHTML(me.blood)}</span>
        <strong>${escapeHTML(me.name)}</strong>
        <span class="status-tag ${st.eligible ? "status-eligible" : "status-locked"}" style="margin-left:6px">
          ${st.eligible ? "Eligible to donate" : `Cooldown: ${st.remaining}d left (until ${st.unlockDate})`}
        </span>
      </div>
      <div class="hint">${escapeHTML(me.sector)} • ${escapeHTML(me.phone)}${me.age ? ` • ${me.age} yrs` : ""}${me.weight ? ` • ${me.weight} kg` : ""}</div>
      ${st.eligible ? "" : `<div class="cooldown-bar"><div class="cooldown-fill" style="width:${st.progressPct}%"></div></div>`}
      <p class="hint">Donations are logged by the hospital after you donate.</p>
      <div><button class="btn btn-outline" onclick="openDonorForm('${escapeHTML(me.id)}')">Edit my details</button></div>
    </div>`;
}

/* ---------- Hospital network: urgent requests between hospitals ---------- */

function hospitalUnits(hospital, blood) {
  return state.stock
    .filter(s => s.hospital === hospital && s.blood === blood)
    .reduce((sum, s) => sum + s.units, 0);
}

function renderNetwork() {
  if (!can("hospital:network") || !$("networkPanel")) return;
  const me = session.name;
  const others = HOSPITAL_NAMES.filter(h => h !== me);
  const myNumber = state.hospitalContacts[me] || "";

  // "Send To" dropdown (keeps the current choice)
  const sel = $("networkTarget");
  const prev = sel.value || "ALL";
  sel.innerHTML =
    `<option value="ALL">All other hospitals</option>` +
    others.map(h => `<option value="${escapeHTML(h)}">${escapeHTML(h)}</option>`).join("");
  sel.value = prev === "ALL" || others.includes(prev) ? prev : "ALL";

  const blood = $("networkBlood").value;
  const units = Math.max(1, Number($("networkUnits").value) || 1);
  const patient = $("networkPatient").value.trim() || "an urgent patient";
  const allowed = COMPATIBLE_DONORS[blood] || [blood];

  // --- Other hospitals: stock + contact ---
  const rows = others
    .map(h => {
      const exact = hospitalUnits(h, blood);
      const compat = allowed
        .filter(g => g !== blood)
        .map(g => ({ g, u: hospitalUnits(h, g) }))
        .filter(x => x.u > 0);
      return { h, exact, compat, compatTotal: compat.reduce((n, x) => n + x.u, 0) };
    })
    .sort((a, b) => (b.exact - a.exact) || (b.compatTotal - a.compatTotal));

  $("networkDirectory").innerHTML = rows.map(r => {
    const phone = state.hospitalContacts[r.h] || "";
    const tag =
      r.exact >= units
        ? `<span class="status-tag status-eligible">Has ${escapeHTML(blood)}</span>`
        : r.exact + r.compatTotal >= units
          ? `<span class="status-tag status-locked">Compatible stock</span>`
          : `<span class="status-tag status-locked">Low / none</span>`;
    const msg =
      `URGENT blood request from ${me}: we need ${units} unit(s) of ${blood} (or compatible) for ${patient}. ` +
      `Please reply if you can supply. Our contact: ${myNumber || "—"}`;
    const logJs = `logHospitalContact('${r.h}', '${blood}', ${units})`;
    return `
      <div class="match-group">
        <div class="match-row" style="border-top:none;padding:0">
          <div>
            <strong>${escapeHTML(r.h)}</strong> ${tag}
            <div class="hint">${escapeHTML(blood)} stock: ${r.exact} unit(s)${r.compat.length
        ? ` • Compatible: ${r.compat.map(x => `${escapeHTML(x.g)}: ${x.u}`).join(", ")}` : ""}</div>
            <div class="hint">Blood bank phone: ${phone ? escapeHTML(phone) : "not set"}</div>
          </div>
          <div class="contact-actions">
            ${phone ? contactButtonsHTML(phone, msg, logJs) : ""}
            <button class="btn btn-outline btn-small" onclick="editHospitalContact('${escapeHTML(r.h)}')">Edit number</button>
          </div>
        </div>
      </div>`;
  }).join("");

  // --- Incoming requests ---
  const incoming = state.hospitalRequests.filter(
    r => !r.resolved && r.fromHospital !== me && (r.toHospital === "ALL" || r.toHospital === me)
  );
  $("incomingRequests").innerHTML = incoming.length
    ? incoming.map(r => {
      const theirPhone = state.hospitalContacts[r.fromHospital] || "";
      const myStock = hospitalUnits(me, r.blood);
      const msg =
        `Hello ${r.fromHospital}, this is ${me} regarding your urgent request for ${r.units} unit(s) of ${r.blood}. ` +
        `We currently have ${myStock} unit(s) of ${r.blood}. Contact: ${myNumber || "—"}`;
      return `
        <div class="appeal-card">
          <div>
            <div>
              <span class="blood-pill">${escapeHTML(r.blood)}</span>
              <strong>${escapeHTML(r.fromHospital)}</strong> needs ${r.units} unit(s)
            </div>
            <div class="hint" style="margin-top:4px">
              ${escapeHTML(r.patient)}${r.note ? ` • ${escapeHTML(r.note)}` : ""} • ${escapeHTML(formatTimeLabel(r.createdAtISO))}
            </div>
            <div class="hint">Your ${escapeHTML(r.blood)} stock: ${myStock} unit(s)</div>
          </div>
          <div class="appeal-actions">
            ${theirPhone ? contactButtonsHTML(theirPhone, msg) : ""}
            <button class="btn btn-success btn-small" onclick="resolveHospitalRequest('${escapeHTML(r.id)}')">Mark Resolved</button>
          </div>
        </div>`;
    }).join("")
    : `<p class="hint">No incoming requests right now.</p>`;

  // --- Requests I sent ---
  const sent = state.hospitalRequests.filter(r => r.fromHospital === me).slice(0, 10);
  $("sentRequests").innerHTML = sent.length
    ? sent.map(r => `
        <div class="appeal-card ${r.resolved ? "fulfilled" : ""}">
          <div>
            <span class="blood-pill">${escapeHTML(r.blood)}</span>
            <strong>${r.units} unit(s)</strong> → ${r.toHospital === "ALL" ? "All hospitals" : escapeHTML(r.toHospital)}
            <div class="hint" style="margin-top:4px">${escapeHTML(r.patient)}${r.note ? ` • ${escapeHTML(r.note)}` : ""} • ${escapeHTML(formatTimeLabel(r.createdAtISO))}</div>
          </div>
          <div class="appeal-actions">
            ${r.resolved
        ? `<span class="status-tag status-eligible">Resolved</span>`
        : `<span class="status-tag status-locked">Open</span>
               <button class="btn btn-success btn-small" onclick="resolveHospitalRequest('${escapeHTML(r.id)}')">Mark Resolved</button>`}
          </div>
        </div>`).join("")
    : `<p class="hint">You have not sent any requests yet.</p>`;
}

/* Donor: open appeals compatible with MY blood group, with direct contact */
function renderHelpAppeals() {
  const box = $("helpAppealsList");
  if (!box || session?.role !== "donor") return;

  const me = getMyDonor();
  if (!me) {
    box.innerHTML = `<p class="hint">Register as a donor (see "My Donor Profile" above) to see appeals that match your blood group.</p>`;
    return;
  }

  const st = getCooldownStatus(me.lastDonatedISO);
  if (!st.eligible) {
    box.innerHTML = `<p class="hint">You donated recently. For your safety, matching appeals will appear after your cooldown ends on <strong>${escapeHTML(st.unlockDate)}</strong> (${st.remaining} day(s) left).</p>`;
    return;
  }

  const matches = state.appeals
    .filter(a => !a.fulfilled && (COMPATIBLE_DONORS[a.blood] || []).includes(me.blood))
    .sort((a, b) => (b.blood === me.blood) - (a.blood === me.blood));

  if (!matches.length) {
    box.innerHTML = `<p class="hint">No open appeals match your blood group (${escapeHTML(me.blood)}) right now. Thank you for being ready to help!</p>`;
    return;
  }

  box.innerHTML = matches.map(a => {
    const msg =
      `Assalam o Alaikum, I am ${me.name} (blood group ${me.blood}). ` +
      `I saw your urgent appeal for ${a.units} unit(s) of ${a.blood} for ${a.patient} at ${a.hospital} on PakBlood. ` +
      `I am eligible and can donate. My number: ${me.phone}`;
    return `
      <div class="appeal-card">
        <div>
          <div>
            <span class="blood-pill">${escapeHTML(a.blood)}</span>
            <strong>${escapeHTML(a.patient)}</strong> • ${a.units} unit(s) needed
          </div>
          <div class="hint" style="margin-top:4px">
            ${escapeHTML(a.hospital)} • Contact: <strong>${escapeHTML(a.contact)}</strong>
            ${a.reason ? ` • ${escapeHTML(a.reason)}` : ""}
          </div>
          <div class="hint" style="margin-top:4px">
            ${a.blood === me.blood
              ? `Exact match: your ${escapeHTML(me.blood)} blood.`
              : `Compatible: your ${escapeHTML(me.blood)} can be given to ${escapeHTML(a.blood)}.`}
          </div>
        </div>
        ${contactButtonsHTML(a.contact, msg)}
      </div>`;
  }).join("");
}

/* Receiver: eligible compatible donors for MY open appeals, with direct contact */
function renderMatchedDonors() {
  const box = $("matchedDonorsList");
  if (!box || session?.role !== "receiver") return;

  const mine = state.appeals.filter(a => isMyAppeal(a) && !a.fulfilled);
  if (!mine.length) {
    box.innerHTML = `<p class="hint">Post an appeal using the form on the left. Compatible donors you can contact will appear here.</p>`;
    return;
  }

  box.innerHTML = mine.map(a => {
    const donors = getCompatibleEligibleDonors(a.blood)
      .sort((x, y) => (y.blood === a.blood) - (x.blood === a.blood));

    const rows = donors.length
      ? donors.map(d => {
        const msg =
          `Assalam o Alaikum ${d.name}, I am ${session.name}. ` +
          `We urgently need ${a.units} unit(s) of ${a.blood} for ${a.patient} at ${a.hospital}. ` +
          `You are a compatible donor on PakBlood. Please contact me on ${session.phone}.`;
        return `
          <div class="match-row">
            <div>
              <span class="blood-pill">${escapeHTML(d.blood)}</span>
              <strong>${escapeHTML(d.name)}</strong>
              <div class="hint">${escapeHTML(d.sector)} • ${escapeHTML(d.phone)} • ${d.blood === a.blood ? "Exact match" : "Compatible"}</div>
            </div>
            ${contactButtonsHTML(d.phone, msg)}
          </div>`;
      }).join("")
      : `<p class="hint">No eligible compatible donors are free right now. Please also contact the hospital blood bank.</p>`;

    return `
      <div class="match-group">
        <div class="match-title">
          <span class="blood-pill">${escapeHTML(a.blood)}</span>
          <strong>${escapeHTML(a.patient)}</strong> • ${a.units} unit(s) • ${escapeHTML(a.hospital)}
          <div class="hint">Can receive from: ${(COMPATIBLE_DONORS[a.blood] || []).join(", ")}</div>
        </div>
        ${rows}
      </div>`;
  }).join("");
}

function renderHistory() {
  if (!can("admin:tools")) return; // history is visible to hospital only
  const container = $("historyList");
  const filtered = activeHistoryFilter === "ALL"
    ? state.history
    : state.history.filter(h => h.category === activeHistoryFilter);

  if (!filtered.length) {
    container.innerHTML = `<p class="hint">No history entries in this category yet.</p>`;
    return;
  }

  container.innerHTML = filtered.map(entry => `
    <div class="history-item type-${escapeHTML(entry.category)}">
      <div>
        <span class="status-tag status-eligible" style="margin-right:6px">${escapeHTML(entry.category)}</span>
        <strong>${escapeHTML(entry.title)}</strong>
        <div class="hint" style="margin-top:3px">${escapeHTML(entry.detail)}</div>
      </div>
      <div class="history-meta">${escapeHTML(formatTimeLabel(entry.timestampISO))}</div>
    </div>
  `).join("");
}

function renderAll() {
  renderStats();
  renderStock();
  renderAppeals();
  renderDonors();
  renderMyProfile();
  renderHelpAppeals();
  renderNetwork();
  renderMatchedDonors();
  renderHistory();
}

/* =====================================================================
   ROLE UI (different interface per role)
   ===================================================================== */

function applyRole() {
  const role = session?.role || "";
  document.body.dataset.role = role;

  document.querySelectorAll("[data-perm]").forEach(el => {
    el.classList.toggle("hidden", !can(el.dataset.perm));
  });
  document.querySelectorAll("[data-only-role]").forEach(el => {
    el.classList.toggle("hidden", el.dataset.onlyRole !== role);
  });

  if (!session) return;

  $("roleBadge").textContent = ROLE_META[role].label;
  $("userLabel").textContent =
    role === "hospital" ? session.name : `${session.name} • ${session.phone}`;

  const banner = $("readOnlyBanner");
  if (role === "hospital") {
    banner.classList.add("hidden");
  } else {
    banner.textContent =
      role === "donor"
        ? "Donor access: you can edit only your own donor profile. Stock, appeals and donors are view-only. Use the 'Appeals You Can Help' section to contact a patient's attendant directly."
        : "Receiver access: you can post and cancel your own blood appeals. Stock and donors are view-only. Use 'Compatible Donors for My Appeals' to contact donors directly.";
    banner.classList.remove("hidden");
  }

  $("appealsHint").textContent =
    role === "hospital"
      ? 'Click "Mark Fulfilled" to close a request & deduct stock if available'
      : "Live requests from hospitals and attendants (view-only)";

  // Prefill receiver / hospital defaults in the appeal form
  if (can("appeal:create")) {
    if (role === "receiver") {
      $("appealContact").value = session.phone || "";
      if (session.area) $("appealHospital").value = session.area;
    } else if (role === "hospital") {
      $("appealHospital").value = session.name;
    }
  }
}

function showLogin() {
  $("appShell").classList.add("hidden");
  $("loginScreen").classList.remove("hidden");
  document.body.dataset.role = "";
  selectLoginRole("hospital");
}

function startApp() {
  $("loginScreen").classList.add("hidden");
  $("appShell").classList.remove("hidden");
  $("donorFormPanel").classList.add("hidden");
  $("stockForm").classList.add("hidden");
  activeHistoryFilter = "ALL";
  document.querySelectorAll("#historyFilterPills .pill-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.filter === "ALL");
  });
  applyRole();
  renderAll();
  window.scrollTo(0, 0);
}

/* ---------------- Login screen ---------------- */

function selectLoginRole(role) {
  document.querySelectorAll("#roleTabs .role-tab").forEach(tab => {
    tab.classList.toggle("active", tab.dataset.role === role);
  });
  $("hospitalLoginForm").classList.toggle("hidden", role !== "hospital");
  $("donorLoginForm").classList.toggle("hidden", role !== "donor");
  $("receiverLoginForm").classList.toggle("hidden", role !== "receiver");
  $("roleDescription").textContent = ROLE_META[role].desc;
  hideLoginError();
}

function showLoginError(msg) {
  const box = $("loginError");
  box.textContent = msg;
  box.classList.remove("hidden");
}

function hideLoginError() {
  $("loginError").classList.add("hidden");
}

$("roleTabs").addEventListener("click", e => {
  const tab = e.target.closest(".role-tab");
  if (tab) selectLoginRole(tab.dataset.role);
});

$("hospitalLoginForm").addEventListener("submit", e => {
  e.preventDefault();
  const name = $("hospitalName").value;
  const pass = $("hospitalPass").value;
  if (pass !== HOSPITAL_PASSCODE) {
    showLoginError("Wrong hospital access code.");
    return;
  }
  $("hospitalPass").value = "";
  saveSession({ role: "hospital", name });
  startApp();
});

$("donorLoginForm").addEventListener("submit", e => {
  e.preventDefault();
  const name = $("donorLoginName").value.trim();
  const phone = $("donorLoginPhone").value.trim();
  if (normalizePhone(phone).length < 10) {
    showLoginError("Please enter a valid phone number (at least 10 digits).");
    return;
  }
  const existing = state.donors.find(d => normalizePhone(d.phone) === normalizePhone(phone));
  saveSession({ role: "donor", name: existing ? existing.name : name, phone: existing ? existing.phone : phone });
  startApp();
});

$("receiverLoginForm").addEventListener("submit", e => {
  e.preventDefault();
  const name = $("receiverLoginName").value.trim();
  const phone = $("receiverLoginPhone").value.trim();
  const area = $("receiverLoginArea").value;
  if (normalizePhone(phone).length < 10) {
    showLoginError("Please enter a valid phone number (at least 10 digits).");
    return;
  }
  saveSession({ role: "receiver", name, phone, area });
  startApp();
});

$("logoutBtn").addEventListener("click", () => {
  saveSession(null);
  undoSnapshot = null;
  editingDonorId = null;
  showLogin();
});

/* =====================================================================
   ACTIONS (every action checks permission)
   ===================================================================== */

window.adjustStock = function (stockId, delta) {
  if (!guard("stock:write")) return;
  const item = state.stock.find(s => s.id === stockId);
  if (!item) return;
  const nextUnits = Math.max(0, item.units + delta);
  const actualChange = nextUnits - item.units;
  if (actualChange === 0) return;

  recordUndoPoint();
  item.units = nextUnits;
  addHistoryEntry(
    "STOCK",
    `${item.blood} stock ${actualChange > 0 ? "+" + actualChange : actualChange} unit(s) at ${item.hospital}`,
    `Updated available ${item.blood} batch to ${item.units} unit(s).`
  );
  setNotice(`Updated ${item.blood} stock at ${item.hospital} (${item.units} unit(s) available).`);
  saveState();
  renderAll();
};

window.deleteStock = function (stockId) {
  if (!guard("stock:write")) return;
  const item = state.stock.find(s => s.id === stockId);
  if (!item) return;
  if (!window.confirm(`Delete the ${item.blood} batch at ${item.hospital} (${item.units} unit(s))?`)) return;

  recordUndoPoint();
  state.stock = state.stock.filter(s => s.id !== stockId);
  addHistoryEntry("STOCK", `Removed ${item.blood} batch at ${item.hospital}`, `${item.units} unit(s) removed from inventory.`);
  setNotice(`Removed ${item.blood} batch at ${item.hospital}.`);
  saveState();
  renderAll();
};

window.logDonation = function (donorId) {
  if (!guard("donor:manage")) return;
  const donor = state.donors.find(d => d.id === donorId);
  if (!donor) return;

  recordUndoPoint();
  donor.lastDonatedISO = new Date().toISOString();

  const targetStock =
    state.stock.find(s => s.blood === donor.blood && s.hospital === donor.sector) ||
    state.stock.find(s => s.blood === donor.blood);
  if (targetStock) {
    targetStock.units += 1;
  }

  addHistoryEntry(
    "DONATION",
    `${donor.name} (${donor.blood}) donated 1 unit`,
    `90-day cooldown started • ${donor.sector}${targetStock ? ` • ${targetStock.hospital} ${donor.blood} stock now ${targetStock.units}` : ""}`
  );
  setNotice(`Logged donation for ${donor.name} (${donor.blood}). 90-day cooldown active.`);
  saveState();
  renderAll();
};

window.deleteDonor = function (donorId) {
  if (!guard("donor:manage")) return;
  const donor = state.donors.find(d => d.id === donorId);
  if (!donor) return;
  if (!window.confirm(`Remove donor ${donor.name} (${donor.blood}) from the directory?`)) return;

  recordUndoPoint();
  state.donors = state.donors.filter(d => d.id !== donorId);
  addHistoryEntry("DONOR", `Removed donor ${donor.name} (${donor.blood})`, `Removed by ${session.name}.`);
  setNotice(`Removed donor ${donor.name}.`);
  saveState();
  renderAll();
};

window.fulfillWithCompatible = function (appealId, substituteBlood) {
  if (!guard("appeal:manage")) return;
  const appeal = state.appeals.find(a => a.id === appealId);
  if (!appeal || appeal.fulfilled) return;

  const allowed = COMPATIBLE_DONORS[appeal.blood] || [appeal.blood];
  if (!allowed.includes(substituteBlood)) return;

  const availableSub = getAvailableUnitsForBlood(substituteBlood);
  if (availableSub < appeal.units) {
    appeal.lastError = `Error: Only ${availableSub} unit(s) of compatible ${substituteBlood} available.`;
    renderAll();
    return;
  }

  recordUndoPoint();
  deductBloodUnits(substituteBlood, appeal.units, appeal.hospital);
  appeal.fulfilled = true;
  appeal.fulfilledWith = substituteBlood;
  appeal.lastError = "";

  addHistoryEntry(
    "APPEAL",
    `Fulfilled ${appeal.patient} (${appeal.blood}) using compatible ${substituteBlood}`,
    `${appeal.units} unit(s) of ${substituteBlood} deducted for ${appeal.hospital}`
  );
  setNotice(`Fulfilled ${appeal.patient} (${appeal.blood}) using compatible ${substituteBlood} stock.`);
  saveState();
  renderAll();
};

window.dismissCompatPrompt = function (appealId) {
  if (!guard("appeal:manage")) return;
  const appeal = state.appeals.find(a => a.id === appealId);
  if (!appeal) return;
  appeal.promptDismissed = true;
  saveState();
  renderAppeals();
};

window.markAppealFulfilled = function (appealId) {
  if (!guard("appeal:manage")) return;
  const appeal = state.appeals.find(a => a.id === appealId);
  if (!appeal || appeal.fulfilled) return;

  const availableUnits = getAvailableUnitsForBlood(appeal.blood);

  if (availableUnits < appeal.units) {
    const stockOptions = getCompatibleStockOptions(appeal.blood, appeal.units);

    if (stockOptions.length > 0) {
      appeal.promptDismissed = false;
      appeal.lastError = "";
      const summary = stockOptions.map(o => `${o.blood} (${o.units} unit(s))`).join(", ");
      const chosen = stockOptions[0];
      const accepted = window.confirm(
        `${appeal.blood} blood is finished/insufficient (${availableUnits}/${appeal.units} units).\n\n` +
        `Compatible blood for ${appeal.blood} is available: ${summary}.\n\n` +
        `Would you like to have ${chosen.blood} (${appeal.units} unit(s)) instead?`
      );
      if (accepted) {
        window.fulfillWithCompatible(appeal.id, chosen.blood);
        return;
      }
      saveState();
      renderAll();
      return;
    }

    appeal.lastError = availableUnits === 0
      ? `Error: ${appeal.blood} blood is currently out of stock (0 units available) and no compatible substitute units are in stock.`
      : `Error: Only ${availableUnits} of ${appeal.blood} unit(s) available in stock, but ${appeal.units} unit(s) are required.`;

    addHistoryEntry(
      "APPEAL",
      `Fulfillment blocked for ${appeal.patient} (${appeal.blood})`,
      `Needed ${appeal.units} unit(s), only ${availableUnits} available.`
    );
    saveState();
    renderAll();
    return;
  }

  recordUndoPoint();
  deductBloodUnits(appeal.blood, appeal.units, appeal.hospital);
  appeal.lastError = "";
  appeal.fulfilled = true;
  appeal.fulfilledWith = appeal.blood;

  addHistoryEntry(
    "APPEAL",
    `Fulfilled appeal: ${appeal.patient} (${appeal.blood})`,
    `${appeal.units} unit(s) deducted from blood bank stock • ${appeal.hospital}`
  );
  setNotice(`Fulfilled appeal for ${appeal.patient} (${appeal.units}x ${appeal.blood}).`);
  saveState();
  renderAll();
};

window.deleteAppeal = function (appealId) {
  const appeal = state.appeals.find(a => a.id === appealId);
  if (!appeal) return;

  const allowed =
    can("appeal:manage") ||
    (can("appeal:cancelOwn") && isMyAppeal(appeal) && !appeal.fulfilled);
  if (!allowed) {
    setNotice("Permission denied: you can cancel only your own open appeals.");
    return;
  }
  if (!window.confirm(`Remove the appeal for ${appeal.patient} (${appeal.units}x ${appeal.blood})?`)) return;

  recordUndoPoint();
  state.appeals = state.appeals.filter(a => a.id !== appealId);
  addHistoryEntry(
    "APPEAL",
    `Appeal removed: ${appeal.patient} (${appeal.blood})`,
    `${appeal.units} unit(s) at ${appeal.hospital} • removed by ${session.name}`
  );
  setNotice(`Removed appeal for ${appeal.patient}.`);
  saveState();
  renderAll();
};

window.copyAppealAlert = function (appealId) {
  const appeal = state.appeals.find(a => a.id === appealId);
  if (!appeal) return;

  const compat = (COMPATIBLE_DONORS[appeal.blood] || [appeal.blood]).join(", ");
  const text = [
    `URGENT BLOOD APPEAL — ${appeal.patient}`,
    `Blood Needed: ${appeal.units} unit(s) of ${appeal.blood} (Compatible: ${compat})`,
    `Location: ${appeal.hospital}`,
    `Contact: ${appeal.contact}`
  ].join("\n");

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      setNotice(`Copied appeal summary for ${appeal.patient} (${appeal.hospital}).`);
    });
  } else {
    setNotice(text);
  }
};

/* ---------------- Donor form (register / edit) ---------------- */

function todayLocalISODate() {
  return new Date().toLocaleDateString("en-CA");
}

window.openDonorForm = function (donorId) {
  if (!guard("donor:register")) return;

  let donor = null;
  if (donorId) {
    donor = state.donors.find(d => d.id === donorId) || null;
    if (!donor) return;
    if (!can("donor:manage") && !isMyDonor(donor)) {
      setNotice("Permission denied: you can edit only your own donor profile.");
      return;
    }
  } else if (session.role === "donor") {
    donor = getMyDonor(); // already registered -> edit instead of duplicating
  }

  editingDonorId = donor ? donor.id : null;
  const form = $("donorForm");
  form.reset();
  $("donorScreeningError").classList.add("hidden");
  $("donorLastDonated").max = todayLocalISODate();

  if (donor) {
    $("donorName").value = donor.name;
    $("donorBlood").value = donor.blood;
    $("donorSector").value = donor.sector;
    $("donorPhone").value = donor.phone;
    if (donor.age != null) $("donorAge").value = donor.age;
    if (donor.weight != null) $("donorWeight").value = donor.weight;
    $("donorLastDonated").value = donor.lastDonatedISO
      ? new Date(donor.lastDonatedISO).toLocaleDateString("en-CA")
      : "";
  } else if (session.role === "donor") {
    $("donorName").value = session.name;
    $("donorPhone").value = session.phone;
  }

  // A donor can never change the phone number their profile is tied to
  $("donorPhone").readOnly = session.role === "donor";

  $("donorFormTitle").textContent = donor ? `Edit Donor — ${donor.name}` : "Register Donor";
  $("donorSubmitBtn").textContent = donor
    ? "Re-verify Eligibility & Save Changes"
    : "Verify Eligibility & Register Donor";

  const panel = $("donorFormPanel");
  panel.classList.remove("hidden");
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
};

function closeDonorForm() {
  editingDonorId = null;
  $("donorFormPanel").classList.add("hidden");
  $("donorScreeningError").classList.add("hidden");
}

/* ---------------- Printable, Human-Readable History Report ---------------- */

function buildPrintableHistoryHTML() {
  const generatedAt = formatTimeLabel(new Date().toISOString());
  const totalUnits = state.stock.reduce((sum, s) => sum + s.units, 0);
  const eligibleDonors = state.donors.filter(d => getCooldownStatus(d.lastDonatedISO).eligible).length;

  const stockRows = state.stock
    .map(s => `
        <tr>
          <td><strong>${escapeHTML(s.blood)}</strong></td>
          <td>${escapeHTML(s.hospital)}</td>
          <td>${s.units} unit(s)</td>
          <td>${s.units === 0 ? "Out of Stock" : s.units <= 2 ? "Low Stock" : "Available"}</td>
        </tr>
      `)
    .join("");

  const historyRows = state.history
    .map((h, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td>${escapeHTML(formatTimeLabel(h.timestampISO))}</td>
          <td><span class="tag">${escapeHTML(h.category)}</span></td>
          <td><strong>${escapeHTML(h.title)}</strong><br/><span class="muted">${escapeHTML(h.detail)}</span></td>
        </tr>
      `)
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>PakBlood Activity &amp; Stock Audit Report</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; margin: 28px; line-height: 1.45; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e11d48; padding-bottom: 12px; margin-bottom: 18px; }
    h1 { margin: 0; font-size: 22px; color: #9f1239; }
    h2 { font-size: 15px; margin: 20px 0 8px; text-transform: uppercase; letter-spacing: 0.04em; color: #334155; }
    .muted { color: #475569; font-size: 12px; }
    .summary { display: flex; gap: 16px; margin-bottom: 16px; flex-wrap: wrap; }
    .box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; min-width: 150px; }
    .box strong { display: block; font-size: 18px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 16px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; }
    .tag { display: inline-block; padding: 2px 7px; border-radius: 999px; background: #fee2e2; color: #9f1239; font-size: 11px; font-weight: 700; }
    .print-bar { margin-bottom: 16px; }
    .print-btn { background: #e11d48; color: #fff; border: none; padding: 8px 14px; border-radius: 6px; font-weight: 600; cursor: pointer; }
    @media print { .print-bar { display: none; } body { margin: 12mm; } }
  </style>
</head>
<body>
  <div class="print-bar">
    <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="header">
    <div>
      <h1>PakBlood — Blood Bank &amp; Donor Audit Report</h1>
      <div class="muted">Rawalpindi &amp; Islamabad Twin Cities Blood Coordination Network</div>
    </div>
    <div class="muted">Generated: ${escapeHTML(generatedAt)}<br/>By: ${escapeHTML(session?.name || "")}</div>
  </div>

  <div class="summary">
    <div class="box"><strong>${totalUnits}</strong><span class="muted">Total Stock Units</span></div>
    <div class="box"><strong>${eligibleDonors} / ${state.donors.length}</strong><span class="muted">Eligible Donors</span></div>
    <div class="box"><strong>${state.appeals.filter(a => !a.fulfilled).length}</strong><span class="muted">Open Appeals</span></div>
    <div class="box"><strong>${state.history.length}</strong><span class="muted">Logged Events</span></div>
  </div>

  <h2>1. Blood Bank Activity &amp; Transfusion History</h2>
  <table>
    <thead>
      <tr>
        <th style="width:40px">#</th>
        <th style="width:155px">Date &amp; Time</th>
        <th style="width:100px">Category</th>
        <th>Event Details</th>
      </tr>
    </thead>
    <tbody>${historyRows}</tbody>
  </table>

  <h2>2. Current Blood Stock Snapshot</h2>
  <table>
    <thead>
      <tr>
        <th style="width:90px">Group</th>
        <th>Hospital / Blood Bank</th>
        <th style="width:110px">Available</th>
        <th style="width:110px">Status</th>
      </tr>
    </thead>
    <tbody>${stockRows}</tbody>
  </table>
</body>
</html>`;
}

/* ---------------- WHO / International Donor Screening Gate --------------- */

function evaluateDonorEligibility({ age, weight, recentIllness, chronicIssue }) {
  const reasons = [];

  if (!Number.isFinite(age) || age < 18 || age > 65) {
    reasons.push(`Age ${age} is outside international whole-blood donor limits (must be 18–65 years).`);
  }

  if (!Number.isFinite(weight) || weight < 50) {
    reasons.push(`Weight ${weight} kg is below the WHO 50 kg minimum safety threshold.`);
  }

  if (chronicIssue === "HEPATITIS_HIV") {
    reasons.push("Permanent deferral under international blood safety standards: Hepatitis B/C, HIV, or Syphilis history.");
  } else if (chronicIssue === "HEART_CANCER") {
    reasons.push("Permanent medical deferral: Serious cardiovascular disease, malignancy, or bleeding disorder.");
  } else if (chronicIssue === "LOW_HB_PREGNANCY") {
    reasons.push("Temporary deferral: Severe anemia (low hemoglobin) or pregnancy/postpartum recovery period.");
  }

  if (recentIllness === "DENGUE") {
    reasons.push("Temporary deferral: Dengue fever requires at least 28 days of full symptom-free recovery before donation.");
  } else if (recentIllness === "MALARIA_TYPHOID") {
    reasons.push("Temporary deferral: Recent malaria, typhoid, fever, or antibiotic course requires medical clearance after recovery.");
  } else if (recentIllness === "SURGERY_TATTOO") {
    reasons.push("Temporary 6–12 month deferral: Recent major surgery, transfusion, tattoo, or piercing.");
  }

  return { eligible: reasons.length === 0, reasons };
}

/* =====================================================================
   EVENT LISTENERS
   ===================================================================== */

$("recipientBlood").addEventListener("change", () => {
  renderStock();
  renderDonors();
});

$("sectorFilter").addEventListener("change", () => {
  renderStock();
  renderDonors();
});

$("onlyEligibleCheck").addEventListener("change", renderDonors);

$("toggleStockFormBtn").addEventListener("click", () => {
  if (!guard("stock:write")) return;
  $("stockForm").classList.toggle("hidden");
});

$("stockForm").addEventListener("submit", e => {
  e.preventDefault();
  if (!guard("stock:write")) return;

  const blood = $("stockBlood").value;
  const units = Number($("stockUnits").value);
  const hospital = $("stockHospital").value;

  if (!Number.isFinite(units) || units < 1) return;

  recordUndoPoint();
  const existing = state.stock.find(s => s.blood === blood && s.hospital === hospital);
  if (existing) {
    existing.units += units;
  } else {
    state.stock.push({ id: "s" + Date.now(), blood, units, hospital });
  }

  addHistoryEntry(
    "STOCK",
    `Added +${units} unit(s) of ${blood} at ${hospital}`,
    "New blood bank batch recorded in inventory."
  );
  setNotice(`Added +${units} unit(s) of ${blood} at ${hospital}.`);

  e.target.reset();
  e.target.classList.add("hidden");
  saveState();
  renderAll();
});

$("toggleDonorFormBtn").addEventListener("click", () => window.openDonorForm());
$("closeDonorFormBtn").addEventListener("click", closeDonorForm);

$("donorForm").addEventListener("submit", e => {
  e.preventDefault();
  if (!guard("donor:register")) return;

  const name = $("donorName").value.trim();
  const blood = $("donorBlood").value;
  const sector = $("donorSector").value;
  const phone = $("donorPhone").value.trim();
  const age = Number($("donorAge").value);
  const weight = Number($("donorWeight").value);
  const recentIllness = $("donorRecentIllness").value;
  const chronicIssue = $("donorChronicIssue").value;
  const errBox = $("donorScreeningError");

  const showError = msg => {
    errBox.textContent = msg;
    errBox.classList.remove("hidden");
  };

  if (!name || !phone) {
    showError("Please enter donor name and phone number.");
    return;
  }

  const screening = evaluateDonorEligibility({ age, weight, recentIllness, chronicIssue });
  if (!screening.eligible) {
    showError(`Not Eligible: ${screening.reasons.join(" ")}`);
    return;
  }

  const isEdit = Boolean(editingDonorId);
  const existing = isEdit ? state.donors.find(d => d.id === editingDonorId) : null;

  if (isEdit && !existing) {
    showError("This donor no longer exists.");
    return;
  }
  if (isEdit && !can("donor:manage") && !isMyDonor(existing)) {
    showError("You can edit only your own donor profile.");
    return;
  }
  if (!isEdit && session.role === "donor" && getMyDonor()) {
    showError("You are already registered. Use 'Edit my details' instead.");
    return;
  }

  const dup = state.donors.find(
    d => normalizePhone(d.phone) === normalizePhone(phone) && d.id !== editingDonorId
  );
  if (dup) {
    showError("A donor with this phone number is already registered.");
    return;
  }

  errBox.classList.add("hidden");
  recordUndoPoint();

  let lastDonatedISO = existing ? existing.lastDonatedISO : null;
  if (can("donor:manage")) {
    const dateVal = $("donorLastDonated").value;
    lastDonatedISO = dateVal ? new Date(dateVal + "T00:00:00").toISOString() : null;
  }

  if (isEdit) {
    Object.assign(existing, { name, blood, sector, phone, age, weight, lastDonatedISO });
    addHistoryEntry(
      "DONOR",
      `Updated donor profile: ${name} (${blood})`,
      `${sector} • Age: ${age} yrs • Weight: ${weight} kg • Edited by ${session.name}`
    );
    setNotice(`Saved changes for ${name}.`);
    if (session.role === "donor") saveSession({ ...session, name, phone });
  } else {
    state.donors.unshift({
      id: "D-" + Date.now(),
      name,
      blood,
      sector,
      phone,
      age,
      weight,
      lastDonatedISO
    });
    addHistoryEntry(
      "DONOR",
      `Registered verified donor ${name} (${blood})`,
      `${sector} • Age: ${age} yrs • Weight: ${weight} kg • Registered by ${session.name}`
    );
    setNotice(`Registered verified donor ${name} (${blood}).`);
    if (session.role === "donor") saveSession({ ...session, name });
  }

  closeDonorForm();
  applyRole();
  saveState();
  renderAll();
});

$("appealForm").addEventListener("submit", e => {
  e.preventDefault();
  if (!guard("appeal:create")) return;

  const patient = $("patientLabel").value.trim();
  const blood = $("appealBlood").value;
  const units = Number($("appealUnits").value);
  const hospital = $("appealHospital").value;
  const reason = $("appealReason").value.trim();
  const contact = $("appealContact").value.trim();

  if (!patient || !contact) {
    setNotice("Please enter the patient / case title and a contact number.");
    return;
  }
  if (!Number.isFinite(units) || units < 1) {
    setNotice("Please enter at least 1 unit for the urgent appeal.");
    return;
  }

  recordUndoPoint();
  state.appeals.unshift({
    id: "A-" + Date.now(),
    patient,
    blood,
    units,
    hospital,
    reason,
    contact,
    fulfilled: false,
    promptDismissed: false,
    createdBy: session.name,
    createdByRole: session.role,
    createdByPhone: session.role === "receiver" ? normalizePhone(session.phone) : "",
    createdAtISO: new Date().toISOString()
  });

  addHistoryEntry(
    "APPEAL",
    `Urgent appeal: ${units} unit(s) ${blood} for ${patient}`,
    `${hospital}${reason ? ` • ${reason}` : ""} • Contact: ${contact} • Posted by ${session.name} (${session.role})`
  );
  setNotice(`Posted urgent appeal for ${units} unit(s) of ${blood} at ${hospital}.`);

  e.target.reset();
  applyRole(); // re-applies prefilled contact / hospital
  saveState();
  renderAll();
});

$("historyFilterPills").addEventListener("click", e => {
  const btn = e.target.closest(".pill-btn");
  if (!btn) return;
  activeHistoryFilter = btn.dataset.filter;
  document.querySelectorAll("#historyFilterPills .pill-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.filter === activeHistoryFilter);
  });
  renderHistory();
});

$("undoBtn").addEventListener("click", () => {
  if (!guard("admin:tools")) return;
  if (!undoSnapshot) return;
  state = normalizeState(JSON.parse(undoSnapshot));
  undoSnapshot = null;
  $("undoBtn").disabled = true;
  setNotice("Undid the last action.");
  saveState();
  renderAll();
});

$("exportBtn").addEventListener("click", () => {
  if (!guard("admin:tools")) return;
  const reportHTML = buildPrintableHistoryHTML();

  const blob = new Blob([reportHTML], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `pakblood-history-report-${new Date().toISOString().slice(0, 10)}.html`;
  link.click();
  URL.revokeObjectURL(url);

  const printWin = window.open("", "_blank");
  if (printWin) {
    printWin.document.open();
    printWin.document.write(reportHTML);
    printWin.document.close();
  }

  setNotice("Downloaded printable history report (.html) and opened print/PDF view.");
});

$("resetDemoBtn").addEventListener("click", () => {
  if (!guard("admin:tools")) return;
  if (!window.confirm("Reset ALL data (stock, donors, appeals, history) back to the demo data?")) return;

  activeHistoryFilter = "ALL";
  undoSnapshot = null;
  $("undoBtn").disabled = true;
  document.querySelectorAll("#historyFilterPills .pill-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.filter === "ALL");
  });
  state = normalizeState(DEFAULT_DATA);
  setNotice("Demo data restored.");
  saveState();
  renderAll();
});

/* ---------------- Inter-hospital actions ---------------- */

$("networkForm").addEventListener("input", renderNetwork);

$("networkForm").addEventListener("submit", e => {
  e.preventDefault();
  if (!guard("hospital:network")) return;

  const blood = $("networkBlood").value;
  const units = Number($("networkUnits").value);
  const patient = $("networkPatient").value.trim();
  const note = $("networkNote").value.trim();
  const target = $("networkTarget").value || "ALL";

  if (!patient || !Number.isFinite(units) || units < 1) {
    setNotice("Please enter the patient / case and at least 1 unit.");
    return;
  }

  recordUndoPoint();
  state.hospitalRequests.unshift({
    id: "R-" + Date.now(),
    fromHospital: session.name,
    toHospital: target,
    blood,
    units,
    patient,
    note,
    resolved: false,
    createdAtISO: new Date().toISOString()
  });

  addHistoryEntry(
    "NETWORK",
    `Urgent request to ${target === "ALL" ? "all hospitals" : target}: ${units} unit(s) ${blood}`,
    `${patient}${note ? ` • ${note}` : ""} • From ${session.name}`
  );
  setNotice(`Urgent request sent to ${target === "ALL" ? "all other hospitals" : target}.`);

  $("networkPatient").value = "";
  $("networkNote").value = "";
  saveState();
  renderAll();
});

window.logHospitalContact = function (hospital, blood, units) {
  if (!can("hospital:network")) return;
  addHistoryEntry(
    "NETWORK",
    `${session.name} contacted ${hospital}`,
    `Asked for ${units} unit(s) of ${blood} via call / WhatsApp.`
  );
  saveState();
  renderHistory();
  renderStats();
};

window.editHospitalContact = function (hospital) {
  if (!guard("hospital:network")) return;
  const current = state.hospitalContacts[hospital] || "";
  const next = window.prompt(`Blood bank phone number for ${hospital}:`, current);
  if (next === null) return;
  const value = next.trim();
  if (value && normalizePhone(value).length < 7) {
    setNotice("Please enter a valid phone number.");
    return;
  }
  recordUndoPoint();
  state.hospitalContacts[hospital] = value;
  setNotice(`Updated blood bank number for ${hospital}.`);
  saveState();
  renderAll();
};

window.resolveHospitalRequest = function (requestId) {
  if (!guard("hospital:network")) return;
  const req = state.hospitalRequests.find(r => r.id === requestId);
  if (!req || req.resolved) return;
  const involved =
    req.fromHospital === session.name || req.toHospital === "ALL" || req.toHospital === session.name;
  if (!involved) {
    setNotice("Permission denied: this request is not for your hospital.");
    return;
  }
  recordUndoPoint();
  req.resolved = true;
  req.resolvedBy = session.name;
  addHistoryEntry(
    "NETWORK",
    `Request resolved: ${req.units} unit(s) ${req.blood} (${req.fromHospital})`,
    `Marked resolved by ${session.name}.`
  );
  setNotice("Request marked as resolved.");
  saveState();
  renderAll();
};

/* ---------------- Start ---------------- */
subscribeToLiveBoard();
if (session) {
  startApp();
} else {
  showLogin();
}
