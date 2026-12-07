import { JobDescription, Suggestion } from '@/types/resume';

export interface SuggestionAudit {
  authenticityScore: number;
  humanVoiceScore: number;
  riskLevel: 'verified' | 'check-metrics' | 'heavy-rewrite';
  addedMetrics: string[];
  gainedKeywords: string[];
  aiCliches: string[];
  aiSyntaxFlags: string[];
}

const NUMBER_PATTERN = /\b\d+(?:\.\d+)?[%+]?(?!\w)/g;

const AI_CLICHE_PHRASES = [
  'spearheaded',
  'orchestrated',
  'leveraged',
  'synergized',
  'pioneered',
  'championed',
  'fostered',
  'harnessed',
  'revolutionized',
  'delved',
  'results-driven',
  'results-oriented',
  'proven track record',
  'dynamic environment',
  'fast-paced environment',
  'cutting-edge',
  'deep expertise',
  'scalable execution',
  'cross-functional synergy',
];

const TRAILING_PARTICIPIAL_CLAUSE = /,\s*(ensuring|resulting in|thereby|driving|enabling|boosting|fostering|maximizing)\b/i;
const TRIPLE_BUZZWORD_STACK = /\b[a-z]+,\s+[a-z]+,\s+and\s+(reliability|scalability|performance|efficiency|maintainability|innovation|excellence)\b/i;

function tokenizeWords(text: string): Set<string> {
  return new Set(
    (text || '')
      .toLowerCase()
      .replace(/[^a-z0-9+.#/\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2)
  );
}

/**
 * Audits a single resume suggestion against its original text and target job:
 * - Newly introduced numeric claims (anti-fabrication)
 * - Word retention ratio (anti-heavy-rewrite)
 * - LLM cliché phrases & synthetic trailing syntax clauses (anti-AI-trace)
 */
export function auditSuggestion(
  originalText: string,
  suggestedText: string,
  job?: JobDescription | null
): SuggestionAudit {
  const origNumbers = new Set((originalText.match(NUMBER_PATTERN) || []).map((n) => n.toLowerCase()));
  const sugNumbers = suggestedText.match(NUMBER_PATTERN) || [];
  const addedMetrics = [...new Set(sugNumbers.filter((n) => !origNumbers.has(n.toLowerCase())))];

  const origWords = tokenizeWords(originalText);
  const sugWords = tokenizeWords(suggestedText);

  let overlapCount = 0;
  for (const w of origWords) {
    if (sugWords.has(w)) overlapCount++;
  }
  const retentionRatio = origWords.size > 0 ? overlapCount / origWords.size : 1;

  const gainedKeywords: string[] = [];
  if (job?.skills) {
    const sugLower = suggestedText.toLowerCase();
    const origLower = originalText.toLowerCase();
    for (const skill of job.skills) {
      const s = skill.trim();
      if (!s) continue;
      const sl = s.toLowerCase();
      if (sugLower.includes(sl) && !origLower.includes(sl)) {
        gainedKeywords.push(s);
      }
    }
  }

  // Only flag clichés that were introduced by the edit (not already present in candidate's own original line)
  const sugLower = suggestedText.toLowerCase();
  const origLower = originalText.toLowerCase();
  const aiCliches = AI_CLICHE_PHRASES.filter(
    (phrase) => sugLower.includes(phrase) && !origLower.includes(phrase)
  );

  const aiSyntaxFlags: string[] = [];
  if (TRAILING_PARTICIPIAL_CLAUSE.test(suggestedText) && !TRAILING_PARTICIPIAL_CLAUSE.test(originalText)) {
    aiSyntaxFlags.push('trailing participial clause');
  }
  if (TRIPLE_BUZZWORD_STACK.test(suggestedText) && !TRIPLE_BUZZWORD_STACK.test(originalText)) {
    aiSyntaxFlags.push('rule-of-three buzzword stack');
  }

  let score = Math.round(55 + retentionRatio * 45);
  if (addedMetrics.length > 0) score -= Math.min(25, addedMetrics.length * 12);
  score = Math.max(30, Math.min(100, score));

  const aiPenalty = aiCliches.length * 14 + aiSyntaxFlags.length * 12;
  const humanVoiceScore = Math.max(20, Math.min(100, score - aiPenalty));

  const riskLevel: SuggestionAudit['riskLevel'] =
    addedMetrics.length > 0
      ? 'check-metrics'
      : retentionRatio < 0.35
      ? 'heavy-rewrite'
      : 'verified';

  return {
    authenticityScore: score,
    humanVoiceScore,
    riskLevel,
    addedMetrics,
    gainedKeywords,
    aiCliches,
    aiSyntaxFlags,
  };
}

/**
 * Computes an aggregate authenticity & human-voice summary across active suggestions,
 * including robotic bullet-length uniformity checks.
 */
export function summarizeAuthenticity(
  suggestions: Suggestion[],
  job?: JobDescription | null
): {
  averageScore: number;
  humanVoiceScore: number;
  metricsFlagCount: number;
  keywordsGainedCount: number;
  aiTraceCount: number;
  cadenceUniformityWarning: boolean;
} {
  const relevant = suggestions.filter((s) => s.status !== 'rejected');
  if (relevant.length === 0) {
    return {
      averageScore: 100,
      humanVoiceScore: 100,
      metricsFlagCount: 0,
      keywordsGainedCount: 0,
      aiTraceCount: 0,
      cadenceUniformityWarning: false,
    };
  }
  const audits = relevant.map((s) => auditSuggestion(s.originalText, s.suggestedText, job));
  const avg = Math.round(audits.reduce((sum, a) => sum + a.authenticityScore, 0) / audits.length);
  const humanAvg = Math.round(audits.reduce((sum, a) => sum + a.humanVoiceScore, 0) / audits.length);
  const metricsFlagCount = audits.filter((a) => a.addedMetrics.length > 0).length;
  const aiTraceCount = audits.filter((a) => a.aiCliches.length > 0 || a.aiSyntaxFlags.length > 0).length;
  const uniqueKeywords = new Set(audits.flatMap((a) => a.gainedKeywords));

  // Detect robotic uniform bullet lengths (e.g. >= 3 experience bullets all within +/- 2 words in 16..26 word range)
  const expLengths = relevant
    .filter((s) => s.section === 'experience')
    .map((s) => s.suggestedText.trim().split(/\s+/).filter(Boolean).length);
  let cadenceUniformityWarning = false;
  if (expLengths.length >= 3) {
    const min = Math.min(...expLengths);
    const max = Math.max(...expLengths);
    const mean = expLengths.reduce((a, b) => a + b, 0) / expLengths.length;
    if (max - min <= 3 && mean >= 15) {
      cadenceUniformityWarning = true;
    }
  }

  return {
    averageScore: avg,
    humanVoiceScore: cadenceUniformityWarning ? Math.max(20, humanAvg - 8) : humanAvg,
    metricsFlagCount,
    keywordsGainedCount: uniqueKeywords.size,
    aiTraceCount,
    cadenceUniformityWarning,
  };
}
