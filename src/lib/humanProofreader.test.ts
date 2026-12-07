import { describe, expect, it } from 'vitest';
import { buildSurgicalSuggestions, proofreadResume, proofreadText, reorderForJob } from './humanProofreader';
import { calculateMatches } from '@/data/mockData';
import type { JobDescription, Resume, ResumeContent } from '@/types/resume';

const sampleJob: JobDescription = {
  id: 'job-1',
  title: 'Backend Engineer',
  company: 'Acme',
  location: 'Remote',
  requirements: ['SQL', 'Kubernetes', 'REST'],
  responsibilities: ['Build APIs'],
  skills: ['SQL', 'Kubernetes', 'REST'],
  rawText: 'SQL Kubernetes REST',
};

const sampleResume: ResumeContent = {
  name: 'Alex Rivera',
  email: 'alex@example.com',
  phone: '555-0100',
  location: 'Austin, TX',
  linkedin: '',
  summary: 'backend developer  exprienced in postgres,docker  and k8s.',
  experience: [
    {
      title: 'Software Engineer',
      company: 'Beta Co',
      location: 'Remote',
      dateRange: '2021 - 2023',
      bullets: [
        'organized team lunches every Friday',
        'building   restful APIs with postgres and   k8s clusters ',
      ],
    },
  ],
  education: [],
  skills: [{ category: 'Tech', skills: ['Figma', 'Kubernetes', 'SQL'] }],
  certifications: [],
};

describe('humanProofreader', () => {
  it('fixes double spaces, punctuation spacing, typos, and ended-role verb tense deterministically', () => {
    const res = proofreadText('building  restful APIs ,  exprienced with  databse ', {
      enforcePastTenseOpener: true,
      enforceSentenceEnd: true,
    });
    expect(res.text).toBe('Built restful APIs, experienced with database.');
    expect(res.changes.length).toBeGreaterThanOrEqual(3);
  });

  it('proofreads whole ResumeContent while preserving original voice', () => {
    const { cleaned, fixCount } = proofreadResume(sampleResume);
    expect(fixCount).toBeGreaterThan(0);
    expect(cleaned.summary).toContain('experienced');
    expect(cleaned.summary).not.toContain('  ');
    expect(cleaned.experience[0].bullets[1]).toMatch(/^Built /);
  });

  it('generates minimal surgical suggestions bridging evidenced JD terms without AI clichés', () => {
    const suggestions = buildSurgicalSuggestions(sampleResume, sampleJob);
    expect(suggestions.length).toBeGreaterThanOrEqual(1);
    const combined = suggestions.map((s) => s.suggestedText).join(' ');
    expect(combined).toContain('SQL');
    expect(combined).toContain('Kubernetes (k8s)');
    expect(combined).not.toMatch(/spearheaded|leveraged|synergized|results-driven/i);
  });

  it('reorders bullets and skills by JD relevance without changing a single word', () => {
    const { reordered, reorderedCount } = reorderForJob(sampleResume, sampleJob);
    expect(reorderedCount).toBeGreaterThan(0);
    expect(reordered.experience[0].bullets[0]).toContain('restful APIs');
    expect(reordered.skills[0].skills[0]).toBe('Kubernetes');
  });

  it('matches synonymous tech skills (postgres -> SQL, k8s -> Kubernetes, restful -> REST)', () => {
    const resumeObj: Resume = {
      id: 'res-syn-1',
      filename: 'alex',
      uploadDate: '2026-01-01',
      fileSize: '10 KB',
      lastModified: '2026-01-01',
      content: sampleResume,
    };
    const results = calculateMatches([resumeObj], sampleJob);
    expect(results[0].matchedSkills).toEqual(['SQL', 'Kubernetes', 'REST']);
    expect(results[0].skillsMatch).toBe(100);
  });
});
