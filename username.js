/* username.js — simple, password-less identity for Study Hub.
   Requires firebase-config.js + the Firebase compat SDK <script> tags
   to be loaded BEFORE this file. Also requires firebase.initializeApp()
   to have been called once (this file calls it if not already done). */

if (!window.firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}
const db = firebase.firestore();

const USERNAME_KEY = 'studyhub-username';

function getUsername() {
  return localStorage.getItem(USERNAME_KEY);
}

function setUsername(name) {
  localStorage.setItem(USERNAME_KEY, name);
}

function clearUsername() {
  localStorage.removeItem(USERNAME_KEY);
}

/* Registers (or just "touches") a username in Firestore so it shows up
   for things like an admin-visible student list later, if you want one. */
function registerUsername(name) {
  return db.collection('students').doc(name).set({
    username: name,
    lastSeen: firebase.firestore.FieldValue.serverTimestamp()
  }, { merge: true });
}

/* ---------- Progress (resume position within a lesson) ---------- */
function saveProgress(lessonId, currentIndex, totalQuestions) {
  const name = getUsername();
  if (!name) return Promise.resolve();
  return db.collection('progress').doc(name + '__' + lessonId).set({
    username: name,
    lessonId: lessonId,
    currentIndex: currentIndex,
    totalQuestions: totalQuestions,
    updatedAt: firebase.firestore.FieldValue.serverTimestamp()
  });
}

function getProgress(lessonId) {
  const name = getUsername();
  if (!name) return Promise.resolve(null);
  return db.collection('progress').doc(name + '__' + lessonId).get()
    .then(function (doc) { return doc.exists ? doc.data() : null; });
}

/* ---------- Quiz attempts (for the leaderboard) ---------- */
function saveQuizAttempt(quizId, result) {
  const name = getUsername();
  if (!name) return Promise.reject(new Error('No username set'));
  return db.collection('quizAttempts').add({
    username: name,
    quizId: quizId,
    score: result.score,
    correct: result.correct,
    wrong: result.wrong,
    skipped: result.skipped,
    total: result.total,
    takenAt: firebase.firestore.FieldValue.serverTimestamp()
  });
}

function getRecentAttempts(limitCount) {
  return db.collection('quizAttempts')
    .orderBy('takenAt', 'desc')
    .limit(limitCount || 10)
    .get()
    .then(function (snap) { return snap.docs.map(function (d) { return d.data(); }); });
}

/* ---------- Username widget UI (renders into <div id="userWidget">) ---------- */
function renderUserWidget() {
  const el = document.getElementById('userWidget');
  if (!el) return;
  const name = getUsername();
  if (name) {
    el.innerHTML =
      '<span class="user-name">👤 ' + escapeHtmlU(name) + '</span>' +
      '<button class="theme-toggle" onclick="openUsernamePrompt(true)">Switch</button>';
  } else {
    el.innerHTML = '<button class="theme-toggle" onclick="openUsernamePrompt(false)">Sign in</button>';
  }
}

function escapeHtmlU(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

function ensureUsernameModal() {
  if (document.getElementById('usernameModalOverlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'usernameModalOverlay';
  overlay.className = 'auth-modal-overlay hidden';
  overlay.innerHTML = `
    <div class="auth-modal">
      <button class="auth-modal-close" onclick="closeUsernamePrompt()">×</button>
      <h3 style="margin-top:0;">Enter your username</h3>
      <p style="color:var(--text-dim); font-size:0.85rem; margin-top:-6px;">
        No password needed — just type the username you've been using (or pick a new one to start fresh progress).
      </p>
      <form id="usernameForm" class="auth-form">
        <input type="text" id="usernameInput" placeholder="e.g. ali_2026" required minlength="3" maxlength="24" pattern="[A-Za-z0-9_\\-]+">
        <button type="submit" class="start-btn-small">Continue</button>
        <p class="auth-error" id="usernameError"></p>
      </form>
    </div>
  `;
  document.body.appendChild(overlay);

  document.getElementById('usernameForm').addEventListener('submit', function (e) {
    e.preventDefault();
    const val = document.getElementById('usernameInput').value.trim();
    if (val.length < 3) {
      document.getElementById('usernameError').textContent = 'Username must be at least 3 characters.';
      return;
    }
    setUsername(val);
    registerUsername(val).finally(function () {
      renderUserWidget();
      closeUsernamePrompt();
      document.dispatchEvent(new CustomEvent('usernamechange', { detail: { username: val } }));
    });
  });
}

function openUsernamePrompt(prefill) {
  ensureUsernameModal();
  const input = document.getElementById('usernameInput');
  input.value = prefill ? (getUsername() || '') : '';
  document.getElementById('usernameError').textContent = '';
  document.getElementById('usernameModalOverlay').classList.remove('hidden');
  setTimeout(function () { input.focus(); }, 50);
}
function closeUsernamePrompt() {
  const o = document.getElementById('usernameModalOverlay');
  if (o) o.classList.add('hidden');
}

document.addEventListener('DOMContentLoaded', function () {
  ensureUsernameModal();
  renderUserWidget();
});
