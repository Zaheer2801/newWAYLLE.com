import { describe, expect, it } from 'vitest';
import { generateLocalCoverLetter, parseJobLocally, parseResumeLocally } from './localParsers';

describe('localParsers', () => {
  it('extracts contact info, experience, and skills from raw resume text', () => {
    const sample = `
Alex Rivera
alex@example.com | (415) 555-0192 | San Francisco, CA
linkedin.com/in/alexrivera

SUMMARY
Product-focused engineer specializing in React and TypeScript web applications.

EXPERIENCE
Senior Frontend Engineer | Acme Labs | 2022 - Present
- Built a high-throughput TypeScript and React workflow studio used by 40k teams.
- Reduced bundle size by 32% with Vite code splitting.

SKILLS
TypeScript, React, Next.js, PostgreSQL, Tailwind CSS
`;
    const parsed = parseResumeLocally(sample, 'Fallback');
    expect(parsed.name).toBe('Alex Rivera');
    expect(parsed.email).toBe('alex@example.com');
    expect(parsed.phone).toBe('(415) 555-0192');
    expect(parsed.experience.length).toBeGreaterThanOrEqual(1);
    expect(parsed.experience[0].title).toContain('Senior Frontend Engineer');
    expect(parsed.experience[0].bullets.length).toBe(2);
    expect(parsed.skills[0].skills).toContain('TypeScript');
    expect(parsed.skills[0].skills).toContain('React');
  });

  it('parses job title, company, and skills from a job URL or pasted text', () => {
    const fromUrl = parseJobLocally('https://jobs.stripe.com/staff-frontend-engineer');
    expect(fromUrl.company.toLowerCase()).toContain('stripe');
    expect(fromUrl.title.toLowerCase()).toContain('staff frontend engineer');
    expect(fromUrl.url).toBe('https://jobs.stripe.com/staff-frontend-engineer');

    const fromText = parseJobLocally(`
Role: Founding Product Engineer
Company: Waylle AI
Location: Remote
Responsibilities:
- Own end-to-end React and TypeScript interfaces.
Requirements:
- 4+ years building with Node.js, PostgreSQL, and Tailwind CSS.
`);
    expect(fromText.title).toBe('Founding Product Engineer');
    expect(fromText.company).toBe('Waylle AI');
    expect(fromText.skills).toContain('TypeScript');
    expect(fromText.skills).toContain('Node.js');
    expect(fromText.requirements.length).toBe(1);
    expect(fromText.responsibilities.length).toBe(1);
  });

  it('generates a grounded cover letter referencing resume and job details', () => {
    const resume = parseResumeLocally(
      'Maya Chen\nmaya@example.com\nEXPERIENCE\nStaff Engineer | Linear | 2023 - Present\n- Led TypeScript workspace architecture.\nSKILLS\nTypeScript, React'
    );
    const job = parseJobLocally('Role: Principal Engineer\nCompany: Figma\nRequirements:\n- Deep TypeScript and React expertise.');
    const letter = generateLocalCoverLetter(resume, job);
    expect(letter).toContain('Principal Engineer');
    expect(letter).toContain('Figma');
    expect(letter).toContain('Maya Chen');
    expect(letter).toContain('TypeScript');
  });
});
