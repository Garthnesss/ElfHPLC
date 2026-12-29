import { simulate } from './chem.js';
import { QUIZZES } from './quiz-data.js';

const STORAGE_KEY = 'elfhplc_quizzes_v1';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveState(st) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(st)); } catch {}
}

export function quizScore(moduleKey) {
  const qs = QUIZZES[moduleKey];
  if (!qs) return null;
  const mine = loadState()[moduleKey] || {};
  return { total: qs.length, answered: qs.filter((q) => mine[q.id]).length, right: qs.filter((q) => mine[q.id]?.correct).length };
}

export function mountQuiz(container, moduleKey) {
  const qs = QUIZZES[moduleKey];
  if (!qs || !qs.length) return;

  const wrap = document.createElement('details');
  wrap.className = 'panel quiz-box';
  wrap.style.marginTop = '16px';
  container.appendChild(wrap);

  function render() {
    const state = loadState();
    const modState = state[moduleKey] || {};
    const { answered: answeredCount, right: rightCount } = quizScore(moduleKey);

    wrap.innerHTML = `
      <summary>
        <span>Predict-then-Check Quiz (${qs.length} questions)</span>
        <span class="tag">${rightCount} / ${qs.length} right · ${answeredCount} answered</span>
      </summary>
      <div class="quiz-list">
        ${qs.map((q, idx) => {
          const ans = modState[q.id];
          let simNote = '';
          if (ans && q.checkSim) {
            const simA = simulate(q.checkSim.before);
            const simB = simulate(q.checkSim.after);
            simNote = `<div class="quiz-sim"><b>Live model check:</b> ${q.checkSim.describe(simA, simB)}</div>`;
          }
          return `
            <div class="quiz-q" data-qid="${q.id}">
              <div class="quiz-prompt"><b>Q${idx + 1}.</b> ${q.prompt}</div>
              <div class="quiz-choices">
                ${q.choices.map((c) => {
                  let cls = 'quiz-opt';
                  if (ans) {
                    if (c.correct) cls += ' right';
                    else if (c.id === ans.choiceId) cls += ' wrong';
                  }
                  return `<button class="${cls}" data-cid="${c.id}" ${ans ? 'disabled' : ''}>${c.label}</button>`;
                }).join('')}
              </div>
              ${ans ? `<div class="why" style="margin-top:8px;min-height:0"><b>${ans.correct ? 'Right!' : 'Not quite.'}</b> ${q.explain}${simNote}</div>` : ''}
            </div>`;
        }).join('')}
        <div class="btn-row">
          <button class="btn" id="quizReset">Reset quiz</button>
        </div>
      </div>`;
  }

  wrap.addEventListener('click', (e) => {
    if (e.target.id === 'quizReset') {
      const st = loadState();
      delete st[moduleKey];
      saveState(st);
      render();
      return;
    }
    const btn = e.target.closest('button[data-cid]');
    if (!btn) return;
    const qEl = btn.closest('[data-qid]');
    const q = qs.find((x) => x.id === qEl.dataset.qid);
    const ch = q?.choices.find((c) => c.id === btn.dataset.cid);
    if (!q || !ch) return;

    const st = loadState();
    st[moduleKey] = st[moduleKey] || {};
    st[moduleKey][q.id] = { choiceId: ch.id, correct: Boolean(ch.correct) };
    saveState(st);
    wrap.open = true;
    render();
  });

  render();
}
