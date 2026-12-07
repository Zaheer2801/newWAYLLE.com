import { describe, expect, it } from 'vitest';
import { auditSuggestion, summarizeAuthenticity } from './authenticityAudit';
import type { JobDescription, Suggestion } from '@/types/resume';

const sampleJob: JobDescription = {
  id: 'job-1',
  title: 'Senior Frontend Engineer',
  company: 'Stripe',
  location: 'Remote',
  requirements: ['React', 'TypeScript', 'GraphQL'],
  responsibilities: ['Build UI'],
  skills: ['React', 'TypeScript', 'GraphQL'],
  rawText: 'React TypeScript GraphQL',
};

describe('authenticityAudit', () => {
  it('marks faithful keyword alignment without new numbers as verified', () => {
    const res = auditSuggestion(
      'Built web dashboards using React for enterprise clients.',
      'Built interactive web dashboards using React and TypeScript for enterprise clients.',
      sampleJob
    );
    expect(res.riskLevel).toBe('verified');
    expect(res.addedMetrics).toEqual([]);
    expect(res.gainedKeywords).toContain('TypeScript');
    expect(res.authenticityScore).toBeGreaterThanOrEqual(80);
    expect(res.aiCliches).toEqual([]);
    expect(res.humanVoiceScore).toBeGreaterThanOrEqual(80);
  });

  it('detects LLM buzzwords and trailing participial syntax tells', () => {
    const res = auditSuggestion(
      'Built React checkout flows.',
      'Spearheaded cutting-edge React checkout flows, ensuring seamless scalability, reliability, and performance.',
      sampleJob
    );
    expect(res.aiCliches).toContain('spearheaded');
    expect(res.aiCliches).toContain('cutting-edge');
    expect(res.aiSyntaxFlags.length).toBeGreaterThanOrEqual(1);
    expect(res.humanVoiceScore).toBeLessThan(res.authenticityScore);
  });

  it('flags newly introduced numeric metrics for candidate verification', () => {
    const res = auditSuggestion(
      'Improved checkout page loading speed.',
      'Improved checkout page loading speed by 42% using React.',
      sampleJob
    );
    expect(res.riskLevel).toBe('check-metrics');
    expect(res.addedMetrics).toContain('42%');
    expect(res.gainedKeywords).toContain('React');
  });

  it('summarizes authenticity across non-rejected suggestions', () => {
    const suggestions: Suggestion[] = [
      {
        id: 's1',
        section: 'experience',
        originalText: 'Developed APIs in Node.',
        suggestedText: 'Developed GraphQL APIs in Node.',
        status: 'accepted',
      },
      {
        id: 's2',
        section: 'experience',
        originalText: 'Led team.',
        suggestedText: 'Led team of 50 engineers to 99% growth.',
        status: 'rejected',
      },
    ];
    const summary = summarizeAuthenticity(suggestions, sampleJob);
    expect(summary.metricsFlagCount).toBe(0);
    expect(summary.keywordsGainedCount).toBe(1);
    expect(summary.averageScore).toBeGreaterThan(75);
  });
});
