/* study-mode.js — turns the .question-block list already in a lesson
   page into a one-at-a-time study flow: Prev/Next, a circular progress
   ring (shown below the question), "Go to question", "Restart lesson",
   and resume-where-you-left-off (via username.js + Firestore).

   Expects:
   - window.LESSON_ID (string, set by the page, e.g. "lesson_1")
   - a list of .question-block elements inside #lessonQuestions
   - empty #progressRing and #studyNav containers, built automatically */

let __studyBlocks = [];
let __studyIndex = 0;

function initStudyMode(lessonId) {
  window.LESSON_ID = lessonId;
  __studyBlocks = Array.from(document.querySelectorAll('#lessonQuestions .question-block'));
  if (!__studyBlocks.length) return;

  buildProgressRingMarkup();
  buildNavMarkup();
  buildJumpAndRestartMarkup();

  getProgress(lessonId).then(function (data) {
    if (data && typeof data.currentIndex === 'number' && data.currentIndex < __studyBlocks.length) {
      __studyIndex = data.currentIndex;
    }
    showQuestion(__studyIndex);
  }).catch(function () {
    showQuestion(0);
  });

  document.addEventListener('usernamechange', function () {
    getProgress(lessonId).then(function (data) {
      if (data && typeof data.currentIndex === 'number' && data.currentIndex < __studyBlocks.length) {
        showQuestion(data.currentIndex);
      }
    });
  });
}

function buildProgressRingMarkup() {
  const host = document.getElementById('progressRing');
  if (!host) return;
  host.innerHTML = `
    <svg viewBox="0 0 100 100" class="ring-svg">
      <circle cx="50" cy="50" r="42" class="ring-track"></circle>
      <circle cx="50" cy="50" r="42" class="ring-fill" id="ringFill"></circle>
    </svg>
    <div class="ring-label">
      <span id="ringCount">0 / 0</span>
      <small>completed</small>
    </div>
  `;
}

function buildJumpAndRestartMarkup() {
  const host = document.getElementById('lessonControls');
  if (!host) return;
  host.innerHTML = `
    <div class="lesson-controls-row">
      <div class="jump-box">
        <input type="number" id="jumpInput" min="1" placeholder="Q#">
        <button class="nav-btn" onclick="jumpToQuestionFromInput()">Go to question</button>
      </div>
      <button class="nav-btn danger" onclick="restartLesson()">↺ Restart lesson</button>
    </div>
  `;
}

function jumpToQuestionFromInput() {
  const input = document.getElementById('jumpInput');
  const n = parseInt(input.value, 10);
  if (!n || n < 1 || n > __studyBlocks.length) {
    alert('Enter a question number between 1 and ' + __studyBlocks.length + '.');
    return;
  }
  showQuestion(n - 1);
  input.value = '';
}

function restartLesson() {
  if (!confirm('Restart this lesson from question 1? Your saved position will reset.')) return;
  showQuestion(0);
}

function buildNavMarkup() {
  const host = document.getElementById('studyNav');
  if (!host) return;
  host.innerHTML = `
    <div class="study-nav-row">
      <button class="nav-btn" id="studyPrevBtn" onclick="studyPrev()">← Previous</button>
      <span id="studyCounter" class="q-counter-inline"></span>
      <button class="nav-btn primary" id="studyNextBtn" onclick="studyNext()">Next →</button>
    </div>
    <div class="study-nav-row secondary">
      <button class="nav-btn-ghost" onclick="openGoToModal()">🔢 Go to question</button>
      <button class="nav-btn-ghost" onclick="restartLesson()">↺ Restart lesson</button>
    </div>
  `;
}

function showQuestion(i) {
  __studyIndex = Math.max(0, Math.min(i, __studyBlocks.length - 1));
  __studyBlocks.forEach(function (b, idx) {
    b.style.display = idx === __studyIndex ? '' : 'none';
  });

  const total = __studyBlocks.length;
  const completed = __studyIndex;
  const pct = total ? Math.round((completed / total) * 100) : 0;

  const ringFill = document.getElementById('ringFill');
  if (ringFill) {
    const circumference = 2 * Math.PI * 42;
    ringFill.style.strokeDasharray = circumference;
    ringFill.style.strokeDashoffset = circumference - (pct / 100) * circumference;
  }
  const ringCount = document.getElementById('ringCount');
  if (ringCount) ringCount.textContent = (__studyIndex + 1) + ' / ' + total;

  const counter = document.getElementById('studyCounter');
  if (counter) counter.textContent = 'Question ' + (__studyIndex + 1) + ' of ' + total;

  const prevBtn = document.getElementById('studyPrevBtn');
  const nextBtn = document.getElementById('studyNextBtn');
  if (prevBtn) prevBtn.disabled = __studyIndex === 0;
  if (nextBtn) nextBtn.textContent = __studyIndex === total - 1 ? 'Finish ✓' : 'Next →';

  window.scrollTo({ top: 0, behavior: 'auto' });

  saveProgress(window.LESSON_ID, __studyIndex, total);
}

function studyNext() {
  if (__studyIndex < __studyBlocks.length - 1) {
    showQuestion(__studyIndex + 1);
  } else {
    saveProgress(window.LESSON_ID, __studyBlocks.length, __studyBlocks.length);
    const ringCount = document.getElementById('ringCount');
    if (ringCount) ringCount.textContent = 'All done!';
    const ringFill = document.getElementById('ringFill');
    if (ringFill) ringFill.style.strokeDashoffset = 0;
    alert('Lesson complete! Great work.');
  }
}
function studyPrev() {
  if (__studyIndex > 0) showQuestion(__studyIndex - 1);
}

/* ---------- Restart ---------- */
function restartLesson() {
  if (!confirm('Restart this lesson from question 1? Your current position will be reset.')) return;
  showQuestion(0);
}

/* ---------- Go to question modal ---------- */
function ensureGoToModal() {
  if (document.getElementById('goToModalOverlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'goToModalOverlay';
  overlay.className = 'auth-modal-overlay hidden';
  overlay.innerHTML = `
    <div class="auth-modal">
      <button class="auth-modal-close" onclick="closeGoToModal()">×</button>
      <h3 style="margin-top:0;">Go to question</h3>
      <form id="goToForm" class="auth-form">
        <input type="number" id="goToInput" min="1" placeholder="Question number">
        <button type="submit" class="start-btn-small">Go</button>
        <p class="auth-error" id="goToError"></p>
      </form>
    </div>
  `;
  document.body.appendChild(overlay);

  document.getElementById('goToForm').addEventListener('submit', function (e) {
    e.preventDefault();
    const val = parseInt(document.getElementById('goToInput').value, 10);
    const total = __studyBlocks.length;
    if (!val || val < 1 || val > total) {
      document.getElementById('goToError').textContent = `Enter a number between 1 and ${total}.`;
      return;
    }
    showQuestion(val - 1);
    closeGoToModal();
  });
}
function openGoToModal() {
  ensureGoToModal();
  document.getElementById('goToInput').max = __studyBlocks.length;
  document.getElementById('goToInput').value = '';
  document.getElementById('goToError').textContent = '';
  document.getElementById('goToModalOverlay').classList.remove('hidden');
  setTimeout(function () {
    const input = document.getElementById('goToInput');
    if (input) input.focus();
  }, 50);
}
function closeGoToModal() {
  const o = document.getElementById('goToModalOverlay');
  if (o) o.classList.add('hidden');
}
