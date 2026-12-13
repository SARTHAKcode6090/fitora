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

function applyWeightUpdate(users, email, newWeight, recalcTargets = true) {
  const user = users[email];
  if (!user || !user.profile) return;
  const p = user.profile;
  p.weight = Number(newWeight);
  p.lastWeightCheckDate = getTodayKey();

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
// 1. SESSION & AUTH HELPERS
// ==========================================
function getLoggedInUser() {
  const saved = localStorage.getItem("fittrack_session") || sessionStorage.getItem("fittrack_session");
  return saved ? saved.trim().toLowerCase() : null;
}

function getAllUsers() {
  return JSON.parse(localStorage.getItem("fittrack_users") || "{}");
}

function saveAllUsers(users) {
  localStorage.setItem("fittrack_users", JSON.stringify(users));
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

// ==========================================
// 2. LOGIN / SIGN-UP / FORGOT PASSWORD LOGIC (index.html)
// ==========================================
const authForm = document.getElementById("auth-form");
if (authForm) {
  // 1) Pre-logged-in auto-redirect
  const activeUser = getLoggedInUser();
  if (activeUser) {
    const users = getAllUsers();
    if (users[activeUser] && users[activeUser].profile) {
      window.location.replace("home.html");
    } else if (users[activeUser]) {
      window.location.replace("setup.html");
    } else {
      localStorage.removeItem("fittrack_session");
      sessionStorage.removeItem("fittrack_session");
    }
  }

  let isSignUp = false;
  const titleEl = document.getElementById("auth-title");
  const subtitleEl = document.getElementById("auth-subtitle");
  const btnEl = document.getElementById("auth-btn");
  const toggleEl = document.getElementById("toggle-auth");
  const toggleWrapEl = document.getElementById("toggle-auth-wrap");
  const errorEl = document.getElementById("auth-error");
  const successEl = document.getElementById("auth-success");

  const passwordInput = document.getElementById("password");
  const eyeBtn = document.getElementById("toggle-password-eye");
  const rulesBox = document.getElementById("password-rules-box");
  const ruleLen = document.getElementById("rule-len");
  const ruleCap = document.getElementById("rule-cap");
  const ruleSpec = document.getElementById("rule-spec");

  const forgotBtn = document.getElementById("forgot-password-btn");
  const forgotForm = document.getElementById("forgot-form");
  const backToLoginBtn = document.getElementById("back-to-login-btn");
  const resetEmailInput = document.getElementById("reset-email");
  const resetPasswordInput = document.getElementById("reset-new-password");
  const resetEyeBtn = document.getElementById("toggle-reset-eye");
  const resetRuleLen = document.getElementById("reset-rule-len");
  const resetRuleCap = document.getElementById("reset-rule-cap");
  const resetRuleSpec = document.getElementById("reset-rule-spec");

  function clearMessages() {
    errorEl.style.display = "none";
    successEl.style.display = "none";
  }

  function showError(msg) {
    successEl.style.display = "none";
    errorEl.textContent = msg;
    errorEl.style.display = "block";
  }

  function showSuccess(msg) {
    errorEl.style.display = "none";
    successEl.textContent = msg;
    successEl.style.display = "block";
  }

  // 2) Eye button toggles (•••• <-> plain text)
  function wireEyeToggle(inputEl, buttonEl) {
    if (!inputEl || !buttonEl) return;
    buttonEl.addEventListener("click", () => {
      const hidden = inputEl.type === "password";
      inputEl.type = hidden ? "text" : "password";
      buttonEl.textContent = hidden ? "🙈" : "👁️";
      buttonEl.setAttribute("aria-label", hidden ? "Hide password" : "Show password");
      buttonEl.setAttribute("title", hidden ? "Hide password" : "Show password");
    });
  }

  wireEyeToggle(passwordInput, eyeBtn);
  wireEyeToggle(resetPasswordInput, resetEyeBtn);

  function updateRuleHighlights(pwd, lenEl, capEl, specEl) {
    const r = checkPasswordRules(pwd);
    lenEl.classList.toggle("valid", r.hasLen);
    capEl.classList.toggle("valid", r.hasCap);
    specEl.classList.toggle("valid", r.hasSpec);
  }

  passwordInput.addEventListener("input", () => {
    if (isSignUp) {
      updateRuleHighlights(passwordInput.value, ruleLen, ruleCap, ruleSpec);
    }
  });

  resetPasswordInput.addEventListener("input", () => {
    updateRuleHighlights(resetPasswordInput.value, resetRuleLen, resetRuleCap, resetRuleSpec);
  });

  // Switch between Login and Sign Up
  toggleEl.addEventListener("click", () => {
    isSignUp = !isSignUp;
    clearMessages();
    passwordInput.value = "";
    passwordInput.type = "password";
    eyeBtn.textContent = "👁️";
    updateRuleHighlights("", ruleLen, ruleCap, ruleSpec);

    if (isSignUp) {
      titleEl.textContent = "Join Fitora";
      subtitleEl.textContent = "Create your FitoraFit account for steady, patient progress.";
      btnEl.textContent = "Create Fitora Account";
      toggleEl.textContent = "Already have a Fitora account? Login";
      passwordInput.setAttribute("autocomplete", "new-password");
      rulesBox.style.display = "block";
      forgotBtn.style.display = "none";
    } else {
      titleEl.textContent = "Welcome Back to Fitora";
      subtitleEl.textContent = "Sign in to FitoraFit and continue your cycle.";
      btnEl.textContent = "Login";
      toggleEl.textContent = "New to Fitora? Create an account";
      passwordInput.setAttribute("autocomplete", "current-password");
      rulesBox.style.display = "none";
      forgotBtn.style.display = "inline-block";
    }
  });

  // 3) Forgot Password view
  forgotBtn.addEventListener("click", () => {
    clearMessages();
    authForm.style.display = "none";
    toggleWrapEl.style.display = "none";
    forgotForm.style.display = "block";
    titleEl.textContent = "Reset Password";
    subtitleEl.textContent = "Enter your registered email and choose a strong new password.";
    resetEmailInput.value = document.getElementById("email").value.trim();
    resetPasswordInput.value = "";
    resetPasswordInput.type = "password";
    resetEyeBtn.textContent = "👁️";
    updateRuleHighlights("", resetRuleLen, resetRuleCap, resetRuleSpec);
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
    rulesBox.style.display = "none";
    forgotBtn.style.display = "inline-block";
  });

  forgotForm.addEventListener("submit", (e) => {
    e.preventDefault();
    clearMessages();
    const email = resetEmailInput.value.trim().toLowerCase();
    const newPwd = resetPasswordInput.value;
    const users = getAllUsers();

    if (!users[email]) {
      showError("No Fitora account was found with this email address.");
      return;
    }

    if (!isStrongPassword(newPwd)) {
      showError("New password must be at least 8 characters and include 1 capital letter and 1 special character.");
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

  // 4) Main Login / Sign-Up Submit
  authForm.addEventListener("submit", (e) => {
    e.preventDefault();
    clearMessages();
    const email = document.getElementById("email").value.trim().toLowerCase();
    const password = passwordInput.value;
    const rememberMe = document.getElementById("remember-me").checked;
    const users = getAllUsers();

    if (isSignUp) {
      // Prevent duplicate account with same email
      if (users[email]) {
        showError("Already an account exists with this email. Please login or use Forgot password.");
        return;
      }

      // Enforce 8+ chars, 1 uppercase, 1 special char
      if (!isStrongPassword(password)) {
        showError("Password must be at least 8 characters long with at least 1 capital letter and 1 special character.");
        return;
      }

      users[email] = { password: password, profile: null, logs: {} };
      saveAllUsers(users);
      setSession(email, rememberMe);
      window.location.href = "setup.html";
    } else {
      if (!users[email] || users[email].password !== password) {
        showError("Invalid email or password.");
        return;
      }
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
    document.getElementById("min-cal").value = p.minCal;
    document.getElementById("max-cal").value = p.maxCal;
    document.getElementById("protein-target").value = p.proteinTarget;
    document.getElementById("steps-target").value = p.stepsTarget;
    document.getElementById("water-target").value = p.waterTarget;
    updateWaterLiters();
    if (assumptionEl) {
      const info = getFitnessAssumption(p.weight, p.height, p.goal);
      assumptionEl.innerHTML = `<strong>Fitness Assumption:</strong> ${info.label} • Maintenance ≈ <strong>${p.tdee} kcal/day</strong>`;
    }
  } else {
    refreshAvatarPreview();
  }

  setupForm.addEventListener("submit", (e) => {
    e.preventDefault();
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

    const existingP = (users[activeUser] && users[activeUser].profile) || {};
    const freq = existingP.weightCheckFreq || "weekly";

    users[activeUser].profile = {
      name,
      avatar: selectedAvatar,
      photo: selectedPhoto,
      goal: selectedGoal,
      weight,
      height,
      age,
      gender,
      tdee,
      minCal: Number(document.getElementById("min-cal").value),
      maxCal: Number(document.getElementById("max-cal").value),
      proteinTarget: Number(document.getElementById("protein-target").value),
      stepsTarget: Number(document.getElementById("steps-target").value),
      waterTarget: Number(document.getElementById("water-target").value),
      weightCheckFreq: freq,
      nextWeightCheckDate: existingP.nextWeightCheckDate || getDefaultNextCheckinDate(freq),
    };

    saveAllUsers(users);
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

function getLogForDate(users, email, dateKey, createIfMissing = true) {
  if (!users[email].logs) users[email].logs = {};
  if (!users[email].logs[dateKey] && createIfMissing) {
    users[email].logs[dateKey] = { foods: [], exercises: [], waterMl: 0, steps: 0 };
    saveAllUsers(users);
  }
  return { key: dateKey, log: users[email].logs[dateKey] || null };
}

function getTodayLog(users, email) {
  return getLogForDate(users, email, getTodayKey(), true);
}

// ==========================================
// 5. HOME DASHBOARD LOGIC (home.html — Today Only + Midnight Reset)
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

  document.getElementById("logout-btn").addEventListener("click", () => {
    localStorage.removeItem("fittrack_session");
    sessionStorage.removeItem("fittrack_session");
    window.location.href = "index.html";
  });

  const alertModal = document.getElementById("alert-modal");
  const modalTitle = document.getElementById("modal-title");
  const modalMsg = document.getElementById("modal-message");

  function showPopup(title, message) {
    modalTitle.textContent = title;
    modalMsg.textContent = message;
    alertModal.classList.add("show");
  }

  document.getElementById("close-modal-btn").addEventListener("click", () => {
    alertModal.classList.remove("show");
  });

  const waterSlider = document.getElementById("water-slider");
  const stepsSlider = document.getElementById("steps-slider");

  function renderDashboard(autoCheckPopup = false) {
    const freshUsers = getAllUsers();
    const p = freshUsers[activeUser].profile;
    const { key, log } = getTodayLog(freshUsers, activeUser);
    currentSystemDay = key;

    todayDateEl.textContent = `Today • ${formatReadableDate(key)}`;

    const displayName = p.name || activeUser.split("@")[0];
    const welcomeEl = document.getElementById("welcome-title");
    const avatarEl = document.getElementById("user-avatar-display");
    const personaEl = document.getElementById("fitness-persona-pill");
    if (welcomeEl) welcomeEl.textContent = `Welcome, ${displayName}!`;
    renderAvatarInto(avatarEl, p);
    if (personaEl) personaEl.textContent = getFitnessAssumption(p.weight, p.height, p.goal).label;

    document.getElementById("goal-badge").textContent = p.goal === "loss" ? "Weight Loss" : "Weight Gain";

    const calTaken = log.foods.reduce((s, i) => s + Number(i.calories), 0);
    const proteinTaken = log.foods.reduce((s, i) => s + Number(i.protein), 0);
    const calLost = log.exercises.reduce((s, i) => s + Number(i.calories), 0);
    const netCal = calTaken - calLost;
    const waterMl = Number(log.waterMl) || 0;
    const stepsCount = Number(log.steps) || 0;

    // Progressive Motivation Quote & Daily Cycle Status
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

    const fuelDone = calTaken >= p.minCal * 0.7;
    const moveDone = calLost > 0 || stepsCount >= Math.round(p.stepsTarget * 0.3);
    const recoverDone = waterMl >= Math.round(p.waterTarget * 0.6);
    const levelUpDone = fuelDone && moveDone && recoverDone;

    const setCycleClass = (id, active) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("done", Boolean(active));
    };
    setCycleClass("cycle-step-fuel", fuelDone);
    setCycleClass("cycle-step-move", moveDone);
    setCycleClass("cycle-step-recover", recoverDone);
    setCycleClass("cycle-step-levelup", levelUpDone);

    const diffFromTdee = netCal - p.tdee;
    const fatGrams = Math.round(Math.abs(diffFromTdee) / 7.7);
    const fatEl = document.getElementById("fat-change");
    const fatSubEl = document.getElementById("fat-subtext");

    if (diffFromTdee < -30) {
      fatEl.textContent = `-${fatGrams} g`;
      fatEl.className = "kpi-value green";
      fatSubEl.textContent = "est. fat burned";
    } else if (diffFromTdee > 30) {
      fatEl.textContent = `+${fatGrams} g`;
      fatEl.className = "kpi-value red";
      fatSubEl.textContent = "est. fat gained";
    } else {
      fatEl.textContent = "0 g";
      fatEl.className = "kpi-value";
      fatSubEl.textContent = "maintenance";
    }

    document.getElementById("cal-taken").textContent = Math.round(calTaken);
    document.getElementById("cal-lost").textContent = Math.round(calLost);
    document.getElementById("cal-net").textContent = Math.round(netCal);

    document.getElementById("range-text").textContent = `${p.minCal} – ${p.maxCal} kcal`;
    const pct = Math.min(100, Math.max(0, (netCal / p.maxCal) * 100));
    const bar = document.getElementById("cal-progress-bar");
    const pill = document.getElementById("status-pill");
    const statusMsg = document.getElementById("cal-status-msg");
    bar.style.width = `${pct}%`;

    if (netCal > p.maxCal) {
      const overBy = Math.round(netCal - p.maxCal);
      bar.style.backgroundColor = "#dc2626";
      pill.textContent = "Overflowing!";
      pill.className = "status-pill status-over";
      statusMsg.textContent = `Over your daily limit by ${overBy} kcal.`;
      if (autoCheckPopup) {
        showPopup("Calorie Overflow Warning", `Your calories are overflowing by ${overBy} kcal today!`);
      }
    } else if (netCal < p.minCal) {
      const shortBy = Math.round(p.minCal - netCal);
      bar.style.backgroundColor = "#f59e0b";
      pill.textContent = "Low Intake";
      pill.className = "status-pill status-low";
      statusMsg.textContent = `Need ${shortBy} more kcal before midnight.`;
      if (autoCheckPopup && new Date().getHours() >= 18) {
        showPopup("Low Calorie Reminder", `Your calorie intake is low. Go for ${shortBy} more kcal before midnight.`);
      }
    } else {
      bar.style.backgroundColor = "#16a34a";
      pill.textContent = "In Target Range";
      pill.className = "status-pill status-good";
      statusMsg.textContent = "Great job! You are right inside your Fitora target range.";
    }

    document.getElementById("protein-text").textContent = `${Math.round(proteinTaken)} / ${p.proteinTarget} g`;
    document.getElementById("protein-bar").style.width = `${Math.min(100, (proteinTaken / p.proteinTarget) * 100)}%`;

    const maxWaterSlider = Math.max(p.waterTarget + 1500, waterMl, 4000);
    waterSlider.max = maxWaterSlider;
    waterSlider.value = waterMl;
    document.getElementById("water-text").textContent = `${waterMl} / ${p.waterTarget} ml (${(waterMl / 1000).toFixed(2)} L)`;

    const stepPct = Math.min(100, Math.round((stepsCount / p.stepsTarget) * 100));
    const maxStepsSlider = Math.max(p.stepsTarget + 10000, stepsCount + 5000, 25000);
    stepsSlider.max = maxStepsSlider;
    stepsSlider.value = stepsCount;
    document.getElementById("steps-text").textContent = `${stepsCount.toLocaleString()} / ${p.stepsTarget.toLocaleString()}`;
    document.getElementById("steps-pct").textContent = `${stepPct}%`;
    document.getElementById("steps-ring").style.background = `conic-gradient(var(--orange) ${stepPct * 3.6}deg, var(--ring-track) 0deg)`;
    document.getElementById("steps-distance").textContent = `~${(stepsCount * 0.00076).toFixed(2)} km walked today`;
  }

  function setWater(newVal) {
    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);
    log.waterMl = Math.max(0, Number(newVal) || 0);
    saveAllUsers(freshUsers);
    renderDashboard(false);
  }

  waterSlider.addEventListener("input", () => setWater(waterSlider.value));

  document.querySelectorAll(".water-container-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const addMl = Number(btn.dataset.ml);
      lastWaterAdded = addMl;
      const freshUsers = getAllUsers();
      const { log } = getTodayLog(freshUsers, activeUser);
      setWater((Number(log.waterMl) || 0) + addMl);
    });
  });

  document.getElementById("water-undo-btn").addEventListener("click", () => {
    if (lastWaterAdded > 0) {
      const freshUsers = getAllUsers();
      const { log } = getTodayLog(freshUsers, activeUser);
      setWater((Number(log.waterMl) || 0) - lastWaterAdded);
      lastWaterAdded = 0;
    }
  });

  document.getElementById("water-reset-btn").addEventListener("click", () => setWater(0));

  function setSteps(newVal) {
    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);
    log.steps = Math.max(0, Math.round(Number(newVal) || 0));
    saveAllUsers(freshUsers);
    renderDashboard(false);
  }

  function addStepsDelta(delta) {
    if (!delta || delta <= 0) return;
    lastStepsAdded = Math.round(delta);
    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);
    setSteps((Number(log.steps) || 0) + lastStepsAdded);
  }

  stepsSlider.addEventListener("input", () => setSteps(stepsSlider.value));

  document.querySelectorAll(".step-preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      addStepsDelta(Number(btn.dataset.steps));
    });
  });

  document.getElementById("steps-undo-btn").addEventListener("click", () => {
    if (lastStepsAdded > 0) {
      const freshUsers = getAllUsers();
      const { log } = getTodayLog(freshUsers, activeUser);
      setSteps((Number(log.steps) || 0) - lastStepsAdded);
      lastStepsAdded = 0;
    }
  });

  document.getElementById("steps-reset-btn").addEventListener("click", () => setSteps(0));

  document.getElementById("check-alert-btn").addEventListener("click", () => {
    const freshUsers = getAllUsers();
    const p = freshUsers[activeUser].profile;
    const { log } = getTodayLog(freshUsers, activeUser);
    const netCal =
      log.foods.reduce((s, i) => s + Number(i.calories), 0) -
      log.exercises.reduce((s, i) => s + Number(i.calories), 0);

    if (netCal > p.maxCal) {
      showPopup("Calorie Overflow Warning", `You are ${Math.round(netCal - p.maxCal)} kcal over your daily limit!`);
    } else if (netCal < p.minCal) {
      showPopup("Low Calorie Reminder", `Your calorie intake is low. Go for ${Math.round(p.minCal - netCal)} more kcal before midnight!`);
    } else {
      showPopup("On Track!", `Great job! Your net calories (${Math.round(netCal)} kcal) are inside your Fitora target range.`);
    }
  });

  // Private Weekly / Monthly Weight Check-In Modal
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
    checkinFreqEl.value = freq;
    checkinDateEl.value = p.nextWeightCheckDate || getDefaultNextCheckinDate(freq);
    checkinWeightEl.value = p.weight || 70;
    checkinModal.classList.add("show");
  }

  if (checkinModal && checkinForm) {
    document.getElementById("close-checkin-btn").addEventListener("click", () => {
      checkinModal.classList.remove("show");
    });

    document.getElementById("snooze-checkin-btn").addEventListener("click", () => {
      const fresh = getAllUsers();
      fresh[activeUser].profile.nextWeightCheckDate = shiftDateKey(getTodayKey(), 2);
      saveAllUsers(fresh);
      checkinModal.classList.remove("show");
    });

    checkinFreqEl.addEventListener("change", () => {
      checkinDateEl.value = getDefaultNextCheckinDate(checkinFreqEl.value);
    });

    checkinForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const newW = Number(checkinWeightEl.value);
      const freq = checkinFreqEl.value;
      const nextDt = checkinDateEl.value || getDefaultNextCheckinDate(freq);
      if (newW <= 0) return;

      const fresh = getAllUsers();
      fresh[activeUser].profile.weightCheckFreq = freq;
      fresh[activeUser].profile.nextWeightCheckDate = nextDt;
      applyWeightUpdate(fresh, activeUser, newW, checkinRecalcEl.checked);
      checkinModal.classList.remove("show");
      renderDashboard(false);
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

  renderDashboard(true);

  setInterval(() => {
    if (getTodayKey() !== currentSystemDay) {
      renderDashboard(false);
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

  let selectedFood = null;

  function getCombinedFoodDB() {
    const freshUsers = getAllUsers();
    const savedCustom = (freshUsers[activeUser] && freshUsers[activeUser].customFoods) || [];
    return [...savedCustom, ...(typeof FOOD_DB !== "undefined" ? FOOD_DB : [])];
  }

  function renderSearchResults(filterText = "") {
    const query = filterText.trim().toLowerCase();
    const allFoods = getCombinedFoodDB();
    const filtered = query
      ? allFoods.filter((f) => f.name.toLowerCase().includes(query))
      : allFoods.slice(0, 12);

    resultsEl.innerHTML = "";
    if (filtered.length === 0) {
      resultsEl.innerHTML = `<p class="empty-msg" style="padding: 8px 0;">No match found — add it in Custom Food below.</p>`;
      return;
    }

    filtered.forEach((item) => {
      const uName = item.unitName || "Servings";
      const singularUnit = uName.replace(/s$/, "");
      const servingCal = Math.round((item.cal100 / 100) * item.servingGrams);
      const servingProt = ((item.protein100 / 100) * item.servingGrams).toFixed(1);

      const card = document.createElement("div");
      card.className = "food-result-item";
      card.innerHTML = `
        <div class="food-result-title">${item.name}</div>
        <div class="food-result-meta">
          <strong>1 ${singularUnit} (${item.servingGrams}g):</strong> ${servingCal} kcal, ${servingProt}g protein
           |  <strong>Per 100g:</strong> ${item.cal100} kcal, ${item.protein100}g protein
        </div>
      `;
      card.addEventListener("click", () => selectFoodItem(item));
      resultsEl.appendChild(card);
    });
  }

  function selectFoodItem(item) {
    selectedFood = item;
    const uName = item.unitName || "Servings";
    const singularUnit = uName.replace(/s$/, "");
    const servingCal = Math.round((item.cal100 / 100) * item.servingGrams);

    selectedNameEl.textContent = item.name;
    selectedInfoEl.textContent = `1 ${singularUnit} ≈ ${item.servingGrams}g (${servingCal} kcal) • Per 100g: ${item.cal100} kcal, ${item.protein100}g protein`;

    unitSelect.innerHTML = `
      <option value="serving">${uName} (${item.servingGrams}g each)</option>
      <option value="grams">Grams (g)</option>
    `;

    unitSelect.value = item.defaultUnit === "grams" ? "grams" : "serving";
    resultsEl.style.display = "none";
    presetFoodForm.style.display = "block";
    syncUnitInputs();
  }

  function syncUnitInputs() {
    if (!selectedFood) return;
    const uName = selectedFood.unitName || "Servings";
    if (unitSelect.value === "grams") {
      qtyLabel.textContent = "Weight (g)";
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

    const uName = selectedFood.unitName || "Servings";
    const totalGrams = unitSelect.value === "grams" ? val : val * selectedFood.servingGrams;
    const totalCal = Math.round((selectedFood.cal100 / 100) * totalGrams);
    const totalProt = ((selectedFood.protein100 / 100) * totalGrams).toFixed(1);

    const amountText =
      unitSelect.value === "grams"
        ? `${Math.round(totalGrams)}g`
        : `${val} ${uName} (~${Math.round(totalGrams)}g)`;

    previewEl.innerHTML = `<strong>${amountText}</strong> → <strong>${totalCal} kcal</strong> | <strong>${totalProt} g protein</strong>`;
  }

  foodSearchInput.addEventListener("input", () => {
    resultsEl.style.display = "flex";
    renderSearchResults(foodSearchInput.value);
  });

  clearSelectionBtn.addEventListener("click", () => {
    selectedFood = null;
    presetFoodForm.style.display = "none";
    resultsEl.style.display = "flex";
    foodSearchInput.focus();
  });

  unitSelect.addEventListener("change", syncUnitInputs);
  qtyInput.addEventListener("input", updateFoodPreview);

  function renderFoodLog() {
    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);

    const totalCal = log.foods.reduce((s, f) => s + Number(f.calories), 0);
    const totalProt = log.foods.reduce((s, f) => s + Number(f.protein), 0);

    document.getElementById("food-total-cal").textContent = `${Math.round(totalCal)} kcal`;
    document.getElementById("food-total-protein").textContent = `${totalProt.toFixed(1)} g`;

    if (log.foods.length === 0) {
      listEl.innerHTML = `<p class="empty-msg">No foods logged yet today.</p>`;
      return;
    }

    listEl.innerHTML = "";
    log.foods.forEach((item, index) => {
      const qtyTag = item.amountLabel ? `${item.amountLabel} • ` : item.grams ? `${Math.round(item.grams)}g • ` : "";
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

    const uName = selectedFood.unitName || "Servings";
    const totalGrams = unitSelect.value === "grams" ? val : val * selectedFood.servingGrams;
    const totalCal = Math.round((selectedFood.cal100 / 100) * totalGrams);
    const totalProt = Number(((selectedFood.protein100 / 100) * totalGrams).toFixed(1));
    const amountLabel =
      unitSelect.value === "grams"
        ? `${Math.round(totalGrams)}g`
        : `${val} ${uName} (${Math.round(totalGrams)}g)`;

    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);
    log.foods.push({
      name: selectedFood.name,
      grams: Math.round(totalGrams),
      amountLabel,
      meal,
      calories: totalCal,
      protein: totalProt,
    });
    saveAllUsers(freshUsers);

    selectedFood = null;
    presetFoodForm.style.display = "none";
    foodSearchInput.value = "";
    resultsEl.style.display = "flex";
    renderSearchResults("");
    renderFoodLog();
  });

  document.getElementById("custom-food-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("custom-name").value.trim();
    const grams = Number(document.getElementById("custom-grams").value) || 100;
    const calories = Number(document.getElementById("custom-cal").value);
    const protein = Number(document.getElementById("custom-protein").value);
    const meal = document.getElementById("custom-meal").value;
    const saveToDb = document.getElementById("save-custom-db").checked;

    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);
    log.foods.push({ name, grams, amountLabel: `${grams}g`, meal, calories, protein });

    if (saveToDb) {
      if (!freshUsers[activeUser].customFoods) freshUsers[activeUser].customFoods = [];
      const exists = freshUsers[activeUser].customFoods.some(
        (f) => f.name.toLowerCase() === name.toLowerCase()
      );
      if (!exists) {
        freshUsers[activeUser].customFoods.unshift({
          name,
          cal100: Math.round((calories / grams) * 100),
          protein100: Number(((protein / grams) * 100).toFixed(1)),
          unitName: "Servings",
          servingGrams: grams,
          defaultUnit: "grams",
        });
      }
    }

    saveAllUsers(freshUsers);
    e.target.reset();
    document.getElementById("custom-grams").value = 100;
    renderSearchResults(foodSearchInput.value);
    renderFoodLog();
  });

  renderSearchResults("");
  renderFoodLog();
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

  const userWeight = (users[activeUser].profile && users[activeUser].profile.weight) || 70;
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

  let selectedEx = null;

  function calcBurn(met, mins) {
    return Math.round(met * userWeight * (mins / 60));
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
    const mins = Number(tmMinsEl.value) || 0;
    const speedKmh = Number(tmSpeedEl.value) || 0;
    const inclinePct = Math.max(0, Number(tmInclineEl.value) || 0);
    const manualDist = Number(tmDistEl.value) || 0;
    const manualCal = Number(tmCalOverrideEl.value) || 0;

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
      calories = Math.round((vo2 / 3.5) * userWeight * (mins / 60));

      if (inclinePct >= 8) impact = "Glutes, Hamstrings, Calves & High Fat Burn";
      else if (inclinePct > 0) impact = "Glutes, Calves, Cardio & Fat Burn";
    } else if (selectedMachine === "crosstrainer") {
      steps = Math.round(distanceKm * 1250);
      const met = 5.5 + inclinePct * 0.25;
      calories = Math.round(met * userWeight * (mins / 60));
      impact = "Full Body, Legs, Arms & Low-Impact Cardio";
    } else {
      steps = 0;
      const met = speedKmh >= 20 ? 8.5 : speedKmh >= 15 ? 7.0 : 5.5;
      calories = Math.round(met * userWeight * (mins / 60));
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

      log.exercises.push({
        name: label,
        minutes: mins,
        calories: stats.calories,
        impact: stats.impact,
        notes: `${stats.distanceKm.toFixed(2)} km${stats.steps > 0 ? ` • +${stats.steps.toLocaleString()} steps synced` : ""}`,
        autoSteps: stats.steps,
      });

      if (stats.steps > 0) {
        log.steps = (Number(log.steps) || 0) + stats.steps;
      }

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
    const savedCustom = (freshUsers[activeUser] && freshUsers[activeUser].customExercises) || [];
    return [...savedCustom, ...(typeof EXERCISE_DB !== "undefined" ? EXERCISE_DB : [])];
  }

  function renderExResults(filterText = "") {
    const query = filterText.trim().toLowerCase();
    const allEx = getCombinedExDB();
    const filtered = query
      ? allEx.filter(
          (ex) =>
            ex.name.toLowerCase().includes(query) ||
            ex.impact.toLowerCase().includes(query) ||
            ex.category.toLowerCase().includes(query)
        )
      : allEx.slice(0, 12);

    resultsEl.innerHTML = "";
    if (filtered.length === 0) {
      resultsEl.innerHTML = `<p class="empty-msg" style="padding: 8px 0;">No match found — add it in Custom Exercise below.</p>`;
      return;
    }

    filtered.forEach((item) => {
      const est30 = calcBurn(item.met, 30);
      const card = document.createElement("div");
      card.className = "food-result-item";
      card.innerHTML = `
        <div class="food-result-title">${item.name} <span class="meal-tag" style="margin-left: 4px;">${item.category}</span></div>
        <div class="food-result-meta">
          <strong>Impacts:</strong> ${item.impact}  |  <strong>~${est30} kcal</strong> / 30 mins
        </div>
      `;
      card.addEventListener("click", () => selectExItem(item));
      resultsEl.appendChild(card);
    });
  }

  function selectExItem(item) {
    selectedEx = item;
    selectedNameEl.textContent = item.name;
    selectedInfoEl.textContent = `Category: ${item.category} • Impacts: ${item.impact}`;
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

    const totalCal = log.exercises.reduce((s, e) => s + Number(e.calories), 0);
    const totalMins = log.exercises.reduce((s, e) => s + Number(e.minutes || 0), 0);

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
            <strong>${Math.round(item.calories)} kcal lost</strong>${notesText}<br />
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
        const removed = updatedLog.exercises[idx];

        if (removed && removed.autoSteps) {
          updatedLog.steps = Math.max(0, (Number(updatedLog.steps) || 0) - Number(removed.autoSteps));
        }

        updatedLog.exercises.splice(idx, 1);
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
    saveAllUsers(freshUsers);

    selectedEx = null;
    presetExForm.style.display = "none";
    exSearchInput.value = "";
    resultsEl.style.display = "flex";
    renderExResults("");
    renderExLog();
  });

  document.getElementById("custom-ex-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("custom-ex-name").value.trim();
    const impact = document.getElementById("custom-ex-impact").value.trim();
    const mins = Number(document.getElementById("custom-ex-mins").value) || 15;
    const calories = Number(document.getElementById("custom-ex-cal").value);
    const saveToDb = document.getElementById("save-custom-ex-db").checked;

    const freshUsers = getAllUsers();
    const { log } = getTodayLog(freshUsers, activeUser);
    log.exercises.push({ name, minutes: mins, calories, impact, notes: "" });

    if (saveToDb) {
      if (!freshUsers[activeUser].customExercises) freshUsers[activeUser].customExercises = [];
      const exists = freshUsers[activeUser].customExercises.some(
        (ex) => ex.name.toLowerCase() === name.toLowerCase()
      );
      if (!exists) {
        const inferredMet = Number((calories / (userWeight * (mins / 60))).toFixed(1));
        freshUsers[activeUser].customExercises.unshift({
          name,
          category: "Custom",
          met: Math.max(1.5, inferredMet),
          impact,
        });
      }
    }

    saveAllUsers(freshUsers);
    e.target.reset();
    document.getElementById("custom-ex-mins").value = 15;
    renderExResults(exSearchInput.value);
    renderExLog();
  });

  renderExResults("");
  renderExLog();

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

    const endKey = shiftDateKey(getTodayKey(), weekOffset * 7);
    const days = [];
    for (let i = 6; i >= 0; i--) {
      days.push(shiftDateKey(endKey, -i));
    }

    if (!days.includes(selectedDayKey)) {
      selectedDayKey = days[days.length - 1];
    }

    document.getElementById("week-range-label").textContent = `${days[0]} to ${days[6]}`;

    let sumNet = 0, activeDays = 0, sumBurned = 0, sumSteps = 0, sumWater = 0;
    weekStripEl.innerHTML = "";

    days.forEach((dKey) => {
      const dLog = logs[dKey];
      const taken = dLog ? (dLog.foods || []).reduce((s, f) => s + Number(f.calories), 0) : 0;
      const lost = dLog ? (dLog.exercises || []).reduce((s, e) => s + Number(e.calories), 0) : 0;
      const net = taken - lost;
      const steps = dLog ? Number(dLog.steps || 0) : 0;
      const water = dLog ? Number(dLog.waterMl || 0) : 0;

      if (dLog && (taken > 0 || lost > 0 || steps > 0 || water > 0)) {
        activeDays++;
        sumNet += net;
        sumBurned += lost;
        sumSteps += steps;
        sumWater += water;
      }

      let ringColor = "#cbd5e1";
      let ringDeg = 0;
      if (taken > 0 || lost > 0) {
        ringDeg = Math.min(360, Math.max(20, (net / p.maxCal) * 360));
        if (net > p.maxCal) ringColor = "#dc2626";
        else if (net < p.minCal) ringColor = "#f59e0b";
        else ringColor = "#16a34a";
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

    document.getElementById("wk-avg-cal").textContent = activeDays ? Math.round(sumNet / activeDays) : 0;
    document.getElementById("wk-total-burned").textContent = Math.round(sumBurned);
    document.getElementById("wk-total-steps").textContent = sumSteps.toLocaleString();
    document.getElementById("wk-total-water").textContent = `${(sumWater / 1000).toFixed(1)} L`;

    renderDayDetail(logs[selectedDayKey], selectedDayKey, p);
  }

  function renderDayDetail(dLog, dateKey, p) {
    const isToday = dateKey === getTodayKey();
    const isYesterday = dateKey === shiftDateKey(getTodayKey(), -1);
    const labelSuffix = isToday ? " (Today)" : isYesterday ? " (Yesterday)" : "";
    document.getElementById("summary-day-title").textContent = `${formatReadableDate(dateKey)}${labelSuffix}`;

    const pill = document.getElementById("summary-status-pill");
    const verdictBox = document.getElementById("summary-verdict-box");
    const foodsList = document.getElementById("sum-foods-list");
    const exList = document.getElementById("sum-exercises-list");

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

    const taken = (dLog.foods || []).reduce((s, f) => s + Number(f.calories), 0);
    const prot = (dLog.foods || []).reduce((s, f) => s + Number(f.protein), 0);
    const lost = (dLog.exercises || []).reduce((s, e) => s + Number(e.calories), 0);
    const net = taken - lost;

    document.getElementById("sum-taken").textContent = `${Math.round(taken)} kcal`;
    document.getElementById("sum-lost").textContent = `${Math.round(lost)} kcal`;
    document.getElementById("sum-net").textContent = `${Math.round(net)} kcal`;
    document.getElementById("sum-protein").textContent = `${Math.round(prot)} g`;
    document.getElementById("sum-water").textContent = `${((Number(dLog.waterMl) || 0) / 1000).toFixed(2)} L`;
    document.getElementById("sum-steps").textContent = (Number(dLog.steps) || 0).toLocaleString();

    if (net < p.minCal) {
      const shortage = Math.round(p.minCal - net);
      pill.textContent = "Shortage";
      pill.className = "status-pill status-low";
      verdictBox.innerHTML = `<strong>Calorie Shortage:</strong> You were <strong>${shortage} kcal below</strong> your minimum target (${p.minCal} kcal).`;
    } else if (net > p.maxCal) {
      const overflow = Math.round(net - p.maxCal);
      pill.textContent = "Overflow";
      pill.className = "status-pill status-over";
      verdictBox.innerHTML = `<strong>Calorie Overflow:</strong> You exceeded your daily max (${p.maxCal} kcal) by <strong>${overflow} kcal</strong>.`;
    } else {
      pill.textContent = "Target Hit!";
      pill.className = "status-pill status-good";
      verdictBox.innerHTML = `<strong>Great Consistency:</strong> Your net calories (${Math.round(net)} kcal) stayed right inside your ${p.minCal}–${p.maxCal} kcal goal range.`;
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

    if ((dLog.exercises || []).length === 0) {
      exList.innerHTML = `<p class="empty-msg">No exercises logged.</p>`;
    } else {
      exList.innerHTML = "";
      dLog.exercises.forEach((ex) => {
        const row = document.createElement("div");
        row.className = "mini-activity-row";
        row.innerHTML = `
          <div><strong>${ex.name}</strong> <span>(${ex.minutes} mins • ${ex.impact})</span></div>
          <div><strong style="color:var(--green);">-${Math.round(ex.calories)} kcal</strong></div>
        `;
        exList.appendChild(row);
      });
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
      <strong>Plan:</strong> ${rx.setsReps}  •  <strong>~${estBurn} kcal</strong> (${rx.mins} mins)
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
    { value: "chest", label: "Chest & Triceps" },
    { value: "back", label: "Back & Biceps" },
    { value: "legs", label: "Legs & Glutes" },
    { value: "shoulders", label: "Shoulders & Core" },
    { value: "cardio", label: "Treadmill / Cardio" },
    { value: "fullbody", label: "Full Body" },
    { value: "rest", label: "Rest / Recovery" }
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
        monthly: { 1: [...base], 2: [...base], 3: [...base], 4: [...base] }
      };
      saveAllUsers(freshUsers);
    }
    return freshUsers;
  }

  function getCurrentWeekArray(freshUsers) {
    const cp = freshUsers[activeUser].customPlanner;
    return planMode === "weekly" ? cp.weekly : cp.monthly[activeMonthWeek];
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
    const packObj = GENDER_PACKS[userGender][chosenPackKey] || GENDER_PACKS[userGender].rest;
    const weekNumForWeights = planMode === "monthly" ? activeMonthWeek : 2;

    document.getElementById("selected-plan-day-title").textContent =
      `${DAY_NAMES[selectedDayIdx]} • ${packObj.title}`;
    document.getElementById("selected-plan-badge").textContent =
      planMode === "monthly" ? `Week ${activeMonthWeek} • ${userWeight} kg` : `${userWeight} kg`;

    const exListEl = document.getElementById("planner-exercises-list");
    exListEl.innerHTML = "";
    packObj.exercises.forEach((ex) => {
      const rx = computeExercisePrescription(ex, userWeight, plannerLevel, weekNumForWeights, userGoal);
      exListEl.appendChild(buildExerciseActionCard(ex, rx, userWeight, activeUser));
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
// 11. FRIENDS & PROGRESS COMPARISON (friends.html)
// ==========================================
const leaderboardListEl = document.getElementById("leaderboard-list");
if (leaderboardListEl) {
  const activeUser = getLoggedInUser();
  const users = getAllUsers();
  if (!activeUser || !users[activeUser]) window.location.href = "index.html";

  let activeMetric = "steps";

  function getOrCreateFitoraId(freshUsers) {
    if (!freshUsers[activeUser].fittrackId || !String(freshUsers[activeUser].fittrackId).startsWith("FFI-")) {
      const prefix = activeUser.split("@")[0].replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 6) || "USER";
      freshUsers[activeUser].fittrackId = `FFI-${prefix}-${Math.floor(100 + Math.random() * 900)}`;
      saveAllUsers(freshUsers);
    }
    return freshUsers[activeUser].fittrackId;
  }

  function computeImprovementScore(userObj, todayKey, todayBurned, todaySteps) {
    const logs = userObj.logs || {};
    const prevKeys = Object.keys(logs).filter((k) => k < todayKey).sort().slice(-7);
    if (!prevKeys.length) {
      return Math.round(todayBurned + todaySteps * 0.02);
    }
    const avgPrevBurn =
      prevKeys.reduce((s, k) => s + (logs[k].exercises || []).reduce((a, e) => a + Number(e.calories || 0), 0), 0) /
      prevKeys.length;
    const avgPrevSteps =
      prevKeys.reduce((s, k) => s + Number(logs[k].steps || 0), 0) / prevKeys.length;

    const delta = (todayBurned - avgPrevBurn) + (todaySteps - avgPrevSteps) * 0.02;
    return Math.round(delta);
  }

  function getMyComparisonStats() {
    const freshUsers = getAllUsers();
    const ffiId = getOrCreateFitoraId(freshUsers);
    const p = freshUsers[activeUser].profile || { name: "You", avatar: "🏋️", photo: "", goal: "loss", minCal: 1500, maxCal: 2200 };
    const { key, log } = getTodayLog(freshUsers, activeUser);
    const calBurned = Math.round((log.exercises || []).reduce((s, e) => s + Number(e.calories), 0));
    const calTaken = Math.round((log.foods || []).reduce((s, f) => s + Number(f.calories), 0));
    const steps = Number(log.steps) || 0;
    const workouts = (log.exercises || []).length;
    const inRange = calTaken >= (p.minCal || 0) && calTaken <= (p.maxCal || 99999);
    const improvement = computeImprovementScore(freshUsers[activeUser], key, calBurned, steps);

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
      improvement
    };
  }

  function formatMetricValue(entry, metric) {
    if (metric === "steps") return `${entry.steps.toLocaleString()} steps`;
    if (metric === "calBurned") return `${entry.calBurned} kcal`;
    if (metric === "calTaken") return `${entry.calTaken} kcal`;
    const sign = entry.improvement > 0 ? "+" : "";
    return `${sign}${entry.improvement} pts`;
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

      const row = document.createElement("div");
      row.className = `lb-row ${m.isMe ? "is-me" : ""}`;
      row.innerHTML = `
        <div class="lb-rank">${rankBadge}</div>
        <div class="lb-avatar" data-lb-avatar></div>
        <div class="lb-info">
          <strong>${m.name} ${m.isMe ? "(You)" : ""}</strong>
          <div class="log-meta">${m.steps.toLocaleString()} steps • ${m.calBurned} burned • ${m.calTaken} intake • ${statusTag}</div>
          <div class="log-meta">${trendText}</div>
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
    // Intentionally excludes body weight to keep weight private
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
      d: me.date
    });
  }

  document.getElementById("copy-sync-code-btn").addEventListener("click", () => {
    const code = buildMyAppInviteCode();
    if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
    const fb = document.getElementById("sync-share-feedback");
    fb.style.display = "block";
    fb.textContent = "Fitora app invite copied! Share it with a friend who has Fitora so you can compare progress.";
  });

  document.getElementById("whatsapp-share-btn").addEventListener("click", () => {
    const me = getMyComparisonStats();
    const code = buildMyAppInviteCode();
    const msg = `🏋️ Let's compare on Fitora (FitoraFit • ${me.date})!\n👟 Steps: ${me.steps.toLocaleString()}\n🔥 Burned: ${me.calBurned} kcal\n🥗 Intake: ${me.calTaken} kcal\n\nOpen Fitora → Squad & paste my app invite:\n${code}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
  });

  document.getElementById("import-friend-btn").addEventListener("click", () => {
    const inp = document.getElementById("friend-code-input");
    const fb = document.getElementById("import-feedback");
    fb.style.display = "block";
    try {
      const data = decodeSyncCode(inp.value);
      if (!data || !data.n || !String(data.id || "").startsWith("FFI-")) {
        throw new Error("Invalid app invite");
      }

      const updated = getAllUsers();
      if (!updated[activeUser].friends) updated[activeUser].friends = [];
      const existing = updated[activeUser].friends.find((f) => f.id === data.id);

      const entry = {
        id: data.id,
        name: String(data.n),
        avatar: data.a || "🏃",
        photo: "",
        steps: Number(data.s) || 0,
        calBurned: Number(data.b) || 0,
        calTaken: Number(data.c) || 0,
        workouts: Number(data.w) || 0,
        inRange: Boolean(data.r),
        improvement: Number(data.p) || 0
      };

      if (existing) {
        Object.assign(existing, entry);
      } else {
        updated[activeUser].friends.push(entry);
      }

      saveAllUsers(updated);
      inp.value = "";
      fb.textContent = `Connected with ${data.n} (${data.id}) on Fitora!`;
      renderFriendsPage();
    } catch (err) {
      fb.textContent = "Please paste a valid Fitora app invite code starting with FFI-...";
    }
  });

  renderFriendsPage();
}
// ==========================================
// 12. PWA SERVICE WORKER REGISTRATION
// ==========================================
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}