export interface Resume {
  id: string;
  filename: string;
  uploadDate: string;
  fileSize: string;
  lastModified: string;
  content: ResumeContent;
}

export interface CustomSection {
  title: string;
  items: string[];
}

export interface ResumeContent {
  name: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  summary: string;
  experience: Experience[];
  education: Education[];
  skills: SkillCategory[];
  certifications: string[];
  customSections?: CustomSection[];
}

export interface Experience {
  title: string;
  company: string;
  location: string;
  dateRange: string;
  bullets: string[];
}

export interface Education {
  degree: string;
  university: string;
  location: string;
  year: string;
}

export interface SkillCategory {
  category: string;
  skills: string[];
}

export interface JobDescription {
  id: string;
  title: string;
  company: string;
  location: string;
  requirements: string[];
  responsibilities: string[];
  skills: string[];
  rawText: string;
  url?: string;
  companyProfile?: CompanyProfile;
}

export interface MatchResult {
  resumeId: string;
  score: number;
  skillsMatch: number;
  experienceMatch: number;
  keywordDensity: number;
  matchedSkills: string[];
  missingSkills: string[];
}

export interface Suggestion {
  id: string;
  section: string;
  experienceIndex?: number;
  bulletIndex?: number;
  originalText: string;
  suggestedText: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface TailoredResumeRecord {
  id: string;
  resume_name: string;
  candidate_name: string | null;
  job_title: string;
  company: string;
  job_location: string | null;
  score: number | null;
  resume_content: ResumeContent | null;
  job_description: JobDescription | null;
  accepted_suggestions: Suggestion[] | null;
  tailored_date: string;
  created_at: string;
}

export type AppView = 'home' | 'dashboard' | 'resume-review' | 'job-intake' | 'matching' | 'editor' | 'preview' | 'history' | 'pricing' | 'admin' | 'watchlist' | 'pipeline';

export interface TrackedCompany {
  id: string;
  user_id: string;
  company_name: string;
  career_page_url: string;
  role_keywords: string | null;
  last_scraped_at: string | null;
  created_at: string;
}

export interface DiscoveredJob {
  id: string;
  tracked_company_id: string;
  title: string;
  url: string;
  content_hash: string;
  raw_text: string | null;
  first_seen_at: string;
}

export interface CompanyProfile {
  id: string;
  company_url: string;
  company_name: string | null;
  mission: string | null;
  culture: string | null;
  products: string | null;
  extracted_at: string;
}

export type ApplicationStatus = 'saved' | 'applied' | 'interviewing' | 'offer' | 'rejected';

export interface Application {
  id: string;
  user_id: string;
  discovered_job_id: string | null;
  tailored_resume_id: string | null;
  company_name: string;
  job_title: string;
  job_url: string | null;
  status: ApplicationStatus;
  applied_at: string | null;
  notes: string | null;
  updated_at: string;
  created_at: string;
}
