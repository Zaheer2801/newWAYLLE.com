import { Resume, JobDescription, MatchResult, Suggestion, ResumeContent } from '@/types/resume';

export const mockResumes: Resume[] = [
  {
    id: 'resume-1',
    filename: 'John_Smith_SWE_Resume.pdf',
    uploadDate: '2025-12-15',
    fileSize: '245 KB',
    lastModified: '2025-12-15',
    content: {
      name: 'John Smith',
      email: 'john.smith@email.com',
      phone: '(555) 123-4567',
      location: 'San Francisco, CA',
      linkedin: 'linkedin.com/in/johnsmith',
      summary: 'Software engineer with 5 years of experience in full-stack web development. Proficient in JavaScript, React, and Node.js. Passionate about building scalable applications.',
      experience: [
        {
          title: 'Senior Software Engineer',
          company: 'TechCorp Inc.',
          location: 'San Francisco, CA',
          dateRange: 'Jan 2022 - Present',
          bullets: [
            'Responsible for managing team projects and deliverables',
            'Worked on website redesign using React',
            'Fixed bugs and improved performance of existing applications',
            'Participated in code reviews and mentored junior developers',
          ],
        },
        {
          title: 'Software Engineer',
          company: 'StartupXYZ',
          location: 'San Jose, CA',
          dateRange: 'Jun 2019 - Dec 2021',
          bullets: [
            'Built features for the main product using JavaScript',
            'Helped with database design and optimization',
            'Worked with the QA team on testing',
          ],
        },
      ],
      education: [{ degree: 'B.S. Computer Science', university: 'UC Berkeley', location: 'Berkeley, CA', year: '2019' }],
      skills: [
        { category: 'Languages', skills: ['JavaScript', 'TypeScript', 'Python', 'SQL'] },
        { category: 'Frameworks', skills: ['React', 'Node.js', 'Express', 'Next.js'] },
        { category: 'Tools', skills: ['Git', 'Docker', 'AWS', 'PostgreSQL'] },
      ],
      certifications: ['AWS Certified Developer'],
    },
  },
  {
    id: 'resume-2',
    filename: 'Sarah_PM_Resume.pdf',
    uploadDate: '2025-11-20',
    fileSize: '198 KB',
    lastModified: '2025-11-20',
    content: {
      name: 'Sarah Johnson',
      email: 'sarah.j@email.com',
      phone: '(555) 987-6543',
      location: 'New York, NY',
      linkedin: 'linkedin.com/in/sarahj',
      summary: 'Product manager with experience in agile methodologies. Managed multiple product launches and cross-functional teams.',
      experience: [
        {
          title: 'Senior Product Manager',
          company: 'BigTech Co.',
          location: 'New York, NY',
          dateRange: 'Mar 2021 - Present',
          bullets: [
            'Managed product roadmap for B2B SaaS platform',
            'Conducted user research and gathered requirements',
            'Coordinated with engineering and design teams',
            'Responsible for quarterly planning and OKRs',
          ],
        },
      ],
      education: [{ degree: 'MBA', university: 'Columbia Business School', location: 'New York, NY', year: '2020' }],
      skills: [
        { category: 'Product', skills: ['Agile', 'Scrum', 'JIRA', 'Roadmapping'] },
        { category: 'Analytics', skills: ['SQL', 'Tableau', 'Google Analytics', 'A/B Testing'] },
      ],
      certifications: ['Certified Scrum Product Owner'],
    },
  },
  {
    id: 'resume-3',
    filename: 'Mike_Marketing_Resume.pdf',
    uploadDate: '2025-10-05',
    fileSize: '312 KB',
    lastModified: '2025-10-10',
    content: {
      name: 'Mike Chen',
      email: 'mike.chen@email.com',
      phone: '(555) 456-7890',
      location: 'Austin, TX',
      linkedin: 'linkedin.com/in/mikechen',
      summary: 'Digital marketing specialist with focus on SEO and content strategy. Increased organic traffic by 200% at previous company.',
      experience: [
        {
          title: 'Digital Marketing Manager',
          company: 'GrowthHub',
          location: 'Austin, TX',
          dateRange: 'Feb 2020 - Present',
          bullets: [
            'Managed SEO strategy and content calendar',
            'Ran paid advertising campaigns on Google and Facebook',
            'Analyzed marketing metrics and created reports',
            'Worked with sales team on lead generation',
          ],
        },
      ],
      education: [{ degree: 'B.A. Marketing', university: 'UT Austin', location: 'Austin, TX', year: '2018' }],
      skills: [
        { category: 'Marketing', skills: ['SEO', 'SEM', 'Content Marketing', 'Email Marketing'] },
        { category: 'Tools', skills: ['Google Analytics', 'HubSpot', 'Mailchimp', 'Ahrefs'] },
      ],
      certifications: ['Google Ads Certified', 'HubSpot Inbound Marketing'],
    },
  },
];

export const mockJobDescription: JobDescription = {
  id: 'job-1',
  title: 'Senior Software Engineer',
  company: 'InnovateTech',
  location: 'San Francisco, CA (Remote)',
  requirements: [
    '5+ years of software engineering experience',
    'Strong proficiency in React and TypeScript',
    'Experience with cloud services (AWS or GCP)',
    'Excellent communication and leadership skills',
    'Experience with CI/CD pipelines',
  ],
  responsibilities: [
    'Lead development of customer-facing web applications',
    'Architect scalable and maintainable front-end systems',
    'Mentor junior engineers and conduct code reviews',
    'Collaborate with product and design teams',
    'Drive technical decisions and best practices',
  ],
  skills: ['React', 'TypeScript', 'Node.js', 'AWS', 'Docker', 'PostgreSQL', 'CI/CD', 'Git', 'REST APIs', 'GraphQL', 'Agile', 'Leadership'],
  rawText: `Senior Software Engineer at InnovateTech

Location: San Francisco, CA (Remote)

We are looking for a Senior Software Engineer to lead development of our customer-facing web applications. You will architect scalable systems, mentor junior engineers, and drive technical decisions.

Requirements:
- 5+ years of software engineering experience
- Strong proficiency in React and TypeScript
- Experience with cloud services (AWS or GCP)
- Excellent communication and leadership skills
- Experience with CI/CD pipelines

Skills: React, TypeScript, Node.js, AWS, Docker, PostgreSQL, GraphQL`,
};

const SKILL_SYNONYM_GROUPS: string[][] = [
  ['sql', 'postgresql', 'postgres', 'mysql', 'sqlite'],
  ['kubernetes', 'k8s'],
  ['ci/cd', 'github actions', 'gitlab ci', 'jenkins', 'circleci'],
  ['javascript', 'js'],
  ['typescript', 'ts'],
  ['react', 'react.js', 'reactjs'],
  ['next.js', 'nextjs'],
  ['node.js', 'nodejs', 'node'],
  ['aws', 'amazon web services'],
  ['rest', 'restful', 'rest api', 'rest apis'],
  ['machine learning', 'ml'],
  ['ai', 'llm', 'llms', 'large language models'],
];

function skillMatchesText(resumeText: string, rawSkill: string, normalize: (t: string) => string): boolean {
  const normSkill = normalize(rawSkill);
  if (!normSkill) return false;
  if (resumeText.includes(normSkill)) return true;

  const group = SKILL_SYNONYM_GROUPS.find((g) => g.some((alias) => normalize(alias) === normSkill));
  if (group) {
    return group.some((alias) => {
      const escaped = normalize(alias).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(resumeText);
    });
  }
  return false;
}

export function calculateMatches(resumes: Resume[], job: JobDescription): MatchResult[] {
  // Normalize text for matching - handles multi-word skills, synonyms, and case
  const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9\s/+.#-]/g, '').trim();

  return resumes
    .map((resume) => {
      const resumeText = normalize([
        resume.content.summary,
        ...resume.content.experience.flatMap((e) => [e.title, e.company, ...e.bullets]),
        ...resume.content.skills.flatMap((s) => s.skills),
        ...resume.content.certifications,
        ...resume.content.education.map((e) => `${e.degree} ${e.university}`),
      ].join(' '));

      // Skills matching - case insensitive + synonym/evidence aware
      const matchedSkills = job.skills.filter((s) => skillMatchesText(resumeText, s, normalize));
      const missingSkills = job.skills.filter((s) => !skillMatchesText(resumeText, s, normalize));
      const skillsMatch = job.skills.length > 0 ? Math.round((matchedSkills.length / job.skills.length) * 100) : 0;

      // Experience match - compare job title words against resume titles dynamically
      const jobTitleWords = normalize(job.title).split(/\s+/).filter(w => w.length > 2);
      const resumeTitles = resume.content.experience.map(e => normalize(e.title));
      const titleMatchCount = jobTitleWords.filter(w => resumeTitles.some(t => t.includes(w))).length;
      const experienceMatch = jobTitleWords.length > 0
        ? Math.round((titleMatchCount / jobTitleWords.length) * 100)
        : 50;

      // Keyword density - match requirement phrases and responsibilities
      const allRequirements = [...(job.requirements || []), ...(job.responsibilities || [])];
      const significantWords = allRequirements
        .join(' ')
        .split(/\s+/)
        .map(w => normalize(w))
        .filter(w => w.length > 3); // skip short words like "and", "the", "or"
      const matchedWords = significantWords.filter(w => resumeText.includes(w));
      const keywordDensity = significantWords.length > 0
        ? Math.round((matchedWords.length / significantWords.length) * 100)
        : 0;

      const score = Math.round(skillsMatch * 0.4 + experienceMatch * 0.35 + keywordDensity * 0.25);

      return { resumeId: resume.id, score, skillsMatch, experienceMatch, keywordDensity, matchedSkills, missingSkills };
    })
    .sort((a, b) => b.score - a.score);
}

export function generateMockSuggestions(resume: ResumeContent): Suggestion[] {
  const suggestions: Suggestion[] = [];
  const summaryOptimized = `Results-driven Software Engineer with 5+ years of experience building scalable, high-performance web applications using React, TypeScript, and Node.js. Proven track record of leading cross-functional teams and delivering customer-facing products that drive measurable business impact.`;

  suggestions.push({
    id: 'sug-summary',
    section: 'summary',
    originalText: resume.summary,
    suggestedText: summaryOptimized,
    status: 'pending',
  });

  const bulletOptimizations: Record<string, string> = {
    'Responsible for managing team projects and deliverables': 'Led cross-functional team of 8 engineers, delivering 3 major product releases on time and 15% under budget',
    'Worked on website redesign using React': 'Architected and deployed scalable React application serving 50K+ daily active users, improving page load times by 40%',
    'Fixed bugs and improved performance of existing applications': 'Reduced application error rate by 65% and improved API response times by 30% through systematic debugging and performance optimization',
    'Participated in code reviews and mentored junior developers': 'Conducted 200+ code reviews and mentored 4 junior developers, resulting in 25% faster onboarding and improved code quality metrics',
    'Built features for the main product using JavaScript': 'Developed 15+ customer-facing features using JavaScript and React, contributing to a 20% increase in user engagement',
    'Helped with database design and optimization': 'Designed and optimized PostgreSQL database schemas, reducing query execution time by 50% for critical workflows',
    'Worked with the QA team on testing': 'Implemented comprehensive testing strategy with 90% code coverage, reducing production bugs by 40%',
  };

  resume.experience.forEach((exp, expIdx) => {
    exp.bullets.forEach((bullet, bulletIdx) => {
      const optimized = bulletOptimizations[bullet];
      if (optimized) {
        suggestions.push({
          id: `sug-exp-${expIdx}-${bulletIdx}`,
          section: 'experience',
          experienceIndex: expIdx,
          bulletIndex: bulletIdx,
          originalText: bullet,
          suggestedText: optimized,
          status: 'pending',
        });
      }
    });
  });

  return suggestions;
}
