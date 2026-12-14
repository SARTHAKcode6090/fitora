// ==========================================
// 0. GLOBAL DARK / LIGHT MODE & PROFILE HELPERS
// ==========================================
(function initThemeManager() {
  const savedTheme = localStorage.getItem("fittrack_theme") || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);

  function updateToggleText(btn, theme) {
    btn.textContent = theme === "dark" ? "☀️ Light" : "🌙 Dark";
  }

  let toggleBtn = document.getElementById("theme-toggle-btn");
  if (!toggleBtn && !document.body.classList.contains("cover-body")) {
    toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "floating-theme-btn";
    document.body.appendChild(toggleBtn);
  }

  if (toggleBtn) {
    updateToggleText(toggleBtn, savedTheme);
    toggleBtn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "light";
      const next = current === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("fittrack_theme", next);
      updateToggleText(toggleBtn, next);
    });
  }
})();

function getFitnessAssumption(weight, heightCm, goal) {
  if (!weight || !heightCm) return { bmi: 0, label: "Fitora Active Mode" };
  const hM = heightCm / 100;
  const bmi = Number((weight / (hM * hM)).toFixed(1));
  let cat = "Healthy Range";
  if (bmi < 18.5) cat = "Lean / Underweight";
  else if (bmi >= 25 && bmi < 30) cat = "Above Ideal Weight";
  else if (bmi >= 30) cat = "High Fat-Burn Priority";

  const focus = goal === "loss" ? "Fat Loss Focus" : "Muscle Gain Focus";
  return { bmi, label: `BMI ${bmi} (${cat}) • ${focus}` };
}

function compressImageFile(file, maxSize = 160) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = maxSize;
        canvas.height = maxSize;
        const ctx = canvas.getContext("2d");
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, maxSize, maxSize);
        resolve(canvas.toDataURL("image/jpeg", 0.75));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function renderAvatarInto(el, profile) {
  if (!el) return;
  if (profile && profile.photo) {
    el.innerHTML = `<img src="${profile.photo}" alt="Avatar" class="avatar-img" />`;
  } else {
    el.textContent = (profile && profile.avatar) || "🏋️";
  }
}

function encodeSyncCode(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return "FFI-" + btoa(bin);
}

function decodeSyncCode(code) {
  const clean = code.trim().replace(/^FFI-/, "");
  const bin = atob(clean);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function getDefaultNextCheckinDate(freq = "weekly") {
  const days = freq === "monthly" ? 30 : 7;
  return shiftDateKey(getTodayKey(), days);
}

function calcStepCalories(steps, weightKg) {
  const safeSteps = Math.max(0, Number(steps) || 0);
  const safeWeight = Number(weightKg) > 0 ? Number(weightKg) : 70;
  return Math.round(safeSteps * 0.04 * (safeWeight / 70));
}

function syncLogStepTotals(logRef) {
  if (!logRef || typeof logRef !== "object") return 0;
  if (!Array.isArray(logRef.exercises)) logRef.exercises = [];
  const machineSteps = logRef.exercises.reduce(
    (s, ex) => s + Math.max(0, Math.round(Number(ex && ex.autoSteps) || 0)),
    0
  );
  if (logRef.manualSteps === undefined || logRef.manualSteps === null) {
    const existingTotal = Math.max(0, Math.round(Number(logRef.steps) || 0));
    logRef.manualSteps = Math.max(0, existingTotal - machineSteps);
  } else {
    logRef.manualSteps = Math.max(0, Math.round(Number(logRef.manualSteps) || 0));
  }
  logRef.steps = logRef.manualSteps + machineSteps;
  return logRef.steps;
}

function applyWeightUpdate(users, email, newWeight, recalcTargets = true) {
  const user = users[email];
  if (!user || !user.profile) return;
  const p = user.profile;
  const nowTs = Date.now();
  p.weight = Number(newWeight);
  p.lastWeightCheckDate = getTodayKey();
  p.updatedAt = nowTs;
  user.updatedAt = nowTs;

  if (recalcTargets && p.height && p.age) {
    const bmr =
      p.gender === "male"
        ? 10 * p.weight + 6.25 * p.height - 5 * p.age + 5
        : 10 * p.weight + 6.25 * p.height - 5 * p.age - 161;
    const tdee = Math.round(bmr * 1.45);
    p.tdee = tdee;
    if (p.goal === "loss") {
      p.minCal = Math.max(1200, tdee - 500);
      p.maxCal = Math.max(1400, tdee - 300);
      p.proteinTarget = Math.round(p.weight * 1.8);
      p.stepsTarget = 10000;
    } else {
      p.minCal = tdee + 250;
      p.maxCal = tdee + 450;
      p.proteinTarget = Math.round(p.weight * 2.0);
      p.stepsTarget = 7000;
    }
    p.waterTarget = Math.round(p.weight * 35);
  }
  saveAllUsers(users);
}

// ==========================================
// 1. SESSION, CLOUD SYNC, NOTIFICATIONS & 12 BADGES
// ==========================================
const FITORA_APP_URL = "https://sarthakcode6090.github.io/fitora/";
const DEFAULT_FITORA_CLOUD_URL = "https://fitora-fit-sync-default-rtdb.asia-southeast1.firebasedatabase.app";

function getLoggedInUser() {
  const saved = localStorage.getItem("fittrack_session") || sessionStorage.getItem("fittrack_session");
  return saved ? saved.trim().toLowerCase() : null;
}

function getAllUsers() {
  return JSON.parse(localStorage.getItem("fittrack_users") || "{}");
}

function getCloudDbUrl() {
  const override = (localStorage.getItem("fittrack_cloud_db_url") || "").trim().replace(/\/+$/, "");
  return override || DEFAULT_FITORA_CLOUD_URL.trim().replace(/\/+$/, "");
}

function emailToCloudKey(email) {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, "_");
}

function ensureUserFitoraId(users, email) {
  if (!users[email]) return "FFI-USER-100";
  if (!users[email].fittrackId || !String(users[email].fittrackId).startsWith("FFI-")) {
    const prefix = email.split("@")[0].replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 6) || "USER";
    users[email].fittrackId = `FFI-${prefix}-${Math.floor(100 + Math.random() * 900)}`;
    localStorage.setItem("fittrack_users", JSON.stringify(users));
  }
  return users[email].fittrackId;
}

function buildPublicSquadSnapshot(email, userObj) {
  const p = (userObj && userObj.profile) || {};
  const weightKg = Number(p.weight) || 70;
  const today = getTodayKey();
  const rawLog = (userObj && userObj.logs && userObj.logs[today]) || { foods: [], exercises: [], waterMl: 0, steps: 0 };
  const log = normalizeDayLog(rawLog);
  const exCalBurned = Math.round((log.exercises || []).reduce((s, e) => s + Number(e.calories || 0), 0));
  const steps = Number(log.steps) || 0;
  const stepCalBurned = calcStepCalories(steps, weightKg);
  const calBurned = exCalBurned + stepCalBurned;
  const calTaken = Math.round((log.foods || []).reduce((s, f) => s + Number(f.calories || 0), 0));
  const workouts = (log.exercises || []).length;
  const inRange = calTaken >= (p.minCal || 0) && calTaken <= (p.maxCal || 99999);

  const logs = (userObj && userObj.logs) || {};
  const prevKeys = Object.keys(logs).filter((k) => k < today).sort().slice(-7);
  let improvement = Math.round(calBurned + steps * 0.02);
  if (prevKeys.length) {
    const avgPrevBurn =
      prevKeys.reduce((s, k) => {
        const dLog = normalizeDayLog(logs[k]);
        const dEx = (dLog.exercises || []).reduce((a, e) => a + Number(e.calories || 0), 0);
        const dStepCal = calcStepCalories(dLog.steps, weightKg);
        return s + dEx + dStepCal;
      }, 0) / prevKeys.length;
    const avgPrevSteps =
      prevKeys.reduce((s, k) => s + Number(normalizeDayLog(logs[k]).steps || 0), 0) / prevKeys.length;
    improvement = Math.round((calBurned - avgPrevBurn) + (steps - avgPrevSteps) * 0.02);
  }

  const earnedBadges = computeUserBadges(userObj)
    .filter((b) => b.unlocked)
    .map((b) => `${b.icon} ${b.title}`);

  const prefix = email.split("@")[0].replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 6) || "USER";
  const ffiId =
    userObj && userObj.fittrackId && String(userObj.fittrackId).startsWith("FFI-")
      ? userObj.fittrackId
      : `FFI-${prefix}-100`;

  // Intentionally excludes body weight to keep weight private
  return {
    id: ffiId,
    name: p.name || email.split("@")[0],
    avatar: p.avatar || "🏋️",
    steps,
    calBurned,
    calTaken,
    workouts,
    inRange,
    improvement,
    badges: earnedBadges,
    date: today,
    updatedAt: Date.now()
  };
}

function pushUserToCloud(email, userObj) {
  const dbUrl = getCloudDbUrl();
  if (!dbUrl || !email || !userObj) return;
  const key = emailToCloudKey(email);
  fetch(`${dbUrl}/fitora_users/${key}.json`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(userObj)
  }).catch(() => {});

  const snap = buildPublicSquadSnapshot(email, userObj);
  fetch(`${dbUrl}/fitora_squad/${snap.id}.json`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(snap)
  }).catch(() => {});
}

async function pullUserFromCloud(email) {
  const dbUrl = getCloudDbUrl();
  if (!dbUrl || !email) return null;
  try {
    const cleanEmail = email.trim().toLowerCase();
    const key = emailToCloudKey(cleanEmail);
    const res = await fetch(`${dbUrl}/fitora_users/${key}.json`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && typeof data === "object") {
      const users = getAllUsers();
      const localUser = users[cleanEmail];
      const localTs = Number((localUser && (localUser.updatedAt || (localUser.profile && localUser.profile.updatedAt))) || 0);
      const cloudTs = Number((data.updatedAt || (data.profile && data.profile.updatedAt)) || 0);

      if (localUser && localTs > cloudTs) {
        pushUserToCloud(cleanEmail, localUser);
        return localUser;
      }

      users[cleanEmail] = data;
      localStorage.setItem("fittrack_users", JSON.stringify(users));
      return data;
    }
  } catch (e) {}
  return null;
}

async function fetchSquadMemberFromCloud(ffiId) {
  const dbUrl = getCloudDbUrl();
  if (!dbUrl || !ffiId) return null;
  try {
    const res = await fetch(`${dbUrl}/fitora_squad/${encodeURIComponent(ffiId)}.json`);
    if (!res.ok) return null;
    const data = await res.json();
    return data && data.id ? data : null;
  } catch (e) {
    return null;
  }
}

async function sendFriendRequestInCloud(targetFfiId, senderSnapshot) {
  const dbUrl = getCloudDbUrl();
  if (!dbUrl || !targetFfiId || !senderSnapshot || !senderSnapshot.id) return;
  await fetch(
    `${dbUrl}/fitora_friend_requests/${encodeURIComponent(targetFfiId)}/${encodeURIComponent(senderSnapshot.id)}.json`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(senderSnapshot)
    }
  ).catch(() => {});
}

async function fetchIncomingFriendRequests(myFfiId) {
  const dbUrl = getCloudDbUrl();
  if (!dbUrl || !myFfiId) return [];
  try {
    const res = await fetch(`${dbUrl}/fitora_friend_requests/${encodeURIComponent(myFfiId)}.json`);
    if (!res.ok) return [];
    const data = await res.json();
    if (!data || typeof data !== "object") return [];
    return Object.values(data).filter((item) => item && item.id && item.id !== myFfiId);
  } catch (e) {
    return [];
  }
}

async function removeFriendRequestInCloud(myFfiId, senderFfiId) {
  const dbUrl = getCloudDbUrl();
  if (!dbUrl || !myFfiId || !senderFfiId) return;
  await fetch(
    `${dbUrl}/fitora_friend_requests/${encodeURIComponent(myFfiId)}/${encodeURIComponent(senderFfiId)}.json`,
    { method: "DELETE" }
  ).catch(() => {});
}

async function recordMutualAcceptanceInCloud(accepterSnapshot, requesterFfiId) {
  const dbUrl = getCloudDbUrl();
  if (!dbUrl || !accepterSnapshot || !requesterFfiId) return;
  await fetch(
    `${dbUrl}/fitora_accepted_links/${encodeURIComponent(requesterFfiId)}/${encodeURIComponent(accepterSnapshot.id)}.json`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(accepterSnapshot)
    }
  ).catch(() => {});
}

async function fetchAcceptedLinksFromCloud(myFfiId) {
  const dbUrl = getCloudDbUrl();
  if (!dbUrl || !myFfiId) return [];
  try {
    const res = await fetch(`${dbUrl}/fitora_accepted_links/${encodeURIComponent(myFfiId)}.json`);
    if (!res.ok) return [];
    const data = await res.json();
    if (!data || typeof data !== "object") return [];
    return Object.values(data).filter((item) => item && item.id);
  } catch (e) {
    return [];
  }
}

async function buildAllNotifications(email, userObj) {
  const items = [];
  if (!userObj) return items;

  const ffiId = ensureUserFitoraId(getAllUsers(), email);
  const requests = await fetchIncomingFriendRequests(ffiId);

  requests.forEach((req) => {
    items.push({
      id: `req_${req.id}`,
      kind: "friend_request",
      sender: req,
      title: `${req.name || "Fitora User"} sent a squad request`,
      meta: `${req.id} • ${(Number(req.steps) || 0).toLocaleString()} steps • ${Number(req.calBurned) || 0} kcal burned`
    });
  });

  return items;
}

function bindNotificationBell({ bellBtnId, countPillId, panelId, listId, countLabelId, closeBtnId, activeUser, onChanged }) {
  const bellBtn = document.getElementById(bellBtnId);
  const countPill = document.getElementById(countPillId);
  const panel = document.getElementById(panelId);
  const listEl = document.getElementById(listId);
  const countLabel = document.getElementById(countLabelId);
  const closeBtn = document.getElementById(closeBtnId);

  if (!bellBtn || !panel || !listEl) return async () => {};

  let isOpen = false;

  function syncPanelVisibility() {
    panel.style.display = isOpen ? "block" : "none";
  }

  bellBtn.addEventListener("click", () => {
    isOpen = !isOpen;
    syncPanelVisibility();
  });

  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      isOpen = false;
      syncPanelVisibility();
    });
  }

  async function refreshBell() {
    const freshUsers = getAllUsers();
    const userObj = freshUsers[activeUser];
    if (!userObj) return;

    const myFfi = ensureUserFitoraId(freshUsers, activeUser);
    const accepted = await fetchAcceptedLinksFromCloud(myFfi);
    if (accepted.length) {
      if (!Array.isArray(userObj.friends)) userObj.friends = [];
      let addedNew = false;
      accepted.forEach((friendSnap) => {
        if (!userObj.friends.some((f) => f.id === friendSnap.id)) {
          userObj.friends.push({
            id: friendSnap.id,
            name: String(friendSnap.name || "Friend"),
            avatar: friendSnap.avatar || "🏃",
            photo: "",
            steps: Number(friendSnap.steps) || 0,
            calBurned: Number(friendSnap.calBurned) || 0,
            calTaken: Number(friendSnap.calTaken) || 0,
            workouts: Number(friendSnap.workouts) || 0,
            inRange: Boolean(friendSnap.inRange),
            improvement: Number(friendSnap.improvement) || 0,
            badges: Array.isArray(friendSnap.badges) ? friendSnap.badges : []
          });
          addedNew = true;
        }
      });
      if (addedNew) saveAllUsers(freshUsers);
    }

    const notifications = await buildAllNotifications(activeUser, getAllUsers()[activeUser]);
    const total = notifications.length;

    if (countPill) {
      countPill.textContent = String(total);
      countPill.classList.toggle("has-requests", total > 0);
    }
    if (countLabel) {
      countLabel.textContent = `${total} ${total === 1 ? "Alert" : "Alerts"}`;
    }

    listEl.innerHTML = "";
    if (total === 0) {
      listEl.innerHTML = `<p class="empty-msg">No new notifications right now.</p>`;
      return;
    }

    notifications.forEach((n) => {
      const row = document.createElement("div");
      row.className = "request-item-row";

      if (n.kind === "friend_request") {
        const req = n.sender;
        const badgesHtml = (req.badges && req.badges.length)
          ? `<div class="friend-badge-row">${req.badges.map((b) => `<span class="mini-flex-badge">${b}</span>`).join("")}</div>`
          : "";

        row.innerHTML = `
          <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:200px;">
            <div class="user-avatar-badge" style="width:38px; height:38px; font-size:18px;">${req.avatar || "🏃"}</div>
            <div>
              <strong>${n.title}</strong>
              <div class="log-meta">${n.meta}</div>
              ${badgesHtml}
            </div>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="chip-btn primary accept-bell-req">✓ Accept</button>
            <button type="button" class="delete-btn reject-bell-req">✕ Reject</button>
          </div>
        `;

        row.querySelector(".accept-bell-req").addEventListener("click", async () => {
          const updated = getAllUsers();
          if (!Array.isArray(updated[activeUser].friends)) updated[activeUser].friends = [];
          const idx = updated[activeUser].friends.findIndex((f) => f.id === req.id);
          const entry = {
            id: req.id,
            name: String(req.name || "Friend"),
            avatar: req.avatar || "🏃",
            photo: "",
            steps: Number(req.steps) || 0,
            calBurned: Number(req.calBurned) || 0,
            calTaken: Number(req.calTaken) || 0,
            workouts: Number(req.workouts) || 0,
            inRange: Boolean(req.inRange),
            improvement: Number(req.improvement) || 0,
            badges: Array.isArray(req.badges) ? req.badges : []
          };
          if (idx >= 0) updated[activeUser].friends[idx] = entry;
          else updated[activeUser].friends.push(entry);
          saveAllUsers(updated);

          const mySnap = buildPublicSquadSnapshot(activeUser, getAllUsers()[activeUser]);
          await recordMutualAcceptanceInCloud(mySnap, req.id);
          await removeFriendRequestInCloud(myFfi, req.id);
          await refreshBell();
          if (typeof onChanged === "function") onChanged();
        });

        row.querySelector(".reject-bell-req").addEventListener("click", async () => {
          await removeFriendRequestInCloud(myFfi, req.id);
          await refreshBell();
          if (typeof onChanged === "function") onChanged();
        });
      }

      listEl.appendChild(row);
    });
  }

  refreshBell();
  return refreshBell;
}

function saveAllUsers(users) {
  localStorage.setItem("fittrack_users", JSON.stringify(users));
  const active = getLoggedInUser();
  if (active && users[active]) {
    pushUserToCloud(active, users[active]);
  }
}

function setSession(email, rememberMe) {
  const normalized = email.trim().toLowerCase();
  localStorage.removeItem("fittrack_session");
  sessionStorage.removeItem("fittrack_session");
  if (rememberMe) {
    localStorage.setItem("fittrack_session", normalized);
  } else {
    sessionStorage.setItem("fittrack_session", normalized);
  }
  const users = getAllUsers();
  if (users[normalized]) {
    pushUserToCloud(normalized, users[normalized]);
  }
}

function checkPasswordRules(pwd) {
  return {
    hasLen: pwd.length >= 8,
    hasCap: /[A-Z]/.test(pwd),
    hasSpec: /[^A-Za-z0-9\s]/.test(pwd)
  };
}

function isStrongPassword(pwd) {
  const r = checkPasswordRules(pwd);
  return r.hasLen && r.hasCap && r.hasSpec;
}

// 12-Badge Achievement Engine
function computeUserBadges(userObj) {
  const p = (userObj && userObj.profile) || {};
  const logs = (userObj && userObj.logs) || {};
  const minCal = Number(p.minCal) || 1400;
  const maxCal = Number(p.maxCal) || 2200;
  const waterTarget = Number(p.waterTarget) || 2500;
  const stepsTarget = Number(p.stepsTarget) || 8000;
  const proteinTarget = Number(p.proteinTarget) || 100;

  let perfectCalDays = 0;
  let perfectWaterDays = 0;
  let perfectStepDays = 0;
  let perfectProteinDays = 0;
  let workoutDays = 0;
  let allRounderDays = 0;
  let overStepDays = 0;
  let activeLoggedDays = 0;

  Object.keys(logs).forEach((k) => {
    const d = normalizeDayLog(logs[k]);
    const taken = (d.foods || []).reduce((s, f) => s + Number(f.calories || 0), 0);
    const prot = (d.foods || []).reduce((s, f) => s + Number(f.protein || 0), 0);
    const lost = (d.exercises || []).reduce((s, e) => s + Number(e.calories || 0), 0);
    const water = Number(d.waterMl) || 0;
    const steps = Number(d.steps) || 0;
    const hasWorkout = (d.exercises || []).length > 0;

    if (taken > 0 || lost > 0 || water > 0 || steps > 0) activeLoggedDays++;

    const calOk = taken > 0 && taken >= minCal && taken <= maxCal;
    const waterOk = water >= waterTarget;
    const stepOk = steps >= stepsTarget;
    const protOk = prot >= proteinTarget;

    if (calOk) perfectCalDays++;
    if (waterOk) perfectWaterDays++;
    if (stepOk) perfectStepDays++;
    if (steps >= Math.round(stepsTarget * 1.25)) overStepDays++;
    if (protOk) perfectProteinDays++;
    if (hasWorkout) workoutDays++;
    if (calOk && waterOk && stepOk) allRounderDays++;
  });

  return [
    { id: "first1", icon: "🌱", title: "Day One Starter", desc: "Log your first active day on Fitora", current: activeLoggedDays, target: 1, unlocked: activeLoggedDays >= 1 },
    { id: "cal7", icon: "🎯", title: "7D Calorie Rhythm", desc: "7 days inside your target calorie range", current: perfectCalDays, target: 7, unlocked: perfectCalDays >= 7 },
    { id: "cal30", icon: "🔥", title: "30D Calorie Master", desc: "1 full month in your target calorie range", current: perfectCalDays, target: 30, unlocked: perfectCalDays >= 30 },
    { id: "water7", icon: "🥤", title: "7D Hydration Flow", desc: "7 days hitting your daily water goal", current: perfectWaterDays, target: 7, unlocked: perfectWaterDays >= 7 },
    { id: "water30", icon: "💧", title: "30D Hydration Pro", desc: "1 full month hitting your daily water goal", current: perfectWaterDays, target: 30, unlocked: perfectWaterDays >= 30 },
    { id: "steps7", icon: "🚶", title: "7D Stride Builder", desc: "7 days hitting your daily step goal", current: perfectStepDays, target: 7, unlocked: perfectStepDays >= 7 },
    { id: "steps30", icon: "👟", title: "30D Step Legend", desc: "1 full month hitting your daily step goal", current: perfectStepDays, target: 30, unlocked: perfectStepDays >= 30 },
    { id: "overstep5", icon: "⚡", title: "Beyond Target 125%", desc: "5 days exceeding 125% of your step goal", current: overStepDays, target: 5, unlocked: overStepDays >= 5 },
    { id: "prot14", icon: "🥩", title: "Protein Machine", desc: "14 days hitting your daily protein target", current: perfectProteinDays, target: 14, unlocked: perfectProteinDays >= 14 },
    { id: "wk15", icon: "🏋️", title: "Iron Consistency", desc: "15 workout sessions logged on Fitora", current: workoutDays, target: 15, unlocked: workoutDays >= 15 },
    { id: "all7", icon: "👑", title: "7D Triple Crown", desc: "7 days hitting calories + water + steps", current: allRounderDays, target: 7, unlocked: allRounderDays >= 7 },
    { id: "all30", icon: "🏆", title: "30D Fitora Legend", desc: "30 days hitting calories + water + steps", current: allRounderDays, target: 30, unlocked: allRounderDays >= 30 }
  ];
}

// ==========================================
// 2. LOGIN / SIGN-UP / FORGOT PASSWORD LOGIC (index.html)
// ==========================================
const authForm = document.getElementById("auth-form");
if (authForm) {
  const activeUser = getLoggedInUser();
  if (activeUser) {
    pullUserFromCloud(activeUser).finally(() => {
      const users = getAllUsers();
      if (users[activeUser] && users[activeUser].profile) {
        window.location.replace("home.html");
      } else if (users[activeUser]) {
        window.location.replace("setup.html");
      } else {
        localStorage.removeItem("fittrack_session");
        sessionStorage.removeItem("fittrack_session");
      }
    });
  }

  let isSignUp = false;
  const titleEl = document.getElementById("auth-title");
  const subtitleEl = document.getElementById("auth-subtitle");
  const btnEl = document.getElementById("auth-btn");
  const toggleEl = document.getElementById("toggle-auth");
  const toggleWrapEl = document.getElementById("toggle-auth-wrap");
  const errorEl = document.getElementById("auth-error");
  const successEl = document.getElementById("auth-success");

  const popupModal = document.getElementById("auth-popup-modal");
  const popupTitle = document.getElementById("auth-popup-title");
  const popupMsg = document.getElementById("auth-popup-message");
  const closePopupBtn = document.getElementById("close-auth-popup-btn");

  function showAuthPopup(title, message) {
    if (popupModal && popupTitle && popupMsg) {
      popupTitle.textContent = title;
      popupMsg.textContent = message;
      popupModal.classList.add("show");
    } else {
      alert(`${title}\n\n${message}`);
    }
  }

  if (closePopupBtn && popupModal) {
    closePopupBtn.addEventListener("click", () => popupModal.classList.remove("show"));
  }

  const passwordInput = document.getElementById("password");
  const eyeBtn = document.getElementById("toggle-password-eye");
  const checklistBox = document.getElementById("password-checklist-box");
  const chkLen = document.getElementById("chk-len");
  const chkCap = document.getElementById("chk-cap");
  const chkSpec = document.getElementById("chk-spec");

  const forgotBtn = document.getElementById("forgot-password-btn");
  const forgotForm = document.getElementById("forgot-form");
  const backToLoginBtn = document.getElementById("back-to-login-btn");
  const resetEmailInput = document.getElementById("reset-email");
  const resetPasswordInput = document.getElementById("reset-new-password");
  const resetEyeBtn = document.getElementById("toggle-reset-eye");
  const resetChkLen = document.getElementById("reset-chk-len");
  const resetChkCap = document.getElementById("reset-chk-cap");
  const resetChkSpec = document.getElementById("reset-chk-spec");

  function clearMessages() {
    errorEl.style.display = "none";
    successEl.style.display = "none";
  }

  function showError(msg, popupTitleText = "Alert") {
    successEl.style.display = "none";
    errorEl.textContent = msg;
    errorEl.style.display = "block";
    showAuthPopup(popupTitleText, msg);
  }

  function showSuccess(msg) {
    errorEl.style.display = "none";
    successEl.textContent = msg;
    successEl.style.display = "block";
  }

  function setCheckItemState(itemEl, isMet) {
    if (!itemEl) return;
    itemEl.classList.toggle("met", isMet);
    const iconEl = itemEl.querySelector(".check-icon");
    if (iconEl) iconEl.textContent = isMet ? "✅" : "☐";
  }

  function updateChecklist(pwd, lenEl, capEl, specEl) {
    const r = checkPasswordRules(pwd);
    setCheckItemState(lenEl, r.hasLen);
    setCheckItemState(capEl, r.hasCap);
    setCheckItemState(specEl, r.hasSpec);
  }

  function resetEyeIcon(inputEl, btnEl) {
    if (!inputEl) return;
    inputEl.type = "password";
    if (btnEl && typeof EYE_OPEN_SVG !== "undefined") {
      btnEl.innerHTML = EYE_OPEN_SVG;
      btnEl.setAttribute("aria-label", "Show password");
      btnEl.setAttribute("title", "Show password");
    }
  }

  passwordInput.addEventListener("input", () => {
    if (isSignUp) {
      updateChecklist(passwordInput.value, chkLen, chkCap, chkSpec);
    }
  });

  resetPasswordInput.addEventListener("input", () => {
    updateChecklist(resetPasswordInput.value, resetChkLen, resetChkCap, resetChkSpec);
  });

  toggleEl.addEventListener("click", () => {
    isSignUp = !isSignUp;
    clearMessages();
    passwordInput.value = "";
    resetEyeIcon(passwordInput, eyeBtn);
    updateChecklist("", chkLen, chkCap, chkSpec);

    if (isSignUp) {
      titleEl.textContent = "Join Fitora";
      subtitleEl.textContent = "Create your FitoraFit account for steady, patient progress.";
      btnEl.textContent = "Create Fitora Account";
      toggleEl.textContent = "Already have a Fitora account? Login";
      passwordInput.setAttribute("autocomplete", "new-password");
      checklistBox.style.display = "flex";
      forgotBtn.style.display = "none";
    } else {
      titleEl.textContent = "Welcome Back to Fitora";
      subtitleEl.textContent = "Sign in to FitoraFit and continue your cycle.";
      btnEl.textContent = "Login";
      toggleEl.textContent = "New to Fitora? Create an account";
      passwordInput.setAttribute("autocomplete", "current-password");
      checklistBox.style.display = "none";
      forgotBtn.style.display = "inline-block";
    }
  });

  forgotBtn.addEventListener("click", () => {
    clearMessages();
    authForm.style.display = "none";
    toggleWrapEl.style.display = "none";
    forgotForm.style.display = "block";
    titleEl.textContent = "Reset Password";
    subtitleEl.textContent = "Enter your registered email and meet all checklist items below.";
    resetEmailInput.value = document.getElementById("email").value.trim();
    resetPasswordInput.value = "";
    resetEyeIcon(resetPasswordInput, resetEyeBtn);
    updateChecklist("", resetChkLen, resetChkCap, resetChkSpec);
  });

  backToLoginBtn.addEventListener("click", () => {
    clearMessages();
    forgotForm.style.display = "none";
    authForm.style.display = "block";
    toggleWrapEl.style.display = "block";
    isSignUp = false;
    titleEl.textContent = "Welcome Back to Fitora";
    subtitleEl.textContent = "Sign in to FitoraFit and continue your cycle.";
    btnEl.textContent = "Login";
    toggleEl.textContent = "New to Fitora? Create an account";
    checklistBox.style.display = "none";
    forgotBtn.style.display = "inline-block";
  });

  forgotForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearMessages();
    const email = resetEmailInput.value.trim().toLowerCase();
    const newPwd = resetPasswordInput.value;
    let users = getAllUsers();

    if (!users[email] && getCloudDbUrl()) {
      await pullUserFromCloud(email);
      users = getAllUsers();
    }

    if (!users[email]) {
      showError("Invalid password. No ID created before with this email.", "Account Not Found");
      return;
    }

    if (!isStrongPassword(newPwd)) {
      showError("Please complete all 3 password checklist requirements before resetting.", "Weak Password");
      return;
    }

    users[email].password = newPwd;
    saveAllUsers(users);
    setSession(email, true);
    showSuccess("Password updated! Taking you into Fitora...");

    setTimeout(() => {
      window.location.href = users[email].profile ? "home.html" : "setup.html";
    }, 600);
  });

  authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearMessages();
    const email = document.getElementById("email").value.trim().toLowerCase();
    const password = passwordInput.value;
    const rememberMe = document.getElementById("remember-me").checked;
    let users = getAllUsers();

    if (getCloudDbUrl()) {
      await pullUserFromCloud(email);
      users = getAllUsers();
    }

    if (isSignUp) {
      if (users[email]) {
        showError("This account is already created, please log in.", "Account Exists");
        return;
      }

      if (!isStrongPassword(password)) {
        showError("Please complete all 3 password checklist requirements.", "Weak Password");
        return;
      }

      users[email] = { password: password, profile: null, logs: {} };
      ensureUserFitoraId(users, email);
      saveAllUsers(users);
      setSession(email, rememberMe);
      window.location.href = "setup.html";
    } else {
      if (!users[email]) {
        showError("Invalid password. No ID created before with this email.", "Invalid Password");
        return;
      }
      if (users[email].password !== password) {
        showError("Invalid password.", "Invalid Password");
        return;
      }
      ensureUserFitoraId(users, email);
      setSession(email, rememberMe);
      window.location.href = users[email].profile ? "home.html" : "setup.html";
    }
  });
}

// ==========================================
// 3. SETUP & PLAN PAGE LOGIC (setup.html)
// ==========================================
const setupForm = document.getElementById("setup-form");
if (setupForm) {
  const activeUser = getLoggedInUser();
  if (!activeUser) {
    window.location.href = "index.html";
  }

  let selectedGoal = "loss";
  let selectedAvatar = "🏋️";
  let selectedPhoto = "";

  const goalCards = document.querySelectorAll(".goal-card");
  const avatarBtns = document.querySelectorAll(".avatar-btn");
  const waterInput = document.getElementById("water-target");
  const waterLitersEl = document.getElementById("water-liters");
  const assumptionEl = document.getElementById("fitness-assumption-preview");
  const photoInput = document.getElementById("profile-photo-input");
  const removePhotoBtn = document.getElementById("remove-photo-btn");
  const setupAvatarPreview = document.getElementById("setup-avatar-preview");

  ["min-cal", "max-cal", "protein-target", "steps-target", "water-target"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.readOnly = false;
      el.disabled = false;
    }
  });

  function refreshAvatarPreview() {
    renderAvatarInto(setupAvatarPreview, { photo: selectedPhoto, avatar: selectedAvatar });
    if (removePhotoBtn) removePhotoBtn.style.display = selectedPhoto ? "inline-block" : "none";
  }

  if (photoInput) {
    photoInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        selectedPhoto = await compressImageFile(file, 160);
        refreshAvatarPreview();
      } catch (err) {}
    });
  }

  if (removePhotoBtn) {
    removePhotoBtn.addEventListener("click", () => {
      selectedPhoto = "";
      if (photoInput) photoInput.value = "";
      refreshAvatarPreview();
    });
  }

  function updateWaterLiters() {
    const ml = Number(waterInput.value) || 0;
    waterLitersEl.textContent = `= ${(ml / 1000).toFixed(2)} Liters / day`;
  }

  waterInput.addEventListener("input", updateWaterLiters);

  avatarBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      avatarBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedAvatar = btn.dataset.avatar;
      refreshAvatarPreview();
    });
  });

  goalCards.forEach((card) => {
    card.addEventListener("click", () => {
      goalCards.forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      selectedGoal = card.dataset.goal;
      calculateRecommendations();
    });
  });

  function calculateRecommendations() {
    const weight = Number(document.getElementById("weight").value);
    const height = Number(document.getElementById("height").value);
    const age = Number(document.getElementById("age").value);
    const gender = document.getElementById("gender").value;

    if (!weight || !height || !age) return;

    const bmr =
      gender === "male"
        ? 10 * weight + 6.25 * height - 5 * age + 5
        : 10 * weight + 6.25 * height - 5 * age - 161;
    const tdee = Math.round(bmr * 1.45);

    let minCal, maxCal, protein, steps;
    if (selectedGoal === "loss") {
      minCal = Math.max(1200, tdee - 500);
      maxCal = Math.max(1400, tdee - 300);
      protein = Math.round(weight * 1.8);
      steps = 10000;
    } else {
      minCal = tdee + 250;
      maxCal = tdee + 450;
      protein = Math.round(weight * 2.0);
      steps = 7000;
    }

    const waterMl = Math.round(weight * 35);
    document.getElementById("min-cal").value = minCal;
    document.getElementById("max-cal").value = maxCal;
    document.getElementById("protein-target").value = protein;
    document.getElementById("steps-target").value = steps;
    document.getElementById("water-target").value = waterMl;
    updateWaterLiters();

    if (assumptionEl) {
      const info = getFitnessAssumption(weight, height, selectedGoal);
      assumptionEl.innerHTML = `<strong>Fitness Assumption:</strong> ${info.label} • Maintenance ≈ <strong>${tdee} kcal/day</strong>`;
    }
  }

  document.getElementById("calc-btn").addEventListener("click", calculateRecommendations);
  ["weight", "height", "age", "gender"].forEach((id) => {
    document.getElementById(id).addEventListener("change", calculateRecommendations);
  });

  const users = getAllUsers();
  if (users[activeUser] && users[activeUser].profile) {
    const p = users[activeUser].profile;
    selectedGoal = p.goal;
    selectedAvatar = p.avatar || "🏋️";
    selectedPhoto = p.photo || "";
    if (document.getElementById("user-name")) {
      document.getElementById("user-name").value = p.name || "";
    }
    refreshAvatarPreview();
    avatarBtns.forEach((b) => b.classList.toggle("active", b.dataset.avatar === selectedAvatar));
    goalCards.forEach((c) => c.classList.toggle("active", c.dataset.goal === selectedGoal));
    document.getElementById("weight").value = p.weight;
    document.getElementById("height").value = p.height;
    document.getElementById("age").value = p.age;
    document.getElementById("gender").value = p.gender;
    if (p.minCal !== undefined) document.getElementById("min-cal").value = p.minCal;
    if (p.maxCal !== undefined) document.getElementById("max-cal").value = p.maxCal;
    if (p.proteinTarget !== undefined) document.getElementById("protein-target").value = p.proteinTarget;
    if (p.stepsTarget !== undefined) document.getElementById("steps-target").value = p.stepsTarget;
    if (p.waterTarget !== undefined) document.getElementById("water-target").value = p.waterTarget;
    updateWaterLiters();
    if (assumptionEl) {
      const info = getFitnessAssumption(p.weight, p.height, p.goal);
      assumptionEl.innerHTML = `<strong>Fitness Assumption:</strong> ${info.label} • Maintenance ≈ <strong>${p.tdee} kcal/day</strong>`;
    }
  } else {
    refreshAvatarPreview();
  }

  setupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const freshUsers = getAllUsers();
    const nameInput = document.getElementById("user-name");
    const name = (nameInput ? nameInput.value : "").trim() || "Athlete";
    const weight = Number(document.getElementById("weight").value);
    const height = Number(document.getElementById("height").value);
    const age = Number(document.getElementById("age").value);
    const gender = document.getElementById("gender").value;

    const bmr =
      gender === "male"
        ? 10 * weight + 6.25 * height - 5 * age + 5
        : 10 * weight + 6.25 * height - 5 * age - 161;
    const tdee = Math.round(bmr * 1.45);

    const existingP = (freshUsers[activeUser] && freshUsers[activeUser].profile) || {};
    const freq = existingP.weightCheckFreq || "weekly";
    const savedAt = Date.now();

    ensureUserFitoraId(freshUsers, activeUser);
    freshUsers[activeUser].updatedAt = savedAt;
    freshUsers[activeUser].profile = {
      name,
      avatar: selectedAvatar,
      photo: selectedPhoto,
      goal: selectedGoal,
      weight,
      height,
      age,
      gender,
      tdee,
      minCal: Number(document.getElementById("min-cal").value) || 1800,
      maxCal: Number(document.getElementById("max-cal").value) || 2200,
      proteinTarget: Number(document.getElementById("protein-target").value) || 120,
      stepsTarget: Number(document.getElementById("steps-target").value) || 10000,
      waterTarget: Number(document.getElementById("water-target").value) || 3000,
      weightCheckFreq: freq,
      nextWeightCheckDate: existingP.nextWeightCheckDate || getDefaultNextCheckinDate(freq),
      updatedAt: savedAt
    };

    localStorage.setItem("fittrack_users", JSON.stringify(freshUsers));

    const dbUrl = getCloudDbUrl();
    if (dbUrl) {
      const key = emailToCloudKey(activeUser);
      const snap = buildPublicSquadSnapshot(activeUser, freshUsers[activeUser]);
      await Promise.allSettled([
        fetch(`${dbUrl}/fitora_users/${key}.json`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(freshUsers[activeUser])
        }),
        fetch(`${dbUrl}/fitora_squad/${snap.id}.json`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(snap)
        })
      ]);
    }

    window.location.href = "home.html";
  });
}

// ==========================================
// 4. DAILY LOG & MIDNIGHT RESET HELPERS
// ==========================================
function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shiftDateKey(dateKey, daysDelta) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + daysDelta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

function formatReadableDate(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function normalizeDayLog(rawLog) {
  const src = rawLog && typeof rawLog === "object" ? rawLog : {};
  if (!Array.isArray(src.foods)) src.foods = [];
  if (!Array.isArray(src.exercises)) src.exercises = [];
  src.waterMl = Number(src.waterMl) || 0;
  syncLogStepTotals(src);
  return src;
}

function getLogForDate(users, email, dateKey, createIfMissing = true) {
  if (!users[email].logs || typeof users[email].logs !== "object") {
    users[email].logs = {};
  }
  if (!users[email].logs[dateKey]) {
    if (!createIfMissing) return { key: dateKey, log: null };
    users[email].logs[dateKey] = { foods: [], exercises: [], waterMl: 0, manualSteps: 0, steps: 0 };
    saveAllUsers(users);
  }
  const logRef = normalizeDayLog(users[email].logs[dateKey]);
  return { key: dateKey, log: logRef };
}

function getTodayLog(users, email) {
  return getLogForDate(users, email, getTodayKey(), true);
}

// ==========================================
// 5. HOME DASHBOARD LOGIC (home.html)
// ==========================================
const todayDateEl = document.getElementById("today-date");
if (todayDateEl) {
  const activeUser = getLoggedInUser();
  const users = getAllUsers();

  if (!activeUser || !users[activeUser]) {
    window.location.href = "index.html";
  } else if (!users[activeUser].profile) {
    window.location.href = "setup.html";
  }

  let currentSystemDay = getTodayKey();
  let lastWaterAdded = 0;
  let lastStepsAdded = 0;

  if (activeUser && users[activeUser] && users[activeUser].profile) {
    pullUserFromCloud(activeUser)
      .then((synced) => {
        if (synced && synced.profile) renderDashboard(false, false);
      })
      .catch(() => {});
  }

  bindNotificationBell({
    bellBtnId: "home-bell-btn",
    countPillId: "home-bell-count",
    panelId: "home-notif-panel",
    listId: "home-notif-list",
    countLabelId: "home-notif-count-label",
    closeBtnId: "close-home-notif-btn",
    activeUser
  });

  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      localStorage.removeItem("fittrack_session");
      sessionStorage.removeItem("fittrack_session");
      window.location.href = "index.html";
    });
  }

  const alertModal = document.getElementById("alert-modal");
  const modalTitle = document.getElementById("modal-title");
  const modalMsg = document.getElementById("modal-message");

  function showPopup(title, message) {
    if (alertModal && modalTitle && modalMsg) {
      modalTitle.textContent = title;
      modalMsg.textContent = message;
      alertModal.classList.add("show");
    }
  }

  const closeModalBtn = document.getElementById("close-modal-btn");
  if (closeModalBtn && alertModal) {
    closeModalBtn.addEventListener("click", () => {
      alertModal.classList.remove("show");
    });
  }

  const REMINDER_COOLDOWN_MS = 3 * 60 * 60 * 1000;
  function canShowTimedReminder(type) {
    const storageKey = `fittrack_cooldown_${activeUser}_${type}`;
    const lastShown = Number(localStorage.getItem(storageKey) || 0);
    const now = Date.now();
    if (now - lastShown >= REMINDER_COOLDOWN_MS) {
      localStorage.setItem(storageKey, String(now));
      return true;
    }
    return false;
  }

  function triggerGoalCelebration(goalKey, title, message) {
    const today = getTodayKey();
    const doneKey = `fittrack_goal_done_${activeUser}_${today}_${goalKey}`;
    if (!localStorage.getItem(doneKey)) {
      localStorage.setItem(doneKey, "1");
      showPopup(title, message);
    }
  }

  const waterSlider = document.getElementById("water-slider");
  const stepsSlider = document.getElementById("steps-slider");
  const stepsExactInput = document.getElementById("steps-exact-input");

  function renderCompactBadgesPreview(userObj) {
    const previewEl = document.getElementById("home-badges-preview");
    const countEl = document.getElementById("badges-unlocked-count");
    if (!previewEl && !countEl) return;

    const badges = computeUserBadges(userObj);
    const unlocked = badges.filter((b) => b.unlocked);
    if (countEl) countEl.textContent = `${unlocked.length} / ${badges.length} Unlocked`;

    if (previewEl) {
      previewEl.innerHTML = "";
      const toShow = unlocked.length > 0 ? unlocked.slice(0, 3) : badges.slice(0, 3);
      toShow.forEach((b) => {
        const chip = document.createElement("span");
        chip.className = `badge-chip-mini ${b.unlocked ? "earned" : ""}`;
        chip.textContent = b.unlocked ? `${b.icon} ${b.title}` : `${b.icon} ${b.title} (${b.current}/${b.target})`;
        previewEl.appendChild(chip);
      });
    }
  }

  function renderDashboard(autoCheckPopup = false, checkCelebrations = false) {
    const freshUsers = getAllUsers();
    if (!activeUser || !freshUsers[activeUser] || !freshUsers[activeUser].profile) return;

    ensureUserFitoraId(freshUsers, activeUser);
    const p = freshUsers[activeUser].profile;
    const { key, log: rawLog } = getTodayLog(freshUsers, activeUser);
    const log = normalizeDayLog(rawLog);
    currentSystemDay = key;

    todayDateEl.textContent = `Today • ${formatReadableDate(key)}`;

    const displayName = p.name || activeUser.split("@")[0];
    const welcomeEl = document.getElementById("welcome-title");
    const avatarEl = document.getElementById("user-avatar-display");
    const personaEl = document.getElementById("fitness-persona-pill");
    const goalBadgeEl = document.getElementById("goal-badge");

    if (welcomeEl) welcomeEl.textContent = `Welcome, ${displayName}!`;
    renderAvatarInto(avatarEl, p);
    if (personaEl) personaEl.textContent = getFitnessAssumption(p.weight, p.height, p.goal).label;
    if (goalBadgeEl) goalBadgeEl.textContent = p.goal === "gain" ? "Weight Gain" : "Weight Loss";

    const weightKg = Number(p.weight) || 70;
    const minCal = Number(p.minCal) || 1400;
    const maxCal = Number(p.maxCal) || 2200;
    const tdee = Number(p.tdee) || 2000;
    const proteinTarget = Number(p.proteinTarget) || 100;
    const waterTarget = Number(p.waterTarget) || 2500;
    const stepsTarget = Number(p.stepsTarget) || 8000;

    const calTaken = log.foods.reduce((s, i) => s + (Number(i && i.calories) || 0), 0);
    const proteinTaken = log.foods.reduce((s, i) => s + (Number(i && i.protein) || 0), 0);
    const exerciseCalLost = log.exercises.reduce((s, i) => s + (Number(i && i.calories) || 0), 0);
    const waterMl = Number(log.waterMl) || 0;
    const stepsCount = Number(log.steps) || 0;

    const stepCalLost = calcStepCalories(stepsCount, weightKg);
    const calLost = exerciseCalLost + stepCalLost;
    const netBalance = calTaken - calLost;

    if (checkCelebrations) {
      if (waterMl >= waterTarget) {
        triggerGoalCelebration("water", "💧 Hydration Goal Completed!", `Awesome job! You hit your daily water target of ${waterTarget} ml.`);
      }
      if (stepsCount >= stepsTarget) {
        triggerGoalCelebration("steps", "👟 Daily Step Target Crushed!", `You reached ${stepsCount.toLocaleString()} steps today—past your ${stepsTarget.toLocaleString()} target!`);
      }
      if (proteinTaken >= proteinTarget) {
        triggerGoalCelebration("protein", "🥩 Protein Target Hit!", `You reached ${Math.round(proteinTaken)}g / ${proteinTarget}g protein today!`);
      }
      if (calTaken > 0 && calTaken >= minCal && calTaken <= maxCal) {
        triggerGoalCelebration("calories", "🎯 Calorie Range Achieved!", `Your calorie intake (${Math.round(calTaken)} kcal) is right inside your ${minCal}–${maxCal} kcal goal!`);
      }
    }

    const quotes = [
      "“Small daily wins complete the cycle—stay patient, hit your range, and keep moving forward.”",
      "“Consistency beats intensity when patience is your anchor. Every logged meal and rep counts.”",
      "“Progress isn’t a single leap—it’s the quiet stack of days you refused to quit.”",
      "“Fuel well, move with purpose, recover calmly, and let your future self thank your patience.”"
    ];
    const qEl = document.getElementById("daily-motivation-quote");
    if (qEl) {
      const dayNum = Number(key.split("-")[2]) || 1;
      qEl.textContent = quotes[dayNum % quotes.length];
    }

    const fuelDone = calTaken >= minCal * 0.7;
    const moveDone = calLost > 0 || stepsCount >= Math.round(stepsTarget * 0.3);
    const recoverDone = waterMl >= Math.round(waterTarget * 0.6);
    const levelUpDone = fuelDone && moveDone && recoverDone;

    const setCycleClass = (id, active) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("done", Boolean(active));
    };
    setCycleClass("cycle-step-fuel", fuelDone);
    setCycleClass("cycle-step-move", moveDone);
    setCycleClass("cycle-step-recover", recoverDone);
    setCycleClass("cycle-step-levelup", levelUpDone);

    const totalDeficit = (tdee - calTaken) + calLost;
    const fatGrams = Math.round(Math.abs(totalDeficit) / 7.7);
    const fatEl = document.getElementById("fat-change");
    const fatSubEl = document.getElementById("fat-subtext");

    if (fatEl && fatSubEl) {
      if (totalDeficit > 30) {
        fatEl.textContent = `-${fatGrams} g`;
        fatEl.className = "kpi-value green";
        fatSubEl.textContent = "est. fat burned";
      } else if (totalDeficit < -30) {
        fatEl.textContent = `+${fatGrams} g`;
        fatEl.className = "kpi-value red";
        fatSubEl.textContent = "est. fat gained";
      } else {
        fatEl.textContent = "0 g";
        fatEl.className = "kpi-value";
        fatSubEl.textContent = "maintenance";
      }
    }

    const calTakenEl = document.getElementById("cal-taken");
    const calLostEl = document.getElementById("cal-lost");
    const calNetEl = document.getElementById("cal-net");
    if (calTakenEl) calTakenEl.textContent = Math.round(calTaken);
    if (calLostEl) calLostEl.textContent = Math.round(calLost);
    if (calNetEl) calNetEl.textContent = Math.round(netBalance);

    const rangeEl = document.getElementById("range-text");
    if (rangeEl) rangeEl.textContent = `${minCal} – ${maxCal} kcal`;

    const pct = maxCal > 0 ? Math.min(100, Math.max(0, (calTaken / maxCal) * 100)) : 0;
    const bar = document.getElementById("cal-progress-bar");
    const pill = document.getElementById("status-pill");
    const statusMsg = document.getElementById("cal-status-msg");
    if (bar) bar.style.width = `${pct}%`;

    if (calTaken > maxCal) {
      const overBy = Math.round(calTaken - maxCal);
      if (bar) bar.style.backgroundColor = "#dc2626";
      if (pill) {
        pill.textContent = "Overflowing!";
        pill.className = "status-pill status-over";
      }
      if (statusMsg) statusMsg.textContent = `Intake is over your daily limit by ${overBy} kcal.`;
      if (autoCheckPopup && canShowTimedReminder("overflow")) {
        showPopup("Calorie Overflow Warning", `Your calorie intake is over by ${overBy} kcal today!`);
      }
    } else if (calTaken < minCal) {
      const shortBy = Math.round(minCal - calTaken);
      if (bar) bar.style.backgroundColor = "#f59e0b";
      if (pill) {
        pill.textContent = "Low Intake";
        pill.className = "status-pill status-low";
      }
      if (statusMsg) statusMsg.textContent = `Need ${shortBy} more kcal intake before midnight.`;
      if (autoCheckPopup && new Date().getHours() >= 18 && canShowTimedReminder("low")) {
        showPopup("Low Calorie Reminder", `Your calorie intake is low. Go for ${shortBy} more kcal before midnight.`);
      }
    } else {
      if (bar) bar.style.backgroundColor = "#16a34a";
      if (pill) {
        pill.textContent = "In Target Range";
        pill.className = "status-pill status-good";
      }
      if (statusMsg) statusMsg.textContent = "Great job! Your calorie intake is right inside your Fitora target range.";
    }

    const protTextEl = document.getElementById("protein-text");
    const protBarEl = document.getElementById("protein-bar");
    if (protTextEl) protTextEl.textContent = `${Math.round(proteinTaken)} / ${proteinTarget} g`;
    if (protBarEl) protBarEl.style.width = `${proteinTarget > 0 ? Math.min(100, (proteinTaken / proteinTarget) * 100) : 0}%`;

    const waterTextEl = document.getElementById("water-text");
    if (waterSlider) {
      const maxWaterSlider = Math.max(waterTarget + 1500, waterMl, 4000);
      waterSlider.max = maxWaterSlider;
      waterSlider.value = waterMl;
    }
    if (waterTextEl) waterTextEl.textContent = `${waterMl} / ${waterTarget} ml (${(waterMl / 1000).toFixed(2)} L)`;

    const stepPct = stepsTarget > 0 ? Math.min(100, Math.round((stepsCount / stepsTarget) * 100)) : 0;
    if (stepsSlider) {
      stepsSlider.max = stepsTarget;
      stepsSlider.value = Math.min(stepsCount, stepsTarget);
    }
    if (stepsExactInput && document.activeElement !== stepsExactInput) {
      stepsExactInput.value = stepsCount;
    }
    const extraBadge = stepsCount > stepsTarget ? ` (+${(stepsCount - stepsTarget).toLocaleString()} extra!)` : "";
    const stepsTextEl = document.getElementById("steps-text");
    const stepsPctEl = document.getElementById("steps-pct");
    const stepsRingEl = document.getElementById("steps-ring");
    const stepsDistEl = document.getElementById("steps-distance");
    const stepsCalEl = document.getElementById("steps-calories");

    if (stepsTextEl) stepsTextEl.textContent = `${stepsCount.toLocaleString()} / ${stepsTarget.toLocaleString()}${extraBadge}`;
    if (stepsPctEl) stepsPctEl.textContent = `${stepPct}%`;
    if (stepsRingEl) stepsRingEl.style.background = `conic-gradient(var(--orange) ${stepPct * 3.6}deg, var(--ring-track) 0deg)`;
    if (stepsDistEl) stepsDistEl.textContent = `~${(stepsCount * 0.00076).toFixed(2)} km walked today`;
    if (stepsCalEl) stepsCalEl.textContent = `~${stepCalLost} kcal burned from steps`;

    renderCompactBadgesPreview(freshUsers[activeUser]);
  }

  function setWater(newVal) {
    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);
    log.waterMl = Math.max(0, Number(newVal) || 0);
    freshUsers[activeUser].logs[getTodayKey()] = log;
    saveAllUsers(freshUsers);
    renderDashboard(false, true);
  }

  if (waterSlider) {
    waterSlider.addEventListener("input", () => setWater(waterSlider.value));
  }

  document.querySelectorAll(".water-container-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const addMl = Number(btn.dataset.ml);
      lastWaterAdded = addMl;
      const freshUsers = getAllUsers();
      const { log } = getTodayLog(freshUsers, activeUser);
      setWater((Number(log.waterMl) || 0) + addMl);
    });
  });

  const waterUndoBtn = document.getElementById("water-undo-btn");
  if (waterUndoBtn) {
    waterUndoBtn.addEventListener("click", () => {
      if (lastWaterAdded > 0) {
        const freshUsers = getAllUsers();
        const { log } = getTodayLog(freshUsers, activeUser);
        setWater((Number(log.waterMl) || 0) - lastWaterAdded);
        lastWaterAdded = 0;
      }
    });
  }

  const waterResetBtn = document.getElementById("water-reset-btn");
  if (waterResetBtn) {
    waterResetBtn.addEventListener("click", () => setWater(0));
  }

  function setSteps(newVal) {
    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);
    const machineSteps = (log.exercises || []).reduce(
      (s, ex) => s + Math.max(0, Math.round(Number(ex && ex.autoSteps) || 0)),
      0
    );
    const targetTotal = Math.max(0, Math.round(Number(newVal) || 0));
    log.manualSteps = Math.max(0, targetTotal - machineSteps);
    syncLogStepTotals(log);
    freshUsers[activeUser].logs[getTodayKey()] = log;
    saveAllUsers(freshUsers);
    renderDashboard(false, true);
  }

  function addStepsDelta(delta) {
    if (!delta) return;
    lastStepsAdded = Math.round(delta);
    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);
    log.manualSteps = Math.max(0, (Number(log.manualSteps) || 0) + lastStepsAdded);
    syncLogStepTotals(log);
    freshUsers[activeUser].logs[getTodayKey()] = log;
    saveAllUsers(freshUsers);
    renderDashboard(false, true);
  }

  if (stepsSlider) {
    stepsSlider.addEventListener("input", () => setSteps(stepsSlider.value));
  }

  const plusOneBtn = document.getElementById("steps-plus-one-btn");
  const minusOneBtn = document.getElementById("steps-minus-one-btn");
  const exactSetBtn = document.getElementById("steps-exact-set-btn");
  if (plusOneBtn) plusOneBtn.addEventListener("click", () => addStepsDelta(1));
  if (minusOneBtn) minusOneBtn.addEventListener("click", () => addStepsDelta(-1));
  if (exactSetBtn) exactSetBtn.addEventListener("click", () => {
    if (stepsExactInput) setSteps(stepsExactInput.value);
  });

  document.querySelectorAll(".step-preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      addStepsDelta(Number(btn.dataset.steps));
    });
  });

  const stepsUndoBtn = document.getElementById("steps-undo-btn");
  if (stepsUndoBtn) {
    stepsUndoBtn.addEventListener("click", () => {
      if (lastStepsAdded !== 0) {
        const freshUsers = getAllUsers();
        const { log } = getTodayLog(freshUsers, activeUser);
        log.manualSteps = Math.max(0, (Number(log.manualSteps) || 0) - lastStepsAdded);
        syncLogStepTotals(log);
        freshUsers[activeUser].logs[getTodayKey()] = log;
        saveAllUsers(freshUsers);
        lastStepsAdded = 0;
        renderDashboard(false, true);
      }
    });
  }

  const stepsResetBtn = document.getElementById("steps-reset-btn");
  if (stepsResetBtn) {
    stepsResetBtn.addEventListener("click", () => {
      const freshUsers = getAllUsers();
      const { log } = getTodayLog(freshUsers, activeUser);
      log.manualSteps = 0;
      syncLogStepTotals(log);
      freshUsers[activeUser].logs[getTodayKey()] = log;
      saveAllUsers(freshUsers);
      renderDashboard(false, true);
    });
  }

  const checkAlertBtn = document.getElementById("check-alert-btn");
  if (checkAlertBtn) {
    checkAlertBtn.addEventListener("click", () => {
      const freshUsers = getAllUsers();
      const p = freshUsers[activeUser].profile;
      const { log } = getTodayLog(freshUsers, activeUser);
      const minCal = Number(p.minCal) || 1400;
      const maxCal = Number(p.maxCal) || 2200;
      const calTaken = log.foods.reduce((s, i) => s + (Number(i && i.calories) || 0), 0);

      if (calTaken > maxCal) {
        showPopup("Calorie Overflow Warning", `Your calorie intake is over by ${Math.round(calTaken - maxCal)} kcal today!`);
      } else if (calTaken < minCal) {
        showPopup("Low Calorie Reminder", `Your calorie intake is low. Go for ${Math.round(minCal - calTaken)} more kcal before midnight!`);
      } else {
        showPopup("On Track!", `Great job! Your calorie intake (${Math.round(calTaken)} kcal) is inside your Fitora target range.`);
      }
    });
  }

  const syncModal = document.getElementById("cloud-sync-modal");
  const avatarTrigger = document.getElementById("user-avatar-display");
  if (syncModal) {
    const urlInput = document.getElementById("firebase-db-url");
    const syncFb = document.getElementById("cloud-sync-feedback");

    function openProfileSyncModal() {
      const fresh = getAllUsers();
      const ffi = ensureUserFitoraId(fresh, activeUser);
      const prof = (fresh[activeUser] && fresh[activeUser].profile) || {};
      const nameEl = document.getElementById("profile-modal-name");
      const emailEl = document.getElementById("profile-modal-email");
      const ffiEl = document.getElementById("profile-modal-ffi");
      if (nameEl) nameEl.textContent = prof.name || activeUser.split("@")[0];
      if (emailEl) emailEl.textContent = activeUser;
      if (ffiEl) ffiEl.textContent = `Fitora ID: ${ffi}`;

      if (urlInput) urlInput.value = getCloudDbUrl();
      if (syncFb) syncFb.textContent = "";
      syncModal.classList.add("show");
    }

    if (avatarTrigger) {
      avatarTrigger.addEventListener("click", openProfileSyncModal);
      avatarTrigger.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openProfileSyncModal();
        }
      });
    }

    const closeSyncBtn = document.getElementById("close-cloud-sync-btn");
    if (closeSyncBtn) {
      closeSyncBtn.addEventListener("click", () => {
        syncModal.classList.remove("show");
      });
    }

    const saveCloudBtn = document.getElementById("save-cloud-url-btn");
    if (saveCloudBtn) {
      saveCloudBtn.addEventListener("click", () => {
        if (urlInput) localStorage.setItem("fittrack_cloud_db_url", urlInput.value.trim());
        const fresh = getAllUsers();
        pushUserToCloud(activeUser, fresh[activeUser]);
        if (syncFb) syncFb.textContent = "Cloud URL saved & your latest progress has been pushed!";
      });
    }

    const pullCloudBtn = document.getElementById("pull-cloud-now-btn");
    if (pullCloudBtn) {
      pullCloudBtn.addEventListener("click", async () => {
        if (urlInput) localStorage.setItem("fittrack_cloud_db_url", urlInput.value.trim());
        if (syncFb) syncFb.textContent = "Scanning cloud data...";
        const data = await pullUserFromCloud(activeUser);
        if (data && data.profile) {
          renderDashboard(false, false);
          if (syncFb) syncFb.textContent = "Scanned & synced latest progress from cloud!";
        } else if (syncFb) {
          syncFb.textContent = "No newer cloud data found—try Save & Push Now first.";
        }
      });
    }

    const copyBackupBtn = document.getElementById("copy-account-backup-btn");
    if (copyBackupBtn) {
      copyBackupBtn.addEventListener("click", () => {
        const fresh = getAllUsers();
        const key = "FSA-" + encodeSyncCode({ e: activeUser, u: fresh[activeUser] }).replace(/^FFI-/, "");
        if (navigator.clipboard) navigator.clipboard.writeText(key).catch(() => {});
        if (syncFb) syncFb.textContent = "Full Account Sync Key copied! Paste it on your other device to restore everything.";
      });
    }

    const applyBackupBtn = document.getElementById("apply-account-backup-btn");
    if (applyBackupBtn) {
      applyBackupBtn.addEventListener("click", () => {
        try {
          const inputEl = document.getElementById("import-account-backup-input");
          const raw = (inputEl ? inputEl.value : "").trim().replace(/^FSA-/, "FFI-");
          const parsed = decodeSyncCode(raw);
          if (!parsed || !parsed.e || !parsed.u) throw new Error("Invalid key");
          const fresh = getAllUsers();
          fresh[parsed.e] = parsed.u;
          saveAllUsers(fresh);
          setSession(parsed.e, true);
          if (syncFb) syncFb.textContent = "Account restored! Reloading...";
          setTimeout(() => window.location.reload(), 600);
        } catch (err) {
          if (syncFb) syncFb.textContent = "Invalid Account Sync Key.";
        }
      });
    }
  }

  const checkinModal = document.getElementById("weight-checkin-modal");
  const checkinForm = document.getElementById("weight-checkin-form");
  const checkinFreqEl = document.getElementById("checkin-freq");
  const checkinDateEl = document.getElementById("checkin-next-date");
  const checkinWeightEl = document.getElementById("checkin-weight-input");
  const checkinRecalcEl = document.getElementById("checkin-recalc-targets");

  function openWeightCheckinModal() {
    if (!checkinModal) return;
    const fresh = getAllUsers();
    const p = fresh[activeUser].profile;
    const freq = p.weightCheckFreq || "weekly";
    if (checkinFreqEl) checkinFreqEl.value = freq;
    if (checkinDateEl) checkinDateEl.value = p.nextWeightCheckDate || getDefaultNextCheckinDate(freq);
    if (checkinWeightEl) checkinWeightEl.value = p.weight || 70;
    checkinModal.classList.add("show");
  }

  if (checkinModal && checkinForm) {
    const closeCheckinBtn = document.getElementById("close-checkin-btn");
    if (closeCheckinBtn) {
      closeCheckinBtn.addEventListener("click", () => {
        checkinModal.classList.remove("show");
      });
    }

    const snoozeCheckinBtn = document.getElementById("snooze-checkin-btn");
    if (snoozeCheckinBtn) {
      snoozeCheckinBtn.addEventListener("click", () => {
        const fresh = getAllUsers();
        fresh[activeUser].profile.nextWeightCheckDate = shiftDateKey(getTodayKey(), 2);
        saveAllUsers(fresh);
        checkinModal.classList.remove("show");
      });
    }

    if (checkinFreqEl) {
      checkinFreqEl.addEventListener("change", () => {
        if (checkinDateEl) checkinDateEl.value = getDefaultNextCheckinDate(checkinFreqEl.value);
      });
    }

    checkinForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const newW = Number(checkinWeightEl ? checkinWeightEl.value : 0);
      const freq = checkinFreqEl ? checkinFreqEl.value : "weekly";
      const nextDt = (checkinDateEl && checkinDateEl.value) || getDefaultNextCheckinDate(freq);
      if (newW <= 0) return;

      const fresh = getAllUsers();
      fresh[activeUser].profile.weightCheckFreq = freq;
      fresh[activeUser].profile.nextWeightCheckDate = nextDt;
      applyWeightUpdate(fresh, activeUser, newW, Boolean(checkinRecalcEl && checkinRecalcEl.checked));
      checkinModal.classList.remove("show");
      renderDashboard(false, false);
    });

    const pInit = getAllUsers()[activeUser].profile;
    if (!pInit.nextWeightCheckDate) {
      const fresh = getAllUsers();
      fresh[activeUser].profile.weightCheckFreq = pInit.weightCheckFreq || "weekly";
      fresh[activeUser].profile.nextWeightCheckDate = getDefaultNextCheckinDate(
        fresh[activeUser].profile.weightCheckFreq
      );
      saveAllUsers(fresh);
    } else if (getTodayKey() >= pInit.nextWeightCheckDate) {
      openWeightCheckinModal();
    }
  }

  renderDashboard(true, false);

  setInterval(() => {
    if (getTodayKey() !== currentSystemDay) {
      renderDashboard(false, false);
    }
  }, 30000);
}

// ==========================================
// 6. FOOD LOGGER PAGE LOGIC (food.html)
// ==========================================
const foodSearchInput = document.getElementById("food-search");
if (foodSearchInput) {
  const activeUser = getLoggedInUser();
  const users = getAllUsers();
  if (!activeUser || !users[activeUser]) {
    window.location.href = "index.html";
  }

  const resultsEl = document.getElementById("food-results");
  const presetFoodForm = document.getElementById("preset-food-form");
  const selectedNameEl = document.getElementById("selected-food-name");
  const selectedInfoEl = document.getElementById("selected-food-info");
  const clearSelectionBtn = document.getElementById("clear-selection-btn");
  const unitSelect = document.getElementById("food-unit");
  const qtyInput = document.getElementById("food-qty");
  const qtyLabel = document.getElementById("qty-label");
  const previewEl = document.getElementById("food-preview");
  const listEl = document.getElementById("food-log-list");

  const customUnitTypeEl = document.getElementById("custom-unit-type");
  const customAmountLabelEl = document.getElementById("custom-amount-label");
  const customAmountInputEl = document.getElementById("custom-grams");

  let selectedFood = null;
  let sharedFoodsCache = [];

  function showResultsList() {
    if (!resultsEl) return;
    resultsEl.style.display = "flex";
    resultsEl.style.flexDirection = "column";
    resultsEl.style.gap = "8px";
  }

  function normalizeMeasureUnit(unit) {
    return String(unit || "g").toLowerCase() === "ml" ? "ml" : "g";
  }

  function normalizeFoodDedupeKey(name) {
    return String(name || "")
      .toLowerCase()
      .replace(/\([^)]*\)/g, " ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function makeSharedFoodKey(name) {
    return normalizeFoodDedupeKey(name).replace(/\s+/g, "_") || "food_item";
  }

  function loadSharedFoodsLocal() {
    try {
      const raw = JSON.parse(localStorage.getItem("fitora_shared_foods_cache") || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch (e) {
      return [];
    }
  }

  function saveSharedFoodsLocal(arr) {
    localStorage.setItem("fitora_shared_foods_cache", JSON.stringify(arr));
  }

  function isAlreadyInKnownCatalog(name) {
    const targetKey = normalizeFoodDedupeKey(name);
    if (!targetKey) return true;

    const inBase = (typeof FOOD_DB !== "undefined" && Array.isArray(FOOD_DB) ? FOOD_DB : []).some(
      (f) => normalizeFoodDedupeKey(f.name) === targetKey
    );
    if (inBase) return true;

    const sharedList = sharedFoodsCache.length ? sharedFoodsCache : loadSharedFoodsLocal();
    return sharedList.some((f) => normalizeFoodDedupeKey(f.name) === targetKey);
  }

  async function pushSharedFoodToCloud(foodObj) {
    const dbUrl = getCloudDbUrl();
    if (!dbUrl || !foodObj || !foodObj.name) return;
    const mUnit = normalizeMeasureUnit(foodObj.measureUnit);
    const key = makeSharedFoodKey(foodObj.name);
    const payload = {
      name: foodObj.name.trim(),
      cal100: Number(foodObj.cal100) || 0,
      protein100: Number(foodObj.protein100) || 0,
      unitName: mUnit === "ml" ? "Milliliters" : "Servings",
      servingGrams: Number(foodObj.servingGrams) || 100,
      measureUnit: mUnit,
      defaultUnit: "grams",
      sharedBy: activeUser || "fitora-user",
      updatedAt: Date.now()
    };

    try {
      await fetch(`${dbUrl}/fitora_shared_foods/${encodeURIComponent(key)}.json`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    } catch (e) {}
  }

  async function pullSharedFoodsFromCloud() {
    const dbUrl = getCloudDbUrl();
    if (!dbUrl) return [];
    try {
      const res = await fetch(`${dbUrl}/fitora_shared_foods.json`);
      if (!res.ok) return [];
      const data = await res.json();
      if (!data || typeof data !== "object") return [];
      const list = Object.values(data)
        .filter((item) => item && item.name)
        .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
      sharedFoodsCache = list;
      saveSharedFoodsLocal(list);
      return list;
    } catch (e) {
      return [];
    }
  }

  function getCombinedFoodDB() {
    const freshUsers = getAllUsers();
    const savedCustom = ((freshUsers[activeUser] && freshUsers[activeUser].customFoods) || []).map((f) => ({
      ...f,
      sourceTag: "Personal",
      measureUnit: normalizeMeasureUnit(f.measureUnit)
    }));
    const baseDb = (typeof FOOD_DB !== "undefined" && Array.isArray(FOOD_DB) ? FOOD_DB : []).map((f) => ({
      ...f,
      sourceTag: "",
      measureUnit: normalizeMeasureUnit(f.measureUnit)
    }));
    const sharedList = (sharedFoodsCache.length ? sharedFoodsCache : loadSharedFoodsLocal()).map((f) => ({
      ...f,
      sourceTag: "Shared",
      measureUnit: normalizeMeasureUnit(f.measureUnit)
    }));

    const seenNames = new Set();
    const merged = [];
    [...savedCustom, ...sharedList, ...baseDb].forEach((item) => {
      const normName = normalizeFoodDedupeKey(item.name);
      if (normName && !seenNames.has(normName)) {
        seenNames.add(normName);
        merged.push({ ...item, measureUnit: normalizeMeasureUnit(item.measureUnit) });
      }
    });
    return merged;
  }

  function renderSearchResults(filterText = "") {
    const query = filterText.trim().toLowerCase();
    const allFoods = getCombinedFoodDB();
    const filtered = query
      ? allFoods.filter((f) => f.name.toLowerCase().includes(query))
      : allFoods.slice(0, 14);

    resultsEl.innerHTML = "";
    if (filtered.length === 0) {
      resultsEl.innerHTML = `<p class="empty-msg" style="padding: 8px 0;">No match found — add it in Custom Food below (in g or ml).</p>`;
      return;
    }

    filtered.forEach((item) => {
      const mUnit = normalizeMeasureUnit(item.measureUnit);
      const uName = item.unitName || (mUnit === "ml" ? "Milliliters" : "Servings");
      const singularUnit = uName.replace(/s$/, "");
      const servingSize = Number(item.servingGrams) || 100;
      const servingCal = Math.round(((Number(item.cal100) || 0) / 100) * servingSize);
      const servingProt = (((Number(item.protein100) || 0) / 100) * servingSize).toFixed(1);
      const tagHtml = item.sourceTag === "Shared" ? `<span class="shared-tag">Shared</span>` : "";

      const card = document.createElement("div");
      card.className = "food-result-item";
      card.innerHTML = `
        <div class="food-result-title">${item.name}${tagHtml}</div>
        <div class="food-result-meta">
          <strong>1 ${singularUnit} (${servingSize}${mUnit}):</strong> ${servingCal} kcal, ${servingProt}g protein
           |  <strong>Per 100${mUnit}:</strong> ${Number(item.cal100) || 0} kcal, ${Number(item.protein100) || 0}g protein
        </div>
      `;
      card.addEventListener("click", () => selectFoodItem(item));
      resultsEl.appendChild(card);
    });
  }

  function selectFoodItem(item) {
    selectedFood = {
      ...item,
      measureUnit: normalizeMeasureUnit(item.measureUnit),
      servingGrams: Number(item.servingGrams) || 100
    };
    const mUnit = selectedFood.measureUnit;
    const uName = selectedFood.unitName || (mUnit === "ml" ? "Milliliters" : "Servings");
    const singularUnit = uName.replace(/s$/, "");
    const servingCal = Math.round(((Number(selectedFood.cal100) || 0) / 100) * selectedFood.servingGrams);

    selectedNameEl.textContent = selectedFood.name;
    selectedInfoEl.textContent = `1 ${singularUnit} ≈ ${selectedFood.servingGrams}${mUnit} (${servingCal} kcal) • Per 100${mUnit}: ${Number(selectedFood.cal100) || 0} kcal, ${Number(selectedFood.protein100) || 0}g protein`;

    unitSelect.innerHTML = `
      <option value="serving">${uName} (${selectedFood.servingGrams}${mUnit} each)</option>
      <option value="grams">${mUnit === "ml" ? "Milliliters (ml)" : "Grams (g)"}</option>
    `;

    unitSelect.value = selectedFood.defaultUnit === "grams" ? "grams" : "serving";
    resultsEl.style.display = "none";
    presetFoodForm.style.display = "block";
    syncUnitInputs();
  }

  function syncUnitInputs() {
    if (!selectedFood) return;
    const mUnit = normalizeMeasureUnit(selectedFood.measureUnit);
    const uName = selectedFood.unitName || (mUnit === "ml" ? "Milliliters" : "Servings");
    if (unitSelect.value === "grams") {
      qtyLabel.textContent = mUnit === "ml" ? "Volume (ml)" : "Weight (g)";
      qtyInput.value = Math.round(selectedFood.servingGrams);
    } else {
      qtyLabel.textContent = `No. of ${uName}`;
      qtyInput.value = 1;
    }
    updateFoodPreview();
  }

  function updateFoodPreview() {
    if (!selectedFood) return;
    const val = Number(qtyInput.value) || 0;
    if (val <= 0) {
      previewEl.innerHTML = `Auto-calculated: <strong>0 kcal</strong> | <strong>0 g protein</strong>`;
      return;
    }

    const mUnit = normalizeMeasureUnit(selectedFood.measureUnit);
    const uName = selectedFood.unitName || (mUnit === "ml" ? "Milliliters" : "Servings");
    const totalAmount = unitSelect.value === "grams" ? val : val * selectedFood.servingGrams;
    const totalCal = Math.round(((Number(selectedFood.cal100) || 0) / 100) * totalAmount);
    const totalProt = (((Number(selectedFood.protein100) || 0) / 100) * totalAmount).toFixed(1);

    const amountText =
      unitSelect.value === "grams"
        ? `${Math.round(totalAmount)}${mUnit}`
        : `${val} ${uName} (~${Math.round(totalAmount)}${mUnit})`;

    previewEl.innerHTML = `<strong>${amountText}</strong> → <strong>${totalCal} kcal</strong> | <strong>${totalProt} g protein</strong>`;
  }

  if (customUnitTypeEl && customAmountLabelEl) {
    customUnitTypeEl.addEventListener("change", () => {
      const u = normalizeMeasureUnit(customUnitTypeEl.value);
      customAmountLabelEl.textContent = u === "ml" ? "Volume (ml)" : "Amount (g)";
    });
  }

  foodSearchInput.addEventListener("input", () => {
    showResultsList();
    renderSearchResults(foodSearchInput.value);
  });

  clearSelectionBtn.addEventListener("click", () => {
    selectedFood = null;
    presetFoodForm.style.display = "none";
    showResultsList();
    foodSearchInput.focus();
  });

  unitSelect.addEventListener("change", syncUnitInputs);
  qtyInput.addEventListener("input", updateFoodPreview);

  function renderFoodLog() {
    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);

    const totalCal = log.foods.reduce((s, f) => s + (Number(f.calories) || 0), 0);
    const totalProt = log.foods.reduce((s, f) => s + (Number(f.protein) || 0), 0);

    document.getElementById("food-total-cal").textContent = `${Math.round(totalCal)} kcal`;
    document.getElementById("food-total-protein").textContent = `${totalProt.toFixed(1)} g`;

    if (log.foods.length === 0) {
      listEl.innerHTML = `<p class="empty-msg">No foods logged yet today.</p>`;
      return;
    }

    listEl.innerHTML = "";
    log.foods.forEach((item, index) => {
      const mUnit = normalizeMeasureUnit(item.measureUnit);
      const qtyTag = item.amountLabel
        ? `${item.amountLabel} • `
        : item.grams
        ? `${Math.round(item.grams)}${mUnit} • `
        : "";
      const row = document.createElement("div");
      row.className = "log-item";
      row.innerHTML = `
        <div class="log-info">
          <strong>${item.name}</strong>
          <span class="log-meta">
            <span class="meal-tag">${item.meal}</span>
            ${qtyTag}${Math.round(item.calories)} kcal • ${Number(item.protein).toFixed(1)}g protein
          </span>
        </div>
        <button type="button" class="delete-btn" data-index="${index}">Delete</button>
      `;
      listEl.appendChild(row);
    });

    listEl.querySelectorAll(".delete-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.index);
        const updatedUsers = getAllUsers();
        const { log: updatedLog } = getTodayLog(updatedUsers, activeUser);
        updatedLog.foods.splice(idx, 1);
        updatedUsers[activeUser].logs[getTodayKey()] = updatedLog;
        saveAllUsers(updatedUsers);
        renderFoodLog();
      });
    });
  }

  presetFoodForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!selectedFood) return;

    const val = Number(qtyInput.value);
    const meal = document.getElementById("food-meal").value;
    if (val <= 0) return;

    const mUnit = normalizeMeasureUnit(selectedFood.measureUnit);
    const uName = selectedFood.unitName || (mUnit === "ml" ? "Milliliters" : "Servings");
    const totalAmount = unitSelect.value === "grams" ? val : val * selectedFood.servingGrams;
    const totalCal = Math.round(((Number(selectedFood.cal100) || 0) / 100) * totalAmount);
    const totalProt = Number((((Number(selectedFood.protein100) || 0) / 100) * totalAmount).toFixed(1));
    const amountLabel =
      unitSelect.value === "grams"
        ? `${Math.round(totalAmount)}${mUnit}`
        : `${val} ${uName} (${Math.round(totalAmount)}${mUnit})`;

    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);
    log.foods.push({
      name: selectedFood.name,
      grams: Math.round(totalAmount),
      measureUnit: mUnit,
      amountLabel,
      meal,
      calories: totalCal,
      protein: totalProt,
    });
    freshUsers[activeUser].logs[getTodayKey()] = log;
    saveAllUsers(freshUsers);

    selectedFood = null;
    presetFoodForm.style.display = "none";
    foodSearchInput.value = "";
    showResultsList();
    renderSearchResults("");
    renderFoodLog();
  });

  document.getElementById("custom-food-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("custom-name").value.trim();
    const mUnit = normalizeMeasureUnit(customUnitTypeEl ? customUnitTypeEl.value : "g");
    const amount = Number(customAmountInputEl ? customAmountInputEl.value : 100) || 100;
    const calories = Number(document.getElementById("custom-cal").value) || 0;
    const protein = Number(document.getElementById("custom-protein").value) || 0;
    const meal = document.getElementById("custom-meal").value;
    const saveToDb = document.getElementById("save-custom-db").checked;

    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);
    log.foods.push({
      name,
      grams: amount,
      measureUnit: mUnit,
      amountLabel: `${amount}${mUnit}`,
      meal,
      calories,
      protein
    });
    freshUsers[activeUser].logs[getTodayKey()] = log;

    if (saveToDb && name) {
      const cal100 = Number(((calories / amount) * 100).toFixed(1));
      const protein100 = Number(((protein / amount) * 100).toFixed(1));
      const newNormKey = normalizeFoodDedupeKey(name);

      if (!Array.isArray(freshUsers[activeUser].customFoods)) {
        freshUsers[activeUser].customFoods = [];
      }
      const personalIdx = freshUsers[activeUser].customFoods.findIndex(
        (f) => normalizeFoodDedupeKey(f.name) === newNormKey
      );
      const personalEntry = {
        name,
        cal100,
        protein100,
        unitName: mUnit === "ml" ? "Milliliters" : "Servings",
        servingGrams: amount,
        measureUnit: mUnit,
        defaultUnit: "grams",
      };
      if (personalIdx >= 0) {
        freshUsers[activeUser].customFoods[personalIdx] = personalEntry;
      } else {
        freshUsers[activeUser].customFoods.unshift(personalEntry);
      }

      if (!isAlreadyInKnownCatalog(name)) {
        const sharedItem = {
          ...personalEntry,
          updatedAt: Date.now()
        };
        const existingShared = loadSharedFoodsLocal().filter(
          (x) => normalizeFoodDedupeKey(x.name) !== newNormKey
        );
        sharedFoodsCache = [sharedItem, ...existingShared];
        saveSharedFoodsLocal(sharedFoodsCache);
        await pushSharedFoodToCloud(sharedItem);
      }
    }

    saveAllUsers(freshUsers);
    e.target.reset();
    if (customUnitTypeEl) customUnitTypeEl.value = "g";
    if (customAmountLabelEl) customAmountLabelEl.textContent = "Amount (g)";
    if (customAmountInputEl) customAmountInputEl.value = 100;
    renderSearchResults(foodSearchInput.value);
    renderFoodLog();
  });

  showResultsList();
  sharedFoodsCache = loadSharedFoodsLocal();
  renderSearchResults("");
  renderFoodLog();
  pullSharedFoodsFromCloud().then(() => {
    if (!selectedFood) renderSearchResults(foodSearchInput.value);
  });
}

// ==========================================
// 7. EXERCISE LOGGER PAGE LOGIC (exercise.html)
// ==========================================
const exSearchInput = document.getElementById("ex-search");
if (exSearchInput) {
  const activeUser = getLoggedInUser();
  const users = getAllUsers();
  if (!activeUser || !users[activeUser]) {
    window.location.href = "index.html";
  }

  function getActiveUserWeight() {
    const fresh = getAllUsers();
    const w = fresh[activeUser] && fresh[activeUser].profile && Number(fresh[activeUser].profile.weight);
    return w && w > 0 ? w : 70;
  }

  const resultsEl = document.getElementById("ex-results");
  const presetExForm = document.getElementById("preset-ex-form");
  const selectedNameEl = document.getElementById("selected-ex-name");
  const selectedInfoEl = document.getElementById("selected-ex-info");
  const clearExBtn = document.getElementById("clear-ex-btn");
  const minsInput = document.getElementById("ex-mins");
  const notesInput = document.getElementById("ex-notes");
  const previewEl = document.getElementById("ex-preview");
  const listEl = document.getElementById("ex-log-list");
  const musclesEl = document.getElementById("muscles-worked-list");

  const customExFormEl = document.getElementById("custom-ex-form");
  const customExMinsEl = document.getElementById("custom-ex-mins");
  const customExCalEl = document.getElementById("custom-ex-cal");

  let selectedEx = null;
  let sharedExercisesCache = [];

  function normalizeExDedupeKey(name) {
    return String(name || "")
      .toLowerCase()
      .replace(/\([^)]*\)/g, " ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function loadSharedExercisesLocal() {
    try {
      const raw = JSON.parse(localStorage.getItem("fitora_shared_exercises_cache") || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch (e) {
      return [];
    }
  }

  function saveSharedExercisesLocal(arr) {
    localStorage.setItem("fitora_shared_exercises_cache", JSON.stringify(arr));
  }

  function isExerciseAlreadyKnown(name) {
    const targetKey = normalizeExDedupeKey(name);
    if (!targetKey) return true;
    const inBase = (typeof EXERCISE_DB !== "undefined" && Array.isArray(EXERCISE_DB) ? EXERCISE_DB : []).some(
      (ex) => normalizeExDedupeKey(ex.name) === targetKey
    );
    if (inBase) return true;
    const sharedList = sharedExercisesCache.length ? sharedExercisesCache : loadSharedExercisesLocal();
    return sharedList.some((ex) => normalizeExDedupeKey(ex.name) === targetKey);
  }

  async function pushSharedExerciseToCloud(exObj) {
    const dbUrl = getCloudDbUrl();
    if (!dbUrl || !exObj || !exObj.name) return;
    const key = normalizeExDedupeKey(exObj.name).replace(/\s+/g, "_") || "exercise_item";
    const payload = {
      name: exObj.name.trim(),
      category: exObj.category || "Shared",
      met: Number(exObj.met) || 5.0,
      impact: exObj.impact || "Full Body",
      sharedBy: activeUser || "fitora-user",
      updatedAt: Date.now()
    };
    try {
      await fetch(`${dbUrl}/fitora_shared_exercises/${encodeURIComponent(key)}.json`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    } catch (e) {}
  }

  async function pullSharedExercisesFromCloud() {
    const dbUrl = getCloudDbUrl();
    if (!dbUrl) return [];
    try {
      const res = await fetch(`${dbUrl}/fitora_shared_exercises.json`);
      if (!res.ok) return [];
      const data = await res.json();
      if (!data || typeof data !== "object") return [];
      const list = Object.values(data)
        .filter((item) => item && item.name)
        .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
      sharedExercisesCache = list;
      saveSharedExercisesLocal(list);
      return list;
    } catch (e) {
      return [];
    }
  }

  function calcBurn(met, mins) {
    const weightKg = getActiveUserWeight();
    const safeMet = Number(met) || 4.0;
    const safeMins = Math.max(0, Number(mins) || 0);
    return Math.round(safeMet * weightKg * (safeMins / 60));
  }

  function syncCustomExEstimate() {
    if (!customExMinsEl || !customExCalEl) return;
    const mins = Math.max(0, Number(customExMinsEl.value) || 0);
    const suggested = mins > 0 ? calcBurn(5.0, mins) : 0;
    customExCalEl.placeholder = suggested > 0 ? `Auto est: ~${suggested} kcal` : "e.g. 120";
  }

  if (customExMinsEl) {
    customExMinsEl.addEventListener("input", syncCustomExEstimate);
    syncCustomExEstimate();
  }

  const tmForm = document.getElementById("treadmill-ex-form");
  const tmMinsEl = document.getElementById("tm-ex-mins");
  const tmSpeedEl = document.getElementById("tm-ex-speed");
  const tmInclineEl = document.getElementById("tm-ex-incline");
  const tmDistEl = document.getElementById("tm-ex-dist");
  const tmCalOverrideEl = document.getElementById("tm-ex-cal-override");
  const tmSyncStepsEl = document.getElementById("tm-sync-steps");
  const tmPreviewEl = document.getElementById("tm-ex-preview");
  const inclineGroup = document.getElementById("incline-group");
  const inclinePresets = document.getElementById("incline-presets");
  const syncStepsRow = document.getElementById("sync-steps-row");

  const modeManualBtn = document.getElementById("mode-manual-btn");
  const modePhotoBtn = document.getElementById("mode-photo-btn");
  const photoBox = document.getElementById("machine-photo-box");
  const photoInput = document.getElementById("machine-photo-input");
  const photoPreview = document.getElementById("machine-photo-preview");
  const ocrStatus = document.getElementById("ocr-status");

  let selectedMachine = "treadmill";

  document.querySelectorAll(".machine-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".machine-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      selectedMachine = tab.dataset.machine;

      if (selectedMachine === "treadmill") {
        tmSpeedEl.value = 5.2;
        inclineGroup.style.display = "block";
        inclinePresets.style.display = "flex";
        syncStepsRow.style.display = "flex";
        tmSyncStepsEl.checked = true;
      } else if (selectedMachine === "crosstrainer") {
        tmSpeedEl.value = 6.0;
        inclineGroup.style.display = "block";
        inclinePresets.style.display = "none";
        syncStepsRow.style.display = "flex";
        tmSyncStepsEl.checked = true;
      } else {
        tmSpeedEl.value = 18.0;
        inclineGroup.style.display = "none";
        inclinePresets.style.display = "none";
        syncStepsRow.style.display = "none";
        tmSyncStepsEl.checked = false;
      }
      updateTreadmillExPreview();
    });
  });

  if (modeManualBtn && modePhotoBtn) {
    modeManualBtn.addEventListener("click", () => {
      modeManualBtn.classList.add("active");
      modePhotoBtn.classList.remove("active");
      photoBox.style.display = "none";
    });

    modePhotoBtn.addEventListener("click", () => {
      modePhotoBtn.classList.add("active");
      modeManualBtn.classList.remove("active");
      photoBox.style.display = "block";
    });
  }

  function parseMachineOCR(rawText) {
    const text = rawText.replace(/\n/g, " ").replace(/,/g, ".");
    const found = {};

    const timeColon = text.match(/(\d{1,2})\s*:\s*(\d{2})/);
    const timeMin = text.match(/(?:time|min|mins)[^\d]{0,8}(\d{1,3}(?:\.\d)?)/i);
    if (timeColon) {
      found.mins = Number((Number(timeColon[1]) + Number(timeColon[2]) / 60).toFixed(1));
    } else if (timeMin) {
      found.mins = Number(timeMin[1]);
    }

    const calMatch =
      text.match(/(?:kcal|cal|calories)[^\d]{0,8}(\d{2,4})/i) ||
      text.match(/(\d{2,4})\s*(?:kcal|cal)/i);
    if (calMatch) found.calories = Number(calMatch[1]);

    const distMatch =
      text.match(/(?:dist|distance)[^\d]{0,8}(\d{1,2}\.\d{1,2}|\d{1,2})/i) ||
      text.match(/(\d{1,2}\.\d{1,2})\s*(?:km|mi)/i);
    if (distMatch) found.distance = Number(distMatch[1]);

    const speedMatch =
      text.match(/(?:spd|speed)[^\d]{0,8}(\d{1,2}(?:\.\d)?)/i) ||
      text.match(/(\d{1,2}\.\d)\s*(?:km\/h|kph)/i);
    if (speedMatch) found.speed = Number(speedMatch[1]);

    const incMatch = text.match(/(?:inc|incline|lvl|level)[^\d]{0,8}(\d{1,2}(?:\.\d)?)/i);
    if (incMatch) found.incline = Number(incMatch[1]);

    return found;
  }

  if (photoInput) {
    photoInput.addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = () => {
        photoPreview.src = reader.result;
        photoPreview.style.display = "inline-block";
      };
      reader.readAsDataURL(file);

      ocrStatus.style.display = "block";
      ocrStatus.textContent = "Scanning machine screen... please wait (first scan downloads OCR engine).";

      if (typeof Tesseract === "undefined") {
        ocrStatus.textContent = "OCR library failed to load (check internet connection). Please enter values manually below.";
        return;
      }

      try {
        const result = await Tesseract.recognize(file, "eng", {
          logger: (m) => {
            if (m.status === "recognizing text") {
              ocrStatus.textContent = `Scanning display... ${Math.round(m.progress * 100)}%`;
            }
          },
        });

        const parsed = parseMachineOCR(result.data.text || "");
        const filledFields = [];

        if (parsed.mins) { tmMinsEl.value = parsed.mins; filledFields.push(`Time: ${parsed.mins}m`); }
        if (parsed.distance) { tmDistEl.value = parsed.distance; filledFields.push(`Dist: ${parsed.distance}km`); }
        if (parsed.calories) { tmCalOverrideEl.value = parsed.calories; filledFields.push(`Cal: ${parsed.calories}`); }
        if (parsed.speed) { tmSpeedEl.value = parsed.speed; filledFields.push(`Speed: ${parsed.speed}`); }
        if (parsed.incline !== undefined) { tmInclineEl.value = parsed.incline; filledFields.push(`Incline: ${parsed.incline}`); }

        if (filledFields.length > 0) {
          ocrStatus.innerHTML = `<strong>Auto-filled:</strong> ${filledFields.join(" • ")}. Verify numbers below & click Log!`;
        } else {
          ocrStatus.textContent = "Photo uploaded! Couldn't read glowing digits clearly — please type the numbers from your photo below.";
        }
        updateTreadmillExPreview();
      } catch (err) {
        ocrStatus.textContent = "Could not scan image. Please enter the values manually below.";
      }
    });
  }

  function calculateTreadmillStats() {
    const weightKg = getActiveUserWeight();
    const mins = Math.max(0, Number(tmMinsEl.value) || 0);
    const speedKmh = Math.max(0, Number(tmSpeedEl.value) || 0);
    const inclinePct = Math.max(0, Number(tmInclineEl.value) || 0);
    const manualDist = Math.max(0, Number(tmDistEl.value) || 0);
    const manualCal = Math.max(0, Number(tmCalOverrideEl.value) || 0);

    if (mins <= 0) {
      return { distanceKm: 0, steps: 0, calories: 0, impact: "Cardio & Legs" };
    }

    const distanceKm = manualDist > 0 ? manualDist : (mins / 60) * speedKmh;
    let calories = 0;
    let steps = 0;
    let impact = "Cardio, Legs & Fat Burn";

    if (selectedMachine === "treadmill") {
      const baseStepsPerKm = speedKmh > 6.5 ? 1120 : 1315;
      const inclineStrideFactor = 1 + inclinePct * 0.015;
      steps = Math.round(distanceKm * baseStepsPerKm * inclineStrideFactor);

      const speedMetersPerMin = (speedKmh * 1000) / 60;
      const grade = inclinePct / 100;
      const vo2 =
        speedKmh <= 6.5
          ? 3.5 + 0.1 * speedMetersPerMin + 1.8 * speedMetersPerMin * grade
          : 3.5 + 0.2 * speedMetersPerMin + 0.9 * speedMetersPerMin * grade;
      calories = Math.max(1, Math.round((vo2 / 3.5) * weightKg * (mins / 60)));

      if (inclinePct >= 8) impact = "Glutes, Hamstrings, Calves & High Fat Burn";
      else if (inclinePct > 0) impact = "Glutes, Calves, Cardio & Fat Burn";
    } else if (selectedMachine === "crosstrainer") {
      steps = Math.round(distanceKm * 1250);
      const met = 5.5 + inclinePct * 0.25;
      calories = Math.max(1, Math.round(met * weightKg * (mins / 60)));
      impact = "Full Body, Legs, Arms & Low-Impact Cardio";
    } else {
      steps = 0;
      const met = speedKmh >= 20 ? 8.5 : speedKmh >= 15 ? 7.0 : 5.5;
      calories = Math.max(1, Math.round(met * weightKg * (mins / 60)));
      impact = "Quads, Calves, Stamina & Cardio";
    }

    if (manualCal > 0) calories = Math.round(manualCal);
    if (!tmSyncStepsEl.checked) steps = 0;

    return { distanceKm, steps, calories, impact };
  }

  function updateTreadmillExPreview() {
    const stats = calculateTreadmillStats();
    const machineLabel =
      selectedMachine === "treadmill"
        ? Number(tmInclineEl.value) > 0
          ? `Treadmill (${tmInclineEl.value}% Incline)`
          : "Treadmill (Flat)"
        : selectedMachine === "crosstrainer"
        ? "Cross Trainer"
        : "Cycle";

    const stepsText = stats.steps > 0 ? ` | <strong>+${stats.steps.toLocaleString()} steps</strong> synced` : "";
    tmPreviewEl.innerHTML = `
      <strong>${machineLabel}</strong> • ${stats.distanceKm.toFixed(2)} km →
      <strong>${stats.calories} kcal burned</strong>${stepsText}
    `;
  }

  if (tmForm) {
    [tmMinsEl, tmSpeedEl, tmInclineEl, tmDistEl, tmCalOverrideEl, tmSyncStepsEl].forEach((el) => {
      if (el) {
        el.addEventListener("input", updateTreadmillExPreview);
        el.addEventListener("change", updateTreadmillExPreview);
      }
    });

    document.querySelectorAll(".tm-quick-incline").forEach((btn) => {
      btn.addEventListener("click", () => {
        tmInclineEl.value = btn.dataset.incline;
        updateTreadmillExPreview();
      });
    });

    tmForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const mins = Number(tmMinsEl.value);
      const speedKmh = Number(tmSpeedEl.value);
      const inclinePct = Math.max(0, Number(tmInclineEl.value) || 0);
      const stats = calculateTreadmillStats();
      if (mins <= 0) return;

      let label = "";
      if (selectedMachine === "treadmill") {
        label =
          inclinePct > 0
            ? `Inclined Treadmill (${inclinePct}% @ ${speedKmh} km/h)`
            : `Flat Treadmill (${speedKmh} km/h)`;
      } else if (selectedMachine === "crosstrainer") {
        label = `Cross Trainer (Lvl ${inclinePct} @ ${speedKmh} km/h)`;
      } else {
        label = `Cycle (${speedKmh} km/h)`;
      }

      const freshUsers = getAllUsers();
      const { log } = getTodayLog(freshUsers, activeUser);

      // Preserve existing manual steps and add machine steps cleanly on top
      syncLogStepTotals(log);
      log.exercises.push({
        name: label,
        minutes: mins,
        calories: stats.calories,
        impact: stats.impact,
        notes: `${stats.distanceKm.toFixed(2)} km${stats.steps > 0 ? ` • +${stats.steps.toLocaleString()} steps synced` : ""}`,
        autoSteps: stats.steps,
      });
      syncLogStepTotals(log);

      freshUsers[activeUser].logs[getTodayKey()] = log;
      saveAllUsers(freshUsers);
      tmDistEl.value = "";
      tmCalOverrideEl.value = "";
      if (photoPreview) photoPreview.style.display = "none";
      if (ocrStatus) ocrStatus.style.display = "none";
      if (photoInput) photoInput.value = "";
      updateTreadmillExPreview();
      renderExLog();
    });

    updateTreadmillExPreview();
  }

  function getCombinedExDB() {
    const freshUsers = getAllUsers();
    const savedCustom = ((freshUsers[activeUser] && freshUsers[activeUser].customExercises) || []).map((ex) => ({
      ...ex,
      sourceTag: "Personal"
    }));
    const sharedList = (sharedExercisesCache.length ? sharedExercisesCache : loadSharedExercisesLocal()).map((ex) => ({
      ...ex,
      sourceTag: "Shared"
    }));
    const baseDb = (typeof EXERCISE_DB !== "undefined" && Array.isArray(EXERCISE_DB) ? EXERCISE_DB : []).map((ex) => ({
      ...ex,
      sourceTag: ""
    }));

    const seenNames = new Set();
    const merged = [];
    [...savedCustom, ...sharedList, ...baseDb].forEach((ex) => {
      const key = normalizeExDedupeKey(ex.name);
      if (key && !seenNames.has(key)) {
        seenNames.add(key);
        merged.push(ex);
      }
    });
    return merged;
  }

  function renderExResults(filterText = "") {
    const query = filterText.trim().toLowerCase();
    const allEx = getCombinedExDB();
    const filtered = query
      ? allEx.filter(
          (ex) =>
            ex.name.toLowerCase().includes(query) ||
            ex.impact.toLowerCase().includes(query) ||
            (ex.category && ex.category.toLowerCase().includes(query))
        )
      : allEx.slice(0, 12);

    resultsEl.innerHTML = "";
    if (filtered.length === 0) {
      resultsEl.innerHTML = `<p class="empty-msg" style="padding: 8px 0;">No match found — add it in Custom Exercise below.</p>`;
      return;
    }

    filtered.forEach((item) => {
      const est30 = calcBurn(item.met, 30);
      const sharedTag = item.sourceTag === "Shared" ? `<span class="shared-tag">Shared</span>` : "";
      const card = document.createElement("div");
      card.className = "food-result-item";
      card.innerHTML = `
        <div class="food-result-title">${item.name}${sharedTag} <span class="meal-tag" style="margin-left: 4px;">${item.category || "Workout"}</span></div>
        <div class="food-result-meta">
          <strong>Impacts:</strong> ${item.impact}  |  <strong>~${est30} kcal</strong> / 30 mins
        </div>
      `;
      card.addEventListener("click", () => selectExItem(item));
      resultsEl.appendChild(card);
    });
  }

  function selectExItem(item) {
    selectedEx = item;
    selectedNameEl.textContent = item.name;
    selectedInfoEl.textContent = `Category: ${item.category || "Workout"} • Impacts: ${item.impact}`;
    minsInput.value = 20;
    notesInput.value = "";
    resultsEl.style.display = "none";
    presetExForm.style.display = "block";
    updateExPreview();
  }

  function updateExPreview() {
    if (!selectedEx) return;
    const mins = Number(minsInput.value) || 0;
    const burned = mins > 0 ? calcBurn(selectedEx.met, mins) : 0;
    previewEl.innerHTML = `<strong>${mins} mins</strong> → <strong>${burned} kcal burned</strong> • Impacts: <strong>${selectedEx.impact}</strong>`;
  }

  exSearchInput.addEventListener("input", () => {
    resultsEl.style.display = "flex";
    renderExResults(exSearchInput.value);
  });

  clearExBtn.addEventListener("click", () => {
    selectedEx = null;
    presetExForm.style.display = "none";
    resultsEl.style.display = "flex";
    exSearchInput.focus();
  });

  minsInput.addEventListener("input", updateExPreview);

  function renderExLog() {
    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);

    const totalCal = log.exercises.reduce((s, e) => s + (Number(e.calories) || 0), 0);
    const totalMins = log.exercises.reduce((s, e) => s + (Number(e.minutes) || 0), 0);

    document.getElementById("ex-total-cal").textContent = `${Math.round(totalCal)} kcal`;
    document.getElementById("ex-total-mins").textContent = `${Math.round(totalMins)} mins`;

    const impactSet = new Set();
    log.exercises.forEach((e) => {
      if (e.impact) {
        e.impact.split(/,|&/).forEach((part) => {
          const clean = part.trim();
          if (clean) impactSet.add(clean);
        });
      }
    });

    if (impactSet.size === 0) {
      musclesEl.innerHTML = `<span class="empty-tag">No workouts logged yet</span>`;
    } else {
      musclesEl.innerHTML = "";
      impactSet.forEach((muscle) => {
        const tag = document.createElement("span");
        tag.className = "impact-pill";
        tag.textContent = muscle;
        musclesEl.appendChild(tag);
      });
    }

    if (log.exercises.length === 0) {
      listEl.innerHTML = `<p class="empty-msg">No exercises logged yet today.</p>`;
      return;
    }

    listEl.innerHTML = "";
    log.exercises.forEach((item, index) => {
      const notesText = item.notes ? ` • ${item.notes}` : "";
      const row = document.createElement("div");
      row.className = "log-item";
      row.innerHTML = `
        <div class="log-info">
          <strong>${item.name}</strong>
          <span class="log-meta">
            <span class="meal-tag">${item.minutes} mins</span>
            <strong>${Math.round(Number(item.calories) || 0)} kcal lost</strong>${notesText}<br />
            Impacts: ${item.impact}
          </span>
        </div>
        <button type="button" class="delete-btn" data-index="${index}">Delete</button>
      `;
      listEl.appendChild(row);
    });

    listEl.querySelectorAll(".delete-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.index);
        const updatedUsers = getAllUsers();
        const { log: updatedLog } = getTodayLog(updatedUsers, activeUser);
        syncLogStepTotals(updatedLog);
        updatedLog.exercises.splice(idx, 1);
        syncLogStepTotals(updatedLog);
        updatedUsers[activeUser].logs[getTodayKey()] = updatedLog;
        saveAllUsers(updatedUsers);
        renderExLog();
      });
    });
  }

  presetExForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!selectedEx) return;

    const mins = Number(minsInput.value);
    const notes = notesInput.value.trim();
    if (mins <= 0) return;

    const burned = calcBurn(selectedEx.met, mins);
    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);
    log.exercises.push({
      name: selectedEx.name,
      minutes: mins,
      calories: burned,
      impact: selectedEx.impact,
      notes,
    });
    freshUsers[activeUser].logs[getTodayKey()] = log;
    saveAllUsers(freshUsers);

    selectedEx = null;
    presetExForm.style.display = "none";
    exSearchInput.value = "";
    resultsEl.style.display = "flex";
    renderExResults("");
    renderExLog();
  });

  if (customExFormEl) {
    customExFormEl.addEventListener("submit", async (e) => {
      e.preventDefault();
      const weightKg = getActiveUserWeight();
      const name = document.getElementById("custom-ex-name").value.trim();
      const impact = document.getElementById("custom-ex-impact").value.trim();
      const mins = Math.max(1, Number(customExMinsEl.value) || 15);
      const rawCal = Number(customExCalEl.value);
      const calories = rawCal > 0 ? Math.round(rawCal) : calcBurn(5.0, mins);
      const saveToDb = document.getElementById("save-custom-ex-db").checked;

      const freshUsers = getAllUsers();
      const { log } = getTodayLog(freshUsers, activeUser);
      log.exercises.push({ name, minutes: mins, calories, impact, notes: "" });

      if (saveToDb && name) {
        const inferredMet = Number(
          Math.max(1.5, Math.min(18, calories / Math.max(1, weightKg * (mins / 60)))).toFixed(1)
        );
        const normKey = normalizeExDedupeKey(name);

        if (!Array.isArray(freshUsers[activeUser].customExercises)) {
          freshUsers[activeUser].customExercises = [];
        }
        const personalEntry = {
          name,
          category: "Custom",
          met: inferredMet,
          impact,
        };
        const pIdx = freshUsers[activeUser].customExercises.findIndex(
          (ex) => normalizeExDedupeKey(ex.name) === normKey
        );
        if (pIdx >= 0) {
          freshUsers[activeUser].customExercises[pIdx] = personalEntry;
        } else {
          freshUsers[activeUser].customExercises.unshift(personalEntry);
        }

        if (!isExerciseAlreadyKnown(name)) {
          const sharedItem = {
            name,
            category: "Shared",
            met: inferredMet,
            impact,
            updatedAt: Date.now()
          };
          const existingShared = loadSharedExercisesLocal().filter(
            (x) => normalizeExDedupeKey(x.name) !== normKey
          );
          sharedExercisesCache = [sharedItem, ...existingShared];
          saveSharedExercisesLocal(sharedExercisesCache);
          await pushSharedExerciseToCloud(sharedItem);
        }
      }

      freshUsers[activeUser].logs[getTodayKey()] = log;
      saveAllUsers(freshUsers);
      customExFormEl.reset();
      if (customExMinsEl) customExMinsEl.value = 15;
      syncCustomExEstimate();
      renderExResults(exSearchInput.value);
      renderExLog();
    });
  }

  sharedExercisesCache = loadSharedExercisesLocal();
  renderExResults("");
  renderExLog();
  pullSharedExercisesFromCloud().then(() => {
    if (!selectedEx) renderExResults(exSearchInput.value);
  });

  const urlParams = new URLSearchParams(window.location.search);
  const targetMachine = urlParams.get("machine");
  const targetEx = urlParams.get("ex");

  if (targetMachine) {
    const tab = document.querySelector(`.machine-tab[data-machine="${targetMachine}"]`);
    if (tab) tab.click();
  }
  if (targetEx) {
    exSearchInput.value = targetEx;
    resultsEl.style.display = "flex";
    renderExResults(targetEx);
    exSearchInput.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

// ==========================================
// 8. WEEKLY & DAILY SUMMARY PAGE (history.html)
// ==========================================
const weekStripEl = document.getElementById("week-strip");
if (weekStripEl) {
  const activeUser = getLoggedInUser();
  const users = getAllUsers();
  if (!activeUser || !users[activeUser]) {
    window.location.href = "index.html";
  }

  let weekOffset = 0;
  let selectedDayKey = shiftDateKey(getTodayKey(), -1);

  function renderWeeklySummary() {
    const freshUsers = getAllUsers();
    const user = freshUsers[activeUser];
    const p = user.profile;
    const logs = user.logs || {};
    const weightKg = Number(p.weight) || 70;
    const minCal = Number(p.minCal) || 1400;
    const maxCal = Number(p.maxCal) || 2200;
    const proteinTarget = Number(p.proteinTarget) || 100;
    const waterTarget = Number(p.waterTarget) || 2500;
    const stepsTarget = Number(p.stepsTarget) || 8000;

    const endKey = shiftDateKey(getTodayKey(), weekOffset * 7);
    const days = [];
    for (let i = 6; i >= 0; i--) {
      days.push(shiftDateKey(endKey, -i));
    }

    if (!days.includes(selectedDayKey)) {
      selectedDayKey = days[days.length - 1];
    }

    document.getElementById("week-range-label").textContent = `${days[0]} to ${days[6]}`;

    let sumTaken = 0, activeDays = 0, sumBurned = 0, sumSteps = 0, sumWater = 0;
    weekStripEl.innerHTML = "";

    days.forEach((dKey) => {
      const dLog = logs[dKey] ? normalizeDayLog(logs[dKey]) : null;
      const taken = dLog ? (dLog.foods || []).reduce((s, f) => s + Number(f.calories), 0) : 0;
      const prot = dLog ? (dLog.foods || []).reduce((s, f) => s + Number(f.protein), 0) : 0;
      const exLost = dLog ? (dLog.exercises || []).reduce((s, e) => s + Number(e.calories), 0) : 0;
      const steps = dLog ? Number(dLog.steps || 0) : 0;
      const stepBurn = calcStepCalories(steps, weightKg);
      const lost = exLost + stepBurn;
      const water = dLog ? Number(dLog.waterMl || 0) : 0;

      if (dLog && (taken > 0 || lost > 0 || steps > 0 || water > 0)) {
        activeDays++;
        sumTaken += taken;
        sumBurned += lost;
        sumSteps += steps;
        sumWater += water;
      }

      // Combined 4-pillar ring: Calories + Protein + Water + Steps
      let ringColor = "#cbd5e1";
      let ringDeg = 0;
      if (taken > 0 || prot > 0 || water > 0 || steps > 0 || lost > 0) {
        const calRatio = minCal > 0 ? Math.min(1, taken / minCal) : 1;
        const protRatio = proteinTarget > 0 ? Math.min(1, prot / proteinTarget) : 1;
        const waterRatio = waterTarget > 0 ? Math.min(1, water / waterTarget) : 1;
        const stepRatio = stepsTarget > 0 ? Math.min(1, steps / stepsTarget) : 1;
        const combinedRatio = (calRatio + protRatio + waterRatio + stepRatio) / 4;

        ringDeg = Math.min(360, Math.max(24, Math.round(combinedRatio * 360)));
        if (taken > maxCal) {
          ringColor = "#dc2626";
        } else if (combinedRatio >= 0.95) {
          ringColor = "#16a34a";
        } else {
          ringColor = "#f59e0b";
        }
      }

      const [y, m, d] = dKey.split("-").map(Number);
      const dt = new Date(y, m - 1, d);
      const dayShort = dt.toLocaleDateString("en-IN", { weekday: "short" });

      const card = document.createElement("div");
      card.className = `day-ring-card ${dKey === selectedDayKey ? "selected" : ""}`;
      card.innerHTML = `
        <span class="day-ring-name">${dayShort}</span>
        <span class="day-ring-num">${d}</span>
        <div class="fitness-ring" style="background: conic-gradient(${ringColor} ${ringDeg}deg, var(--ring-track) 0deg);"></div>
      `;
      card.addEventListener("click", () => {
        selectedDayKey = dKey;
        renderWeeklySummary();
      });
      weekStripEl.appendChild(card);
    });

    document.getElementById("wk-avg-cal").textContent = activeDays ? Math.round(sumTaken / activeDays) : 0;
    document.getElementById("wk-total-burned").textContent = Math.round(sumBurned);
    document.getElementById("wk-total-steps").textContent = sumSteps.toLocaleString();
    document.getElementById("wk-total-water").textContent = `${(sumWater / 1000).toFixed(1)} L`;

    renderDayDetail(logs[selectedDayKey], selectedDayKey, p);
  }

  function renderDayDetail(rawDLog, dateKey, p) {
    const isToday = dateKey === getTodayKey();
    const isYesterday = dateKey === shiftDateKey(getTodayKey(), -1);
    const labelSuffix = isToday ? " (Today)" : isYesterday ? " (Yesterday)" : "";
    document.getElementById("summary-day-title").textContent = `${formatReadableDate(dateKey)}${labelSuffix}`;

    const pill = document.getElementById("summary-status-pill");
    const verdictBox = document.getElementById("summary-verdict-box");
    const foodsList = document.getElementById("sum-foods-list");
    const exList = document.getElementById("sum-exercises-list");

    const dLog = rawDLog ? normalizeDayLog(rawDLog) : null;
    if (!dLog || ((dLog.foods || []).length === 0 && (dLog.exercises || []).length === 0 && !dLog.waterMl && !dLog.steps)) {
      pill.textContent = "No Data";
      pill.className = "status-pill";
      verdictBox.textContent = "No meals, workouts, water, or steps were logged on this day.";
      document.getElementById("sum-taken").textContent = "0 kcal";
      document.getElementById("sum-lost").textContent = "0 kcal";
      document.getElementById("sum-net").textContent = "0 kcal";
      document.getElementById("sum-protein").textContent = "0 g";
      document.getElementById("sum-water").textContent = "0.00 L";
      document.getElementById("sum-steps").textContent = "0";
      foodsList.innerHTML = `<p class="empty-msg">No meals logged.</p>`;
      exList.innerHTML = `<p class="empty-msg">No exercises logged.</p>`;
      return;
    }

    const weightKg = Number(p.weight) || 70;
    const taken = (dLog.foods || []).reduce((s, f) => s + Number(f.calories), 0);
    const prot = (dLog.foods || []).reduce((s, f) => s + Number(f.protein), 0);
    const exLost = (dLog.exercises || []).reduce((s, e) => s + Number(e.calories), 0);
    const stepsCount = Number(dLog.steps) || 0;
    const stepBurn = calcStepCalories(stepsCount, weightKg);
    const lost = exLost + stepBurn;
    const net = taken - lost;

    document.getElementById("sum-taken").textContent = `${Math.round(taken)} kcal`;
    document.getElementById("sum-lost").textContent = `${Math.round(lost)} kcal`;
    document.getElementById("sum-net").textContent = `${Math.round(net)} kcal`;
    document.getElementById("sum-protein").textContent = `${Math.round(prot)} g`;
    document.getElementById("sum-water").textContent = `${((Number(dLog.waterMl) || 0) / 1000).toFixed(2)} L`;
    document.getElementById("sum-steps").textContent = stepsCount.toLocaleString();

    const waterHit = (Number(dLog.waterMl) || 0) >= (Number(p.waterTarget) || 2500);
    const stepsHit = stepsCount >= (Number(p.stepsTarget) || 8000);
    const protHit = prot >= (Number(p.proteinTarget) || 100);
    const calHit = taken >= (Number(p.minCal) || 1400) && taken <= (Number(p.maxCal) || 2200);
    const pillarsDone = [calHit, protHit, waterHit, stepsHit].filter(Boolean).length;

    if (taken > p.maxCal) {
      const overflow = Math.round(taken - p.maxCal);
      pill.textContent = "Overflow";
      pill.className = "status-pill status-over";
      verdictBox.innerHTML = `<strong>Intake Overflow:</strong> You exceeded your daily max intake (${p.maxCal} kcal) by <strong>${overflow} kcal</strong> (${pillarsDone}/4 goals hit).`;
    } else if (pillarsDone === 4) {
      pill.textContent = "4/4 Goals Hit!";
      pill.className = "status-pill status-good";
      verdictBox.innerHTML = `<strong>Full Cycle Complete:</strong> Calories (${Math.round(taken)} kcal), Protein, Water, and Steps all hit their daily targets!`;
    } else {
      pill.textContent = `${pillarsDone}/4 Goals Hit`;
      pill.className = "status-pill status-low";
      verdictBox.innerHTML = `<strong>Daily Progress (${pillarsDone}/4 Goals):</strong> Calories ${calHit ? "✓" : "○"} • Protein ${protHit ? "✓" : "○"} • Water ${waterHit ? "✓" : "○"} • Steps ${stepsHit ? "✓" : "○"}.`;
    }

    if ((dLog.foods || []).length === 0) {
      foodsList.innerHTML = `<p class="empty-msg">No meals logged.</p>`;
    } else {
      foodsList.innerHTML = "";
      dLog.foods.forEach((f) => {
        const row = document.createElement("div");
        row.className = "mini-activity-row";
        row.innerHTML = `
          <div><strong>${f.name}</strong> <span>(${f.meal}${f.amountLabel ? " • " + f.amountLabel : ""})</span></div>
          <div><strong>${Math.round(f.calories)} kcal</strong> <span>• ${Number(f.protein).toFixed(1)}g P</span></div>
        `;
        foodsList.appendChild(row);
      });
    }

    if ((dLog.exercises || []).length === 0 && stepBurn === 0) {
      exList.innerHTML = `<p class="empty-msg">No exercises logged.</p>`;
    } else {
      exList.innerHTML = "";
      (dLog.exercises || []).forEach((ex) => {
        const row = document.createElement("div");
        row.className = "mini-activity-row";
        row.innerHTML = `
          <div><strong>${ex.name}</strong> <span>(${ex.minutes} mins • ${ex.impact})</span></div>
          <div><strong style="color:var(--green);">-${Math.round(ex.calories)} kcal</strong></div>
        `;
        exList.appendChild(row);
      });
      if (stepBurn > 0) {
        const stepRow = document.createElement("div");
        stepRow.className = "mini-activity-row";
        stepRow.innerHTML = `
          <div><strong>Walking Steps</strong> <span>(${stepsCount.toLocaleString()} steps)</span></div>
          <div><strong style="color:var(--green);">-${stepBurn} kcal</strong></div>
        `;
        exList.appendChild(stepRow);
      }
    }
  }

  document.getElementById("prev-week-btn").addEventListener("click", () => {
    weekOffset -= 1;
    renderWeeklySummary();
  });
  document.getElementById("this-week-btn").addEventListener("click", () => {
    weekOffset = 0;
    selectedDayKey = getTodayKey();
    renderWeeklySummary();
  });
  document.getElementById("next-week-btn").addEventListener("click", () => {
    if (weekOffset < 0) {
      weekOffset += 1;
      renderWeeklySummary();
    }
  });

  renderWeeklySummary();
}

// ==========================================
// 9. SHARED WORKOUT PACKS DATA & HELPERS
// ==========================================
const GENDER_PACKS = {
  male: {
    back: {
      title: "Back & Biceps",
      exercises: [
        { name: "Lat Pulldown", impact: "Lats, Upper Back & Biceps", met: 5.0, mins: 12, equip: "Cable Stack", ratio: 0.44 },
        { name: "Seated Cable Row", impact: "Mid Back, Traps & Lats", met: 5.5, mins: 12, equip: "Cable / Barbell", ratio: 0.40 },
        { name: "One-Arm Dumbbell Row", impact: "Lats & Thick Mid Back", met: 5.5, mins: 10, equip: "Each Dumbbell", ratio: 0.16 },
        { name: "Face Pulls", impact: "Rear Delts & Posture", met: 4.0, mins: 8, equip: "Cable Stack", ratio: 0.18 },
        { name: "Bicep Curls", impact: "Biceps & Forearms", met: 4.5, mins: 10, equip: "Each Dumbbell", ratio: 0.09 },
        { name: "Hammer Curls", impact: "Brachialis & Forearms", met: 4.5, mins: 8, equip: "Each Dumbbell", ratio: 0.10 }
      ]
    },
    chest: {
      title: "Chest & Triceps",
      exercises: [
        { name: "Flat Bench Press", impact: "Mid Chest, Shoulders & Triceps", met: 6.0, mins: 14, equip: "Barbell Total", ratio: 0.42 },
        { name: "Incline Dumbbell Press", impact: "Upper Chest & Shoulders", met: 5.5, mins: 12, equip: "Each Dumbbell", ratio: 0.15 },
        { name: "Chest Flyes", impact: "Inner & Outer Chest", met: 4.5, mins: 10, equip: "Machine / Stack", ratio: 0.30 },
        { name: "Push-Ups", impact: "Chest, Triceps & Core", met: 8.0, mins: 8, equip: "Bodyweight", ratio: 0 },
        { name: "Tricep Rope Pushdowns", impact: "Triceps (Lateral Head)", met: 4.5, mins: 10, equip: "Cable Stack", ratio: 0.22 },
        { name: "Skull Crushers", impact: "Triceps (Long Head)", met: 5.0, mins: 8, equip: "EZ-Bar / DB", ratio: 0.16 }
      ]
    },
    legs: {
      title: "Legs & Strength",
      exercises: [
        { name: "Squats", impact: "Quads, Glutes & Core", met: 6.5, mins: 15, equip: "Total Weight", ratio: 0.48 },
        { name: "Leg Press", impact: "Quads & Glutes", met: 5.5, mins: 12, equip: "Machine Plates", ratio: 0.80 },
        { name: "Romanian Deadlift", impact: "Hamstrings & Glutes", met: 6.0, mins: 12, equip: "Barbell Total", ratio: 0.42 },
        { name: "Lunges", impact: "Quads, Glutes & Balance", met: 6.0, mins: 10, equip: "Each Dumbbell", ratio: 0.11 },
        { name: "Leg Extensions", impact: "Quads (Front Thigh)", met: 4.5, mins: 10, equip: "Machine Stack", ratio: 0.35 },
        { name: "Calf Raises", impact: "Calves", met: 4.0, mins: 8, equip: "Machine / DB", ratio: 0.35 }
      ]
    },
    shoulders: {
      title: "Shoulders & Core",
      exercises: [
        { name: "Overhead Shoulder Press", impact: "Front & Side Shoulders", met: 5.5, mins: 12, equip: "Each Dumbbell", ratio: 0.13 },
        { name: "Lateral Raises", impact: "Side Delts (Width)", met: 4.5, mins: 10, equip: "Each Dumbbell", ratio: 0.065 },
        { name: "Rear Delt Flyes", impact: "Rear Shoulders & Upper Back", met: 4.5, mins: 10, equip: "Each Dumbbell", ratio: 0.065 },
        { name: "Shrugs", impact: "Traps & Upper Back", met: 4.5, mins: 8, equip: "Each Dumbbell", ratio: 0.20 },
        { name: "Leg Raises", impact: "Lower Abs & Core", met: 5.5, mins: 8, equip: "Bodyweight", ratio: 0 },
        { name: "Plank", impact: "Deep Core & Stability", met: 4.5, mins: 8, equip: "Bodyweight", ratio: 0 }
      ]
    },
    cardio: {
      title: "Cardio & Machines",
      exercises: [
        { name: "Incline Treadmill Walk", impact: "Glutes, Calves & Fat Burn", met: 6.5, mins: 20, equip: "Cardio", machine: "treadmill", ratio: 0, cardioGuide: { beginner: "5% incline @ 5.0 km/h", intermediate: "9% incline @ 5.4 km/h", experienced: "12% incline @ 5.8 km/h" } },
        { name: "Cross Trainer / Elliptical", impact: "Full Body Low-Impact Cardio", met: 6.5, mins: 15, equip: "Cardio", machine: "crosstrainer", ratio: 0, cardioGuide: { beginner: "Steady Lvl 3", intermediate: "Brisk Lvl 6", experienced: "HIIT Lvl 9+" } },
        { name: "Stationary Cycle", impact: "Quads, Stamina & Cardio", met: 7.5, mins: 15, equip: "Cardio", machine: "cycle", ratio: 0, cardioGuide: { beginner: "Resistance Lvl 4", intermediate: "Resistance Lvl 7", experienced: "HIIT Lvl 10+" } },
        { name: "Jump Rope (Skipping)", impact: "Calves & Conditioning", met: 11.0, mins: 10, equip: "Cardio", ratio: 0, cardioGuide: { beginner: "30s on / 30s rest", intermediate: "1 min on / 20s rest", experienced: "2 min rounds" } },
        { name: "Mountain Climbers", impact: "Core & Fat Burn", met: 8.5, mins: 10, equip: "Bodyweight", ratio: 0 }
      ]
    },
    fullbody: {
      title: "Full Body Compound",
      exercises: [
        { name: "Squats", impact: "Quads, Glutes & Core", met: 6.5, mins: 12, equip: "Total Weight", ratio: 0.44 },
        { name: "Flat Bench Press", impact: "Chest, Shoulders & Triceps", met: 6.0, mins: 12, equip: "Barbell Total", ratio: 0.40 },
        { name: "Lat Pulldown", impact: "Back & Biceps", met: 5.0, mins: 12, equip: "Cable Stack", ratio: 0.42 },
        { name: "Overhead Shoulder Press", impact: "Shoulders & Triceps", met: 5.5, mins: 10, equip: "Each Dumbbell", ratio: 0.12 },
        { name: "Plank", impact: "Abs & Core Stability", met: 4.5, mins: 8, equip: "Bodyweight", ratio: 0 },
        { name: "Treadmill Finisher", impact: "Cardio & Fat Burn", met: 5.5, mins: 15, equip: "Cardio", machine: "treadmill", ratio: 0, cardioGuide: { beginner: "Flat @ 5.0 km/h", intermediate: "6% incline @ 5.4 km/h", experienced: "10% incline @ 5.6 km/h" } }
      ]
    },
    rest: {
      title: "Active Recovery",
      exercises: [
        { name: "Light Treadmill / Outdoor Walk", impact: "Recovery & Steps", met: 3.5, mins: 25, equip: "Cardio", machine: "treadmill", ratio: 0, cardioGuide: { beginner: "Flat @ 4.2 km/h", intermediate: "Flat @ 4.8 km/h", experienced: "Brisk walk" } },
        { name: "Stretching / Mobility Routine", impact: "Flexibility & Soreness Relief", met: 2.5, mins: 15, equip: "Bodyweight", ratio: 0 }
      ]
    }
  },
  female: {
    back: {
      title: "Back, Posture & Arms",
      exercises: [
        { name: "Lat Pulldown", impact: "Toned Back & Posture", met: 5.0, mins: 12, equip: "Cable Stack", ratio: 0.30 },
        { name: "Seated Cable Row", impact: "Mid Back & Upright Posture", met: 5.5, mins: 12, equip: "Cable Stack", ratio: 0.28 },
        { name: "Single-Arm Dumbbell Row", impact: "Back Sculpting & Core", met: 5.5, mins: 10, equip: "Each Dumbbell", ratio: 0.10 },
        { name: "Face Pulls", impact: "Rear Shoulders & Posture", met: 4.0, mins: 8, equip: "Cable Stack", ratio: 0.12 },
        { name: "Bicep Curls", impact: "Toned Arms", met: 4.5, mins: 8, equip: "Each Dumbbell", ratio: 0.06 },
        { name: "Hyperextensions", impact: "Lower Back & Glutes", met: 4.5, mins: 8, equip: "Bodyweight", ratio: 0 }
      ]
    },
    chest: {
      title: "Upper Body Push & Arms",
      exercises: [
        { name: "Incline Dumbbell Press", impact: "Upper Chest & Shoulders", met: 5.5, mins: 12, equip: "Each Dumbbell", ratio: 0.10 },
        { name: "Chest Flyes", impact: "Chest & Arms", met: 5.0, mins: 10, equip: "Machine Stack", ratio: 0.24 },
        { name: "Push-Ups", impact: "Chest, Arms & Core", met: 6.5, mins: 8, equip: "Bodyweight", ratio: 0 },
        { name: "Tricep Rope Pushdowns", impact: "Toned Back of Arms", met: 4.5, mins: 10, equip: "Cable Stack", ratio: 0.14 },
        { name: "Overhead Tricep Extension", impact: "Triceps Definition", met: 4.5, mins: 8, equip: "Single Dumbbell", ratio: 0.08 },
        { name: "Plank", impact: "Core & Arm Stability", met: 5.0, mins: 8, equip: "Bodyweight", ratio: 0 }
      ]
    },
    legs: {
      title: "Glutes & Legs Sculpt",
      exercises: [
        { name: "Hip Thrusts", impact: "Glutes & Hamstrings", met: 5.5, mins: 14, equip: "Total Weight", ratio: 0.45 },
        { name: "Squats", impact: "Glutes, Inner Thighs & Quads", met: 6.0, mins: 14, equip: "Single Dumbbell", ratio: 0.20 },
        { name: "Romanian Deadlift", impact: "Hamstrings & Glutes", met: 6.0, mins: 12, equip: "Pair Total", ratio: 0.30 },
        { name: "Bulgarian Split Squats", impact: "Glutes, Quads & Balance", met: 6.5, mins: 12, equip: "Each Dumbbell", ratio: 0.08 },
        { name: "Lunges", impact: "Glutes & Legs", met: 6.0, mins: 10, equip: "Each Dumbbell", ratio: 0.08 },
        { name: "Calf Raises", impact: "Calves", met: 4.0, mins: 8, equip: "Bodyweight / DB", ratio: 0.18 }
      ]
    },
    shoulders: {
      title: "Shoulders, Core & Waist",
      exercises: [
        { name: "Overhead Shoulder Press", impact: "Toned Shoulders", met: 5.5, mins: 10, equip: "Each Dumbbell", ratio: 0.08 },
        { name: "Lateral Raises", impact: "Shoulder Definition", met: 4.5, mins: 10, equip: "Each Dumbbell", ratio: 0.045 },
        { name: "Crunches", impact: "Upper Abs & Obliques", met: 5.0, mins: 10, equip: "Bodyweight", ratio: 0 },
        { name: "Leg Raises", impact: "Lower Abs", met: 5.5, mins: 8, equip: "Bodyweight", ratio: 0 },
        { name: "Russian Twists", impact: "Obliques & Waist Core", met: 5.0, mins: 8, equip: "Bodyweight", ratio: 0 },
        { name: "Plank", impact: "Core Stability", met: 4.5, mins: 8, equip: "Bodyweight", ratio: 0 }
      ]
    },
    cardio: {
      title: "Cardio & Machines",
      exercises: [
        { name: "Incline Treadmill Walk (12-3-30)", impact: "Glutes, Calves & Fat Burn", met: 6.5, mins: 25, equip: "Cardio", machine: "treadmill", ratio: 0, cardioGuide: { beginner: "6% incline @ 4.5 km/h", intermediate: "10% incline @ 4.8 km/h", experienced: "12% incline @ 5.0 km/h" } },
        { name: "Cross Trainer / Elliptical", impact: "Full Body Low-Impact Fat Burn", met: 6.5, mins: 18, equip: "Cardio", machine: "crosstrainer", ratio: 0, cardioGuide: { beginner: "Steady Lvl 3", intermediate: "Brisk Lvl 6", experienced: "Intervals Lvl 8–10" } },
        { name: "Stationary Cycle", impact: "Legs, Stamina & Cardio", met: 7.0, mins: 15, equip: "Cardio", machine: "cycle", ratio: 0, cardioGuide: { beginner: "Light Lvl 3", intermediate: "Moderate Lvl 6", experienced: "Spin Intervals Lvl 9" } },
        { name: "Jump Rope (Skipping)", impact: "Full Body Conditioning", met: 9.0, mins: 10, equip: "Cardio", ratio: 0, cardioGuide: { beginner: "30s on / 30s rest", intermediate: "45s on / 15s rest", experienced: "1 min rounds" } },
        { name: "Mountain Climbers", impact: "Abs & Fat Burn", met: 6.5, mins: 10, equip: "Bodyweight", ratio: 0 }
      ]
    },
    fullbody: {
      title: "Full Body Tone & Glutes",
      exercises: [
        { name: "Squats", impact: "Glutes, Quads & Core", met: 6.0, mins: 12, equip: "Single Dumbbell", ratio: 0.18 },
        { name: "Hip Thrusts", impact: "Glutes & Hamstrings", met: 5.5, mins: 12, equip: "Single Dumbbell", ratio: 0.25 },
        { name: "Lat Pulldown", impact: "Back & Posture", met: 5.0, mins: 10, equip: "Cable Stack", ratio: 0.28 },
        { name: "Incline Dumbbell Press", impact: "Upper Body & Arms", met: 5.5, mins: 10, equip: "Each Dumbbell", ratio: 0.09 },
        { name: "Plank", impact: "Abs & Waist", met: 4.5, mins: 8, equip: "Bodyweight", ratio: 0 },
        { name: "Incline Treadmill Finisher", impact: "Glutes & Fat Burn", met: 6.0, mins: 15, equip: "Cardio", machine: "treadmill", ratio: 0, cardioGuide: { beginner: "5% incline @ 4.5 km/h", intermediate: "8% incline @ 4.8 km/h", experienced: "12% incline @ 5.0 km/h" } }
      ]
    },
    rest: {
      title: "Active Recovery & Yoga",
      exercises: [
        { name: "Relaxed Treadmill / Outdoor Walk", impact: "Recovery & Steps", met: 3.5, mins: 25, equip: "Cardio", machine: "treadmill", ratio: 0, cardioGuide: { beginner: "Flat @ 4.0 km/h", intermediate: "Flat @ 4.5 km/h", experienced: "Brisk walk" } },
        { name: "Yoga / Surya Namaskar", impact: "Flexibility & Recovery", met: 3.0, mins: 15, equip: "Bodyweight", ratio: 0 }
      ]
    }
  }
};

function computeExercisePrescription(ex, userWeight, level, weekNum, goal) {
  let setsReps = "3 sets × 12 reps • 60s rest";
  let levelMult = 1.0;

  if (level === "beginner") {
    const weekMults = { 1: 0.8, 2: 0.9, 3: 1.0, 4: 1.1 };
    levelMult = weekMults[weekNum] || 1.0;
    setsReps =
      weekNum <= 2
        ? "2–3 sets × 12–15 reps (form focus)"
        : goal === "gain"
        ? "3 sets × 8–12 reps • 75s rest"
        : "3 sets × 12–15 reps • 45s rest";
  } else if (level === "intermediate") {
    levelMult = 1.4;
    setsReps = goal === "gain" ? "4 sets × 8–10 reps (heavy)" : "3–4 sets × 12–15 reps • 45s rest";
  } else {
    levelMult = 1.85;
    setsReps = goal === "gain" ? "4–5 sets × 6–10 reps • 90s rest" : "4 sets × 12–15 reps • short rest";
  }

  if (ex.equip === "Cardio") {
    const guide = ex.cardioGuide ? ex.cardioGuide[level] : "Steady moderate pace";
    const mins = level === "beginner" ? ex.mins : level === "intermediate" ? ex.mins + 5 : ex.mins + 10;
    return { weightLabel: guide, setsReps: `${mins} mins target`, mins };
  }

  if (ex.ratio === 0) {
    const bwReps =
      level === "beginner"
        ? weekNum <= 2 ? "2 sets × 8–10 reps / 30s" : "3 sets × 10–12 reps / 45s"
        : level === "intermediate"
        ? "3–4 sets × 15–20 reps / 60s"
        : "4 sets × 20+ reps / 90s";
    return { weightLabel: "Bodyweight", setsReps: bwReps, mins: ex.mins };
  }

  const rawKg = userWeight * ex.ratio * levelMult;
  const minKg = ex.equip.includes("Dumbbell") ? 2.5 : 5;
  const roundedKg = Math.max(minKg, Math.round(rawKg / 2.5) * 2.5);
  return { weightLabel: `Suggested: ${roundedKg} kg (${ex.equip})`, setsReps, mins: ex.mins };
}

function buildExerciseActionCard(ex, rx, userWeight, activeUser) {
  const estBurn = Math.round(ex.met * userWeight * (rx.mins / 60));
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(ex.name + " proper form")}`;
  const manualLink = ex.machine
    ? `exercise.html?machine=${ex.machine}#treadmill-section`
    : `exercise.html?ex=${encodeURIComponent(ex.name)}`;
  const manualLabel = ex.machine ? "▶ Open Machine" : "▶ Start / Manual";

  const card = document.createElement("div");
  card.className = "pack-ex-card";
  card.innerHTML = `
    <div class="pack-ex-top">
      <div>
        <strong>${ex.name}</strong>
        <div class="log-meta">Impacts: ${ex.impact}</div>
      </div>
      <span class="pack-weight-badge">${rx.weightLabel}</span>
    </div>
    <div class="log-meta">
      <strong>Plan:</strong> ${rx.setsReps}  •  <strong>~${estBurn} kcal</strong> (${rx.mins} mins)
    </div>
    <div class="pack-ex-actions">
      <a href="${searchUrl}" target="_blank" rel="noopener" class="form-demo-link">🎥 Form</a>
      <div style="display:flex; gap:6px; align-items:center;">
        <a href="${manualLink}" class="start-manual-btn">${manualLabel}</a>
        <button type="button" class="chip-btn primary log-pack-ex-btn">+ Add to Calendar</button>
      </div>
    </div>
  `;

  card.querySelector(".log-pack-ex-btn").addEventListener("click", (e) => {
    const btn = e.target;
    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);
    log.exercises.push({
      name: ex.name,
      minutes: rx.mins,
      calories: estBurn,
      impact: ex.impact,
      notes: `${rx.weightLabel} • ${rx.setsReps}`
    });
    freshUsers[activeUser].logs[getTodayKey()] = log;
    saveAllUsers(freshUsers);
    btn.textContent = "✓ Added!";
    btn.disabled = true;
    setTimeout(() => {
      btn.textContent = "+ Add to Calendar";
      btn.disabled = false;
    }, 1800);
  });

  return card;
}

// --- WORKOUT PACKS PAGE (workouts.html) ---
const packExListEl = document.getElementById("pack-exercise-list");
if (packExListEl) {
  const activeUser = getLoggedInUser();
  const users = getAllUsers();
  if (!activeUser || !users[activeUser]) window.location.href = "index.html";

  const profile = users[activeUser].profile || { weight: 70, gender: "male", goal: "loss" };
  const userWeight = Number(profile.weight) || 70;
  let selectedGender = profile.gender === "female" ? "female" : "male";
  let selectedGoal = profile.goal === "gain" ? "gain" : "loss";
  let selectedLevel = "beginner";
  let selectedWeek = 1;
  let selectedPack = "back";

  document.getElementById("wk-user-weight-note").textContent =
    `Personalized for ${userWeight} kg • Click any exercise to add or start manually`;

  function renderWorkoutPack() {
    const genderSet = GENDER_PACKS[selectedGender];
    const pack = genderSet[selectedPack] || genderSet.back;
    document.getElementById("pack-output-title").textContent = `${pack.title} (${selectedGender === "female" ? "Female" : "Male"})`;

    const levelLabel =
      selectedLevel === "beginner"
        ? `Beginner W${selectedWeek}`
        : selectedLevel === "intermediate"
        ? "Intermediate"
        : "Experienced";
    document.getElementById("pack-level-badge").textContent = `${selectedGender === "female" ? "Female" : "Male"} • ${levelLabel}`;
    document.getElementById("pack-goal-tip").textContent =
      selectedGoal === "loss"
        ? "Fat Loss Focus: Keep rest short (45–60s) and pair with daily steps."
        : "Weight Gain Focus: Progress weights steadily and hit your daily protein goal.";
    document.getElementById("beginner-week-row").style.display = selectedLevel === "beginner" ? "flex" : "none";

    packExListEl.innerHTML = "";
    pack.exercises.forEach((ex) => {
      const rx = computeExercisePrescription(ex, userWeight, selectedLevel, selectedWeek, selectedGoal);
      packExListEl.appendChild(buildExerciseActionCard(ex, rx, userWeight, activeUser));
    });
  }

  document.querySelectorAll("[data-gender]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.gender === selectedGender);
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-gender]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedGender = btn.dataset.gender;
      renderWorkoutPack();
    });
  });

  document.querySelectorAll("[data-goal]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.goal === selectedGoal);
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-goal]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedGoal = btn.dataset.goal;
      renderWorkoutPack();
    });
  });

  document.querySelectorAll(".level-card").forEach((card) => {
    card.addEventListener("click", () => {
      document.querySelectorAll(".level-card").forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      selectedLevel = card.dataset.level;
      renderWorkoutPack();
    });
  });

  document.querySelectorAll(".wk-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll(".wk-pill").forEach((p) => p.classList.remove("primary"));
      pill.classList.add("primary");
      selectedWeek = Number(pill.dataset.week);
      renderWorkoutPack();
    });
  });

  document.querySelectorAll(".pack-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".pack-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedPack = btn.dataset.pack;
      renderWorkoutPack();
    });
  });

  renderWorkoutPack();
}

// ==========================================
// 10. CUSTOM WEEKLY & MONTHLY PLANNER (planner.html)
// ==========================================
const customPlannerGrid = document.getElementById("custom-planner-grid");
if (customPlannerGrid) {
  const activeUser = getLoggedInUser();
  const users = getAllUsers();
  if (!activeUser || !users[activeUser]) window.location.href = "index.html";

  const profile = users[activeUser].profile || { weight: 70, gender: "male", goal: "loss" };
  const userWeight = Number(profile.weight) || 70;
  const userGender = profile.gender === "female" ? "female" : "male";
  const userGoal = profile.goal === "gain" ? "gain" : "loss";

  const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const PACK_OPTIONS = [
    { value: "custom", label: "⭐ My Custom Routine" },
    { value: "chest", label: "Chest & Triceps" },
    { value: "back", label: "Back & Biceps" },
    { value: "legs", label: "Legs & Glutes" },
    { value: "shoulders", label: "Shoulders & Core" },
    { value: "cardio", label: "Treadmill / Cardio" },
    { value: "fullbody", label: "Full Body" },
    { value: "rest", label: "Rest / Recovery Day" }
  ];

  let planMode = "weekly";
  let activeMonthWeek = 1;
  let selectedDayIdx = (new Date().getDay() + 6) % 7;
  let plannerLevel = "beginner";

  function getPresetWeek(goalType) {
    if (goalType === "loss") {
      return userGender === "female"
        ? ["legs", "cardio", "back", "shoulders", "legs", "cardio", "rest"]
        : ["chest", "back", "cardio", "legs", "shoulders", "cardio", "rest"];
    }
    return userGender === "female"
      ? ["legs", "back", "rest", "legs", "chest", "shoulders", "rest"]
      : ["chest", "back", "legs", "rest", "shoulders", "fullbody", "rest"];
  }

  function ensureUserPlanner() {
    const freshUsers = getAllUsers();
    if (!freshUsers[activeUser].customPlanner) {
      const base = getPresetWeek(userGoal);
      freshUsers[activeUser].customPlanner = {
        weekly: [...base],
        monthly: { 1: [...base], 2: [...base], 3: [...base], 4: [...base] },
        customDayExercises: {}
      };
      saveAllUsers(freshUsers);
    }
    if (!freshUsers[activeUser].customPlanner.customDayExercises) {
      freshUsers[activeUser].customPlanner.customDayExercises = {};
      saveAllUsers(freshUsers);
    }
    return freshUsers;
  }

  function getDayStorageKey() {
    return planMode === "weekly" ? `w_${selectedDayIdx}` : `m_${activeMonthWeek}_${selectedDayIdx}`;
  }

  function getCurrentWeekArray(freshUsers) {
    const cp = freshUsers[activeUser].customPlanner;
    return planMode === "weekly" ? cp.weekly : cp.monthly[activeMonthWeek];
  }

  function buildCustomDayExerciseCard(item, idx) {
    const card = document.createElement("div");
    card.className = "pack-ex-card";
    card.innerHTML = `
      <div class="pack-ex-top">
        <div>
          <strong>${item.name}</strong>
          <div class="log-meta">Impacts: ${item.impact}</div>
        </div>
        <span class="pack-weight-badge">Custom • ${item.calories} kcal</span>
      </div>
      <div class="log-meta">
        <strong>Plan:</strong> ${item.mins} mins ${item.notes ? `• ${item.notes}` : ""}
      </div>
      <div class="pack-ex-actions">
        <div style="display:flex; gap:6px;">
          <button type="button" class="chip-btn edit-custom-day-btn" data-idx="${idx}">✏️ Modify</button>
          <button type="button" class="delete-btn del-custom-day-btn" data-idx="${idx}">Delete</button>
        </div>
        <button type="button" class="chip-btn primary log-custom-day-btn">+ Add to Today (Burns ${item.calories} kcal)</button>
      </div>
    `;

    card.querySelector(".log-custom-day-btn").addEventListener("click", (e) => {
      const btn = e.target;
      const fresh = getAllUsers();
      const { log } = getTodayLog(fresh, activeUser);
      log.exercises.push({
        name: item.name,
        minutes: Number(item.mins) || 15,
        calories: Number(item.calories) || 0,
        impact: item.impact,
        notes: item.notes || "Custom Planned Workout"
      });
      fresh[activeUser].logs[getTodayKey()] = log;
      saveAllUsers(fresh);
      btn.textContent = "✓ Logged to Today!";
      btn.disabled = true;
      setTimeout(() => {
        btn.textContent = `+ Add to Today (Burns ${item.calories} kcal)`;
        btn.disabled = false;
      }, 1800);
    });

    card.querySelector(".edit-custom-day-btn").addEventListener("click", () => {
      document.getElementById("edit-custom-ex-index").value = idx;
      document.getElementById("plan-ex-name").value = item.name;
      document.getElementById("plan-ex-impact").value = item.impact;
      document.getElementById("plan-ex-mins").value = item.mins;
      document.getElementById("plan-ex-cal").value = item.calories;
      document.getElementById("plan-ex-notes").value = item.notes || "";
      document.getElementById("custom-day-form-heading").textContent = `✏️ Modifying "${item.name}"`;
      document.getElementById("save-custom-day-ex-btn").textContent = "Update Exercise";
      document.getElementById("cancel-edit-day-ex-btn").style.display = "inline-block";
    });

    card.querySelector(".del-custom-day-btn").addEventListener("click", () => {
      const updated = ensureUserPlanner();
      const key = getDayStorageKey();
      updated[activeUser].customPlanner.customDayExercises[key].splice(idx, 1);
      saveAllUsers(updated);
      renderPlanner();
    });

    return card;
  }

  function renderPlanner() {
    const freshUsers = ensureUserPlanner();
    const weekArr = getCurrentWeekArray(freshUsers);
    const todayIdx = (new Date().getDay() + 6) % 7;

    document.getElementById("month-week-tabs").style.display = planMode === "monthly" ? "flex" : "none";
    document.getElementById("planner-grid-title").textContent =
      planMode === "weekly" ? "Your Weekly Plan (Mon – Sun)" : `Monthly Plan — Week ${activeMonthWeek} of 4`;

    customPlannerGrid.innerHTML = "";
    DAY_NAMES.forEach((dayName, idx) => {
      const assignedPack = weekArr[idx];
      const card = document.createElement("div");
      card.className = `planner-day-card ${idx === todayIdx ? "today-highlight" : ""} ${idx === selectedDayIdx ? "selected-day" : ""}`;

      const optionsHtml = PACK_OPTIONS.map(
        (opt) => `<option value="${opt.value}" ${opt.value === assignedPack ? "selected" : ""}>${opt.label}</option>`
      ).join("");

      card.innerHTML = `
        <div class="planner-day-top">
          <span class="planner-day-name">${dayName}</span>
          ${idx === todayIdx ? '<span class="today-dot">Today</span>' : ""}
        </div>
        <select class="planner-day-select" data-dayidx="${idx}">${optionsHtml}</select>
      `;

      card.addEventListener("click", (e) => {
        if (e.target.tagName === "SELECT") return;
        selectedDayIdx = idx;
        renderPlanner();
      });

      card.querySelector("select").addEventListener("change", (e) => {
        const updated = ensureUserPlanner();
        const arr = getCurrentWeekArray(updated);
        arr[idx] = e.target.value;
        saveAllUsers(updated);
        selectedDayIdx = idx;
        renderPlanner();
      });

      customPlannerGrid.appendChild(card);
    });

    const chosenPackKey = weekArr[selectedDayIdx];
    const dayKey = getDayStorageKey();
    const customList = freshUsers[activeUser].customPlanner.customDayExercises[dayKey] || [];

    const packTitle =
      chosenPackKey === "custom"
        ? "My Custom Routine"
        : (GENDER_PACKS[userGender][chosenPackKey] || GENDER_PACKS[userGender].rest).title;

    document.getElementById("selected-plan-day-title").textContent =
      `${DAY_NAMES[selectedDayIdx]} • ${packTitle}`;
    document.getElementById("selected-plan-badge").textContent =
      planMode === "monthly" ? `Week ${activeMonthWeek} • ${userWeight} kg` : `${userWeight} kg`;

    const exListEl = document.getElementById("planner-exercises-list");
    exListEl.innerHTML = "";

    customList.forEach((item, idx) => {
      exListEl.appendChild(buildCustomDayExerciseCard(item, idx));
    });

    if (chosenPackKey !== "custom") {
      const packObj = GENDER_PACKS[userGender][chosenPackKey] || GENDER_PACKS[userGender].rest;
      const weekNumForWeights = planMode === "monthly" ? activeMonthWeek : 2;
      packObj.exercises.forEach((ex) => {
        const rx = computeExercisePrescription(ex, userWeight, plannerLevel, weekNumForWeights, userGoal);
        exListEl.appendChild(buildExerciseActionCard(ex, rx, userWeight, activeUser));
      });
    } else if (customList.length === 0) {
      exListEl.innerHTML = `<p class="empty-msg">No custom exercises added for ${DAY_NAMES[selectedDayIdx]} yet — add one above!</p>`;
    }
  }

  const markRestBtn = document.getElementById("mark-day-rest-btn");
  if (markRestBtn) {
    markRestBtn.addEventListener("click", () => {
      const updated = ensureUserPlanner();
      const arr = getCurrentWeekArray(updated);
      arr[selectedDayIdx] = "rest";
      saveAllUsers(updated);
      renderPlanner();
    });
  }

  function resetCustomExForm() {
    const editIdxEl = document.getElementById("edit-custom-ex-index");
    const formEl = document.getElementById("custom-day-ex-form");
    if (!editIdxEl || !formEl) return;
    editIdxEl.value = "-1";
    formEl.reset();
    document.getElementById("plan-ex-mins").value = 15;
    document.getElementById("plan-ex-cal").value = 90;
    document.getElementById("custom-day-form-heading").textContent = "➕ Add Your Own Exercise to This Day";
    document.getElementById("save-custom-day-ex-btn").textContent = "Save Exercise to Day";
    document.getElementById("cancel-edit-day-ex-btn").style.display = "none";
  }

  const cancelEditBtn = document.getElementById("cancel-edit-day-ex-btn");
  if (cancelEditBtn) cancelEditBtn.addEventListener("click", resetCustomExForm);

  const customDayExForm = document.getElementById("custom-day-ex-form");
  if (customDayExForm) {
    customDayExForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const updated = ensureUserPlanner();
      const key = getDayStorageKey();
      if (!updated[activeUser].customPlanner.customDayExercises[key]) {
        updated[activeUser].customPlanner.customDayExercises[key] = [];
      }

      const entry = {
        name: document.getElementById("plan-ex-name").value.trim(),
        impact: document.getElementById("plan-ex-impact").value.trim(),
        mins: Number(document.getElementById("plan-ex-mins").value) || 15,
        calories: Number(document.getElementById("plan-ex-cal").value) || 0,
        notes: document.getElementById("plan-ex-notes").value.trim()
      };

      const editIdx = Number(document.getElementById("edit-custom-ex-index").value);
      if (editIdx >= 0) {
        updated[activeUser].customPlanner.customDayExercises[key][editIdx] = entry;
      } else {
        updated[activeUser].customPlanner.customDayExercises[key].push(entry);
      }

      saveAllUsers(updated);
      resetCustomExForm();
      renderPlanner();
    });
  }

  document.getElementById("plan-weekly-btn").addEventListener("click", () => {
    planMode = "weekly";
    document.getElementById("plan-weekly-btn").classList.add("active");
    document.getElementById("plan-monthly-btn").classList.remove("active");
    renderPlanner();
  });

  document.getElementById("plan-monthly-btn").addEventListener("click", () => {
    planMode = "monthly";
    document.getElementById("plan-monthly-btn").classList.add("active");
    document.getElementById("plan-weekly-btn").classList.remove("active");
    renderPlanner();
  });

  document.querySelectorAll(".m-wk-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".m-wk-btn").forEach((b) => b.classList.remove("primary"));
      btn.classList.add("primary");
      activeMonthWeek = Number(btn.dataset.mweek);
      renderPlanner();
    });
  });

  document.getElementById("planner-level-select").addEventListener("change", (e) => {
    plannerLevel = e.target.value;
    renderPlanner();
  });

  document.getElementById("autofill-loss-btn").addEventListener("click", () => {
    const updated = ensureUserPlanner();
    const preset = getPresetWeek("loss");
    if (planMode === "weekly") updated[activeUser].customPlanner.weekly = [...preset];
    else updated[activeUser].customPlanner.monthly[activeMonthWeek] = [...preset];
    saveAllUsers(updated);
    renderPlanner();
  });

  document.getElementById("autofill-gain-btn").addEventListener("click", () => {
    const updated = ensureUserPlanner();
    const preset = getPresetWeek("gain");
    if (planMode === "weekly") updated[activeUser].customPlanner.weekly = [...preset];
    else updated[activeUser].customPlanner.monthly[activeMonthWeek] = [...preset];
    saveAllUsers(updated);
    renderPlanner();
  });

  renderPlanner();
}

// ==========================================
// 11. FRIENDS, BELL NOTIFICATIONS & BADGE FLEX (friends.html)
// ==========================================
const leaderboardListEl = document.getElementById("leaderboard-list");
if (leaderboardListEl) {
  const activeUser = getLoggedInUser();
  const users = getAllUsers();
  if (!activeUser || !users[activeUser]) window.location.href = "index.html";

  let activeMetric = "steps";
  let requestsPanelOpen = false;

  const bellBtn = document.getElementById("friend-bell-btn");
  const closeReqPanelBtn = document.getElementById("close-requests-panel-btn");

  if (bellBtn) {
    bellBtn.addEventListener("click", () => {
      requestsPanelOpen = !requestsPanelOpen;
      const reqCard = document.getElementById("friend-requests-card");
      const reqList = document.getElementById("friend-requests-list");
      if (reqCard && reqList && reqList.children.length > 0) {
        reqCard.style.display = requestsPanelOpen ? "block" : "none";
      }
    });
  }

  if (closeReqPanelBtn) {
    closeReqPanelBtn.addEventListener("click", () => {
      requestsPanelOpen = false;
      const reqCard = document.getElementById("friend-requests-card");
      if (reqCard) reqCard.style.display = "none";
    });
  }

  function computeImprovementScore(userObj, todayKey, todayBurned, todaySteps, weightKg) {
    const logs = userObj.logs || {};
    const prevKeys = Object.keys(logs).filter((k) => k < todayKey).sort().slice(-7);
    if (!prevKeys.length) {
      return Math.round(todayBurned + todaySteps * 0.02);
    }
    const avgPrevBurn =
      prevKeys.reduce((s, k) => {
        const dLog = normalizeDayLog(logs[k]);
        const dEx = (dLog.exercises || []).reduce((a, e) => a + Number(e.calories || 0), 0);
        const dStepCal = calcStepCalories(dLog.steps, weightKg);
        return s + dEx + dStepCal;
      }, 0) / prevKeys.length;
    const avgPrevSteps =
      prevKeys.reduce((s, k) => s + Number(normalizeDayLog(logs[k]).steps || 0), 0) / prevKeys.length;

    return Math.round((todayBurned - avgPrevBurn) + (todaySteps - avgPrevSteps) * 0.02);
  }

  function getMyComparisonStats() {
    const freshUsers = getAllUsers();
    const ffiId = ensureUserFitoraId(freshUsers, activeUser);
    const p = freshUsers[activeUser].profile || { name: "You", avatar: "🏋️", photo: "", goal: "loss", minCal: 1500, maxCal: 2200, weight: 70 };
    const weightKg = Number(p.weight) || 70;
    const { key, log } = getTodayLog(freshUsers, activeUser);
    const exBurned = Math.round((log.exercises || []).reduce((s, e) => s + Number(e.calories), 0));
    const steps = Number(log.steps) || 0;
    const stepBurned = calcStepCalories(steps, weightKg);
    const calBurned = exBurned + stepBurned;
    const calTaken = Math.round((log.foods || []).reduce((s, f) => s + Number(f.calories), 0));
    const workouts = (log.exercises || []).length;
    const inRange = calTaken >= (p.minCal || 0) && calTaken <= (p.maxCal || 99999);
    const improvement = computeImprovementScore(freshUsers[activeUser], key, calBurned, steps, weightKg);
    const earnedBadges = computeUserBadges(freshUsers[activeUser])
      .filter((b) => b.unlocked)
      .map((b) => `${b.icon} ${b.title}`);

    return {
      id: ffiId,
      isMe: true,
      name: p.name || activeUser.split("@")[0],
      avatar: p.avatar || "🏋️",
      photo: p.photo || "",
      goal: p.goal || "loss",
      date: key,
      steps,
      calBurned,
      calTaken,
      workouts,
      inRange,
      improvement,
      badges: earnedBadges
    };
  }

  function formatMetricValue(entry, metric) {
    if (metric === "steps") return `${entry.steps.toLocaleString()} steps`;
    if (metric === "calBurned") return `${entry.calBurned} kcal`;
    if (metric === "calTaken") return `${entry.calTaken} kcal`;
    const sign = entry.improvement > 0 ? "+" : "";
    return `${sign}${entry.improvement} pts`;
  }

  function extractInviteToken(rawInput) {
    const trimmed = String(rawInput || "").trim();
    if (!trimmed) return "";
    const urlMatch = trimmed.match(/[?&]add=(FFI-[A-Za-z0-9+/=_-]+)/i);
    if (urlMatch) return decodeURIComponent(urlMatch[1]);
    const tokenMatch = trimmed.match(/(FFI-[A-Za-z0-9+/=]+)/);
    return tokenMatch ? tokenMatch[1] : trimmed;
  }

  function upsertFriendLocally(entry) {
    const updated = getAllUsers();
    if (!updated[activeUser].friends) updated[activeUser].friends = [];
    const existing = updated[activeUser].friends.find((f) => f.id === entry.id);

    const normalized = {
      id: entry.id,
      name: String(entry.name || "Friend"),
      avatar: entry.avatar || "🏃",
      photo: "",
      steps: Number(entry.steps) || 0,
      calBurned: Number(entry.calBurned) || 0,
      calTaken: Number(entry.calTaken) || 0,
      workouts: Number(entry.workouts) || 0,
      inRange: Boolean(entry.inRange),
      improvement: Number(entry.improvement) || 0,
      badges: Array.isArray(entry.badges) ? entry.badges : []
    };

    if (existing) {
      Object.assign(existing, normalized);
    } else {
      updated[activeUser].friends.push(normalized);
    }
    saveAllUsers(updated);
    return normalized;
  }

  async function importFriendFromInput(rawInput) {
    const token = extractInviteToken(rawInput);
    const data = decodeSyncCode(token);
    if (!data || !data.n || !String(data.id || "").startsWith("FFI-")) {
      throw new Error("Invalid invite");
    }

    const me = getMyComparisonStats();
    if (data.id === me.id) {
      throw new Error("Self invite");
    }

    const added = upsertFriendLocally({
      id: data.id,
      name: data.n,
      avatar: data.a,
      steps: data.s,
      calBurned: data.b,
      calTaken: data.c,
      workouts: data.w,
      inRange: data.r,
      improvement: data.p,
      badges: data.bg
    });

    const mySnap = buildPublicSquadSnapshot(activeUser, getAllUsers()[activeUser]);
    await sendFriendRequestInCloud(data.id, mySnap);

    return added;
  }

  async function refreshIncomingRequestsAndAccepted() {
    const me = getMyComparisonStats();
    const reqCard = document.getElementById("friend-requests-card");
    const reqList = document.getElementById("friend-requests-list");
    const reqCountBadge = document.getElementById("pending-requests-count");
    const bellCountEl = document.getElementById("friend-bell-count");

    const acceptedLinks = await fetchAcceptedLinksFromCloud(me.id);
    if (acceptedLinks.length) {
      acceptedLinks.forEach((friendSnap) => {
        upsertFriendLocally(friendSnap);
      });
    }

    const requests = await fetchIncomingFriendRequests(me.id);
    if (bellCountEl) {
      bellCountEl.textContent = String(requests.length);
      bellCountEl.classList.toggle("has-requests", requests.length > 0);
    }

    if (!reqCard || !reqList) return;

    if (!requests.length) {
      requestsPanelOpen = false;
      reqCard.style.display = "none";
      reqList.innerHTML = "";
      return;
    }

    if (reqCountBadge) reqCountBadge.textContent = `${requests.length} Pending`;
    reqCard.style.display = requestsPanelOpen ? "block" : "none";
    reqList.innerHTML = "";

    requests.forEach((req) => {
      const badgesHtml = (req.badges && req.badges.length)
        ? `<div class="friend-badge-row">${req.badges.map((b) => `<span class="mini-flex-badge">${b}</span>`).join("")}</div>`
        : "";

      const item = document.createElement("div");
      item.className = "request-item-row";
      item.innerHTML = `
        <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:200px;">
          <div class="user-avatar-badge" style="width:40px; height:40px; font-size:20px;">${req.avatar || "🏃"}</div>
          <div>
            <strong>${req.name || "Fitora User"}</strong>
            <div class="log-meta">${req.id} • ${(Number(req.steps) || 0).toLocaleString()} steps • ${Number(req.calBurned) || 0} kcal burned</div>
            ${badgesHtml}
          </div>
        </div>
        <div style="display:flex; gap:8px;">
          <button type="button" class="chip-btn primary accept-req-btn">✓ Accept</button>
          <button type="button" class="delete-btn reject-req-btn">✕ Reject</button>
        </div>
      `;

      item.querySelector(".accept-req-btn").addEventListener("click", async () => {
        upsertFriendLocally(req);
        const mySnap = buildPublicSquadSnapshot(activeUser, getAllUsers()[activeUser]);
        await recordMutualAcceptanceInCloud(mySnap, req.id);
        await removeFriendRequestInCloud(me.id, req.id);
        renderFriendsPage();
        await refreshIncomingRequestsAndAccepted();
        await scanAllFriendsFromCloud();
      });

      item.querySelector(".reject-req-btn").addEventListener("click", async () => {
        await removeFriendRequestInCloud(me.id, req.id);
        await refreshIncomingRequestsAndAccepted();
      });

      reqList.appendChild(item);
    });
  }

  function renderFriendsPage() {
    const freshUsers = getAllUsers();
    const me = getMyComparisonStats();
    const friends = freshUsers[activeUser].friends || [];

    renderAvatarInto(document.getElementById("my-friend-avatar"), me);
    document.getElementById("my-friend-name").textContent = me.name;
    document.getElementById("my-fittrack-id").textContent = me.id;
    document.getElementById("my-friend-summary").textContent =
      `${me.steps.toLocaleString()} steps • ${me.calBurned} kcal burned • ${me.calTaken} kcal intake • ${me.workouts} workouts`;

    const myBadgesRow = document.getElementById("my-friend-badges");
    if (myBadgesRow) {
      myBadgesRow.innerHTML = me.badges.length
        ? me.badges.map((b) => `<span class="mini-flex-badge">${b}</span>`).join("")
        : `<span class="log-meta">No badges unlocked yet — view all 12 badges to start earning!</span>`;
    }

    const allMembers = [me, ...friends];
    allMembers.sort((a, b) => (Number(b[activeMetric]) || 0) - (Number(a[activeMetric]) || 0));

    document.getElementById("squad-count-badge").textContent =
      `${allMembers.length} ${allMembers.length === 1 ? "Fitora User" : "Fitora Users"}`;

    leaderboardListEl.innerHTML = "";
    allMembers.forEach((m, index) => {
      const rankBadge = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `#${index + 1}`;
      const statusTag = m.inRange ? "On Calorie Target" : "Calorie Watch";
      const trendText =
        m.improvement > 0
          ? `Getting better (+${m.improvement})`
          : m.improvement < 0
          ? `Below recent avg (${m.improvement})`
          : "Steady pace";
      const badgesHtml = (m.badges && m.badges.length)
        ? `<div class="friend-badge-row">${m.badges.map((b) => `<span class="mini-flex-badge">${b}</span>`).join("")}</div>`
        : "";

      const row = document.createElement("div");
      row.className = `lb-row ${m.isMe ? "is-me" : ""}`;
      row.innerHTML = `
        <div class="lb-rank">${rankBadge}</div>
        <div class="lb-avatar" data-lb-avatar></div>
        <div class="lb-info">
          <strong>${m.name} ${m.isMe ? "(You)" : ""}</strong>
          <div class="log-meta">${m.steps.toLocaleString()} steps • ${m.calBurned} burned • ${m.calTaken} intake • ${statusTag}</div>
          <div class="log-meta">${trendText}</div>
          ${badgesHtml}
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <div class="lb-score">${formatMetricValue(m, activeMetric)}</div>
          ${m.isMe ? "" : `<button type="button" class="delete-btn" data-fid="${m.id}">✕</button>`}
        </div>
      `;
      renderAvatarInto(row.querySelector("[data-lb-avatar]"), m);
      leaderboardListEl.appendChild(row);
    });

    leaderboardListEl.querySelectorAll(".delete-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const fid = btn.dataset.fid;
        const updated = getAllUsers();
        updated[activeUser].friends = (updated[activeUser].friends || []).filter((f) => f.id !== fid);
        saveAllUsers(updated);
        renderFriendsPage();
      });
    });
  }

  async function scanAllFriendsFromCloud() {
    if (!getCloudDbUrl()) return false;
    const fresh = getAllUsers();
    const friends = fresh[activeUser].friends || [];
    if (!friends.length) return true;

    let updatedAny = false;
    for (const f of friends) {
      if (!f || !f.id) continue;
      const remote = await fetchSquadMemberFromCloud(f.id);
      if (remote) {
        f.name = remote.name || f.name;
        f.avatar = remote.avatar || f.avatar;
        f.steps = Number(remote.steps) || 0;
        f.calBurned = Number(remote.calBurned) || 0;
        f.calTaken = Number(remote.calTaken) || 0;
        f.workouts = Number(remote.workouts) || 0;
        f.inRange = Boolean(remote.inRange);
        f.improvement = Number(remote.improvement) || 0;
        f.badges = Array.isArray(remote.badges) ? remote.badges : f.badges || [];
        updatedAny = true;
      }
    }
    if (updatedAny) {
      localStorage.setItem("fittrack_users", JSON.stringify(fresh));
      renderFriendsPage();
    }
    return true;
  }

  document.querySelectorAll(".lb-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".lb-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      activeMetric = tab.dataset.metric;
      renderFriendsPage();
    });
  });

  function buildMyAppInviteCode() {
    const me = getMyComparisonStats();
    return encodeSyncCode({
      id: me.id,
      n: me.name,
      a: me.avatar,
      s: me.steps,
      b: me.calBurned,
      c: me.calTaken,
      w: me.workouts,
      r: me.inRange ? 1 : 0,
      p: me.improvement,
      bg: me.badges,
      d: me.date
    });
  }

  function buildMyShareableInviteLink() {
    const code = buildMyAppInviteCode();
    return `${FITORA_APP_URL}friends.html?add=${encodeURIComponent(code)}`;
  }

  document.getElementById("copy-sync-code-btn").addEventListener("click", () => {
    const link = buildMyShareableInviteLink();
    if (navigator.clipboard) navigator.clipboard.writeText(link).catch(() => {});
    const fb = document.getElementById("sync-share-feedback");
    fb.style.display = "block";
    fb.textContent = "Shareable FFI invite link copied! When a friend opens or pastes it, you'll receive a squad invitation.";
  });

  document.getElementById("whatsapp-share-btn").addEventListener("click", () => {
    const me = getMyComparisonStats();
    const code = buildMyAppInviteCode();
    const badgesLine = me.badges.length ? `\n🏅 Badges: ${me.badges.join(", ")}` : "";
    const msg = `🏋️ Join me & compete on Fitora!\nOpen App: ${FITORA_APP_URL}\n\n👟 Steps: ${me.steps.toLocaleString()}\n🔥 Burned: ${me.calBurned} kcal\n🥗 Intake: ${me.calTaken} kcal${badgesLine}\n\nMy FFI Friend Invite Code (paste in Squad → Send a Fitora Squad Invite):\n${code}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
  });

  document.getElementById("import-friend-btn").addEventListener("click", async () => {
    const inp = document.getElementById("friend-code-input");
    const fb = document.getElementById("import-feedback");
    fb.style.display = "block";
    try {
      const added = await importFriendFromInput(inp.value);
      inp.value = "";
      fb.style.color = "#4ade80";
      fb.textContent = `Added ${added.name} (${added.id}) and sent an invitation to their Fitora notifications!`;
      renderFriendsPage();
      await scanAllFriendsFromCloud();
    } catch (err) {
      fb.style.color = "#f87171";
      fb.textContent =
        err.message === "Self invite"
          ? "You cannot add your own FFI invite code."
          : "Please paste a valid Fitora invite link or FFI-... code.";
    }
  });

  const params = new URLSearchParams(window.location.search);
  const autoAdd = params.get("add");
  if (autoAdd) {
    importFriendFromInput(autoAdd)
      .then(async (added) => {
        const fb = document.getElementById("import-feedback");
        if (fb) {
          fb.style.display = "block";
          fb.style.color = "#4ade80";
          fb.textContent = `Connected with ${added.name} (${added.id}) and notified them in Fitora!`;
        }
        window.history.replaceState({}, "", "friends.html");
        renderFriendsPage();
        await scanAllFriendsFromCloud();
      })
      .catch(() => {});
  }

  const currentUsers = getAllUsers();
  if (currentUsers[activeUser]) {
    pushUserToCloud(activeUser, currentUsers[activeUser]);
  }
  renderFriendsPage();
  refreshIncomingRequestsAndAccepted().then(() => scanAllFriendsFromCloud());
}

// ==========================================
// 12. BADGES & ACHIEVEMENTS PAGE (badges.html)
// ==========================================
const badgesPageGridEl = document.getElementById("badges-page-grid");
if (badgesPageGridEl) {
  const activeUser = getLoggedInUser();
  const users = getAllUsers();
  if (!activeUser || !users[activeUser]) window.location.href = "index.html";

  bindNotificationBell({
    bellBtnId: "badges-bell-btn",
    countPillId: "badges-bell-count",
    panelId: "badges-notif-panel",
    listId: "badges-notif-list",
    countLabelId: "badges-notif-count-label",
    closeBtnId: "close-badges-notif-btn",
    activeUser
  });

  function renderAllBadgesPage() {
    const freshUsers = getAllUsers();
    const badges = computeUserBadges(freshUsers[activeUser]);
    const unlockedCount = badges.filter((b) => b.unlocked).length;

    const countEl = document.getElementById("badges-page-count");
    if (countEl) countEl.textContent = `${unlockedCount} / ${badges.length} Unlocked`;

    badgesPageGridEl.innerHTML = "";
    badges.forEach((b) => {
      const pct = Math.min(100, Math.round((b.current / b.target) * 100));
      const card = document.createElement("div");
      card.className = `badge-card ${b.unlocked ? "unlocked" : ""}`;
      card.innerHTML = `
        <div class="badge-card-head">
          <span class="badge-emoji">${b.icon}</span>
          <span class="badge-status-chip">${b.unlocked ? "✓ UNLOCKED" : `${b.current} / ${b.target}`}</span>
        </div>
        <div class="badge-title">${b.title}</div>
        <div class="badge-desc">${b.desc}</div>
        <div class="badge-meter">
          <div class="badge-meter-fill" style="width: ${pct}%"></div>
        </div>
      `;
      badgesPageGridEl.appendChild(card);
    });
  }

  pullUserFromCloud(activeUser).finally(renderAllBadgesPage);
  renderAllBadgesPage();
}

// ==========================================
// 13. PWA SERVICE WORKER REGISTRATION
// ==========================================
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}