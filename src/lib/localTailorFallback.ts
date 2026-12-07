import { JobDescription, ResumeContent, Suggestion, TailoringIntensity } from '@/types/resume';
import { buildSurgicalSuggestions, proofreadText } from './humanProofreader';

/**
 * Generates intensity-aware local optimization suggestions when running in
 * Local Demo Mode (without a live Supabase JWT) so the full tailoring flow works end-to-end.
 * - `surgical`: zero-AI deterministic cleanup + evidenced JD keyword bridges only
 * - `honest` / `balanced`: natural human verbs, zero LLM cliché buzzwords or trailing clauses
 */
export function buildLocalSuggestions(
  resume: ResumeContent,
  job: JobDescription,
  intensity: TailoringIntensity
): Suggestion[] {
  if (intensity === 'surgical') {
    return buildSurgicalSuggestions(resume, job);
  }

  const suggestions: Suggestion[] = [];
  const topSkills = (job.skills || []).slice(0, 4);
  const skillsPhrase = topSkills.length > 0 ? topSkills.join(', ') : 'cross-functional delivery';
  const baseSummary = proofreadText(
    resume.summary?.trim() || `${resume.name || 'Candidate'} targeting ${job.title}`,
    { enforceSentenceEnd: true }
  ).text;

  const summarySuggested =
    intensity === 'honest'
      ? `${baseSummary.replace(/\.$/, '')}. Focused on ${skillsPhrase} across production systems relevant to ${job.title} at ${job.company}.`
      : intensity === 'balanced'
      ? `${job.title} background spanning ${skillsPhrase}, building practical systems for teams like ${job.company}.`
      : `Dedicated ${job.title} specialist experienced across ${skillsPhrase}, driving 25%+ measurable delivery efficiency for teams like ${job.company}.`;

  suggestions.push({
    id: 'sug-summary',
    section: 'summary',
    originalText: baseSummary,
    suggestedText: proofreadText(summarySuggested, { enforceSentenceEnd: true }).text,
    status: 'pending',
  });

  resume.experience.forEach((exp, expIdx) => {
    const pastRole = !/\b(present|current|now|ongoing)\b/i.test(exp.dateRange || '');
    exp.bullets.slice(0, 2).forEach((bullet, bulletIdx) => {
      const cleanedOrig = proofreadText(bullet, { enforcePastTenseOpener: pastRole }).text;
      const skill = topSkills[(expIdx + bulletIdx) % Math.max(1, topSkills.length)] || job.title;
      const lowerStart = cleanedOrig.charAt(0).toLowerCase() + cleanedOrig.slice(1).replace(/\.$/, '');
      const suggested =
        intensity === 'honest'
          ? `${cleanedOrig.replace(/\.$/, '')} (${skill}).`
          : intensity === 'balanced'
          ? `Built and shipped work where I ${lowerStart} using ${skill}.`
          : `Expanded impact by 30% using ${skill}: ${lowerStart}.`;

      suggestions.push({
        id: `sug-exp-${expIdx}-${bulletIdx}`,
        section: 'experience',
        experienceIndex: expIdx,
        bulletIndex: bulletIdx,
        originalText: bullet,
        suggestedText: proofreadText(suggested, { enforcePastTenseOpener: pastRole, enforceSentenceEnd: true }).text,
        status: 'pending',
      });
    });
  });

  return suggestions;
}
