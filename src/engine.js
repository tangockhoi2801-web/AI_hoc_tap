import { skills, subjects, questions, badges, errorLabels } from './data.js';
import { todayKey } from './store.js';

const difficultyWeight = { 'Nhận biết': 1, 'Thông hiểu': 1.15, 'Vận dụng': 1.35, 'Vận dụng cao': 1.5 };

export function getSubject(subjectId) {
  return subjects.find(subject => subject.id === subjectId);
}

export function getSkill(skillId) {
  return skills.find(skill => skill.id === skillId);
}

export function getQuestion(questionId) {
  return questions.find(question => question.id === questionId);
}

export function levelFromXp(totalXp) {
  const xpPerLevel = 150;
  const level = Math.floor(Math.max(0, totalXp) / xpPerLevel) + 1;
  return { level, current: Math.max(0, totalXp) % xpPerLevel, required: xpPerLevel, progress: (Math.max(0, totalXp) % xpPerLevel) / xpPerLevel * 100 };
}

export function getTotalXp(state) {
  return state.xpTransactions.reduce((sum, transaction) => sum + transaction.amount, 0);
}

function attemptsForSkill(state, skillId) {
  return state.attempts.filter(attempt => attempt.skillId === skillId);
}

export function getSkillStats(state, skillId) {
  const skillAttempts = attemptsForSkill(state, skillId);
  if (!skillAttempts.length) {
    return { skillId, attempts: 0, mastery: 0, confidence: 0, correctRate: 0, status: 'available', lastAttemptAt: null, errors: {}, difficultyCount: 0, reviewDue: false };
  }
  const recent = [...skillAttempts].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 12);
  let correctWeight = 1; // weak prior: avoids overconfidence with tiny samples
  let totalWeight = 2;
  let effectiveEvidence = 0;
  let unaidedCorrect = 0;
  const errors = {};
  const difficulties = new Set();
  recent.forEach(attempt => {
    const weight = difficultyWeight[attempt.difficulty] || 1;
    totalWeight += weight;
    const hintFactor = attempt.hintCount ? Math.max(0.55, 0.85 - 0.1 * (attempt.hintCount - 1)) : 1;
    effectiveEvidence += attempt.hintCount ? 0.5 : 1;
    if (attempt.correct) { correctWeight += weight * hintFactor; if (!attempt.hintCount) unaidedCorrect += 1; }
    if (!attempt.correct && attempt.errorType) errors[attempt.errorType] = (errors[attempt.errorType] || 0) + 1;
    difficulties.add(attempt.difficulty);
  });
  const mastery = Math.round(correctWeight / totalWeight * 100);
  const confidence = Math.round(Math.min(0.95, effectiveEvidence / (effectiveEvidence + 4)) * 100);
  const lastAttemptAt = recent[0]?.createdAt || null;
  const dueAt = state.reviewSchedule[skillId]?.dueAt;
  const reviewDue = Boolean(dueAt && new Date(dueAt).getTime() <= Date.now());
  const uniqueQuestions = new Set(recent.map(item => item.questionId)).size;
  const mastered = recent.length >= 5 && uniqueQuestions >= 3 && difficulties.size >= 2 && unaidedCorrect >= 3 && mastery >= 85;
  let status = 'learning';
  if (mastered) status = 'mastered';
  else if (reviewDue || (recent[0] && !recent[0].correct && recent.length >= 2)) status = 'needs-review';
  else if (recent.length >= 3) status = 'practicing';
  return { skillId, attempts: recent.length, mastery, confidence, correctRate: Math.round(recent.filter(item => item.correct).length / recent.length * 100), status, lastAttemptAt, errors, difficultyCount: difficulties.size, reviewDue };
}

export function isSkillUnlocked(state, skill) {
  if (!skill.prerequisites.length) return true;
  return skill.prerequisites.every(prerequisiteId => {
    const prerequisiteStats = getSkillStats(state, prerequisiteId);
    return prerequisiteStats.status === 'mastered' || (prerequisiteStats.attempts >= 3 && prerequisiteStats.mastery >= 55);
  });
}

export function getSkillView(state, skill) {
  const stats = getSkillStats(state, skill.id);
  const unlocked = isSkillUnlocked(state, skill);
  return { ...skill, ...stats, status: !unlocked ? 'locked' : stats.status };
}

export function getSubjectProgress(state, subjectId) {
  const subjectSkills = skills.filter(skill => skill.subjectId === subjectId);
  const assessed = subjectSkills.map(skill => getSkillStats(state, skill.id)).filter(stats => stats.attempts > 0);
  const mastery = assessed.length ? Math.round(assessed.reduce((sum, stats) => sum + stats.mastery, 0) / assessed.length) : 0;
  return {
    mastery,
    assessedSkills: assessed.length,
    totalSkills: subjectSkills.length,
    masteredSkills: assessed.filter(stats => stats.status === 'mastered').length,
    attempts: state.attempts.filter(attempt => attempt.subjectId === subjectId).length,
  };
}

export function getDashboardStats(state) {
  const assessed = skills.map(skill => getSkillStats(state, skill.id)).filter(stats => stats.attempts > 0);
  return {
    mastery: assessed.length ? Math.round(assessed.reduce((sum, stats) => sum + stats.mastery, 0) / assessed.length) : 0,
    assessedSkills: assessed.length,
    masteredSkills: assessed.filter(stats => stats.status === 'mastered').length,
    questCount: state.questCompletions.length,
    attemptCount: state.attempts.length,
    correctRate: state.attempts.length ? Math.round(state.attempts.filter(attempt => attempt.correct).length / state.attempts.length * 100) : 0,
  };
}

function eligibleSkills(state, subjectId = null) {
  return skills.filter(skill => (!subjectId || skill.subjectId === subjectId) && isSkillUnlocked(state, skill));
}

export function getAdaptiveRecommendation(state, subjectId = null) {
  const candidates = eligibleSkills(state, subjectId);
  if (!candidates.length) return null;
  const scored = candidates.map(skill => {
    const stats = getSkillStats(state, skill.id);
    const errorCount = Object.values(stats.errors).reduce((sum, value) => sum + value, 0);
    const daysSince = stats.lastAttemptAt ? (Date.now() - new Date(stats.lastAttemptAt).getTime()) / 86400000 : 999;
    const novelty = stats.attempts === 0 ? 18 : 0;
    const weakness = 100 - stats.mastery;
    const review = stats.reviewDue || daysSince >= 7 ? 18 : daysSince >= 3 ? 7 : 0;
    const errorSignal = Math.min(18, errorCount * 4);
    const statusBonus = stats.status === 'mastered' ? -35 : 0;
    return { skill, stats, score: weakness + novelty + review + errorSignal + statusBonus };
  });
  scored.sort((a, b) => b.score - a.score || a.skill.order - b.skill.order);
  const best = scored[0];
  const commonError = Object.entries(best.stats.errors).sort((a, b) => b[1] - a[1])[0]?.[0];
  let reason = 'Bạn chưa có đủ dữ liệu ở kỹ năng này. Một lượt luyện tập ngắn sẽ giúp hệ thống ước lượng mức hiện tại.';
  if (best.stats.reviewDue) reason = 'Đã đến lịch ôn lại kỹ năng này theo lịch ôn ngắt quãng.';
  else if (commonError) reason = `Các lượt gần đây có dấu hiệu lặp lại nhóm lỗi ${errorLabels[commonError] || 'chưa phân loại'}. Nên luyện có hướng dẫn trước khi tăng độ khó.`;
  else if (best.stats.attempts && best.stats.mastery < 65) reason = 'Độ chính xác gần đây còn thấp. Hãy củng cố nền tảng và làm bài ở mức vừa sức trước.';
  else if (best.stats.attempts && best.stats.mastery < 85) reason = 'Bạn đã có nền tảng nhưng kết quả chưa đủ ổn định để xác nhận thành thạo.';
  else if (best.stats.status === 'mastered') reason = 'Các kỹ năng hiện tại đều đã có bằng chứng tốt. Đây là lượt thử thách để duy trì và mở rộng kiến thức.';
  return { ...best, reason, difficulty: best.stats.attempts === 0 || best.stats.mastery < 55 ? 'Nhận biết' : best.stats.mastery < 78 ? 'Thông hiểu' : 'Vận dụng' };
}

export function createDailyQuest(state) {
  const key = todayKey();
  if (state.dailyQuest?.date === key) return state.dailyQuest;
  const recommendation = getAdaptiveRecommendation(state);
  const quest = {
    id: `daily-${key}-${recommendation?.skill.id || 'mixed'}`,
    date: key,
    skillId: recommendation?.skill.id || null,
    title: recommendation ? `Rèn luyện: ${recommendation.skill.name}` : 'Khởi động hành trình',
    description: recommendation ? 'Hoàn thành 3 câu hỏi ở kỹ năng được đề xuất.' : 'Chọn một thế giới và thử sức với 3 câu hỏi đầu tiên.',
    target: 3,
    reward: 25,
  };
  state.dailyQuest = quest;
  return quest;
}

export function getDailyQuestProgress(state) {
  const quest = createDailyQuest(state);
  const count = quest.skillId
    ? state.attempts.filter(attempt => attempt.skillId === quest.skillId && attempt.date === quest.date).length
    : state.attempts.filter(attempt => attempt.date === quest.date).length;
  const completed = state.questCompletions.includes(quest.id);
  return { ...quest, count: Math.min(count, quest.target), completed, percent: Math.min(100, count / quest.target * 100) };
}

function awardXp(state, transactionId, amount, reason) {
  if (state.xpTransactions.some(transaction => transaction.id === transactionId)) return false;
  state.xpTransactions.push({ id: transactionId, amount, reason, createdAt: new Date().toISOString() });
  return true;
}

function awardBadge(state, badgeId) {
  if (state.earnedBadges.some(badge => badge.id === badgeId)) return false;
  const badge = badges.find(item => item.id === badgeId);
  if (!badge) return false;
  state.earnedBadges.push({ ...badge, earnedAt: new Date().toISOString() });
  return true;
}

function scheduleReview(state, skillId, correct) {
  const existing = state.reviewSchedule[skillId];
  const repetitions = correct ? (existing?.repetitions || 0) + 1 : 0;
  const days = correct ? [1, 3, 7, 14][Math.min(repetitions - 1, 3)] : 1;
  const dueAt = new Date();
  dueAt.setDate(dueAt.getDate() + days);
  state.reviewSchedule[skillId] = { dueAt: dueAt.toISOString(), repetitions, lastReviewedAt: new Date().toISOString() };
}

export function recordAnswer(state, question, selectedOption, durationSeconds = 0, hintCount = 0) {
  const correct = selectedOption === question.answer;
  const previousWrong = state.attempts.some(attempt => attempt.questionId === question.id && !attempt.correct);
  const errorType = correct ? null : (question.errors?.[selectedOption] || 'unknown');
  const attempt = {
    id: `attempt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    questionId: question.id,
    skillId: question.skillId,
    subjectId: question.subjectId,
    difficulty: question.difficulty,
    selectedOption,
    correct,
    errorType,
    durationSeconds: Math.max(0, Math.round(durationSeconds)),
    hintCount: Math.max(0, Math.min(2, Number(hintCount) || 0)),
    date: todayKey(),
    createdAt: new Date().toISOString(),
  };
  state.attempts.push(attempt);

  if (correct && !state.questionXp.includes(question.id)) {
    awardXp(state, `correct-${question.id}`, 8, `Trả lời đúng: ${question.id}`);
    state.questionXp.push(question.id);
  }
  if (correct && previousWrong && !state.repairedQuestionIds.includes(question.id)) {
    awardXp(state, `repair-${question.id}`, 5, `Khắc phục lỗi: ${question.id}`);
    state.repairedQuestionIds.push(question.id);
    awardBadge(state, 'error-breaker');
  }
  if (correct && ['Vận dụng', 'Vận dụng cao'].includes(question.difficulty)) awardBadge(state, 'deep-thinker');
  scheduleReview(state, question.skillId, correct);

  if (!correct) {
    state.errorNotes[question.id] = {
      questionId: question.id,
      latestSelectedOption: selectedOption,
      errorType,
      note: state.errorNotes[question.id]?.note || '',
      flagged: true,
      updatedAt: new Date().toISOString(),
    };
  }

  const daily = getDailyQuestProgress(state);
  if (!daily.completed && daily.count >= daily.target) {
    state.questCompletions.push(daily.id);
    awardXp(state, `quest-${daily.id}`, daily.reward, `Hoàn thành nhiệm vụ ngày: ${daily.title}`);
    awardBadge(state, 'first-quest');
  }

  const skillStats = getSkillStats(state, question.skillId);
  if (skillStats.status === 'mastered') awardBadge(state, 'knowledge-master');
  const learningDays = new Set(state.attempts.map(item => item.date));
  if (learningDays.size >= 3) awardBadge(state, 'consistency');

  state.activity.unshift({ id: `event-${attempt.id}`, type: correct ? 'correct' : 'incorrect', text: correct ? `Trả lời đúng một câu hỏi · ${getSkill(question.skillId)?.name}` : `Đã ghi lại một lỗi cần xem lại · ${getSkill(question.skillId)?.name}`, createdAt: attempt.createdAt });
  state.activity = state.activity.slice(0, 30);
  return { attempt, correct, errorType, skillStats, dailyQuest: getDailyQuestProgress(state) };
}

export function updateAttemptHint(state, attemptId) {
  const attempt = state.attempts.find(item => item.id === attemptId);
  if (attempt) attempt.hintCount = (attempt.hintCount || 0) + 1;
}

export function updateErrorNote(state, questionId, patch) {
  const current = state.errorNotes[questionId] || { questionId, note: '', flagged: true };
  state.errorNotes[questionId] = { ...current, ...patch, updatedAt: new Date().toISOString() };
}

export function markReviewComplete(state, skillId, correct) {
  scheduleReview(state, skillId, correct);
}

export function getStreak(state) {
  const days = new Set(state.attempts.map(attempt => attempt.date));
  if (!days.size) return 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  const today = todayKey(cursor);
  if (!days.has(today)) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(todayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function getAnalytics(state) {
  const last14 = [];
  const anchor = new Date();
  anchor.setHours(0, 0, 0, 0);
  for (let i = 13; i >= 0; i -= 1) {
    const date = new Date(anchor);
    date.setDate(date.getDate() - i);
    const key = todayKey(date);
    const daily = state.attempts.filter(attempt => attempt.date === key);
    last14.push({ date: key, label: `${date.getDate()}/${date.getMonth() + 1}`, count: daily.length, correct: daily.filter(item => item.correct).length });
  }
  const errorCounts = {};
  state.attempts.filter(attempt => !attempt.correct).forEach(attempt => {
    const label = errorLabels[attempt.errorType] || errorLabels.unknown;
    errorCounts[label] = (errorCounts[label] || 0) + 1;
  });
  const subjectStats = subjects.map(subject => ({ ...subject, ...getSubjectProgress(state, subject.id) }));
  const weakSkills = skills.map(skill => ({ skill, stats: getSkillStats(state, skill.id) })).filter(item => item.stats.attempts).sort((a, b) => a.stats.mastery - b.stats.mastery).slice(0, 5);
  return { last14, errorCounts, subjectStats, weakSkills };
}

export function getTutorResponse(text, subjectId, skillId = null) {
  const skill = skillId ? getSkill(skillId) : skills.find(item => item.subjectId === subjectId);
  const raw = text.trim().toLowerCase();
  if (!raw) return { title: 'Bắt đầu từ câu hỏi cụ thể', body: 'Hãy nhập khái niệm hoặc bước giải khiến bạn đang vướng. Gia sư demo sẽ tìm nội dung gần nhất trong thư viện đã biên soạn.' };
  if (/đạo hàm|tiếp tuyến|đồng biến|cực trị/.test(raw) && subjectId === 'math') {
    return { title: 'Gợi ý theo mạch tư duy Toán học', body: 'Đừng nhảy thẳng vào phép tính. (1) Xác định yêu cầu: đạo hàm, tiếp tuyến hay tính đơn điệu. (2) Viết công thức phù hợp. (3) Tính đạo hàm và kiểm tra miền xác định. (4) Thay giá trị hoặc lập bảng dấu. Hãy gửi biểu thức cụ thể để phân tích từng bước.' };
  }
  if (/nhiệt|kelvin|nhiệt lượng|khí lí tưởng|cân bằng nhiệt/.test(raw) && subjectId === 'physics') {
    return { title: 'Gợi ý theo mô hình Vật lý', body: 'Trước khi thay số, hãy xác định quá trình: tăng/giảm nhiệt độ (Q=mcΔt), chuyển thể (Q=λm hoặc Q=Lm), hay biến đổi trạng thái khí (pV/T không đổi). Kiểm tra đơn vị và đổi nhiệt độ sang Kelvin khi dùng phương trình khí.' };
  }
  if (/oxi hóa|khử|điện phân|pin|electron|số oxi hóa/.test(raw) && subjectId === 'chemistry') {
    return { title: 'Gợi ý theo dòng electron', body: 'Theo dõi số oxi hóa trước và sau phản ứng: tăng là oxi hóa (nhường e), giảm là khử (nhận e). Trong pin phát điện, anode là nơi oxi hóa và cathode là nơi khử; trong điện phân cũng giữ quy tắc cathode-khử, anode-oxi hóa.' };
  }
  if (skill) return { title: `Ôn lại: ${skill.name}`, body: `${skill.lesson} Hãy thử diễn đạt lại quy tắc bằng lời của bạn, sau đó giải một ví dụ ngắn. Đây là gia sư rule-based, chưa phân tích được bài làm tự do như mô hình ngôn ngữ.` };
  return { title: 'Chưa tìm thấy nội dung khớp', body: 'Thư viện demo chưa có đủ dữ liệu để trả lời câu hỏi này. Hãy chọn một kỹ năng trong cây kỹ năng hoặc xem bài giải mẫu liên quan.' };
}

export function getErrorLabel(type) {
  return errorLabels[type] || errorLabels.unknown;
}

export function getBadges() {
  return badges;
}

export function getQuestionList(skillId) {
  return questions.filter(question => question.skillId === skillId);
}

export function getQuestionsForSubject(subjectId) {
  return questions.filter(question => question.subjectId === subjectId);
}
