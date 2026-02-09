import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  User, Mail, Phone, MapPin, Linkedin, FileText, Briefcase,
  GraduationCap, Wrench, Award, Check, Pencil, ChevronDown, ChevronUp, Loader2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useApp } from '@/context/AppContext';
import { ResumeContent, Experience, Education, SkillCategory } from '@/types/resume';

function SectionCard({ title, icon: Icon, children, defaultOpen = true }: {
  title: string; icon: React.ElementType; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card className="overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between p-4 text-left hover:bg-accent/50 transition-colors"
      >
        <h3 className="flex items-center gap-2 text-lg font-semibold text-foreground">
          <Icon className="h-5 w-5 text-primary" /> {title}
        </h3>
        {open ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
      </button>
      {open && <div className="border-t px-4 pb-4 pt-3">{children}</div>}
    </Card>
  );
}

export default function ResumeReview() {
  const { pendingResumeData, pendingResumeFilename, confirmResumeUpload, setView } = useApp();
  const [content, setContent] = useState<ResumeContent | null>(pendingResumeData);
  const [resumeName, setResumeName] = useState(pendingResumeFilename || '');
  const [editingSection, setEditingSection] = useState<string | null>(null);

  if (!content) return null;

  const updateField = (field: keyof ResumeContent, value: any) => {
    setContent({ ...content, [field]: value });
  };

  const updateExperience = (idx: number, updates: Partial<Experience>) => {
    const exp = [...content.experience];
    exp[idx] = { ...exp[idx], ...updates };
    updateField('experience', exp);
  };

  const updateBullet = (expIdx: number, bulletIdx: number, value: string) => {
    const exp = [...content.experience];
    const bullets = [...exp[expIdx].bullets];
    bullets[bulletIdx] = value;
    exp[expIdx] = { ...exp[expIdx], bullets };
    updateField('experience', exp);
  };

  const updateEducation = (idx: number, updates: Partial<Education>) => {
    const edu = [...content.education];
    edu[idx] = { ...edu[idx], ...updates };
    updateField('education', edu);
  };

  const updateSkillCategory = (idx: number, updates: Partial<SkillCategory>) => {
    const skills = [...content.skills];
    skills[idx] = { ...skills[idx], ...updates };
    updateField('skills', skills);
  };

  const handleConfirm = () => {
    confirmResumeUpload(resumeName, content);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Review Extracted Resume</h1>
          <p className="mt-1 text-muted-foreground">Verify and edit each section before saving</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setView('dashboard')}>Cancel</Button>
          <Button onClick={handleConfirm} className="gap-2">
            <Check className="h-4 w-4" /> Confirm & Save
          </Button>
        </div>
      </div>

      {/* Resume Name */}
      <Card className="p-4">
        <label className="mb-2 block text-sm font-medium text-muted-foreground">Resume Name</label>
        <Input value={resumeName} onChange={(e) => setResumeName(e.target.value)} placeholder="My Resume" className="max-w-md" />
      </Card>

      {/* Contact Info */}
      <SectionCard title="Contact Information" icon={User}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Full Name</label>
            <Input value={content.name} onChange={(e) => updateField('name', e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Email</label>
            <Input value={content.email} onChange={(e) => updateField('email', e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Phone</label>
            <Input value={content.phone} onChange={(e) => updateField('phone', e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Location</label>
            <Input value={content.location} onChange={(e) => updateField('location', e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-muted-foreground">LinkedIn</label>
            <Input value={content.linkedin} onChange={(e) => updateField('linkedin', e.target.value)} />
          </div>
        </div>
      </SectionCard>

      {/* Summary */}
      <SectionCard title="Professional Summary" icon={FileText}>
        <Textarea
          value={content.summary}
          onChange={(e) => updateField('summary', e.target.value)}
          rows={4}
          className="resize-none"
        />
      </SectionCard>

      {/* Experience */}
      <SectionCard title={`Experience (${content.experience.length})`} icon={Briefcase}>
        <div className="space-y-6">
          {content.experience.map((exp, expIdx) => (
            <div key={expIdx} className="rounded-lg border bg-accent/30 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Job Title</label>
                  <Input value={exp.title} onChange={(e) => updateExperience(expIdx, { title: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Company</label>
                  <Input value={exp.company} onChange={(e) => updateExperience(expIdx, { company: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Location</label>
                  <Input value={exp.location} onChange={(e) => updateExperience(expIdx, { location: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Date Range</label>
                  <Input value={exp.dateRange} onChange={(e) => updateExperience(expIdx, { dateRange: e.target.value })} />
                </div>
              </div>
              <div className="mt-3">
                <label className="mb-1 block text-xs text-muted-foreground">Bullet Points</label>
                <div className="space-y-2">
                  {exp.bullets.map((bullet, bulletIdx) => (
                    <div key={bulletIdx} className="flex items-start gap-2">
                      <span className="mt-2.5 text-xs text-muted-foreground">•</span>
                      <Textarea
                        value={bullet}
                        onChange={(e) => updateBullet(expIdx, bulletIdx, e.target.value)}
                        rows={2}
                        className="flex-1 resize-none text-sm"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Education */}
      <SectionCard title={`Education (${content.education.length})`} icon={GraduationCap}>
        <div className="space-y-4">
          {content.education.map((edu, idx) => (
            <div key={idx} className="rounded-lg border bg-accent/30 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Degree</label>
                  <Input value={edu.degree} onChange={(e) => updateEducation(idx, { degree: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">University</label>
                  <Input value={edu.university} onChange={(e) => updateEducation(idx, { university: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Location</label>
                  <Input value={edu.location} onChange={(e) => updateEducation(idx, { location: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">Year</label>
                  <Input value={edu.year} onChange={(e) => updateEducation(idx, { year: e.target.value })} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Skills */}
      <SectionCard title={`Skills (${content.skills.length} categories)`} icon={Wrench}>
        <div className="space-y-4">
          {content.skills.map((cat, idx) => (
            <div key={idx} className="rounded-lg border bg-accent/30 p-3">
              <div className="mb-2">
                <label className="mb-1 block text-xs text-muted-foreground">Category</label>
                <Input value={cat.category} onChange={(e) => updateSkillCategory(idx, { category: e.target.value })} className="max-w-xs" />
              </div>
              <div className="flex flex-wrap gap-2">
                {cat.skills.map((skill, sIdx) => (
                  <Badge key={sIdx} variant="secondary" className="text-sm">{skill}</Badge>
                ))}
              </div>
              <div className="mt-2">
                <Input
                  placeholder="Edit skills (comma-separated)"
                  defaultValue={cat.skills.join(', ')}
                  onBlur={(e) => {
                    const skills = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
                    updateSkillCategory(idx, { skills });
                  }}
                  className="text-sm"
                />
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Certifications */}
      <SectionCard title={`Certifications (${content.certifications.length})`} icon={Award}>
        <Input
          defaultValue={content.certifications.join(', ')}
          onBlur={(e) => {
            const certs = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
            updateField('certifications', certs);
          }}
          placeholder="Certifications (comma-separated)"
        />
      </SectionCard>

      {/* Bottom Actions */}
      <div className="flex justify-end gap-3 pb-8">
        <Button variant="outline" onClick={() => setView('dashboard')}>Cancel</Button>
        <Button onClick={handleConfirm} size="lg" className="gap-2">
          <Check className="h-4 w-4" /> Confirm & Save Resume
        </Button>
      </div>
    </div>
  );
}
