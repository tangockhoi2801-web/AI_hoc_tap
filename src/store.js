const STORAGE_KEY = 'questify.mvp.v1';

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createInitialState() {
  return {
    version: 1,
    profile: { name: 'Nhà thám hiểm', grade: '12', avatar: 'N', createdAt: new Date().toISOString() },
    attempts: [],
    xpTransactions: [],
    earnedBadges: [],
    questionXp: [],
    repairedQuestionIds: [],
    errorNotes: {},
    reviewSchedule: {},
    questCompletions: [],
    dailyQuest: null,
    activity: [],
    settings: { showDemoNotice: true },
  };
}

function normaliseState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    profile: { ...base.profile, ...(raw.profile || {}) },
    attempts: Array.isArray(raw.attempts) ? raw.attempts : [],
    xpTransactions: Array.isArray(raw.xpTransactions) ? raw.xpTransactions : [],
    earnedBadges: Array.isArray(raw.earnedBadges) ? raw.earnedBadges : [],
    questionXp: Array.isArray(raw.questionXp) ? raw.questionXp : [],
    repairedQuestionIds: Array.isArray(raw.repairedQuestionIds) ? raw.repairedQuestionIds : [],
    errorNotes: raw.errorNotes && typeof raw.errorNotes === 'object' ? raw.errorNotes : {},
    reviewSchedule: raw.reviewSchedule && typeof raw.reviewSchedule === 'object' ? raw.reviewSchedule : {},
    questCompletions: Array.isArray(raw.questCompletions) ? raw.questCompletions : [],
    activity: Array.isArray(raw.activity) ? raw.activity : [],
    settings: { ...base.settings, ...(raw.settings || {}) },
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normaliseState(JSON.parse(raw)) : createInitialState();
  } catch (error) {
    console.warn('QUESTIFY could not read local data. A fresh demo profile was created.', error);
    return createInitialState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.error('QUESTIFY could not save to this browser.', error);
    return false;
  }
}

export function exportState(state) {
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), app: 'QUESTIFY', data: state }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `questify-data-${todayKey()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importState(file) {
  const text = await file.text();
  const parsed = JSON.parse(text);
  const candidate = parsed?.data || parsed;
  if (!candidate || candidate.version !== 1 || !Array.isArray(candidate.attempts)) {
    throw new Error('Tệp không đúng định dạng dữ liệu QUESTIFY v1.');
  }
  return normaliseState(candidate);
}

export function clearState() {
  localStorage.removeItem(STORAGE_KEY);
  return createInitialState();
}

export function updateProfile(state, patch) {
  return { ...state, profile: { ...state.profile, ...patch } };
}
