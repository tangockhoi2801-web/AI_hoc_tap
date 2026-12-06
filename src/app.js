import { subjects, skills, questions } from './data.js';
import { loadState, saveState, exportState, importState, clearState, updateProfile, todayKey } from './store.js';
import {
  getSubject, getSkill, getQuestion, getSkillStats, getSkillView, getSubjectProgress, getDashboardStats,
  getAdaptiveRecommendation, getDailyQuestProgress, getTotalXp, levelFromXp, getStreak, getAnalytics,
  recordAnswer, updateErrorNote, getTutorResponse, getErrorLabel, getBadges, getQuestionList,
  getQuestionsForSubject, getSkillView as skillView,
} from './engine.js';

let state = loadState();
let currentRoute = 'dashboard';
let session = null;
let toastTimer = null;
let lastTutorReply = null;
let selectedWorld = 'math';

const app = document.querySelector('#app');
const navItems = [
  { id: 'dashboard', label: 'Tổng quan', icon: '◫', section: 'HÀNH TRÌNH' },
  { id: 'worlds', label: 'Thế giới học tập', icon: '✧' },
  { id: 'quests', label: 'Nhiệm vụ', icon: '⚑' },
  { id: 'errors', label: 'Sổ tay lỗi sai', icon: '⌁', section: 'PHÁT TRIỂN' },
  { id: 'analytics', label: 'Phân tích học tập', icon: '▥' },
  { id: 'tutor', label: 'Gia sư học tập', icon: '✳' },
];

function esc(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
function save() {
  const ok = saveState(state);
  if (!ok) showToast('Không thể lưu dữ liệu. Hãy kiểm tra dung lượng trình duyệt.', 'error');
  updateSaveIndicator(ok);
}
function updateSaveIndicator(ok = true) {
  const el = document.querySelector('[data-save-state]');
  if (el) el.innerHTML = `<span class="save-dot ${ok ? '' : 'danger'}"></span>${ok ? 'Đã lưu trên thiết bị' : 'Lỗi lưu dữ liệu'}`;
}
function showToast(message, type = 'success') {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  toast.className = `toast show ${type}`;
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}
function navigate(route) {
  currentRoute = route;
  session = null;
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function totalXp() { return getTotalXp(state); }
function initials(name) { return (name || 'N').trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toUpperCase() || 'N'; }
function formatDate(value) { return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(value)); }
function timeAgo(value) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return `${days} ngày trước`;
}
function subjectPill(subjectId) {
  const subject = getSubject(subjectId);
  return `<span class="subject-pill ${subject.tint}"><span>${subject.icon}</span>${subject.name}</span>`;
}
function statusLabel(status) {
  return ({ locked: 'Đang khóa', available: 'Sẵn sàng', learning: 'Đang học', practicing: 'Đang luyện', mastered: 'Thành thạo', 'needs-review': 'Cần ôn tập' })[status] || status;
}
function statusIcon(status) {
  return ({ locked: '◌', available: '○', learning: '◒', practicing: '◉', mastered: '✦', 'needs-review': '↻' })[status] || '○';
}
function progressBar(value, color = '') {
  return `<div class="progress-track ${color}"><span style="width:${Math.max(0, Math.min(100, value))}%"></span></div>`;
}
function emptyState(icon, title, body, action = '') {
  return `<div class="empty-state"><div class="empty-icon">${icon}</div><h3>${title}</h3><p>${body}</p>${action}</div>`;
}
function pageTitle(kicker, title, subtitle, right = '') {
  return `<div class="page-heading"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${subtitle}</p></div>${right ? `<div class="page-heading-action">${right}</div>` : ''}</div>`;
}

function renderShell(content) {
  const level = levelFromXp(totalXp());
  const activeNav = currentRoute.startsWith('subject:') || currentRoute.startsWith('skill:') || currentRoute === 'practice' || currentRoute === 'diagnostic' ? 'worlds' : currentRoute;
  const nav = navItems.map((item, index) => `${item.section ? `<div class="nav-section">${item.section}</div>` : ''}<button class="nav-link ${activeNav === item.id ? 'active' : ''}" data-route="${item.id}"><span class="nav-icon">${item.icon}</span><span>${item.label}</span>${item.id === 'errors' && Object.keys(state.errorNotes).length ? `<small>${Object.values(state.errorNotes).filter(note => note.flagged).length}</small>` : ''}</button>`).join('');
  return `
    <aside class="sidebar" id="sidebar">
      <div class="brand"><div class="brand-mark"><span>Q</span><i></i></div><div><strong>QUESTIFY</strong><small>LEARNING UNIVERSE</small></div></div>
      <div class="profile-mini"><div class="avatar">${esc(initials(state.profile.name))}</div><div class="profile-mini-copy"><strong>${esc(state.profile.name)}</strong><small>Lớp ${esc(state.profile.grade)} · Explorer</small></div><span class="online-dot"></span></div>
      <nav class="side-nav">${nav}</nav>
      <div class="sidebar-spacer"></div>
      <div class="sidebar-quest">
        <div class="quest-orbit">✦</div><div class="quest-label">DAILY QUEST</div><strong>${esc(getDailyQuestProgress(state).title)}</strong><div class="tiny-progress">${progressBar(getDailyQuestProgress(state).percent)}</div><small>${getDailyQuestProgress(state).count}/${getDailyQuestProgress(state).target} lượt luyện tập</small>
        <button data-route="quests" class="sidebar-quest-link">Mở nhiệm vụ <span>↗</span></button>
      </div>
      <div class="sidebar-footer"><span>QUESTIFY MVP · v1.0</span><button class="nav-link ${currentRoute === 'profile' ? 'active' : ''}" data-route="profile"><span class="nav-icon">⚙</span><span>Cài đặt hồ sơ</span></button></div>
    </aside>
    <div class="main-shell">
      <header class="topbar"><div class="topbar-left"><button class="mobile-menu" data-action="toggle-menu">☰</button><div class="breadcrumb"><span>QUESTIFY</span><b>/</b><strong>${esc((navItems.find(item => item.id === activeNav)?.label) || 'Chi tiết')}</strong></div></div><div class="topbar-right"><span class="storage-status" data-save-state><span class="save-dot"></span>Đã lưu trên thiết bị</span><div class="top-xp"><span>✧</span><b>${totalXp().toLocaleString('vi-VN')} XP</b></div><button class="avatar avatar-small" data-route="profile">${esc(initials(state.profile.name))}</button></div></header>
      <main class="main-content">${content}</main>
      <footer class="app-footer"><span>QUESTIFY · Your knowledge. Your quest. Your level.</span><span>Dữ liệu demo được lưu trên thiết bị này</span></footer>
    </div>
  `;
}

function renderDashboard() {
  const stats = getDashboardStats(state);
  const level = levelFromXp(totalXp());
  const streak = getStreak(state);
  const recommendation = getAdaptiveRecommendation(state);
  const daily = getDailyQuestProgress(state);
  const recent = state.activity.slice(0, 4);
  const name = state.profile.name || 'Nhà thám hiểm';
  const subjectCards = subjects.map(subject => {
    const progress = getSubjectProgress(state, subject.id);
    const subjectSkills = skills.filter(skill => skill.subjectId === subject.id);
    const next = subjectSkills.map(skill => ({ skill, stats: getSkillStats(state, skill.id) })).sort((a,b) => a.stats.mastery - b.stats.mastery)[0];
    return `<button class="world-card ${subject.tint}" data-route="subject:${subject.id}"><div class="world-card-top"><div class="world-symbol">${subject.icon}</div><span class="world-arrow">↗</span></div><div class="world-code">${subject.short} WORLD</div><h3>${subject.name}</h3><p>${subject.topic}</p><div class="world-progress-label"><span>Tiến trình ước lượng</span><b>${progress.assessedSkills ? `${progress.mastery}%` : 'Chưa đo'}</b></div>${progressBar(progress.mastery)}<div class="world-card-foot"><span>${progress.masteredSkills}/${progress.totalSkills} kỹ năng thành thạo</span><span>Khám phá →</span></div></button>`;
  }).join('');
  return `
    <section class="hero-banner">
      <div class="hero-grid"></div><div class="hero-content"><div class="hero-kicker"><span class="pulse"></span> YOUR PERSONAL LEARNING UNIVERSE</div><h1>Chào mừng trở lại,<br><em>${esc(name)}.</em></h1><p>Mỗi câu hỏi là một bước tiến. Mỗi lỗi sai là một manh mối. Tiếp tục hành trình khám phá năng lực của bạn.</p><div class="hero-actions"><button class="btn btn-primary" data-action="start-recommended">Tiếp tục nhiệm vụ <span>↗</span></button><button class="btn btn-ghost" data-route="worlds">Khám phá thế giới</button></div><div class="hero-footnote"><span>✧ ${state.attempts.length ? `${state.attempts.length} lượt làm bài đã ghi nhận` : 'Hồ sơ demo đã sẵn sàng'}</span><span>◷ Ước lượng năng lực cập nhật sau mỗi lượt làm</span></div></div>
      <div class="hero-visual"><div class="planet-ring ring-a"></div><div class="planet-ring ring-b"></div><div class="planet-core"><span>Q</span></div><div class="orbit-dot dot-a">∑</div><div class="orbit-dot dot-b">⌁</div><div class="orbit-dot dot-c">⚗</div><div class="orbit-label label-a">LEARN</div><div class="orbit-label label-b">EVOLVE</div></div>
      <div class="hero-level"><div class="hero-level-top"><span>LEVEL ${level.level}</span><strong>${totalXp()} <small>/ ${(level.level) * 150} XP</small></strong></div>${progressBar(level.progress)}<small>${level.required - level.current} XP đến cấp tiếp theo</small></div>
    </section>
    <section class="stat-grid">
      <div class="stat-card"><div class="stat-icon violet">◈</div><div class="stat-copy"><span>MASTERY INDEX</span><strong>${stats.assessedSkills ? `${stats.mastery}%` : '—'}</strong><small>${stats.assessedSkills ? `${stats.assessedSkills}/15 kỹ năng đã có dữ liệu` : 'Chưa đủ dữ liệu đánh giá'}</small></div><div class="stat-spark">⌁</div></div>
      <div class="stat-card"><div class="stat-icon green">✦</div><div class="stat-copy"><span>KỸ NĂNG THÀNH THẠO</span><strong>${stats.masteredSkills}<small> / 15</small></strong><small>Cần nhiều bằng chứng ổn định</small></div><div class="stat-spark">◇</div></div>
      <div class="stat-card"><div class="stat-icon amber">⚑</div><div class="stat-copy"><span>NHIỆM VỤ HOÀN THÀNH</span><strong>${stats.questCount}</strong><small>Thành tích gắn với hoạt động học</small></div><div class="stat-spark">✧</div></div>
      <div class="stat-card"><div class="stat-icon blue">◷</div><div class="stat-copy"><span>LEARNING STREAK</span><strong>${streak}<small> ngày</small></strong><small>Không phạt khi nghỉ học</small></div><div class="stat-spark">↗</div></div>
    </section>
    <section class="section-block"><div class="section-heading"><div><div class="eyebrow">CHOOSE YOUR REALM</div><h2>Ba thế giới kiến thức</h2><p>Tiến độ được tính từ kết quả làm bài, không phải XP.</p></div><button class="text-link" data-route="worlds">Xem tất cả <span>→</span></button></div><div class="world-grid">${subjectCards}</div></section>
    <section class="dashboard-lower">
      <div class="panel recommendation-panel"><div class="panel-heading"><div><div class="eyebrow">ADAPTIVE QUEST</div><h2>Nhiệm vụ đề xuất</h2></div><span class="tag tag-ai">RULE-BASED</span></div>
        ${recommendation ? `<div class="recommendation-body"><div class="recommend-icon ${getSubject(recommendation.skill.subjectId).tint}">${getSubject(recommendation.skill.subjectId).icon}</div><div class="recommend-copy">${subjectPill(recommendation.skill.subjectId)}<h3>${esc(recommendation.skill.name)}</h3><p>${esc(recommendation.reason)}</p><div class="recommend-meta"><span>Độ khó đề xuất: <b>${recommendation.difficulty}</b></span><span>${recommendation.stats.attempts ? `Độ thành thạo ước lượng: ${recommendation.stats.mastery}%` : 'Chưa có dữ liệu trước đó'}</span></div></div></div><button class="btn btn-primary btn-wide" data-action="start-recommended">Bắt đầu luyện tập <span>↗</span></button>` : emptyState('✧','Chưa có nhiệm vụ','Chọn một thế giới để bắt đầu.')}
      </div>
      <div class="panel daily-panel"><div class="panel-heading"><div><div class="eyebrow">TODAY'S MISSION</div><h2>Tiến độ hôm nay</h2></div><div class="mission-rune">✦</div></div><div class="daily-count"><strong>${daily.count}<small>/${daily.target}</small></strong><span>${daily.completed ? 'Nhiệm vụ đã hoàn tất' : 'lượt luyện tập'}</span></div>${progressBar(daily.percent)}<div class="daily-quest-title">${esc(daily.title)}</div><p>${esc(daily.description)}</p><div class="reward-row"><span>Phần thưởng hoàn thành</span><b>✧ +${daily.reward} XP</b></div><button class="btn btn-soft btn-wide" data-route="quests">Xem nhiệm vụ <span>→</span></button></div>
    </section>
    <section class="section-block"><div class="section-heading"><div><div class="eyebrow">RECENT ACTIVITY</div><h2>Dấu vết hành trình</h2></div><button class="text-link" data-route="analytics">Phân tích chi tiết <span>→</span></button></div><div class="activity-list">${recent.length ? recent.map(item => `<div class="activity-item"><div class="activity-dot ${item.type}">${item.type === 'correct' ? '✓' : '!'}</div><div class="activity-copy"><strong>${esc(item.text)}</strong><small>${timeAgo(item.createdAt)}</small></div><span class="activity-arrow">↗</span></div>`).join('') : emptyState('◷','Hành trình đang chờ bạn','Các lượt làm bài sẽ xuất hiện tại đây sau khi được ghi nhận.')}</div></section>
    <div class="demo-disclaimer"><span>ⓘ</span><div><strong>Đây là hồ sơ demo trên thiết bị.</strong> Chỉ số thành thạo và gợi ý nhiệm vụ là ước lượng từ bộ câu hỏi mẫu, chưa thay thế đánh giá của giáo viên. Dữ liệu chưa được đồng bộ lên máy chủ.</div></div>
  `;
}

function renderWorlds() {
  const cards = subjects.map(subject => {
    const progress = getSubjectProgress(state, subject.id);
    return `<button class="world-explore-card ${subject.tint}" data-route="subject:${subject.id}"><div class="explore-art"><div class="art-orbit"></div><div class="art-icon">${subject.icon}</div><span class="art-star star1">✦</span><span class="art-star star2">✧</span><span class="art-star star3">·</span></div><div class="explore-content"><div class="world-code">${subject.short} WORLD · GRADE 12 SAMPLE</div><h2>${subject.name}</h2><p>${subject.description}</p><div class="explore-bottom"><div><span>${progress.assessedSkills}/${progress.totalSkills} kỹ năng có dữ liệu</span>${progressBar(progress.mastery)}</div><strong>Vào thế giới ↗</strong></div></div></button>`;
  }).join('');
  return `${pageTitle('LEARNING WORLDS','Chọn thế giới của bạn','Mỗi thế giới là một bản đồ kỹ năng. Mở khóa theo năng lực nền tảng, không theo số lần đăng nhập.')}<div class="world-explore-grid">${cards}</div><div class="info-strip"><span>✧</span><div><strong>Phạm vi dữ liệu hiện tại</strong><p>Mỗi môn có một chủ đề mẫu gồm 5 kỹ năng và 15 câu hỏi. Cấu trúc được thiết kế để bổ sung lớp, chương và chủ đề khác trong các phiên bản tiếp theo.</p></div></div>`;
}

function renderSubject(subjectId) {
  const subject = getSubject(subjectId);
  if (!subject) return renderWorlds();
  const progress = getSubjectProgress(state, subjectId);
  const subjectSkills = skills.filter(skill => skill.subjectId === subjectId).sort((a,b) => a.order - b.order);
  const nodes = subjectSkills.map((skill, index) => {
    const view = getSkillView(state, skill);
    const prerequisiteText = skill.prerequisites.map(id => getSkill(id)?.name).join(', ');
    return `<article class="skill-node ${view.status} ${subject.tint}"><div class="skill-node-head"><span class="node-index">${String(index + 1).padStart(2,'0')}</span><span class="node-status">${statusIcon(view.status)}</span></div><div class="skill-node-content"><div class="skill-node-level">${esc(skill.level)} · ${view.status === 'locked' ? 'CẦN TIÊN QUYẾT' : statusLabel(view.status).toUpperCase()}</div><h3>${esc(skill.name)}</h3><p>${esc(skill.description)}</p>${view.status === 'locked' ? `<div class="prerequisite-note">Mở sau: ${esc(prerequisiteText)}</div>` : `<div class="node-mastery"><span>${view.attempts ? `Ước lượng ${view.mastery}%` : 'Chưa đánh giá'}</span><span>${view.attempts ? `Độ tin cậy ${view.confidence}%` : 'Chưa có dữ liệu'}</span></div>${progressBar(view.mastery,subject.tint)}`}<div class="node-footer"><span>${getQuestionList(skill.id).length} câu hỏi mẫu</span><button class="node-open" data-route="skill:${skill.id}" ${view.status === 'locked' ? 'disabled' : ''}>${view.status === 'locked' ? 'Đang khóa' : 'Mở kỹ năng →'}</button></div></div></article>`;
  }).join('');
  return `${pageTitle(`${subject.short} WORLD`,subject.name,subject.description,`<button class="btn btn-soft" data-action="diagnostic" data-subject="${subject.id}">⌕ Đánh giá đầu vào</button>`)}
    <div class="subject-hero ${subject.tint}"><div class="subject-hero-symbol">${subject.icon}</div><div><div class="world-code">${subject.world.toUpperCase()}</div><h2>${subject.topic}</h2><p>Chủ đề minh họa cho lớp ${subject.grade}. Tổ chức kỹ năng theo quan hệ tiên quyết.</p></div><div class="subject-hero-stats"><div><strong>${progress.mastery || '—'}${progress.assessedSkills ? '%' : ''}</strong><small>Mastery estimate</small></div><div><strong>${progress.masteredSkills}/${progress.totalSkills}</strong><small>Mastered skills</small></div></div></div>
    <div class="section-heading compact"><div><div class="eyebrow">SKILL TREE</div><h2>Bản đồ kỹ năng</h2><p>Kỹ năng khóa sẽ mở khi có đủ bằng chứng ở các kỹ năng tiên quyết.</p></div><div class="tree-legend"><span><i class="legend-dot done"></i> Thành thạo</span><span><i class="legend-dot current"></i> Đang học</span><span><i class="legend-dot locked"></i> Đang khóa</span></div></div>
    <div class="skill-tree-grid">${nodes}</div>
  `;
}

function renderSkill(skillId) {
  const skill = getSkill(skillId);
  if (!skill) return renderWorlds();
  const view = getSkillView(state, skill);
  const subject = getSubject(skill.subjectId);
  const prereqs = skill.prerequisites.map(id => getSkill(id));
  const qList = getQuestionList(skill.id);
  const recent = state.attempts.filter(attempt => attempt.skillId === skill.id).slice(-5).reverse();
  if (view.status === 'locked') return `${pageTitle(subject.short,'Kỹ năng đang khóa','Hãy hoàn thành các kỹ năng tiên quyết trước.')}<div class="panel">${emptyState('◌','Chưa mở khóa',`Kỹ năng này cần: ${prereqs.map(item=>esc(item.name)).join(', ')}.` ,`<button class="btn btn-primary" data-route="subject:${subject.id}">Quay lại bản đồ</button>`)}</div>`;
  return `${pageTitle(`${subject.short} WORLD · SKILL ${String(skill.order).padStart(2,'0')}`,skill.name,skill.description,`<button class="btn btn-primary" data-action="practice-skill" data-skill="${skill.id}">Bắt đầu luyện tập ↗</button>`)}
    <div class="skill-detail-layout"><div class="skill-main-column"><div class="panel lesson-panel"><div class="panel-heading"><div><div class="eyebrow">KNOWLEDGE BASE</div><h2>Trọng tâm kiến thức</h2></div><span class="tag">${esc(skill.level)}</span></div><p class="lesson-copy">${esc(skill.lesson)}</p><div class="lesson-tip"><span>✧</span><div><strong>Chiến lược học</strong><p>Đọc quy tắc, thử một câu hỏi nhận biết, sau đó tăng dần độ khó. Hãy tự giải thích vì sao chọn đáp án, không chỉ ghi nhớ công thức.</p></div></div><div class="lesson-footer"><span>${qList.length} câu hỏi mẫu có lời giải</span><span class="review-flag">${esc(skill.level)}</span></div></div>
      <div class="panel"><div class="panel-heading"><div><div class="eyebrow">QUESTION BANK</div><h2>Câu hỏi trong kỹ năng</h2></div><button class="text-link" data-action="practice-skill" data-skill="${skill.id}">Luyện tất cả →</button></div><div class="question-preview-list">${qList.map((question,index)=>`<div class="question-preview"><span class="question-number">${String(index+1).padStart(2,'0')}</span><div><strong>${esc(question.prompt)}</strong><small>${question.difficulty} · ${state.attempts.some(attempt=>attempt.questionId===question.id)?'Đã có lịch sử làm bài':'Chưa làm'}</small></div><span class="preview-arrow">↗</span></div>`).join('')}</div></div>
    </div><aside class="skill-side-column"><div class="panel mastery-panel"><div class="eyebrow">LEARNER MASTERY</div><div class="mastery-number">${view.attempts ? `${view.mastery}%` : '—'}</div><div class="mastery-caption">Độ thành thạo ước lượng</div>${progressBar(view.mastery,subject.tint)}<div class="mastery-detail"><div><span>Số lượt gần đây</span><strong>${view.attempts}</strong></div><div><span>Độ tin cậy</span><strong>${view.confidence}%</strong></div><div><span>Trạng thái</span><strong>${statusLabel(view.status)}</strong></div></div><p class="micro-note">Không đủ dữ liệu sẽ không được đánh dấu thành thạo. XP không tham gia phép tính này.</p></div>
      <div class="panel prereq-panel"><div class="eyebrow">PREREQUISITES</div><h3>Kỹ năng tiên quyết</h3>${prereqs.length ? prereqs.map(prereq=>{const stat=getSkillStats(state,prereq.id);return `<div class="prereq-item"><span class="prereq-check">${stat.status==='mastered'?'✓':'○'}</span><div><strong>${esc(prereq.name)}</strong><small>${statusLabel(stat.status)} · ${stat.mastery}%</small></div></div>`}).join('') : '<p class="muted">Đây là kỹ năng nền tảng, không yêu cầu kỹ năng trước đó.</p>'}</div>
      <div class="panel recent-panel"><div class="eyebrow">RECENT ATTEMPTS</div><h3>Lịch sử gần đây</h3>${recent.length?recent.map(item=>`<div class="mini-attempt"><span class="${item.correct?'correct':'wrong'}">${item.correct?'✓':'!'}</span><div><strong>${item.correct?'Trả lời đúng':'Cần xem lại'}</strong><small>${timeAgo(item.createdAt)}</small></div></div>`).join(''):'<p class="muted">Chưa có lượt làm bài.</p>'}</div>
    </aside></div>`;
}

function startPractice(skillId, options = {}) {
  let queue = options.questionIds?.map(getQuestion).filter(Boolean) || getQuestionList(skillId);
  if (!queue.length && skillId) queue = getQuestionsForSubject(getSkill(skillId)?.subjectId);
  if (!queue.length) return showToast('Chưa có câu hỏi cho lựa chọn này.', 'error');
  queue = [...queue];
  if (options.shuffle !== false) queue.sort(() => Math.random() - 0.5);
  session = { mode: options.mode || 'practice', skillId: skillId || null, subjectId: options.subjectId || getSkill(skillId)?.subjectId || null, queue: queue.map(item=>item.id), index: 0, correct: 0, answered: false, selected: null, startedAt: Date.now(), questionStartedAt: Date.now(), hintsUsed: 0, reviewed: [] };
  currentRoute = 'practice';
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function startDiagnostic(subjectId) {
  const subjectSkills = skills.filter(skill=>skill.subjectId===subjectId);
  const chosen = subjectSkills.map(skill=>getQuestionList(skill.id)[0]).filter(Boolean);
  startPractice(null, { mode:'diagnostic', subjectId, questionIds:chosen, shuffle:false });
}
function startBossBattle(subjectId = null) {
  const skillPool = skills.filter(skill => !subjectId || skill.subjectId === subjectId);
  const shuffledSkills = [...skillPool].sort(() => Math.random() - 0.5);
  const chosen = shuffledSkills.slice(0, Math.min(5, shuffledSkills.length)).map(skill => { const bank = getQuestionList(skill.id); return bank[Math.floor(Math.random() * bank.length)]; });
  startPractice(null, { mode:'boss', subjectId, questionIds:chosen, shuffle:false });
}

function renderPractice() {
  if (session?.finished) return renderPracticeSummary();
  if (!session) return `${pageTitle('PRACTICE MODE','Luyện tập','Chọn một kỹ năng từ bản đồ để bắt đầu.')}<div class="panel">${emptyState('∑','Chưa có phiên luyện tập','Mỗi lượt làm bài sẽ cập nhật hồ sơ năng lực và lịch ôn tập.',`<button class="btn btn-primary" data-route="worlds">Chọn thế giới</button>`)}</div>`;
  const qId = session.queue[session.index];
  const question = getQuestion(qId);
  if (!question) return renderPracticeSummary();
  const skill = getSkill(question.skillId);
  const subject = getSubject(question.subjectId);
  const answeredAttempts = session.reviewed.includes(qId);
  const pct = ((session.index) / session.queue.length) * 100;
  const options = question.options.map((option,index)=>{
    const selected = session.selected === index;
    const right = session.answered && index === question.answer;
    const wrong = session.answered && selected && index !== question.answer;
    const letter = String.fromCharCode(65+index);
    return `<button class="answer-option ${selected?'selected':''} ${right?'right':''} ${wrong?'wrong':''}" data-action="select-answer" data-index="${index}" ${session.answered?'disabled':''}><span class="option-letter">${letter}</span><span class="option-text">${esc(option)}</span><span class="option-state">${right?'✓':wrong?'!':selected?'●':''}</span></button>`;
  }).join('');
  const hint = question.hints[Math.min(session.hintsUsed, question.hints.length-1)];
  const result = session.answered ? `
    <div class="answer-feedback ${session.lastCorrect?'correct':'incorrect'}"><div class="feedback-head"><span>${session.lastCorrect?'✓':'!'}</span><div><strong>${session.lastCorrect?'Chính xác!':'Chưa đúng, nhưng đây là dữ liệu hữu ích.'}</strong><small>${session.lastCorrect?'Kết quả đã được ghi nhận vào hồ sơ học tập.':'Lỗi sai đã được lưu vào Sổ tay lỗi để bạn có thể xem lại.'}</small></div></div><div class="explanation"><div class="eyebrow">EXPLANATION</div><p>${esc(question.explanation)}</p></div><div class="feedback-footer"><span>${session.lastCorrect?'+8 XP nếu đây là lần đúng đầu tiên':'Không cộng XP cho đáp án sai'}</span><span>${session.lastCorrect?'✧':'↻'} ${session.lastCorrect?'Tiếp tục củng cố':'Ôn lại sau'}</span></div></div>` : '';
  return `
    <div class="practice-topline"><button class="back-link" data-route="${session.mode==='diagnostic'?'subject:'+session.subjectId:session.mode==='boss'?'quests':'skill:'+question.skillId}">← Thoát phiên</button><span class="practice-mode-label">${session.mode==='diagnostic'?'⌕ DIAGNOSTIC ASSESSMENT':session.mode==='boss'?'⚑ BOSS BATTLE':'✧ FOCUSED PRACTICE'}</span><span class="practice-counter">${session.index+1}<small>/${session.queue.length}</small></span></div>
    <div class="practice-progress">${progressBar(pct,subject.tint)}</div>
    <div class="practice-layout"><section class="question-area"><div class="question-meta">${subjectPill(subject.id)}<span class="difficulty-pill">${esc(question.difficulty)}</span><span class="question-skill">${esc(skill.name)}</span></div><div class="question-panel"><div class="question-kicker">QUESTION ${String(session.index+1).padStart(2,'0')} <span>·</span> ${session.mode==='diagnostic'?'ĐÁNH GIÁ ƯỚC LƯỢNG':'THỬ THÁCH KIẾN THỨC'}</div><h1>${esc(question.prompt)}</h1><div class="answer-list">${options}</div>${!session.answered?`<div class="question-actions"><button class="btn btn-primary" data-action="submit-answer" ${session.selected===null?'disabled':''}>Kiểm tra đáp án <span>↗</span></button><button class="btn btn-ghost" data-action="request-hint">Gợi ý ${session.hintsUsed?`(${session.hintsUsed})`:''}</button><button class="bookmark-btn" data-action="flag-question">⚑ Đánh dấu ôn tập</button></div>${session.hintsUsed?`<div class="hint-box"><span>✧ GỢI Ý ${session.hintsUsed}</span><p>${esc(hint)}</p></div>`:''}`:`${result}<div class="question-actions result-actions"><button class="btn btn-primary" data-action="next-question">${session.index===session.queue.length-1?'Xem tổng kết':'Câu tiếp theo'} <span>→</span></button><button class="btn btn-ghost" data-action="show-solution">Xem giải thích đầy đủ</button></div>${session.showSolution?`<div class="hint-box"><span>FULL EXPLANATION</span><p>${esc(question.explanation)}</p></div>`:''}`}</div><div class="question-bottom-note"><span>⛨ Nội dung mẫu · cần rà soát</span><span>Không có giới hạn thời gian</span></div></section>
      <aside class="practice-sidebar"><div class="panel session-card"><div class="eyebrow">SESSION OVERVIEW</div><div class="session-score"><strong>${session.correct}</strong><span>đúng đến hiện tại</span></div><div class="session-mini-stats"><div><strong>${session.reviewed.length}</strong><small>Đã trả lời</small></div><div><strong>${session.queue.length-session.reviewed.length}</strong><small>Còn lại</small></div></div><div class="session-divider"></div><div class="eyebrow">LEARNING TIP</div><p>${session.mode==='diagnostic'?'Kết quả này chỉ là ước lượng ban đầu. Một bài đánh giá ngắn chưa đủ để kết luận toàn diện về năng lực.':'Hãy nói thành lời vì sao đáp án đúng. Khả năng giải thích là một tín hiệu học sâu quan trọng.'}</p></div><div class="panel session-skill-card"><div class="eyebrow">SKILL TARGET</div><h3>${esc(skill.name)}</h3><p>${esc(skill.description)}</p><button class="text-link" data-route="skill:${skill.id}">Xem trọng tâm kiến thức →</button></div><div class="practice-safety-note"><span>ⓘ</span> Việc sử dụng gợi ý được ghi nhận để điều chỉnh mức độ hỗ trợ ở lần học tiếp theo.</div></aside></div>
  `;
}

function renderPracticeSummary() {
  const reviewed = session?.reviewed.length || 0;
  const correct = session?.correct || 0;
  const pct = reviewed ? Math.round(correct / reviewed * 100) : 0;
  const modeName = session?.mode === 'diagnostic' ? 'Đánh giá đầu vào' : session?.mode === 'boss' ? 'Boss Battle' : 'Phiên luyện tập';
  const targetSkills = [...new Set(session?.queue.map(id=>getQuestion(id)?.skillId).filter(Boolean) || [])];
  return `${pageTitle('SESSION COMPLETE',modeName,'Kết quả đã lưu vào hồ sơ trên thiết bị này.')}<div class="summary-hero"><div class="summary-medal">✧</div><div class="summary-score">${pct}<small>%</small></div><h2>${correct}/${reviewed} câu trả lời đúng</h2><p>${pct>=80?'Bạn đang thể hiện sự ổn định tốt trong bộ câu hỏi này.':pct>=50?'Bạn đã có điểm tựa. Hãy xem lại các lỗi để biết phần cần củng cố.':'Bài làm đã chỉ ra các lỗ hổng cần xử lý. Quay lại kiến thức nền là bước hợp lý.'}</p><div class="summary-rewards"><span>✧ ${totalXp()} XP tổng</span><span>◷ ${reviewed} lượt đã ghi nhận</span></div></div><div class="summary-skill-grid">${targetSkills.map(id=>{const skill=getSkill(id);const stats=getSkillStats(state,id);return `<div class="summary-skill"><div><strong>${esc(skill.name)}</strong><span>${stats.mastery}% · ${statusLabel(stats.status)}</span></div>${progressBar(stats.mastery,getSubject(skill.subjectId).tint)}</div>`}).join('')}</div><div class="summary-actions"><button class="btn btn-primary" data-action="repeat-session">Luyện lại phiên này ↻</button><button class="btn btn-soft" data-route="analytics">Xem phân tích</button><button class="btn btn-ghost" data-route="dashboard">Về tổng quan</button></div>`;
}

function renderQuests() {
  const daily = getDailyQuestProgress(state);
  const recommendation = getAdaptiveRecommendation(state);
  const total = totalXp();
  const level = levelFromXp(total);
  return `${pageTitle('QUEST LOG','Nhiệm vụ của bạn','Mục tiêu học tập được thiết kế từ dữ liệu làm bài. Không có phần thưởng cho việc chỉ mở website.',`<span class="tag tag-ai">ADAPTIVE SYSTEM</span>`)}
    <div class="quest-feature ${daily.completed?'complete':''}"><div class="quest-feature-art"><div class="quest-big-rune">${daily.completed?'✓':'⚑'}</div><div class="quest-art-ring"></div></div><div class="quest-feature-copy"><div class="eyebrow">DAILY QUEST · ${formatDate(new Date())}</div><h2>${esc(daily.title)}</h2><p>${esc(daily.description)}</p><div class="quest-progress-line"><div>${progressBar(daily.percent)}</div><span>${daily.count}/${daily.target}</span></div><div class="quest-feature-foot"><span>✧ Phần thưởng: <b>+${daily.reward} XP</b></span><span>${daily.completed?'Đã hoàn thành':'Còn '+(daily.target-daily.count)+' lượt'}</span></div></div><button class="btn ${daily.completed?'btn-soft':'btn-primary'}" data-action="start-daily" ${daily.completed?'disabled':''}>${daily.completed?'Đã hoàn thành':'Bắt đầu quest'} <span>↗</span></button></div>
    <div class="quest-grid"><div class="panel"><div class="panel-heading"><div><div class="eyebrow">PERSONAL QUEST</div><h2>Thử thách cá nhân</h2></div><span class="tag">Dựa trên dữ liệu</span></div>${recommendation?`<div class="personal-quest"><div class="quest-round-icon ${getSubject(recommendation.skill.subjectId).tint}">${getSubject(recommendation.skill.subjectId).icon}</div><div><strong>${esc(recommendation.skill.name)}</strong><p>${esc(recommendation.reason)}</p><small>${recommendation.stats.attempts?`${recommendation.stats.attempts} lượt · ${recommendation.stats.mastery}% ước lượng`:'Kỹ năng chưa có dữ liệu'}</small></div></div><button class="btn btn-primary btn-wide" data-action="start-recommended">Bắt đầu thử thách <span>↗</span></button>`:'<p class="muted">Chọn môn học để tạo nhiệm vụ cá nhân.</p>'}</div>
    <div class="panel"><div class="panel-heading"><div><div class="eyebrow">BOSS BATTLE</div><h2>Thử thách tổng hợp</h2></div><span class="boss-icon">♜</span></div><p class="panel-description">5 câu hỏi trộn từ nhiều kỹ năng. Mục tiêu là kết nối kiến thức, không chỉ tăng tốc độ làm bài.</p><div class="boss-meta"><span>5 câu hỏi</span><span>Nhiều kỹ năng</span><span>Không giới hạn thời gian</span></div><button class="btn btn-dark btn-wide" data-action="start-boss">Bắt đầu Boss Battle ↗</button></div></div>
    <section class="section-block"><div class="section-heading"><div><div class="eyebrow">ACHIEVEMENTS</div><h2>Huy hiệu hành trình</h2><p>Huy hiệu phản ánh hành vi học tập có ý nghĩa.</p></div><span class="achievement-count">${state.earnedBadges.length}/${getBadges().length} UNLOCKED</span></div><div class="badge-grid">${getBadges().map(badge=>{const earned=state.earnedBadges.some(item=>item.id===badge.id);return `<div class="achievement-card ${earned?'earned':'locked'}"><div class="achievement-icon">${badge.icon}</div><div><strong>${badge.name}</strong><p>${badge.description}</p><small>${earned?'Đã mở khóa':'Chưa mở khóa'}</small></div><span class="achievement-state">${earned?'✓':'◌'}</span></div>`}).join('')}</div></section>
    <div class="info-strip"><span>◈</span><div><strong>Level ${level.level} · ${total} XP</strong><p>XP là phần thưởng trò chơi hóa, không phải thước đo kiến thức. Mức độ thành thạo được tính riêng từ số lượt, độ khó, tính nhất quán và lịch sử ôn tập.</p></div></div>
  `;
}

function renderErrors() {
  const notes = Object.values(state.errorNotes).filter(note=>note.flagged).sort((a,b)=>new Date(b.updatedAt)-new Date(a.updatedAt));
  const filters = ['all','concept','formula','calculation','application','reading','reasoning','review','unknown'];
  const activeFilter = window.errorFilter || 'all';
  const filtered = notes.filter(note=>activeFilter==='all'||note.errorType===activeFilter);
  const filterSelect = `<select class="filter-select" id="error-filter">${filters.map(filter=>`<option value="${filter}" ${activeFilter===filter?'selected':''}>${filter==='all'?'Tất cả nhóm lỗi':getErrorLabel(filter)}</option>`).join('')}</select>`;
  const cards = filtered.map(note=>{
    const question=getQuestion(note.questionId);
    if(!question)return '';
    const skill=getSkill(question.skillId);
    const selected=note.latestSelectedOption === undefined ? 'Đánh dấu ôn tập' : (question.options[note.latestSelectedOption]||'Chưa rõ');
    const previous=state.attempts.filter(attempt=>attempt.questionId===question.id).length;
    return `<article class="error-card"><div class="error-card-top">${subjectPill(question.subjectId)}<span class="error-type">${getErrorLabel(note.errorType)}</span></div><h3>${esc(question.prompt)}</h3><div class="error-answer-row"><div class="answer-chip wrong-chip"><small>${note.latestSelectedOption === undefined ? 'TRẠNG THÁI' : 'BẠN ĐÃ CHỌN'}</small><strong>${esc(selected)}</strong></div><div class="answer-chip right-chip"><small>ĐÁP ÁN ĐÚNG</small><strong>${esc(question.options[question.answer])}</strong></div></div><div class="error-explanation"><strong>Điểm cần xem lại</strong><p>${esc(question.explanation)}</p></div><div class="error-note"><label for="note-${question.id}">Ghi chú cá nhân</label><textarea id="note-${question.id}" data-note="${question.id}" placeholder="Ghi lại vì sao bạn nhầm hoặc cách tránh lỗi lần sau...">${esc(note.note||'')}</textarea></div><div class="error-card-footer"><span>${esc(skill.name)} · ${previous} lượt làm</span><div><button class="text-link" data-action="retry-question" data-question="${question.id}">Làm lại câu này ↻</button><button class="resolve-btn" data-action="resolve-error" data-question="${question.id}">Đã ôn xong ✓</button></div></div></article>`;
  }).join('');
  return `${pageTitle('ERROR NOTEBOOK','Sổ tay lỗi sai','Lỗi sai được lưu như tín hiệu học tập, không phải nhãn đánh giá người học.',filterSelect)}<div class="error-summary-row"><div class="error-summary"><strong>${notes.length}</strong><span>Lỗi đang cần xem lại</span></div><div class="error-summary"><strong>${new Set(notes.map(note=>note.errorType)).size}</strong><span>Nhóm lỗi xuất hiện</span></div><div class="error-summary"><strong>${state.repairedQuestionIds.length}</strong><span>Câu hỏi đã khắc phục</span></div></div><div class="error-list">${filtered.length?cards:emptyState('⌁',notes.length?'Không có lỗi trong bộ lọc này':'Sổ tay đang trống',notes.length?'Thử chọn nhóm lỗi khác.':'Khi trả lời sai, hệ thống sẽ lưu câu hỏi, đáp án, lời giải và nhóm lỗi nghi ngờ.')}</div><div class="micro-note">Phân loại lỗi dựa trên phương án nhiễu được biên soạn cho từng câu hỏi. Đây là giả thuyết lỗi, không phải chẩn đoán chắc chắn về nguyên nhân suy nghĩ của học sinh.</div>`;
}

function renderAnalytics() {
  const data = getAnalytics(state);
  const max = Math.max(1, ...data.last14.map(item=>item.count));
  const chartWidth = 740, chartHeight = 210, left = 36, bottom = 28, top = 12;
  const points = data.last14.map((item,index)=>({ x:left+index*(chartWidth-left-14)/(data.last14.length-1), y:chartHeight-bottom-(item.count/max)*(chartHeight-top-bottom), ...item }));
  const line = points.map((point,index)=>`${index?'L':'M'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
  const area = `${line} L ${points[points.length-1].x} ${chartHeight-bottom} L ${points[0].x} ${chartHeight-bottom} Z`;
  const chartSvg = `<svg viewBox="0 0 ${chartWidth} ${chartHeight}" class="activity-chart" role="img" aria-label="Số câu hỏi làm mỗi ngày trong 14 ngày"><defs><linearGradient id="areaGradient" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#9b8cff" stop-opacity=".30"/><stop offset="100%" stop-color="#9b8cff" stop-opacity="0"/></linearGradient></defs><path d="${area}" fill="url(#areaGradient)"/><path d="${line}" fill="none" stroke="#a99cff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${points.map(point=>`<circle cx="${point.x}" cy="${point.y}" r="3.5" fill="#d9d2ff" stroke="#897aff" stroke-width="2"><title>${point.date}: ${point.count} lượt</title></circle>`).join('')}${points.filter((p,i)=>i%2===0||i===13).map(point=>`<text x="${point.x}" y="${chartHeight-5}" text-anchor="middle" fill="#8190b0" font-size="10">${point.label}</text>`).join('')}</svg>`;
  const total = state.attempts.length;
  const correct = state.attempts.filter(attempt=>attempt.correct).length;
  const avgDuration = total ? Math.round(state.attempts.reduce((sum,item)=>sum+item.durationSeconds,0)/total) : 0;
  const maxError = Object.entries(data.errorCounts).sort((a,b)=>b[1]-a[1]);
  return `${pageTitle('LEARNING ANALYTICS','Dữ liệu nói gì về quá trình học?','Theo dõi xu hướng, kỹ năng cần củng cố và sự thay đổi qua các lượt làm bài.')}<div class="analytics-kpis"><div class="analytics-kpi"><span>TỔNG LƯỢT LÀM</span><strong>${total}</strong><small>Toàn bộ lịch sử trên thiết bị</small></div><div class="analytics-kpi"><span>TỶ LỆ ĐÚNG</span><strong>${total?Math.round(correct/total*100):0}%</strong><small>Không đồng nghĩa mastery</small></div><div class="analytics-kpi"><span>THỜI GIAN TB.</span><strong>${avgDuration}<small> giây</small></strong><small>Ước lượng từ phiên có ghi nhận</small></div><div class="analytics-kpi"><span>SKILL MASTERED</span><strong>${getDashboardStats(state).masteredSkills}</strong><small>Cần tối thiểu 5 lượt và ≥2 mức khó</small></div></div>
    <div class="analytics-grid"><div class="panel chart-panel"><div class="panel-heading"><div><div class="eyebrow">LEARNING ACTIVITY</div><h2>Nhịp học 14 ngày</h2><p>Số lượt trả lời được ghi nhận theo ngày.</p></div><span class="tag">14 DAYS</span></div>${total?chartSvg:emptyState('▥','Chưa có dữ liệu hoạt động','Biểu đồ sẽ xuất hiện sau khi bạn làm bài.')}</div>
    <div class="panel error-chart-panel"><div class="panel-heading"><div><div class="eyebrow">ERROR PATTERNS</div><h2>Nhóm lỗi thường gặp</h2></div></div>${maxError.length?maxError.map(([label,count])=>`<div class="error-bar-row"><div><span>${esc(label)}</span><strong>${count}</strong></div>${progressBar(count/Math.max(1,...maxError.map(item=>item[1]))*100)}</div>`).join(''):'<p class="muted">Chưa có lỗi được ghi nhận.</p>'}</div></div>
    <section class="section-block"><div class="section-heading"><div><div class="eyebrow">SUBJECT COMPARISON</div><h2>Tiến trình theo môn học</h2><p>Chỉ tính các kỹ năng đã có lượt làm bài.</p></div></div><div class="analytics-subjects">${data.subjectStats.map(subject=>`<div class="analytics-subject ${subject.tint}"><div class="analytics-subject-icon">${subject.icon}</div><div class="analytics-subject-body"><strong>${subject.name}</strong><small>${subject.assessedSkills}/${subject.totalSkills} kỹ năng có dữ liệu · ${subject.attempts} lượt</small>${progressBar(subject.mastery)}</div><b>${subject.assessedSkills?subject.mastery+'%':'—'}</b></div>`).join('')}</div></section>
    <section class="section-block"><div class="section-heading"><div><div class="eyebrow">NEXT IMPROVEMENT</div><h2>Kỹ năng nên ưu tiên</h2><p>Danh sách sắp xếp theo mức thành thạo ước lượng, không theo điểm số của một bài đơn lẻ.</p></div></div><div class="weak-skill-list">${data.weakSkills.length?data.weakSkills.map(item=>`<div class="weak-skill"><div class="weak-skill-subject ${getSubject(item.skill.subjectId).tint}">${getSubject(item.skill.subjectId).icon}</div><div><strong>${esc(item.skill.name)}</strong><small>${getSubject(item.skill.subjectId).name} · ${item.stats.attempts} lượt · confidence ${item.stats.confidence}%</small></div><div class="weak-skill-progress">${progressBar(item.stats.mastery)}<b>${item.stats.mastery}%</b></div><button class="text-link" data-action="practice-skill" data-skill="${item.skill.id}">Luyện tập →</button></div>`).join(''):emptyState('◇','Chưa có kỹ năng cần ưu tiên','Hãy thực hiện đánh giá đầu vào hoặc làm một vài câu hỏi.')}</div></section>
    <div class="info-strip"><span>ⓘ</span><div><strong>Giới hạn diễn giải</strong><p>Mastery là ước lượng rule-based từ lịch sử gần đây, có làm trơn khi mẫu nhỏ và độ tin cậy tăng theo số lượt. MVP chưa triển khai mô hình IRT/BKT, chưa đo khả năng ghi nhớ bằng thí nghiệm kiểm soát và chưa đồng bộ dữ liệu nhiều thiết bị.</p></div></div>`;
}

function renderTutor() {
  const selectedSubject = window.tutorSubject || 'math';
  const subject = getSubject(selectedSubject);
  const selectedSkill = window.tutorSkill || '';
  return `${pageTitle('AI TUTOR','Gia sư đồng hành','Gia sư MVP dùng thư viện kiến thức và quy tắc gợi mở. Chưa kết nối mô hình AI bên ngoài.',`<span class="tag tag-demo">DEMO MODE</span>`)}<div class="tutor-layout"><section class="tutor-chat panel"><div class="tutor-chat-header"><div class="tutor-avatar">✳</div><div><strong>QUESTIFY Learning Assistant</strong><small><span class="online-dot"></span> Rule-based tutor · Đang hoạt động</small></div><span class="tag">LOCAL</span></div><div class="chat-stream" id="chat-stream"><div class="chat-message assistant"><div class="chat-bubble"><strong>Chào ${esc(state.profile.name)}!</strong><p>Tao có thể giúp bạn ôn lại kiến thức trong thư viện Toán, Vật lý và Hóa học. Hãy chọn môn, kỹ năng và mô tả chỗ bạn đang mắc.</p><div class="suggested-prompts"><button data-prompt="Giải thích quy tắc đạo hàm hàm hợp bằng ví dụ đơn giản">Giải thích bằng ví dụ</button><button data-prompt="Tôi thường nhầm công thức, giúp tôi kiểm tra cách chọn công thức">Kiểm tra công thức</button><button data-prompt="Hãy gợi ý các bước giải, chưa đưa đáp án ngay">Gợi ý từng bước</button></div></div><small>Thư viện kiến thức nội bộ</small></div>${lastTutorReply?`<div class="chat-message user"><div class="chat-bubble">${esc(lastTutorReply.question)}</div></div><div class="chat-message assistant"><div class="chat-bubble"><strong>${esc(lastTutorReply.title)}</strong><p>${esc(lastTutorReply.body)}</p></div><small>Rule-based response · Không phải AI tạo sinh</small></div>`:''}</div><form class="tutor-input-area" id="tutor-form"><textarea id="tutor-question" placeholder="Ví dụ: Vì sao khi đạo hàm sin(3x) phải nhân thêm 3?" rows="2"></textarea><button class="btn btn-primary" type="submit">Gửi câu hỏi ↑</button></form></section><aside class="tutor-side"><div class="panel tutor-context"><div class="eyebrow">LEARNING CONTEXT</div><h3>Chọn bối cảnh học</h3><label>Môn học</label><select id="tutor-subject">${subjects.map(item=>`<option value="${item.id}" ${selectedSubject===item.id?'selected':''}>${item.name}</option>`).join('')}</select><label>Kỹ năng liên quan</label><select id="tutor-skill"><option value="">Tự chọn kỹ năng gần nhất</option>${skills.filter(item=>item.subjectId===selectedSubject).map(item=>`<option value="${item.id}" ${selectedSkill===item.id?'selected':''}>${item.name}</option>`).join('')}</select><div class="context-divider"></div><div class="eyebrow">GUIDED LEARNING</div><ol class="tutor-steps"><li><span>01</span><div><strong>Xác định điểm vướng</strong><small>Khái niệm, công thức hay phép biến đổi?</small></div></li><li><span>02</span><div><strong>Gợi ý vừa đủ</strong><small>Không đưa đáp án ngay từ đầu.</small></div></li><li><span>03</span><div><strong>Tự giải thích lại</strong><small>Kiểm tra xem bạn đã hiểu bản chất chưa.</small></div></li></ol></div><div class="tutor-warning"><span>ⓘ</span><p><strong>Giới hạn hiện tại:</strong> Không có API AI. Câu trả lời được chọn từ các quy tắc và nội dung mẫu; câu hỏi ngoài thư viện có thể không được xử lý chính xác. Không nhập dữ liệu cá nhân nhạy cảm.</p></div></aside></div>`;
}

function renderProfile() {
  const level = levelFromXp(totalXp());
  return `${pageTitle('PROFILE & SETTINGS','Hồ sơ nhà thám hiểm','Quản lý dữ liệu học tập đang lưu cục bộ trên trình duyệt.')}<div class="profile-layout"><div class="panel profile-card"><div class="profile-banner"><div class="profile-avatar-large">${esc(initials(state.profile.name))}</div><div><div class="eyebrow">LEARNER PROFILE</div><h2>${esc(state.profile.name)}</h2><p>Explorer · Lớp ${esc(state.profile.grade)}</p></div><div class="profile-level-badge">LVL ${level.level}</div></div><form id="profile-form" class="profile-form"><div class="form-field"><label for="profile-name">Tên hiển thị</label><input id="profile-name" name="name" maxlength="32" value="${esc(state.profile.name)}" required></div><div class="form-field"><label for="profile-grade">Khối lớp</label><select id="profile-grade" name="grade"><option value="10" ${state.profile.grade==='10'?'selected':''}>Lớp 10</option><option value="11" ${state.profile.grade==='11'?'selected':''}>Lớp 11</option><option value="12" ${state.profile.grade==='12'?'selected':''}>Lớp 12</option></select></div><button class="btn btn-primary" type="submit">Lưu hồ sơ</button></form><div class="profile-xp-block"><div><span>TỔNG KINH NGHIỆM</span><strong>${totalXp()} XP</strong></div><div><span>LEVEL ${level.level}</span><b>${level.current}/${level.required} XP</b></div>${progressBar(level.progress)}</div></div>
    <div class="panel data-management"><div class="eyebrow">DATA MANAGEMENT</div><h2>Dữ liệu & quyền riêng tư</h2><p>Phiên bản MVP không tạo tài khoản, không gửi kết quả lên máy chủ và không đồng bộ đám mây. Dữ liệu nằm trong localStorage của trình duyệt hiện tại.</p><div class="data-action-row"><div><strong>Xuất dữ liệu học tập</strong><small>Tải xuống bản JSON gồm lịch sử làm bài, XP, ghi chú và lịch ôn.</small></div><button class="btn btn-soft" data-action="export-data">Xuất JSON ↗</button></div><div class="data-action-row"><div><strong>Nhập dữ liệu học tập</strong><small>Khôi phục từ tệp JSON QUESTIFY v1 đã xuất trước đó.</small></div><label class="btn btn-soft upload-btn">Chọn tệp<input type="file" id="import-file" accept="application/json" hidden></label></div><div class="data-action-row danger-row"><div><strong>Xóa dữ liệu demo</strong><small>Đặt lại hồ sơ, lượt làm bài, lỗi sai và XP trên thiết bị này.</small></div><button class="btn btn-danger" data-action="reset-data">Xóa dữ liệu</button></div></div></div><div class="privacy-note"><span>⛨</span><div><strong>Thiết kế cho người học THPT</strong><p>Không thu thập vị trí chính xác, không có bảng xếp hạng công khai và không phạt khi bỏ lỡ ngày học. Khi triển khai cho học sinh chưa thành niên, cần bổ sung cơ chế đồng ý, bảo vệ dữ liệu, xác thực và chính sách lưu trữ phù hợp.</p></div></div>`;
}

function render() {
  let content = '';
  if (currentRoute === 'dashboard') content = renderDashboard();
  else if (currentRoute === 'worlds') content = renderWorlds();
  else if (currentRoute.startsWith('subject:')) content = renderSubject(currentRoute.split(':')[1]);
  else if (currentRoute.startsWith('skill:')) content = renderSkill(currentRoute.split(':')[1]);
  else if (currentRoute === 'practice') content = renderPractice();
  else if (currentRoute === 'quests') content = renderQuests();
  else if (currentRoute === 'errors') content = renderErrors();
  else if (currentRoute === 'analytics') content = renderAnalytics();
  else if (currentRoute === 'tutor') content = renderTutor();
  else if (currentRoute === 'profile') content = renderProfile();
  app.innerHTML = renderShell(content);
  updateSaveIndicator(true);
}

function submitAnswer() {
  if (!session || session.answered || session.selected === null) return;
  const question = getQuestion(session.queue[session.index]);
  if (!question) return;
  const duration = Math.max(0, Math.round((Date.now() - session.questionStartedAt) / 1000));
  const result = recordAnswer(state, question, session.selected, duration, session.hintsUsed);
  session.answered = true;
  session.lastCorrect = result.correct;
  session.reviewed.push(question.id);
  if (result.correct) session.correct += 1;
  session.showSolution = false;
  save();
  render();
}
function nextQuestion() {
  if (!session) return;
  if (session.index >= session.queue.length - 1) {
    const prior = session;
    const completedIds = [...prior.queue];
    const correctCount = prior.correct;
    session = { ...prior, completedIds, correctCount, finished: true };
    render();
    return;
  }
  session.index += 1;
  session.selected = null;
  session.answered = false;
  session.hintsUsed = 0;
  session.showSolution = false;
  session.questionStartedAt = Date.now();
  render();
}
function repeatSession() {
  if (!session) return;
  const queue = session.completedIds || session.queue;
  startPractice(null, { mode: session.mode, subjectId: session.subjectId, questionIds: queue, shuffle: false });
}

app.addEventListener('click', event => {
  const route = event.target.closest('[data-route]');
  if (route) {
    navigate(route.dataset.route);
    return;
  }
  const action = event.target.closest('[data-action]');
  if (!action) return;
  const name = action.dataset.action;
  if (name === 'toggle-menu') document.querySelector('#sidebar')?.classList.toggle('open');
  if (name === 'start-recommended') {
    const recommendation = getAdaptiveRecommendation(state);
    if (recommendation) startPractice(recommendation.skill.id);
    else navigate('worlds');
  }
  if (name === 'practice-skill') startPractice(action.dataset.skill);
  if (name === 'diagnostic') startDiagnostic(action.dataset.subject);
  if (name === 'start-daily') {
    const daily = getDailyQuestProgress(state);
    if (daily.skillId) startPractice(daily.skillId);
    else navigate('worlds');
  }
  if (name === 'start-boss') startBossBattle();
  if (name === 'select-answer' && session && !session.answered) {
    session.selected = Number(action.dataset.index);
    render();
  }
  if (name === 'submit-answer') submitAnswer();
  if (name === 'next-question') nextQuestion();
  if (name === 'request-hint' && session && !session.answered) {
    const question = getQuestion(session.queue[session.index]);
    if (session.hintsUsed < question.hints.length) session.hintsUsed += 1;
    render();
  }
  if (name === 'show-solution' && session?.answered) {
    session.showSolution = !session.showSolution;
    render();
  }
  if (name === 'flag-question') {
    const question = getQuestion(session.queue[session.index]);
    updateErrorNote(state, question.id, { flagged: true, note: state.errorNotes[question.id]?.note || '', errorType: 'review' });
    save(); showToast('Đã thêm câu hỏi vào danh sách cần ôn.');
  }
  if (name === 'repeat-session') repeatSession();
  if (name === 'retry-question') startPractice(getQuestion(action.dataset.question).skillId, { questionIds: [action.dataset.question], shuffle: false });
  if (name === 'resolve-error') {
    updateErrorNote(state, action.dataset.question, { flagged: false });
    save(); render(); showToast('Đã đánh dấu hoàn tất ôn tập.');
  }
  if (name === 'export-data') { exportState(state); showToast('Đã tạo tệp xuất dữ liệu.'); }
  if (name === 'reset-data') {
    const accepted = window.confirm('Xóa toàn bộ dữ liệu QUESTIFY đang lưu trên trình duyệt này? Hành động này không thể hoàn tác.');
    if (accepted) { state = clearState(); session = null; save(); navigate('dashboard'); showToast('Đã đặt lại hồ sơ demo.'); }
  }
});

app.addEventListener('change', async event => {
  if (event.target.id === 'error-filter') { window.errorFilter = event.target.value; render(); }
  if (event.target.id === 'tutor-subject') { window.tutorSubject = event.target.value; window.tutorSkill = ''; render(); }
  if (event.target.id === 'tutor-skill') window.tutorSkill = event.target.value;
  if (event.target.id === 'import-file' && event.target.files?.[0]) {
    try {
      const imported = await importState(event.target.files[0]);
      const accepted = window.confirm('Nhập dữ liệu sẽ thay thế hồ sơ đang có. Bạn đã xuất bản sao dữ liệu hiện tại chưa?');
      if (accepted) { state = imported; save(); navigate('dashboard'); showToast('Nhập dữ liệu thành công.'); }
    } catch (error) { showToast(error.message || 'Không thể đọc tệp.', 'error'); }
    event.target.value = '';
  }
});

app.addEventListener('input', event => {
  if (event.target.matches('[data-note]')) {
    const id = event.target.dataset.note;
    updateErrorNote(state, id, { note: event.target.value });
    save();
  }
});

app.addEventListener('submit', event => {
  if (event.target.id === 'profile-form') {
    event.preventDefault();
    const form = new FormData(event.target);
    state = updateProfile(state, { name: String(form.get('name')).trim() || 'Nhà thám hiểm', grade: String(form.get('grade')) });
    save(); render(); showToast('Đã cập nhật hồ sơ.');
  }
  if (event.target.id === 'tutor-form') {
    event.preventDefault();
    const question = document.querySelector('#tutor-question')?.value || '';
    const subjectId = document.querySelector('#tutor-subject')?.value || 'math';
    const skillId = document.querySelector('#tutor-skill')?.value || null;
    lastTutorReply = { question, ...getTutorResponse(question, subjectId, skillId) };
    render();
    document.querySelector('#chat-stream')?.scrollTo({ top: 99999, behavior: 'smooth' });
  }
});

app.addEventListener('click', event => {
  const prompt = event.target.closest('[data-prompt]');
  if (prompt) {
    const input = document.querySelector('#tutor-question');
    if (input) { input.value = prompt.dataset.prompt; input.focus(); }
  }
});

// Preserve session state when a user refreshes the tab only for the durable learning record; an active question is intentionally not auto-submitted.
render();
