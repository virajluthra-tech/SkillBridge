// SkillBridge Cloud Sign-In & Cross-Device Sync (Firebase Auth + Firestore)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// 1. Paste your Firebase Web App config here:
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const TRACKED_PREFIXES = ["skillbridge_", "sb_"];

// Collect all local SkillBridge progress keys into a plain object
function collectLocalProgress() {
  const snapshot = {};
  Object.keys(localStorage).forEach((key) => {
    if (TRACKED_PREFIXES.some((prefix) => key.startsWith(prefix))) {
      snapshot[key] = localStorage.getItem(key);
    }
  });
  return snapshot;
}

// Push local progress up to Firestore for the signed-in user
async function pushProgressToCloud(uid) {
  if (!uid) return;
  try {
    await setDoc(
      doc(db, "skillbridge_users", uid),
      {
        progress: collectLocalProgress(),
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
  } catch (err) {
    console.warn("Cloud sync skipped:", err.message);
  }
}

// Pull saved progress down from Firestore into localStorage
async function pullProgressFromCloud(uid) {
  if (!uid) return false;
  try {
    const snap = await getDoc(doc(db, "skillbridge_users", uid));
    if (snap.exists() && snap.data().progress) {
      const cloudData = snap.data().progress;
      Object.entries(cloudData).forEach(([k, v]) => {
        localStorage.setItem(k, v);
      });
      return true;
    }
  } catch (err) {
    console.warn("Could not read cloud profile:", err.message);
  }
  return false;
}

// Inject Sign-In Button & Modal UI
function buildCloudAuthUI() {
  const style = document.createElement("style");
  style.textContent = `
    .sb-cloud-btn {
      background: #1e293b; color: #f8fafc; border: 1px solid #334155;
      padding: 7px 14px; border-radius: 20px; font-weight: 700;
      font-size: 0.82rem; cursor: pointer; white-space: nowrap; transition: 0.2s;
    }
    .sb-cloud-btn:hover { background: #334155; border-color: #38bdf8; }
    .sb-cloud-btn.signed-in { border-color: #10b981; color: #6ee7b7; }
    .sb-cloud-overlay {
      position: fixed; inset: 0; background: rgba(11, 22, 44, 0.75);
      display: none; align-items: center; justify-content: center; z-index: 10000; padding: 16px;
    }
    .sb-cloud-overlay.open { display: flex; }
    .sb-cloud-card {
      background: #ffffff; color: #0f172a; width: 100%; max-width: 410px;
      border-radius: 20px; padding: 28px; box-shadow: 0 20px 45px rgba(0,0,0,0.35);
    }
    .sb-cloud-card h3 { font-size: 1.4rem; font-weight: 800; margin-bottom: 6px; }
    .sb-cloud-card p { font-size: 0.9rem; color: #64748b; margin-bottom: 16px; }
    .sb-cloud-input {
      width: 100%; padding: 11px 14px; border: 2px solid #e2e8f0; border-radius: 12px;
      font-size: 0.95rem; margin-bottom: 12px; outline: none;
    }
    .sb-cloud-input:focus { border-color: #0066cc; }
    .sb-cloud-primary {
      width: 100%; background: #0066cc; color: #fff; border: none; padding: 12px;
      border-radius: 24px; font-weight: 700; font-size: 0.95rem; cursor: pointer; margin-top: 4px;
    }
    .sb-cloud-secondary {
      width: 100%; background: #f1f5f9; color: #334155; border: none; padding: 10px;
      border-radius: 24px; font-weight: 700; font-size: 0.88rem; cursor: pointer; margin-top: 8px;
    }
    .sb-cloud-msg { font-size: 0.85rem; font-weight: 600; margin-bottom: 10px; display: none; }
    .sb-cloud-msg.err { color: #dc2626; display: block; }
    .sb-cloud-msg.ok { color: #059669; display: block; }
  `;
  document.head.appendChild(style);

  const navActions = document.querySelector(".nav-actions");
  let navBtn = null;
  if (navActions) {
    navBtn = document.createElement("button");
    navBtn.type = "button";
    navBtn.className = "sb-cloud-btn";
    navBtn.textContent = "☁️ Sign In";
    navBtn.onclick = () => overlay.classList.add("open");
    navActions.appendChild(navBtn);
  }

  const overlay = document.createElement("div");
  overlay.className = "sb-cloud-overlay";
  overlay.innerHTML = `
    <div class="sb-cloud-card">
      <h3>Cloud Account Sync</h3>
      <p>Sign in on any phone or computer to sync your streaks, badges, and unlocked months.</p>
      <div class="sb-cloud-msg" id="sb-cloud-msg"></div>
      <div id="sb-cloud-signedout-view">
        <input type="text" id="sb-cloud-name" class="sb-cloud-input" placeholder="Display Name (for new account)" />
        <input type="email" id="sb-cloud-email" class="sb-cloud-input" placeholder="Email address" />
        <input type="password" id="sb-cloud-pass" class="sb-cloud-input" placeholder="Password (min 6 characters)" />
        <button type="button" class="sb-cloud-primary" id="sb-cloud-login-btn">Sign In</button>
        <button type="button" class="sb-cloud-secondary" id="sb-cloud-signup-btn">Create New Account</button>
      </div>
      <div id="sb-cloud-signedin-view" style="display:none;">
        <p id="sb-cloud-user-info" style="color:#0f172a; font-weight:700;"></p>
        <button type="button" class="sb-cloud-primary" id="sb-cloud-syncnow-btn">Sync Progress Now ↻</button>
        <button type="button" class="sb-cloud-secondary" id="sb-cloud-logout-btn">Sign Out</button>
      </div>
      <button type="button" class="sb-cloud-secondary" id="sb-cloud-close-btn">Close</button>
    </div>
  `;
  document.body.appendChild(overlay);

  const msgBox = document.getElementById("sb-cloud-msg");
  const showMsg = (text, isErr = true) => {
    msgBox.textContent = text;
    msgBox.className = "sb-cloud-msg " + (isErr ? "err" : "ok");
  };

  document.getElementById("sb-cloud-close-btn").onclick = () => overlay.classList.remove("open");

  // Sign In Existing User
  document.getElementById("sb-cloud-login-btn").onclick = async () => {
    const email = document.getElementById("sb-cloud-email").value.trim();
    const pass = document.getElementById("sb-cloud-pass").value;
    try {
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      await pullProgressFromCloud(cred.user.uid);
      showMsg("Signed in! Reloading your synced progress...", false);
      setTimeout(() => location.reload(), 600);
    } catch (e) {
      showMsg(e.message);
    }
  };

  // Create New User Account
  document.getElementById("sb-cloud-signup-btn").onclick = async () => {
    const name = document.getElementById("sb-cloud-name").value.trim();
    const email = document.getElementById("sb-cloud-email").value.trim();
    const pass = document.getElementById("sb-cloud-pass").value;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      if (name) await updateProfile(cred.user, { displayName: name });
      await pushProgressToCloud(cred.user.uid);
      showMsg("Account created & progress saved to cloud!", false);
      setTimeout(() => location.reload(), 600);
    } catch (e) {
      showMsg(e.message);
    }
  };

  // Manual Sync Now
  document.getElementById("sb-cloud-syncnow-btn").onclick = async () => {
    if (!auth.currentUser) return;
    await pushProgressToCloud(auth.currentUser.uid);
    showMsg("All streaks, badges & unlocks synced!", false);
  };

  // Sign Out
  document.getElementById("sb-cloud-logout-btn").onclick = async () => {
    if (auth.currentUser) await pushProgressToCloud(auth.currentUser.uid);
    await signOut(auth);
    Object.keys(localStorage).forEach((k) => {
      if (TRACKED_PREFIXES.some((p) => k.startsWith(p))) localStorage.removeItem(k);
    });
    location.reload();
  };

  // Keep Navbar & Auto-Sync Updated Whenever Auth State Changes
  onAuthStateChanged(auth, async (user) => {
    const outView = document.getElementById("sb-cloud-signedout-view");
    const inView = document.getElementById("sb-cloud-signedin-view");
    if (user) {
      const label = user.displayName || user.email.split("@")[0];
      if (navBtn) {
        navBtn.textContent = `☁️ ${label}`;
        navBtn.classList.add("signed-in");
      }
      outView.style.display = "none";
      inView.style.display = "block";
      document.getElementById("sb-cloud-user-info").textContent = `Signed in as ${label} (${user.email})`;
      await pushProgressToCloud(user.uid);
    } else {
      if (navBtn) {
        navBtn.textContent = "☁️ Sign In";
        navBtn.classList.remove("signed-in");
      }
      outView.style.display = "block";
      inView.style.display = "none";
    }
  });

  // Automatically sync to cloud before leaving or closing any page
  window.addEventListener("beforeunload", () => {
    if (auth.currentUser) pushProgressToCloud(auth.currentUser.uid);
  });
}

document.addEventListener("DOMContentLoaded", buildCloudAuthUI);