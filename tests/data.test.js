import test from 'node:test';
import assert from 'node:assert/strict';
import { subjects, skills, questions } from '../src/data.js';
import { createInitialState } from '../src/store.js';
import { getSkillStats, getSkillView, recordAnswer, getTotalXp, getAdaptiveRecommendation } from '../src/engine.js';

test('sample content has 3 subjects, 15 skills and 45 valid questions', () => {
  assert.equal(subjects.length, 3);
  assert.equal(skills.length, 15);
  assert.equal(questions.length, 45);
  for (const subject of subjects) assert.equal(skills.filter(skill => skill.subjectId === subject.id).length, 5);
  for (const question of questions) {
    assert.ok(skills.some(skill => skill.id === question.skillId));
    assert.ok(question.answer >= 0 && question.answer < question.options.length);
    assert.ok(question.explanation.length > 20);
    assert.equal(question.hints.length, 2);
  }
});

test('skill prerequisites point to existing skills and no self-reference', () => {
  const ids = new Set(skills.map(skill => skill.id));
  for (const skill of skills) {
    for (const prerequisite of skill.prerequisites) {
      assert.ok(ids.has(prerequisite));
      assert.notEqual(prerequisite, skill.id);
    }
  }
});

test('mastery is not awarded from a few easy answers or XP', () => {
  const state = createInitialState();
  for (let i = 0; i < 3; i += 1) recordAnswer(state, questions[i], questions[i].answer, 20);
  assert.notEqual(getSkillStats(state, 'm1').status, 'mastered');
  assert.equal(getSkillStats(state, 'm1').attempts, 3);
  assert.equal(getTotalXp(state), 24);
});

test('adaptive engine returns an available skill when no learning data exists', () => {
  const state = createInitialState();
  const recommendation = getAdaptiveRecommendation(state);
  assert.ok(recommendation);
  assert.ok(recommendation.skill.id);
});

test('a skill requires diverse evidence before it becomes mastered', () => {
  const state = createInitialState();
  const bank = questions.filter(question => question.skillId === 'm1');
  for (const question of [bank[0], bank[1], bank[2], bank[0], bank[1]]) recordAnswer(state, question, question.answer, 15);
  const stats = getSkillStats(state, 'm1');
  assert.equal(stats.status, 'mastered');
  assert.ok(stats.mastery >= 85);
  assert.equal(getSkillView(state, skills.find(skill => skill.id === 'm2')).status, 'available');
});

test('a repaired error earns XP once; XP is not mastery', () => {
  const state = createInitialState();
  const question = questions.find(item => item.id === 'm1q1');
  const wrongOption = question.answer === 0 ? 1 : 0;
  recordAnswer(state, question, wrongOption, 12);
  recordAnswer(state, question, question.answer, 12);
  const afterRepair = getTotalXp(state);
  assert.equal(afterRepair, 13);
  recordAnswer(state, question, question.answer, 10);
  assert.equal(getTotalXp(state), afterRepair);
  assert.notEqual(getSkillStats(state, 'm1').status, 'mastered');
});

test('tangent to ln(x) at x=e is y=x/e', () => {
  const question = questions.find(item => item.id === 'm3q3');
  assert.equal(question.answer, 1);
  assert.equal(question.options[question.answer], 'y = x/e');
});

test('hint usage is retained and reduces the strength of mastery evidence', () => {
  const state = createInitialState();
  const bank = questions.filter(question => question.skillId === 'm1');
  for (const question of [bank[0], bank[1], bank[2], bank[0], bank[1]]) recordAnswer(state, question, question.answer, 15, 2);
  assert.ok(state.attempts.every(attempt => attempt.hintCount === 2));
  assert.notEqual(getSkillStats(state, 'm1').status, 'mastered');
});
