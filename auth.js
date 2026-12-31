// SkillBridge Multi-Account Login & Profile Switcher (localStorage)
(function () {
  const TRACKED_PREFIXES = ["skillbridge_", "sb_"];
  const GLOBAL_KEYS = ["sb_accounts_db", "sb_active_user"];

  function getAccounts() {
    return JSON.parse(localStorage.getItem("sb_accounts_db") || "{}");
  }

  function saveAccounts(db) {
    localStorage.setItem("sb_accounts_db", JSON.stringify(db));
  }

  function getActiveUser() {
    return localStorage.getItem("sb_active_user") || "";
  }

  // Snapshot current browser progress into the active user's profile
  function snapshotCurrentProfile(email) {
    if (!email) return;
    const db = getAccounts();
    const profileData = {};
    Object.keys(localStorage).forEach((k) => {
      if (
        !GLOBAL_KEYS.includes(k) &&
        TRACKED_PREFIXES.some((p) => k.startsWith(p))
      ) {
        profileData[k] = localStorage.getItem(k);
      }
    });
    db[email] = {
      name: db[email]?.name || email.split("@")[0],
      password: db[email]?.password || "",
      data: profileData
    };
    saveAccounts(db);
  }

  // Load a specific user's saved progress into active storage
  function loadProfileIntoSession(email) {
    const db = getAccounts();
    Object.keys(localStorage).forEach((k) => {
      if (
        !GLOBAL_KEYS.includes(k) &&
        TRACKED_PREFIXES.some((p) => k.startsWith(p))
      ) {
        localStorage.removeItem(k);
      }
    });

    const userData = db[email]?.data || {};
    Object.entries(userData).forEach(([k, v]) => {
      localStorage.setItem(k, v);
    });
    localStorage.setItem("sb_active_user", email);
  }

  // Inject Sign-In Button & Modal UI automatically
  function injectAuthUI() {
    const style = document.createElement("style");
    style.textContent = `
      .sb-auth-btn {
        background: #1e293b; color: #f8fafc; border: 1px solid #334155;
        padding: 7px 14px; border-radius: 20px; font-weight: 700;
        font-size: 0.82rem; cursor: pointer; white-space: nowrap; transition: 0.2s;
      }
      .sb-auth-btn:hover { background: #334155; border-color: #38bdf8; }
      .sb-auth-overlay {
        position: fixed; inset: 0; background: rgba(11, 22, 44, 0.75);
        display: none; align-items: center; justify-content: center; z-index: 10000; padding: 16px;
      }
      .sb-auth-overlay.open { display: flex; }
      .sb-auth-card {
        background: #ffffff; color: #0f172a; width: 100%; max-width: 400px;
        border-radius: 20px; padding: 28px; box-shadow: 0 20px 45px rgba(0,0,0,0.35);
      }
      .sb-auth-card h3 { font-size: 1.4rem; font-weight: 800; margin-bottom: 6px; }
      .sb-auth-card p { font-size: 0.9rem; color: #64748b; margin-bottom: 18px; }
      .sb-auth-input {
        width: 100%; padding: 11px 14px; border: 2px solid #e2e8f0; border-radius: 12px;
        font-size: 0.95rem; margin-bottom: 12px; outline: none;
      }
      .sb-auth-input:focus { border-color: #0066cc; }
      .sb-auth-submit {
        width: 100%; background: #0066cc; color: #fff; border: none; padding: 12px;
        border-radius: 24px; font-weight: 700; font-size: 0.95rem; cursor: pointer; margin-top: 4px;
      }
      .sb-auth-secondary {
        width: 100%; background: #f1f5f9; color: #334155; border: none; padding: 10px;
        border-radius: 24px; font-weight: 700; font-size: 0.88rem; cursor: pointer; margin-top: 8px;
      }
      .sb-auth-err { color: #dc2626; font-size: 0.84rem; font-weight: 600; margin-bottom: 10px; display: none; }
      .sb-saved-list { margin-top: 14px; border-top: 1px solid #e2e8f0; padding-top: 12px; }
      .sb-saved-chip {
        display: inline-block; background: #f0f7ff; color: #0066cc; border: 1px solid #bae6fd;
        padding: 5px 12px; border-radius: 16px; font-size: 0.8rem; font-weight: 700;
        margin: 4px 4px 0 0; cursor: pointer;
      }
    `;
    document.head.appendChild(style);

    const navActions = document.querySelector(".nav-actions");
    if (navActions) {
      const activeEmail = getActiveUser();
      const db = getAccounts();
      const label = activeEmail
        ? `👤 ${db[activeEmail]?.name || activeEmail}`
        : "👤 Sign In";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sb-auth-btn";
      btn.id = "sb-open-auth-btn";
      btn.textContent = label;
      btn.onclick = openAuthModal;
      navActions.appendChild(btn);
    }

    const overlay = document.createElement("div");
    overlay.className = "sb-auth-overlay";
    overlay.id = "sb-auth-overlay";
    overlay.innerHTML = `
      <div class="sb-auth-card">
        <h3 id="sb-auth-title">Sign In or Create Account</h3>
        <p id="sb-auth-sub">Save your streaks, badges, and unlocked months to your own profile.</p>
        <div class="sb-auth-err" id="sb-auth-err"></div>
        <input type="text" id="sb-auth-name" class="sb-auth-input" placeholder="Your Name (for new accounts)" />
        <input type="email" id="sb-auth-email" class="sb-auth-input" placeholder="Email address" />
        <input type="password" id="sb-auth-pass" class="sb-auth-input" placeholder="Password" />
        <button type="button" class="sb-auth-submit" id="sb-auth-submit-btn">Continue to Profile</button>
        <button type="button" class="sb-auth-secondary" id="sb-auth-logout-btn" style="display:none;">Sign Out (Guest Mode)</button>
        <button type="button" class="sb-auth-secondary" id="sb-auth-close-btn">Cancel</button>
        <div class="sb-saved-list" id="sb-saved-accounts"></div>
      </div>
    `;
    document.body.appendChild(overlay);

    document.getElementById("sb-auth-close-btn").onclick = () => overlay.classList.remove("open");
    document.getElementById("sb-auth-submit-btn").onclick = handleAuthSubmit;
    document.getElementById("sb-auth-logout-btn").onclick = handleSignOut;
  }

  function openAuthModal() {
    const overlay = document.getElementById("sb-auth-overlay");
    const active = getActiveUser();
    const logoutBtn = document.getElementById("sb-auth-logout-btn");
    const savedBox = document.getElementById("sb-saved-accounts");
    const db = getAccounts();

    logoutBtn.style.display = active ? "block" : "none";

    const emails = Object.keys(db);
    if (emails.length > 0) {
      savedBox.innerHTML =
        `<div style="font-size:0.78rem;color:#64748b;font-weight:700;">Quick Switch Account:</div>` +
        emails
          .map(
            (em) =>
              `<span class="sb-saved-chip" data-email="${em}">${db[em].name} (${em})</span>`
          )
          .join("");
      savedBox.querySelectorAll(".sb-saved-chip").forEach((chip) => {
        chip.onclick = () => {
          document.getElementById("sb-auth-email").value = chip.dataset.email;
          document.getElementById("sb-auth-name").value = db[chip.dataset.email].name;
        };
      });
    } else {
      savedBox.innerHTML = "";
    }

    overlay.classList.add("open");
  }

  function handleAuthSubmit() {
    const name = document.getElementById("sb-auth-name").value.trim();
    const email = document.getElementById("sb-auth-email").value.trim().toLowerCase();
    const pass = document.getElementById("sb-auth-pass").value;
    const err = document.getElementById("sb-auth-err");

    if (!email || !pass) {
      err.textContent = "Please enter both an email and password.";
      err.style.display = "block";
      return;
    }

    const db = getAccounts();
    const current = getActiveUser();
    if (current) snapshotCurrentProfile(current);

    if (db[email]) {
      if (db[email].password !== pass) {
        err.textContent = "Incorrect password for this account.";
        err.style.display = "block";
        return;
      }
      loadProfileIntoSession(email);
    } else {
      db[email] = {
        name: name || email.split("@")[0],
        password: pass,
        data: {}
      };
      saveAccounts(db);
      loadProfileIntoSession(email);
    }

    location.reload();
  }

  function handleSignOut() {
    const current = getActiveUser();
    if (current) snapshotCurrentProfile(current);
    loadProfileIntoSession("");
    localStorage.removeItem("sb_active_user");
    location.reload();
  }

  window.addEventListener("beforeunload", () => {
    const current = getActiveUser();
    if (current) snapshotCurrentProfile(current);
  });

  document.addEventListener("DOMContentLoaded", injectAuthUI);
})();