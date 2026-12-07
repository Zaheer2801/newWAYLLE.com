import { JobDescription, ResumeContent, Suggestion } from '@/types/resume';

/**
 * Safe deterministic typo & spelling dictionary for technical resumes.
 * Only unambiguous misspellings are listed so domain jargon is never altered.
 */
const COMMON_TYPOS: Record<string, string> = {
  teh: 'the',
  recieve: 'receive',
  recieved: 'received',
  seperate: 'separate',
  seperated: 'separated',
  occured: 'occurred',
  managment: 'management',
  enviroment: 'environment',
  enviroments: 'environments',
  performace: 'performance',
  perfomance: 'performance',
  responsiblity: 'responsibility',
  responsiblities: 'responsibilities',
  exprience: 'experience',
  experiance: 'experience',
  exprienced: 'experienced',
  experianced: 'experienced',
  impemented: 'implemented',
  implemeted: 'implemented',
  develped: 'developed',
  developement: 'development',
  integraton: 'integration',
  colaborated: 'collaborated',
  collabrated: 'collaborated',
  maintanence: 'maintenance',
  maintainance: 'maintenance',
  scalabilty: 'scalability',
  architectedd: 'architected',
  optmized: 'optimized',
  optimzed: 'optimized',
  databse: 'database',
  databses: 'databases',
  applicaion: 'application',
  applicaton: 'application',
  documnetation: 'documentation',
  documentaton: 'documentation',
  infrastucture: 'infrastructure',
  authenticaion: 'authentication',
  authetication: 'authentication',
  depoyed: 'deployed',
  deployement: 'deployment',
  succesfully: 'successfully',
  sucessfully: 'successfully',
  independantly: 'independently',
  coordinted: 'coordinated',
  comunication: 'communication',
  analitics: 'analytics',
  algoritm: 'algorithm',
  algorithims: 'algorithms',
};

/**
 * Simple present->past verb normalization only for the leading word of ended roles.
 */
const PAST_ROLE_VERBS: Record<string, string> = {
  build: 'Built',
  building: 'Built',
  develop: 'Developed',
  developing: 'Developed',
  design: 'Designed',
  designing: 'Designed',
  create: 'Created',
  creating: 'Created',
  manage: 'Managed',
  managing: 'Managed',
  lead: 'Led',
  leading: 'Led',
  implement: 'Implemented',
  implementing: 'Implemented',
  improve: 'Improved',
  improving: 'Improved',
  reduce: 'Reduced',
  reducing: 'Reduced',
  maintain: 'Maintained',
  maintaining: 'Maintained',
  write: 'Wrote',
  writing: 'Wrote',
  ship: 'Shipped',
  shipping: 'Shipped',
  migrate: 'Migrated',
  migrating: 'Migrated',
};

/**
 * Evidence-backed terminology bridges: if the candidate already lists `pattern`
 * and the target JD expects `targetSkill`, bridge them cleanly without inventing experience.
 */
const SKILL_BRIDGES: Array<{ targetPattern: RegExp; matchPattern: RegExp; replacementLabel: string }> = [
  { targetPattern: /^sql$/i, matchPattern: /\b(postgres(?:ql)?|mysql|sqlite)\b/i, replacementLabel: '$1 (SQL)' },
  { targetPattern: /^kubernetes$/i, matchPattern: /\bk8s\b/i, replacementLabel: 'Kubernetes (k8s)' },
  { targetPattern: /^ci\/cd$/i, matchPattern: /\b(github actions|gitlab ci|jenkins|circleci)\b/i, replacementLabel: '$1 (CI/CD)' },
  { targetPattern: /^javascript$/i, matchPattern: /\bjs\b/i, replacementLabel: 'JavaScript' },
  { targetPattern: /^typescript$/i, matchPattern: /\bts\b/i, replacementLabel: 'TypeScript' },
  { targetPattern: /^react$/i, matchPattern: /\breact\.js\b/i, replacementLabel: 'React' },
  { targetPattern: /^node\.?js$/i, matchPattern: /\bnode\b(?!\.js)/i, replacementLabel: 'Node.js' },
  { targetPattern: /^aws$/i, matchPattern: /\bamazon web services\b/i, replacementLabel: 'AWS (Amazon Web Services)' },
  { targetPattern: /^rest(?:\s+apis?)?$/i, matchPattern: /\brestful\b/i, replacementLabel: 'REST' },
];

export interface ProofreadLineResult {
  text: string;
  changes: string[];
}

export interface ProofreadResumeResult {
  cleaned: ResumeContent;
  fixCount: number;
  fixSummary: string[];
}

function matchCase(source: string, target: string): string {
  if (source[0] && source[0] === source[0].toUpperCase()) {
    return target.charAt(0).toUpperCase() + target.slice(1);
  }
  return target;
}

/**
 * Deterministically cleans spacing, punctuation, spelling typos, and capitalization
 * with zero AI involvement so human phrasing remains completely intact.
 */
export function proofreadText(
  input: string,
  options: { enforcePastTenseOpener?: boolean; enforceSentenceEnd?: boolean } = {}
): ProofreadLineResult {
  if (!input) return { text: '', changes: [] };

  let text = input;
  const changes: string[] = [];

  // 1. Strip invisible/non-breaking spaces and collapse double whitespace
  const withoutNbsp = text.replace(/\u00A0/g, ' ').replace(/[ \t]+/g, ' ').trim();
  if (withoutNbsp !== text) {
    changes.push('Cleaned extra spaces');
    text = withoutNbsp;
  }

  // 2. Strip leading stray bullet glyph if pasted inside textarea
  const strippedBullet = text.replace(/^[•\-*▪◦]+\s+/, '');
  if (strippedBullet !== text) {
    changes.push('Removed duplicate bullet marker');
    text = strippedBullet;
  }

  // 3. Remove space before punctuation & duplicate punctuation marks
  const punctFixed = text
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/([,;:])([A-Za-z])/g, '$1 $2')
    .replace(/,,+/g, ',')
    .replace(/\.{2}(?!\.)/g, '.');
  if (punctFixed !== text) {
    changes.push('Fixed punctuation spacing');
    text = punctFixed;
  }

  // 4. Safe deterministic spelling fixes
  let typoFixedCount = 0;
  text = text.replace(/\b([A-Za-z]{3,})\b/g, (word) => {
    const replacement = COMMON_TYPOS[word.toLowerCase()];
    if (replacement) {
      typoFixedCount++;
      return matchCase(word, replacement);
    }
    return word;
  });
  if (typoFixedCount > 0) {
    changes.push(`Fixed ${typoFixedCount} spelling typo${typoFixedCount > 1 ? 's' : ''}`);
  }

  // 5. Capitalize sentence start (unless starting with lowercase brand like iOS/gRPC)
  if (/^[a-z]/.test(text) && !/^(iOS|macOS|gRPC|npm|eBay)\b/.test(text)) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
    changes.push('Capitalized sentence start');
  }

  // 6. Enforce past tense verb opener only on clearly ended jobs
  if (options.enforcePastTenseOpener) {
    const firstWordMatch = text.match(/^([A-Za-z]+)(\b.*)$/);
    if (firstWordMatch) {
      const lowerFirst = firstWordMatch[1].toLowerCase();
      const past = PAST_ROLE_VERBS[lowerFirst];
      if (past && past !== firstWordMatch[1]) {
        text = `${past}${firstWordMatch[2]}`;
        changes.push('Aligned past-role verb tense');
      }
    }
  }

  // 7. Optional period normalization for bullet sentences (>3 words without terminal punct)
  if (options.enforceSentenceEnd && text.split(/\s+/).length >= 4 && !/[.!?)]$/.test(text)) {
    text = `${text}.`;
    changes.push('Added missing period');
  }

  return { text, changes };
}

function isCurrentRole(dateRange: string): boolean {
  return /\b(present|current|now|ongoing)\b/i.test(dateRange || '');
}

/**
 * Deterministically proofreads an entire ResumeContent object (spacing, typos,
 * punctuation, capitalization, and ended-role opener tense) without altering voice.
 */
export function proofreadResume(content: ResumeContent): ProofreadResumeResult {
  let fixCount = 0;
  const summarySet = new Set<string>();

  const record = (res: ProofreadLineResult) => {
    if (res.changes.length > 0) {
      fixCount += res.changes.length;
      res.changes.forEach((c) => summarySet.add(c));
    }
    return res.text;
  };

  const summaryRes = proofreadText(content.summary, { enforceSentenceEnd: true });
  const cleanedSummary = record(summaryRes);

  const cleanedExperience = content.experience.map((exp) => {
    const pastRole = !isCurrentRole(exp.dateRange);
    return {
      ...exp,
      title: proofreadText(exp.title).text,
      company: proofreadText(exp.company).text,
      location: proofreadText(exp.location).text,
      bullets: exp.bullets.map((b) =>
        record(proofreadText(b, { enforcePastTenseOpener: pastRole, enforceSentenceEnd: true }))
      ),
    };
  });

  const cleanedSkills = content.skills.map((cat) => ({
    ...cat,
    category: proofreadText(cat.category).text,
    skills: [...new Set(cat.skills.map((s) => record(proofreadText(s))).filter(Boolean))],
  }));

  const cleanedCertifications = content.certifications.map((c) => record(proofreadText(c)));

  return {
    cleaned: {
      ...content,
      name: proofreadText(content.name).text,
      location: proofreadText(content.location).text,
      summary: cleanedSummary,
      experience: cleanedExperience,
      skills: cleanedSkills,
      certifications: cleanedCertifications,
    },
    fixCount,
    fixSummary: Array.from(summarySet),
  };
}

/**
 * Generates minimal, strictly human-voice surgical suggestions:
 * - Zero AI buzzwords or rewritten essays
 * - Cleans grammar/spacing/typos deterministically
 * - Applies only evidenced JD synonym bridges (e.g. Postgres -> PostgreSQL (SQL))
 */
export function buildSurgicalSuggestions(
  resume: ResumeContent,
  job: JobDescription
): Suggestion[] {
  const suggestions: Suggestion[] = [];
  const jdSkills = job.skills || [];

  const applySurgicalEdit = (raw: string, pastRole: boolean): string => {
    let edited = proofreadText(raw, {
      enforcePastTenseOpener: pastRole,
      enforceSentenceEnd: true,
    }).text;

    for (const bridge of SKILL_BRIDGES) {
      const jdNeedsTarget = jdSkills.some((s) => bridge.targetPattern.test(s.trim()));
      const alreadyHasExact = jdSkills.some(
        (s) => bridge.targetPattern.test(s.trim()) && new RegExp(`\\b${s.trim()}\\b`, 'i').test(edited)
      );
      if (jdNeedsTarget && !alreadyHasExact && bridge.matchPattern.test(edited)) {
        edited = edited.replace(bridge.matchPattern, bridge.replacementLabel);
      }
    }

    return edited;
  };

  if (resume.summary?.trim()) {
    const cleanSummary = applySurgicalEdit(resume.summary, false);
    if (cleanSummary !== resume.summary.trim()) {
      suggestions.push({
        id: 'sug-summary',
        section: 'summary',
        originalText: resume.summary,
        suggestedText: cleanSummary,
        status: 'pending',
      });
    }
  }

  resume.experience.forEach((exp, expIdx) => {
    const pastRole = !isCurrentRole(exp.dateRange);
    exp.bullets.forEach((bullet, bulletIdx) => {
      if (!bullet.trim()) return;
      const cleanBullet = applySurgicalEdit(bullet, pastRole);
      if (cleanBullet !== bullet.trim()) {
        suggestions.push({
          id: `sug-exp-${expIdx}-${bulletIdx}`,
          section: 'experience',
          experienceIndex: expIdx,
          bulletIndex: bulletIdx,
          originalText: bullet,
          suggestedText: cleanBullet,
          status: 'pending',
        });
      }
    });
  });

  // Fallback: if candidate text already had 0 typos and 0 synonym diffs, emit top 1 non-invasive proofed summary check so UI shows clean audit status
  if (suggestions.length === 0 && resume.summary?.trim()) {
    suggestions.push({
      id: 'sug-summary',
      section: 'summary',
      originalText: resume.summary,
      suggestedText: proofreadText(resume.summary, { enforceSentenceEnd: true }).text,
      status: 'pending',
    });
  }

  return suggestions;
}

/**
 * Reorders existing bullets inside each role and skills inside each category so
 * top JD requirements appear in the top third of the resume — changing zero words.
 */
export function reorderForJob(
  content: ResumeContent,
  job: JobDescription
): { reordered: ResumeContent; reorderedCount: number } {
  const keywords = [...(job.skills || []), ...(job.title || '').split(/\s+/)]
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length >= 2);

  const scoreText = (text: string): number => {
    const lower = text.toLowerCase();
    return keywords.reduce((acc, kw) => (lower.includes(kw) ? acc + 1 : acc), 0);
  };

  let reorderedCount = 0;

  const experience = content.experience.map((exp) => {
    const indexed = exp.bullets.map((b, idx) => ({ b, idx, score: scoreText(b) }));
    const sorted = [...indexed].sort((a, b) => b.score - a.score || a.idx - b.idx);
    const changed = sorted.some((item, i) => item.idx !== i);
    if (changed) reorderedCount++;
    return { ...exp, bullets: sorted.map((s) => s.b) };
  });

  const skills = content.skills.map((cat) => {
    const indexed = cat.skills.map((s, idx) => ({ s, idx, score: scoreText(s) }));
    const sorted = [...indexed].sort((a, b) => b.score - a.score || a.idx - b.idx);
    const changed = sorted.some((item, i) => item.idx !== i);
    if (changed) reorderedCount++;
    return { ...cat, skills: sorted.map((s) => s.s) };
  });

  return {
    reordered: { ...content, experience, skills },
    reorderedCount,
  };
}
