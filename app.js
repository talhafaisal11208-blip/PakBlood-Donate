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

const STORAGE_KEY = "pakblood_hackathon_v4";
const COOLDOWN_DAYS = 90;

// Recipient blood group -> medically compatible red-cell donor blood groups
// O- donates to all 8 groups; AB- receives all Rh-negative groups (O-, A-, B-, AB-); AB+ receives all 8 groups.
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
    { id: "d1", name: "Bilal Ahmed", blood: "O-", sector: "I-12 / NUTECH Area", phone: "0301-5123490", lastDonatedISO: daysAgoISO(120) },
    { id: "d2", name: "Usman Farooq", blood: "B+", sector: "PIMS Hospital (G-8)", phone: "0333-8841209", lastDonatedISO: daysAgoISO(105) },
    { id: "d3", name: "Ayesha Siddiqui", blood: "A+", sector: "Shifa International (H-8)", phone: "0321-4490123", lastDonatedISO: daysAgoISO(22) },
    { id: "d4", name: "Zainab Raza", blood: "O+", sector: "Holy Family Hospital", phone: "0345-7712398", lastDonatedISO: daysAgoISO(140) },
    { id: "d5", name: "Hamza Kamran", blood: "AB-", sector: "CMH Rawalpindi", phone: "0315-6091827", lastDonatedISO: daysAgoISO(48) },
    { id: "d6", name: "Saad Mahmood", blood: "A-", sector: "Bahria Town Phase 7", phone: "0300-9182736", lastDonatedISO: daysAgoISO(96) }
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

let activeHistoryFilter = "ALL";

let state = loadCachedState();
let undoSnapshot = null;
let noticeMessage = "";

function loadCachedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : structuredClone(DEFAULT_DATA);
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

async function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  try {
    await setDoc(BOARD_DOC_REF, {
      ...state,
      updatedAtISO: new Date().toISOString()
    });
  } catch (err) {
    console.error("Firestore sync error:", err);
    setNotice("Saved locally; could not reach cloud database right now.");
    renderStats();
  }
}

function subscribeToLiveBoard() {
  onSnapshot(
    BOARD_DOC_REF,
    async (snap) => {
      if (snap.exists()) {
        const remote = snap.data();
        state = {
          stock: Array.isArray(remote.stock) ? remote.stock : structuredClone(DEFAULT_DATA.stock),
          donors: Array.isArray(remote.donors) ? remote.donors : structuredClone(DEFAULT_DATA.donors),
          appeals: Array.isArray(remote.appeals) ? remote.appeals : structuredClone(DEFAULT_DATA.appeals),
          history: Array.isArray(remote.history) ? remote.history : structuredClone(DEFAULT_DATA.history)
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        renderAll();
      } else {
        await setDoc(BOARD_DOC_REF, {
          ...state,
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
  const undoBtn = document.getElementById("undoBtn");
  if (undoBtn) undoBtn.disabled = false;
}

function setNotice(msg) {
  noticeMessage = msg;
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
  const msPerDay = 1000 * 60 * 60 * 24;
  const elapsed = Math.floor((Date.now() - new Date(lastDonatedISO).getTime()) / msPerDay);
  const remaining = Math.max(0, COOLDOWN_DAYS - elapsed);
  return {
    eligible: remaining === 0,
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

// Finds compatible blood types (other than the exact requested type) that have enough units in stock
function getCompatibleStockOptions(neededBlood, requiredUnits) {
  const allowed = COMPATIBLE_DONORS[neededBlood] || [neededBlood];
  return allowed
    .filter(group => group !== neededBlood)
    .map(group => ({
      blood: group,
      units: getAvailableUnitsForBlood(group)
    }))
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
  batches.sort((a, b) => (a.hospital === preferredHospital ? -1 : b.hospital === preferredHospital ? 1 : 0));

  for (const batch of batches) {
    if (remaining <= 0) break;
    const take = Math.min(batch.units, remaining);
    batch.units -= take;
    remaining -= take;
  }
  return remaining === 0;
}

function renderStats() {
  const eligibleCount = state.donors.filter(d => getCooldownStatus(d.lastDonatedISO).eligible).length;
  const totalStockUnits = state.stock.reduce((sum, s) => sum + s.units, 0);
  const openAppeals = state.appeals.filter(a => !a.fulfilled).length;
  const historyEvents = state.history.length;

  const noticeHTML = noticeMessage
    ? `<div class="toast-notice" style="grid-column: 1 / -1;">${escapeHTML(noticeMessage)}</div>`
    : "";

  document.getElementById("statsBar").innerHTML = `
    ${noticeHTML}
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
      <div class="stat-value" style="color:#7dd3fc">${historyEvents}</div>
      <div class="stat-label">History Log Entries</div>
    </div>
  `;
}

function renderStock() {
  const recipient = document.getElementById("recipientBlood").value;
  const sector = document.getElementById("sectorFilter").value;
  const compatibleSet = recipient === "ALL" ? null : COMPATIBLE_DONORS[recipient];

  const filteredStock = state.stock.filter(item => {
    const compatOk = !compatibleSet || compatibleSet.includes(item.blood);
    const sectorOk = sector === "ALL" || item.hospital === sector;
    return compatOk && sectorOk;
  });

  const grid = document.getElementById("stockGrid");
  if (!filteredStock.length) {
    grid.innerHTML = `<p class="hint">No blood stock batches match this hospital/blood filter.</p>`;
    return;
  }

  grid.innerHTML = filteredStock.map(item => {
    const isCritical = item.units <= 2;
    const isHighlighted = Boolean(compatibleSet && compatibleSet.includes(item.blood) && item.units > 0);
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
        <div class="stock-actions">
          <button class="btn btn-outline" onclick="adjustStock('${escapeHTML(item.id)}', -1)" ${item.units === 0 ? "disabled" : ""}>-1</button>
          <button class="btn btn-small" onclick="adjustStock('${escapeHTML(item.id)}', 1)">+1 Unit</button>
        </div>
      </div>
    `;
  }).join("");
}

function renderAppeals() {
  const container = document.getElementById("appealsList");
  if (!state.appeals.length) {
    container.innerHTML = `<p class="hint">No hospital appeals logged yet.</p>`;
    return;
  }

  container.innerHTML = state.appeals.map(appeal => {
    const availUnits = getAvailableUnitsForBlood(appeal.blood);
    const hasEnoughDirect = availUnits >= appeal.units;

    let compatibilityPromptHTML = "";
    let fallbackDonorsHTML = "";

    if (!appeal.fulfilled && !hasEnoughDirect) {
      const stockOptions = getCompatibleStockOptions(appeal.blood, appeal.units);

      if (stockOptions.length > 0 && !appeal.promptDismissed) {
        const optionLabels = stockOptions
          .map(opt => `<strong>${escapeHTML(opt.blood)}</strong> (${opt.units} unit(s) available)`)
          .join(", ");

        const buttonsHTML = stockOptions
          .map(
            opt => `<button class="btn btn-success btn-small" onclick="fulfillWithCompatible('${escapeHTML(appeal.id)}', '${escapeHTML(opt.blood)}')">
                      Yes, Use ${escapeHTML(opt.blood)} Stock
                    </button>`
          )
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
              <button class="btn btn-outline btn-small" onclick="dismissCompatPrompt('${escapeHTML(appeal.id)}')">
                No, Keep Waiting
              </button>
            </div>
          </div>
        `;
      }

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
          </div>
        </div>
        <div class="appeal-actions">
          <button class="btn btn-outline" onclick="copyAppealAlert('${escapeHTML(appeal.id)}')">Copy Alert</button>
          ${appeal.fulfilled
        ? `<span class="status-tag status-eligible">Fulfilled (${escapeHTML(appeal.fulfilledWith || appeal.blood)})</span>`
        : `<button class="btn btn-success" onclick="markAppealFulfilled('${escapeHTML(appeal.id)}')">Mark Fulfilled</button>`
      }
        </div>
        ${compatibilityPromptHTML}
        ${fallbackDonorsHTML}
        ${!appeal.fulfilled && appeal.lastError
        ? `<div class="error-banner">${escapeHTML(appeal.lastError)}</div>`
        : ""
      }
      </div>
    `;
  }).join("");
}

function renderDonors() {
  const recipient = document.getElementById("recipientBlood").value;
  const sector = document.getElementById("sectorFilter").value;
  const onlyEligible = document.getElementById("onlyEligibleCheck").checked;
  const banner = document.getElementById("compatibilityBanner");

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

  const grid = document.getElementById("donorsGrid");
  if (!filtered.length) {
    grid.innerHTML = `<p class="hint">No donors match the current filter combination.</p>`;
    return;
  }

  grid.innerHTML = filtered.map(donor => {
    const status = getCooldownStatus(donor.lastDonatedISO);
    return `
      <div class="donor-card ${status.eligible ? "" : "locked"}">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <span class="blood-pill">${escapeHTML(donor.blood)}</span>
            <span class="status-tag ${status.eligible ? "status-eligible" : "status-locked"}">
              ${status.eligible ? "Eligible Now" : `Cooldown: ${status.remaining}d left (until ${status.unlockDate})`}
            </span>
          </div>
          <strong>${escapeHTML(donor.name)}</strong>
          <div class="hint">${escapeHTML(donor.sector)}</div>
          <div class="hint">Phone: ${escapeHTML(donor.phone)}</div>
          ${status.eligible
        ? ""
        : `<div class="cooldown-bar"><div class="cooldown-fill" style="width:${status.progressPct}%"></div></div>`
      }
        </div>
        <div>
          ${status.eligible
        ? `<button class="btn btn-warn full-width" onclick="logDonation('${escapeHTML(donor.id)}')">Log Donation (+1 Stock &amp; Lock 90d)</button>`
        : `<button class="btn btn-outline full-width" disabled>Locked for Safety (${status.elapsed}/90d)</button>`
      }
        </div>
      </div>
    `;
  }).join("");
}

function renderHistory() {
  const container = document.getElementById("historyList");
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

window.adjustStock = function (stockId, delta) {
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

window.logDonation = function (donorId) {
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

window.fulfillWithCompatible = function (appealId, substituteBlood) {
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
  const appeal = state.appeals.find(a => a.id === appealId);
  if (!appeal) return;
  appeal.promptDismissed = true;
  saveState();
  renderAppeals();
};

window.markAppealFulfilled = function (appealId) {
  const appeal = state.appeals.find(a => a.id === appealId);
  if (!appeal || appeal.fulfilled) return;

  const availableUnits = getAvailableUnitsForBlood(appeal.blood);

  if (availableUnits < appeal.units) {
    const stockOptions = getCompatibleStockOptions(appeal.blood, appeal.units);

    if (stockOptions.length > 0) {
      // Re-open the inline prompt AND show a browser confirm prompt if the user wants immediate 1-click acceptance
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
      renderStats();
    });
  } else {
    setNotice(text);
    renderStats();
  }
};

/* ---------------- Printable, Human-Readable History Report ---------------- */

function buildPrintableHistoryHTML() {
  const generatedAt = formatTimeLabel(new Date().toISOString());
  const totalUnits = state.stock.reduce((sum, s) => sum + s.units, 0);
  const eligibleDonors = state.donors.filter(d => getCooldownStatus(d.lastDonatedISO).eligible).length;

  const stockRows = state.stock
    .map(
      s => `
        <tr>
          <td><strong>${escapeHTML(s.blood)}</strong></td>
          <td>${escapeHTML(s.hospital)}</td>
          <td>${s.units} unit(s)</td>
          <td>${s.units === 0 ? "Out of Stock" : s.units <= 2 ? "Low Stock" : "Available"}</td>
        </tr>
      `
    )
    .join("");

  const historyRows = state.history
    .map(
      (h, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td>${escapeHTML(formatTimeLabel(h.timestampISO))}</td>
          <td><span class="tag">${escapeHTML(h.category)}</span></td>
          <td><strong>${escapeHTML(h.title)}</strong><br/><span class="muted">${escapeHTML(h.detail)}</span></td>
        </tr>
      `
    )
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
    <div class="muted">Generated: ${escapeHTML(generatedAt)}</div>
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

function renderAll() {
  renderStats();
  renderStock();
  renderAppeals();
  renderDonors();
  renderHistory();
}
/* ---------------- WHO / International Donor Screening Gate --------------- */

function evaluateDonorEligibility({ age, weight, recentIllness, chronicIssue }) {
  const reasons = [];

  if (!Number.isFinite(age) || age < 18 || age > 65) {
    reasons.push(
      `Age ${age} is outside international whole-blood donor limits (must be 18–65 years).`
    );
  }

  if (!Number.isFinite(weight) || weight < 50) {
    reasons.push(
      `Weight ${weight} kg is below the WHO 50 kg minimum safety threshold.`
    );
  }

  if (chronicIssue === "HEPATITIS_HIV") {
    reasons.push(
      "Permanent deferral under international blood safety standards: Hepatitis B/C, HIV, or Syphilis history."
    );
  } else if (chronicIssue === "HEART_CANCER") {
    reasons.push(
      "Permanent medical deferral: Serious cardiovascular disease, malignancy, or bleeding disorder."
    );
  } else if (chronicIssue === "LOW_HB_PREGNANCY") {
    reasons.push(
      "Temporary deferral: Severe anemia (low hemoglobin) or pregnancy/postpartum recovery period."
    );
  }

  if (recentIllness === "DENGUE") {
    reasons.push(
      "Temporary deferral: Dengue fever requires at least 28 days of full symptom-free recovery before donation."
    );
  } else if (recentIllness === "MALARIA_TYPHOID") {
    reasons.push(
      "Temporary deferral: Recent malaria, typhoid, fever, or antibiotic course requires medical clearance after recovery."
    );
  } else if (recentIllness === "SURGERY_TATTOO") {
    reasons.push(
      "Temporary 6–12 month deferral: Recent major surgery, transfusion, tattoo, or piercing."
    );
  }

  return {
    eligible: reasons.length === 0,
    reasons
  };
}

// Event Listeners
document.getElementById("recipientBlood").addEventListener("change", () => {
  renderStock();
  renderDonors();
});

document.getElementById("sectorFilter").addEventListener("change", () => {
  renderStock();
  renderDonors();
});

document.getElementById("onlyEligibleCheck").addEventListener("change", renderDonors);

document.getElementById("toggleStockFormBtn").addEventListener("click", () => {
  document.getElementById("stockForm").classList.toggle("hidden");
});

document.getElementById("stockForm").addEventListener("submit", e => {
  e.preventDefault();
  const blood = document.getElementById("stockBlood").value;
  const units = Number(document.getElementById("stockUnits").value);
  const hospital = document.getElementById("stockHospital").value;

  if (!Number.isFinite(units) || units < 1) return;

  recordUndoPoint();
  const existing = state.stock.find(s => s.blood === blood && s.hospital === hospital);
  if (existing) {
    existing.units += units;
  } else {
    state.stock.push({
      id: "s" + Date.now(),
      blood,
      units,
      hospital
    });
  }

  addHistoryEntry(
    "STOCK",
    `Added +${units} unit(s) of ${blood} at ${hospital}`,
    `New blood bank batch recorded in inventory.`
  );
  setNotice(`Added +${units} unit(s) of ${blood} at ${hospital}.`);

  e.target.reset();
  e.target.classList.add("hidden");
  saveState();
  renderAll();
});

document.getElementById("toggleDonorFormBtn")?.addEventListener("click", () => {
  const form = document.getElementById("donorForm");
  const errBox = document.getElementById("donorScreeningError");
  form?.classList.toggle("hidden");
  if (errBox) {
    errBox.textContent = "";
    errBox.classList.add("hidden");
  }
});


const donorFormEl = document.getElementById("donorForm");
if (donorFormEl) {
  donorFormEl.addEventListener("submit", (e) => {
    e.preventDefault();

    const name = document.getElementById("donorName")?.value.trim() || "";
    const bloodGroup =
      (document.getElementById("donorBloodGroup") || document.getElementById("donorBlood"))?.value ||
      "O+";
    const hospital =
      (document.getElementById("donorHospital") || document.getElementById("donorSector"))?.value ||
      "PIMS Hospital (G-8)";
    const phone = document.getElementById("donorPhone")?.value.trim() || "";
    const age = Number(document.getElementById("donorAge")?.value);
    const weight = Number(document.getElementById("donorWeight")?.value);
    const recentIllness = document.getElementById("donorRecentIllness")?.value || "NONE";
    const chronicIssue = document.getElementById("donorChronicIssue")?.value || "NONE";
    if (!name || !phone) {
      setNotice("Please enter donor name and phone number.");
      renderStats();
      return;
    }

    const screening = evaluateDonorEligibility({ age, weight, recentIllness, chronicIssue });
    const errBox = document.getElementById("donorScreeningError");

    if (!screening.eligible) {
      const reasonText =
        Array.isArray(screening.reasons) && screening.reasons.length
          ? screening.reasons.join(" ")
          : "Donor does not meet WHO eligibility criteria (Age 18–65, Weight ≥ 50 kg, and no recent illness or chronic deferral conditions).";

      if (errBox) {
        errBox.textContent = `Not Eligible: ${reasonText}`;
        errBox.classList.remove("hidden");
      }
      setNotice(`Not Eligible: ${reasonText}`);
      renderStats();
      return;
    }


    recordUndoPoint();
    state.donors.unshift({
      id: "D-" + Date.now(),
      name,
      bloodGroup,
      hospital,
      phone,
      age,
      weight,
      lastDonationISO: null
    });

    addHistoryEntry(
      "DONOR",
      `Registered verified donor ${name} (${bloodGroup})`,
      `Assigned hospital: ${hospital} • Age: ${age} yrs • Weight: ${weight} kg`
    );
    setNotice(`Registered verified donor ${name} (${bloodGroup}).`);
    donorFormEl.reset();
    donorFormEl.classList.add("hidden");
    saveState();
    renderAll();
  });
}

document.getElementById("historyFilterPills").addEventListener("click", e => {
  const btn = e.target.closest(".pill-btn");
  if (!btn) return;
  activeHistoryFilter = btn.dataset.filter;
  document.querySelectorAll("#historyFilterPills .pill-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.filter === activeHistoryFilter);
  });
  renderHistory();
});

document.getElementById("undoBtn").addEventListener("click", () => {
  if (!undoSnapshot) return;
  state = JSON.parse(undoSnapshot);
  undoSnapshot = null;
  document.getElementById("undoBtn").disabled = true;
  setNotice("Undid the last action.");
  saveState();
  renderAll();
});

document.getElementById("exportBtn").addEventListener("click", () => {
  const reportHTML = buildPrintableHistoryHTML();

  // 1. Download a clean, double-clickable printable HTML report file
  const blob = new Blob([reportHTML], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `pakblood-history-report-${new Date().toISOString().slice(0, 10)}.html`;
  link.click();
  URL.revokeObjectURL(url);

  // 2. Also open print preview window if browser popups are allowed so user can Print / Save as PDF immediately
  const printWin = window.open("", "_blank");
  if (printWin) {
    printWin.document.open();
    printWin.document.write(reportHTML);
    printWin.document.close();
  }

  setNotice("Downloaded printable history report (.html) and opened print/PDF view.");
  renderStats();
});

document.getElementById("resetDemoBtn").addEventListener("click", () => {
  activeHistoryFilter = "ALL";
  undoSnapshot = null;
  noticeMessage = "";
  document.getElementById("undoBtn").disabled = true;
  document.querySelectorAll("#historyFilterPills .pill-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.filter === "ALL");
  });
  state = structuredClone(DEFAULT_DATA);
  saveState();
  renderAll();
});
const appealFormEl = document.getElementById("appealForm");
if (appealFormEl) {
  appealFormEl.addEventListener("submit", (e) => {
    e.preventDefault();

    const blood =
      (document.getElementById("appealBlood") || document.getElementById("appealBloodGroup"))?.value ||
      "O+";
    const units = Number(
      (document.getElementById("appealUnits") || document.getElementById("appealQuantity"))?.value || 1
    );
    const hospital =
      (document.getElementById("appealHospital") || document.getElementById("appealSector"))?.value ||
      "PIMS Hospital (G-8)";
    const reason =
      (document.getElementById("appealReason") || document.getElementById("appealNote"))?.value.trim() ||
      "Urgent hospital requirement";
    const contact =
      (document.getElementById("appealContact") || document.getElementById("appealPhone"))?.value.trim() ||
      "0300-0000000";

    if (!Number.isFinite(units) || units < 1) {
      setNotice("Please enter at least 1 unit for the urgent appeal.");
      renderStats();
      return;
    }

    if (typeof recordUndoPoint === "function") recordUndoPoint();
    if (!Array.isArray(state.appeals)) state.appeals = [];

    state.appeals.unshift({
      id: "A-" + Date.now(),
      blood,
      units,
      hospital,
      reason,
      contact,
      fulfilled: false,
      createdAtISO: new Date().toISOString()
    });

    addHistoryEntry(
      "APPEAL",
      `Posted urgent appeal for ${units} unit(s) of ${blood}`,
      `${hospital} • ${reason} • Contact: ${contact}`
    );
    setNotice(`Posted urgent appeal for ${units} unit(s) of ${blood} at ${hospital}.`);
    appealFormEl.reset();
    saveState();
    renderAll();
  });
}
// ==========================================
// ROLE-BASED LOGIN & PORTAL ROUTING
// ==========================================
const ROLE_LABELS = {
  hospital: "HOSPITAL / BLOOD BANK PORTAL",
  donor: "BLOOD DONOR PORTAL",
  receiver: "PATIENT / RECEIVER PORTAL"
};

let selectedLoginRole = "hospital";

function applyRolePortal(session) {
  const loginScreen = document.getElementById("loginScreen");
  const topHeader = document.querySelector("header");
  const mainApp = document.querySelector("main.container");
  const roleBar = document.getElementById("roleBar");
  const badge = document.getElementById("activeRoleBadge");
  const userLabel = document.getElementById("activeUserLabel");

  if (!session || !session.role) {
    loginScreen?.classList.remove("hidden");
    topHeader?.classList.add("hidden");
    mainApp?.classList.add("hidden");
    roleBar?.classList.add("hidden");
    return;
  }

  loginScreen?.classList.add("hidden");
  topHeader?.classList.remove("hidden");
  mainApp?.classList.remove("hidden");
  roleBar?.classList.remove("hidden");

  if (badge) badge.textContent = ROLE_LABELS[session.role] || session.role.toUpperCase();
  if (userLabel) userLabel.textContent = `${session.name} (${session.pin})`;

  document.querySelectorAll("[data-roles]").forEach((el) => {
    const allowed = el.dataset.roles.split(",").map((r) => r.trim());
    el.classList.toggle("role-hidden", !allowed.includes(session.role));
  });

  if (session.role === "donor") {
    document.getElementById("donorForm")?.classList.remove("hidden");
  }
}

document.getElementById("roleSelector")?.addEventListener("click", (e) => {
  const card = e.target.closest(".role-card");
  if (!card) return;
  selectedLoginRole = card.dataset.role;
  document.querySelectorAll("#roleSelector .role-card").forEach((c) => {
    c.classList.toggle("active", c === card);
  });
});

document.getElementById("roleLoginForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("loginName")?.value.trim();
  const pin = document.getElementById("loginPin")?.value.trim();
  if (!name || !pin) return;

  const session = { role: selectedLoginRole, name, pin };
  localStorage.setItem("pakblood_session", JSON.stringify(session));
  applyRolePortal(session);
  setNotice(`Signed in to ${ROLE_LABELS[session.role]} as ${name}.`);
  renderAll();
});

document.getElementById("switchRoleBtn")?.addEventListener("click", () => {
  localStorage.removeItem("pakblood_session");
  applyRolePortal(null);
});

// Restore saved role session on page load
const savedSession = JSON.parse(localStorage.getItem("pakblood_session") || "null");
applyRolePortal(savedSession);
renderAll();
renderRoleSpecificViews();
subscribeToLiveBoard()
function getActiveSession() {
  try {
    return JSON.parse(localStorage.getItem("pakblood_session") || "null");
  } catch {
    return null;
  }
}

function renderRoleSpecificViews() {
  const session = getActiveSession();
  const donorView = document.getElementById("donorPersonalView");
  const donorCard = document.getElementById("donorPersonalCard");
  const receiverView = document.getElementById("receiverPersonalView");
  const receiverCard = document.getElementById("receiverPersonalCard");

  if (!session) {
    donorView?.classList.add("hidden");
    receiverView?.classList.add("hidden");
    return;
  }

  // 1. DONOR VIEW: Only their own personal + blood details (read-only)
  if (session.role === "donor") {
    donorView?.classList.remove("hidden");
    receiverView?.classList.add("hidden");

    const matchedDonor =
      (state.donors || []).find(
        (d) =>
          (d.name && d.name.toLowerCase() === session.name.toLowerCase()) ||
          (d.phone && d.phone.toLowerCase() === session.pin.toLowerCase())
      ) || null;

    const bloodGroup = matchedDonor?.bloodGroup || matchedDonor?.blood || "O+";
    const hospital = matchedDonor?.hospital || matchedDonor?.sector || "PIMS Hospital (G-8)";
    const statusText = matchedDonor?.status || matchedDonor?.eligibility || "Verified / Check Cooldown";

    if (donorCard) {
      donorCard.innerHTML = `
        <div class="profile-item"><small>Donor Name</small><strong>${matchedDonor?.name || session.name}</strong></div>
        <div class="profile-item"><small>Contact / Access ID</small><strong>${matchedDonor?.phone || session.pin}</strong></div>
        <div class="profile-item"><small>Blood Group</small><strong>${bloodGroup}</strong></div>
        <div class="profile-item"><small>Assigned Hospital / Sector</small><strong>${hospital}</strong></div>
        <div class="profile-item"><small>Screening &amp; Cooldown Status</small><strong>${statusText}</strong></div>
        <div class="profile-item"><small>Editing Permission</small><strong>Read-Only (Managed by Hospital)</strong></div>
      `;
    }
  }

  // 2. RECEIVER VIEW: Only their own details + matching blood stock (read-only)
  if (session.role === "receiver") {
    receiverView?.classList.remove("hidden");
    donorView?.classList.add("hidden");

    const myAppeal = (state.appeals || []).find(
      (a) =>
        (a.patient && a.patient.toLowerCase().includes(session.name.toLowerCase())) ||
        (a.contact && a.contact.toLowerCase() === session.pin.toLowerCase())
    );

    const neededGroup = myAppeal?.blood || myAppeal?.bloodGroup || "O-";
    const matchingStock = (state.stock || []).filter(
      (s) => (s.blood || s.bloodGroup) === neededGroup
    );
    const totalMatchingUnits = matchingStock.reduce((sum, item) => sum + Number(item.units || 0), 0);

    if (receiverCard) {
      receiverCard.innerHTML = `
        <div class="profile-item"><small>Receiver / Patient Name</small><strong>${session.name}</strong></div>
        <div class="profile-item"><small>Access ID / Phone</small><strong>${session.pin}</strong></div>
        <div class="profile-item"><small>Requested Blood Group</small><strong>${neededGroup}</strong></div>
        <div class="profile-item"><small>Available Matching Units</small><strong>${totalMatchingUnits} unit(s) (Read-Only)</strong></div>
        <div class="profile-item"><small>Appeal Status</small><strong>${myAppeal ? (myAppeal.fulfilled ? "Fulfilled" : "Active Request") : "No Active Appeal Yet"}</strong></div>
      `;
    }
  }

  // 3. Restrict Fulfilled / action buttons inside lists to Hospital role only
  const isHospital = session.role === "hospital";
  document.querySelectorAll("[data-hospital-only='true']").forEach((btn) => {
    btn.classList.toggle("locked-btn", !isHospital);
    btn.disabled = !isHospital;
  });
}