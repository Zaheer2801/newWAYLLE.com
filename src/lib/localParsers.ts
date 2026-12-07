import { JobDescription, ResumeContent } from '@/types/resume';

const KNOWN_SKILLS = [
  'TypeScript', 'JavaScript', 'React', 'Next.js', 'Node.js', 'Python', 'Go', 'Java', 'Rust',
  'SQL', 'PostgreSQL', 'MongoDB', 'Redis', 'GraphQL', 'REST', 'AWS', 'GCP', 'Azure',
  'Docker', 'Kubernetes', 'Terraform', 'CI/CD', 'Git', 'Tailwind CSS', 'CSS', 'HTML',
  'Figma', 'Product Strategy', 'System Design', 'Microservices', 'Machine Learning', 'AI',
  'LLM', 'Data Analysis', 'Agile', 'Scrum', 'Testing', 'Vitest', 'Playwright', 'Cypress',
];

const SECTION_HEADERS = {
  summary: /^(summary|professional summary|profile|about|objective)\b[:\s-]*$/i,
  experience: /^(experience|work experience|employment|professional experience|career history)\b[:\s-]*$/i,
  education: /^(education|academic background|academics)\b[:\s-]*$/i,
  skills: /^(skills|technical skills|core competencies|technologies|tools)\b[:\s-]*$/i,
  certifications: /^(certifications|certificates|licenses)\b[:\s-]*$/i,
};

function cleanLine(line: string): string {
  return line.replace(/\s+/g, ' ').trim();
}

function isBullet(line: string): boolean {
  return /^([•\-*▪◦]|\d+\.)\s+/.test(line);
}

function stripBullet(line: string): string {
  return line.replace(/^([•\-*▪◦]|\d+\.)\s+/, '').trim();
}

function detectSkillsInText(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (regex.test(lower) && !found.includes(skill)) {
      found.push(skill);
    }
  }
  return found;
}

function toTitleCase(slug: string): string {
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

/**
 * Parses raw extracted resume text into structured ResumeContent when running locally
 * without a live Supabase JWT.
 */
export function parseResumeLocally(rawText: string, fallbackName = 'Candidate'): ResumeContent {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n').map(cleanLine).filter(Boolean);

  const emailMatch = normalized.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = normalized.match(/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/);
  const linkedinMatch = normalized.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+/i);

  const firstCandidateLine = lines.find(
    (l) =>
      !l.includes('@') &&
      !/linkedin\.com/i.test(l) &&
      !/^\+?\d[\d\s().-]{7,}$/.test(l) &&
      l.split(' ').length <= 5 &&
      l.length >= 2 &&
      l.length <= 60
  );

  const locationLine = lines
    .slice(0, 8)
    .find((l) => /,\s*[A-Z]{2}\b|\bRemote\b|\b(New York|San Francisco|Austin|Seattle|Boston|Chicago|London|Toronto)\b/i.test(l));

  const sections: Record<keyof typeof SECTION_HEADERS, string[]> = {
    summary: [],
    experience: [],
    education: [],
    skills: [],
    certifications: [],
  };

  let activeSection: keyof typeof SECTION_HEADERS | null = null;
  for (const line of lines) {
    const matchedHeader = (Object.keys(SECTION_HEADERS) as Array<keyof typeof SECTION_HEADERS>).find((key) =>
      SECTION_HEADERS[key].test(line)
    );
    if (matchedHeader) {
      activeSection = matchedHeader;
      continue;
    }
    if (activeSection) {
      sections[activeSection].push(line);
    }
  }

  // Parse Experience
  const experience: ResumeContent['experience'] = [];
  const expLines = sections.experience.length > 0 ? sections.experience : lines.filter(isBullet);
  let currentExp: ResumeContent['experience'][number] | null = null;
  const datePattern = /\b(19|20)\d{2}\b.*?(present|current|(19|20)\d{2})|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}/i;

  for (const line of expLines) {
    if (isBullet(line)) {
      if (!currentExp) {
        currentExp = {
          title: 'Experience Highlight',
          company: 'Previous Organization',
          location: '',
          dateRange: '',
          bullets: [],
        };
      }
      currentExp.bullets.push(stripBullet(line));
    } else if (datePattern.test(line) || line.includes('|') || line.includes('—') || line.includes(' - ')) {
      if (currentExp && (currentExp.bullets.length > 0 || currentExp.company !== 'Previous Organization')) {
        experience.push(currentExp);
      }
      const dateMatch = line.match(datePattern);
      const dateRange = dateMatch ? dateMatch[0].trim() : '';
      const headerClean = dateMatch ? line.replace(dateMatch[0], '').replace(/[|•·]+$/g, '').trim() : line;
      const parts = headerClean.split(/\s*[|@—]\s*|\s+at\s+|\s+-\s+/i).filter(Boolean);
      currentExp = {
        title: parts[0] || headerClean || 'Role',
        company: parts[1] || 'Organization',
        location: parts[2] || '',
        dateRange,
        bullets: [],
      };
    } else if (!currentExp) {
      currentExp = {
        title: line,
        company: 'Organization',
        location: '',
        dateRange: '',
        bullets: [],
      };
    } else if (currentExp.company === 'Organization' && currentExp.bullets.length === 0) {
      currentExp.company = line;
    } else {
      currentExp.bullets.push(line);
    }
  }
  if (currentExp && (currentExp.bullets.length > 0 || currentExp.title)) {
    experience.push(currentExp);
  }

  // Parse Education
  const education: ResumeContent['education'] = [];
  if (sections.education.length > 0) {
    for (const line of sections.education) {
      const yr = line.match(/\b(19|20)\d{2}\b/)?.[0] || '';
      const parts = line.replace(yr, '').split(/\s*[|—,-]\s*/).filter(Boolean);
      education.push({
        degree: parts[0] || stripBullet(line),
        university: parts[1] || '',
        location: parts[2] || '',
        year: yr,
      });
    }
  }

  // Parse Skills
  const skillTokens = new Set<string>();
  const skillSource = sections.skills.length > 0 ? sections.skills.join(', ') : '';
  for (const token of skillSource.split(/[,•|;/]+/).map((s) => s.replace(/^[^:]+:\s*/, '').trim())) {
    if (token.length >= 2 && token.length <= 36) skillTokens.add(token);
  }
  for (const detected of detectSkillsInText(rawText)) {
    skillTokens.add(detected);
  }

  const skillsList = Array.from(skillTokens).slice(0, 24);
  const summaryText =
    sections.summary.join(' ') ||
    lines.slice(1, 5).find((l) => l.length > 45 && !isBullet(l)) ||
    'Experienced professional ready to drive measurable impact.';

  return {
    name: firstCandidateLine || fallbackName,
    email: emailMatch?.[0] || '',
    phone: phoneMatch?.[0] || '',
    location: locationLine || '',
    linkedin: linkedinMatch?.[0] || '',
    summary: summaryText,
    experience: experience.slice(0, 6),
    education: education.slice(0, 4),
    skills: skillsList.length > 0 ? [{ category: 'Core Skills', skills: skillsList }] : [],
    certifications: sections.certifications.map(stripBullet).slice(0, 6),
  };
}

/**
 * Parses a pasted job description or job posting URL into a structured JobDescription
 * in Local Demo Mode so matching & tailoring continue smoothly without an edge function call.
 */
export function parseJobLocally(textOrUrl: string): JobDescription {
  const trimmed = textOrUrl.trim();
  const urlMatch = trimmed.match(/https?:\/\/[^\s]+/i);
  const detectedUrl = urlMatch?.[0];

  // Pure URL fallback
  if (detectedUrl && trimmed.replace(detectedUrl, '').trim().length < 20) {
    try {
      const parsed = new URL(detectedUrl);
      const hostname = parsed.hostname.replace(/^www\./, '');
      const hostParts = hostname.split('.');
      const isAtsHost = /(greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|smartrecruiters\.com|myworkdayjobs\.com)$/i.test(hostname);
      const rawHost = isAtsHost
        ? parsed.pathname.split('/').filter(Boolean)[0] || hostParts[0]
        : ['jobs', 'careers', 'boards', 'apply'].includes(hostParts[0]) && hostParts.length > 2
          ? hostParts[1]
          : hostParts[0];
      const company = toTitleCase(rawHost || 'Target Company');
      const pathSegments = parsed.pathname.split('/').filter(Boolean);
      const roleSeg = [...pathSegments].reverse().find((seg) => seg.length > 3 && !/^\d+$/.test(seg) && !['jobs', 'careers', 'apply'].includes(seg.toLowerCase()));
      const title = roleSeg ? toTitleCase(roleSeg) : 'Software Engineer';

      return {
        id: `job-${Date.now()}`,
        title,
        company,
        location: 'Remote / Hybrid',
        requirements: [
          `Proven hands-on experience aligned with ${title} deliverables`,
          'Strong collaboration, ownership, and system thinking',
        ],
        responsibilities: [
          `Lead core product and technical execution for ${company}`,
          'Partner cross-functionally to ship high-reliability features',
        ],
        skills: ['TypeScript', 'React', 'System Design', 'Product Strategy', 'SQL'],
        rawText: trimmed,
        url: detectedUrl,
      };
    } catch {
      // fall through to text parser
    }
  }

  const lines = trimmed.split(/\r?\n/).map(cleanLine).filter(Boolean);
  let title = '';
  let company = '';
  let location = 'Not specified';

  for (const line of lines.slice(0, 8)) {
    const titleMatch = line.match(/^(?:role|position|title|job title)\s*[:-]\s*(.+)$/i);
    if (titleMatch && !title) title = titleMatch[1].trim();
    const companyMatch = line.match(/^(?:company|organization|employer)\s*[:-]\s*(.+)$/i);
    if (companyMatch && !company) company = companyMatch[1].trim();
    const locMatch = line.match(/^(?:location|office)\s*[:-]\s*(.+)$/i);
    if (locMatch) location = locMatch[1].trim();
  }

  if (!title && lines[0]) {
    const atSplit = lines[0].split(/\s+(?:at|@)\s+|\s+[|\-—]\s+/i);
    title = atSplit[0].slice(0, 80);
    if (!company && atSplit[1]) company = atSplit[1].slice(0, 60);
  }
  if (!company) {
    const compLine = lines.find((l) => /\b(Inc\.?|LLC|Labs|AI|Corp\.?|Systems|Tech)\b/i.test(l) && l !== title);
    company = compLine ? compLine.slice(0, 50) : 'Target Company';
  }
  if (location === 'Not specified') {
    const locLine = lines.slice(0, 10).find((l) => /\b(Remote|Hybrid|San Francisco|New York|Austin|Seattle|Boston|London)\b/i.test(l));
    if (locLine) location = locLine.slice(0, 60);
  }

  const bullets = lines.filter(isBullet).map(stripBullet);
  const requirements: string[] = [];
  const responsibilities: string[] = [];

  let mode: 'req' | 'resp' = 'resp';
  for (const line of lines) {
    if (/^(requirements|qualifications|what you bring|must have|minimum)/i.test(line)) {
      mode = 'req';
      continue;
    }
    if (/^(responsibilities|what you.?ll do|about the role|duties)/i.test(line)) {
      mode = 'resp';
      continue;
    }
    if (isBullet(line)) {
      const clean = stripBullet(line);
      if (mode === 'req') requirements.push(clean);
      else responsibilities.push(clean);
    }
  }

  if (requirements.length === 0) requirements.push(...bullets.slice(0, 4));
  if (responsibilities.length === 0) responsibilities.push(...bullets.slice(4, 8));

  const detectedSkills = detectSkillsInText(trimmed);

  return {
    id: `job-${Date.now()}`,
    title: title || 'Target Role',
    company,
    location,
    requirements: requirements.slice(0, 8),
    responsibilities: responsibilities.slice(0, 8),
    skills: detectedSkills.length > 0 ? detectedSkills : ['Communication', 'Problem Solving', 'Execution'],
    rawText: trimmed,
    url: detectedUrl,
  };
}

/**
 * Generates an authentic, role-specific cover letter locally in Local Demo Mode.
 */
export function generateLocalCoverLetter(resume: ResumeContent, job: JobDescription): string {
  const resumeSkills = new Set(resume.skills.flatMap((cat) => cat.skills.map((s) => s.toLowerCase())));
  const matchedSkills = (job.skills || []).filter((s) => resumeSkills.has(s.toLowerCase()));
  const highlightedSkills = (matchedSkills.length > 0 ? matchedSkills : job.skills.slice(0, 4)).join(', ') || 'cross-functional execution';

  const latestExp = resume.experience[0];
  const highlightBullet = latestExp?.bullets?.[0] || 'delivering measurable product and engineering outcomes';
  const expSentence = latestExp
    ? `Most recently as ${latestExp.title} at ${latestExp.company}, I focused on ${highlightBullet.charAt(0).toLowerCase() + highlightBullet.slice(1).replace(/\.$/, '')}.`
    : `Throughout my recent work, I have consistently focused on ${highlightBullet.charAt(0).toLowerCase() + highlightBullet.slice(1).replace(/\.$/, '')}.`;

  const candidateName = resume.name || 'Candidate';
  const contactFooter = [resume.email, resume.phone, resume.linkedin].filter(Boolean).join(' · ');

  return [
    `Hi ${job.company || 'Hiring'} Team,`,
    '',
    `I'm applying for the ${job.title} role at ${job.company}. Most of my day-to-day work has centered on ${highlightedSkills}, which overlaps closely with what your team is hiring for.`,
    '',
    `${expSentence} Focusing on practical execution around ${job.requirements?.[0] ? job.requirements[0].replace(/\.$/, '').toLowerCase() : highlightedSkills} is what drew me to this opening.`,
    '',
    `Happy to walk through any of my recent projects and see if my background helps the ${job.title} team at ${job.company}. Thanks for reading.`,
    '',
    'Best,',
    candidateName,
    ...(contactFooter ? [contactFooter] : []),
  ].join('\n');
}
