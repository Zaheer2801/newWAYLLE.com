import { useState } from 'react';
import {
  User, Mail, Phone, MapPin, Linkedin, FileText, Briefcase,
  GraduationCap, Wrench, Award, Check, ChevronDown, ChevronUp, Plus, Minus, Layers, Sparkles, Loader2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useApp } from '@/context/AppContext';
import { ResumeContent, Experience, Education, SkillCategory, CustomSection } from '@/types/resume';
import { supabase } from '@/integrations/supabase/client';
import { getFunctionErrorMessage } from '@/lib/functionError';
import { toast } from 'sonner';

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
  const [content, setContent] = useState<ResumeContent | null>(pendingResumeData ? { ...pendingResumeData } : null);
  const [resumeName, setResumeName] = useState(pendingResumeFilename || '');
  const [rewritingBullet, setRewritingBullet] = useState<string | null>(null); // "expIdx-bulletIdx"

  if (!content) {
    return (
      <div className="mx-auto max-w-md text-center py-16 px-4 space-y-4">
        <h3 className="font-display text-xl font-bold text-foreground">No Resume Loaded for Review</h3>
        <p className="text-sm text-muted-foreground">Upload a PDF or DOCX from the Command Center to inspect and edit its sections.</p>
        <Button onClick={() => setView('dashboard')}>Back to Command Center</Button>
      </div>
    );
  }

  const updateField = (field: keyof ResumeContent, value: any) => {
    setContent({ ...content, [field]: value });
  };

  // Experience helpers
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
  const addBullet = (expIdx: number) => {
    const exp = [...content.experience];
    exp[expIdx] = { ...exp[expIdx], bullets: [...exp[expIdx].bullets, ''] };
    updateField('experience', exp);
  };
  const removeBullet = (expIdx: number, bulletIdx: number) => {
    const exp = [...content.experience];
    exp[expIdx] = { ...exp[expIdx], bullets: exp[expIdx].bullets.filter((_, i) => i !== bulletIdx) };
    updateField('experience', exp);
  };
  const addExperience = () => {
    updateField('experience', [...content.experience, { title: '', company: '', location: '', dateRange: '', bullets: [''] }]);
  };
  const removeExperience = (idx: number) => {
    updateField('experience', content.experience.filter((_, i) => i !== idx));
  };

  // Education helpers
  const updateEducation = (idx: number, updates: Partial<Education>) => {
    const edu = [...content.education];
    edu[idx] = { ...edu[idx], ...updates };
    updateField('education', edu);
  };
  const addEducation = () => {
    updateField('education', [...content.education, { degree: '', university: '', location: '', year: '' }]);
  };
  const removeEducation = (idx: number) => {
    updateField('education', content.education.filter((_, i) => i !== idx));
  };

  // Skills helpers
  const updateSkillCategory = (idx: number, updates: Partial<SkillCategory>) => {
    const skills = [...content.skills];
    skills[idx] = { ...skills[idx], ...updates };
    updateField('skills', skills);
  };
  const addSkillCategory = () => {
    updateField('skills', [...content.skills, { category: '', skills: [] }]);
  };
  const removeSkillCategory = (idx: number) => {
    updateField('skills', content.skills.filter((_, i) => i !== idx));
  };

  // Certification helpers
  const addCertification = () => {
    updateField('certifications', [...content.certifications, '']);
  };
  const removeCertification = (idx: number) => {
    updateField('certifications', content.certifications.filter((_, i) => i !== idx));
  };
  const updateCertification = (idx: number, value: string) => {
    const certs = [...content.certifications];
    certs[idx] = value;
    updateField('certifications', certs);
  };

  // Custom section helpers
  const customSections = content.customSections || [];
  const addCustomSection = () => {
    updateField('customSections', [...customSections, { title: '', items: [''] }]);
  };
  const removeCustomSection = (idx: number) => {
    updateField('customSections', customSections.filter((_, i) => i !== idx));
  };
  const updateCustomSectionTitle = (idx: number, title: string) => {
    const sections = [...customSections];
    sections[idx] = { ...sections[idx], title };
    updateField('customSections', sections);
  };
  const addCustomItem = (secIdx: number) => {
    const sections = [...customSections];
    sections[secIdx] = { ...sections[secIdx], items: [...sections[secIdx].items, ''] };
    updateField('customSections', sections);
  };
  const removeCustomItem = (secIdx: number, itemIdx: number) => {
    const sections = [...customSections];
    sections[secIdx] = { ...sections[secIdx], items: sections[secIdx].items.filter((_, i) => i !== itemIdx) };
    updateField('customSections', sections);
  };
  const updateCustomItem = (secIdx: number, itemIdx: number, value: string) => {
    const sections = [...customSections];
    const items = [...sections[secIdx].items];
    items[itemIdx] = value;
    sections[secIdx] = { ...sections[secIdx], items };
    updateField('customSections', sections);
  };

  const handleConfirm = () => {
    confirmResumeUpload(resumeName, content, 'dashboard');
  };

  const AddRemoveBtn = ({ onAdd, onRemove, showRemove = true, label = 'item' }: { onAdd?: () => void; onRemove?: () => void; showRemove?: boolean; label?: string }) => (
    <div className="flex gap-1">
      {showRemove && onRemove && (
        <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${label}`} className="h-7 w-7 text-destructive hover:text-destructive" onClick={onRemove}>
          <Minus className="h-4 w-4" />
        </Button>
      )}
      {onAdd && (
        <Button type="button" variant="ghost" size="icon" aria-label={`Add ${label}`} className="h-7 w-7 text-primary hover:text-primary" onClick={onAdd}>
          <Plus className="h-4 w-4" />
        </Button>
      )}
    </div>
  );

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
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-muted-foreground">Experience #{expIdx + 1}</span>
                <AddRemoveBtn onRemove={() => removeExperience(expIdx)} showRemove={content.experience.length > 1} label="experience entry" />
              </div>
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
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs text-muted-foreground">Bullet Points</label>
                  <AddRemoveBtn onAdd={() => addBullet(expIdx)} label="bullet point" />
                </div>
                <div className="space-y-2">
                  {exp.bullets.map((bullet, bulletIdx) => {
                    const bulletKey = `${expIdx}-${bulletIdx}`;
                    const isRewriting = rewritingBullet === bulletKey;
                    return (
                      <div key={bulletIdx} className="flex items-start gap-2">
                        <span className="mt-2.5 text-xs text-muted-foreground">•</span>
                        <Textarea
                          value={bullet}
                          onChange={(e) => updateBullet(expIdx, bulletIdx, e.target.value)}
                          rows={2}
                          className="flex-1 resize-none text-sm"
                        />
                        <div className="flex flex-col gap-1 mt-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                            title="Rewrite with AI"
                            aria-label="Rewrite bullet with AI"
                            disabled={isRewriting || !bullet.trim()}
                            onClick={async () => {
                              setRewritingBullet(bulletKey);
                              try {
                                const { data, error, response } = await supabase.functions.invoke('rewrite-bullet', {
                                  body: { bulletText: bullet }
                                });
                                if (error) throw new Error(await getFunctionErrorMessage(error, response));
                                if (data?.rewritten) {
                                  updateBullet(expIdx, bulletIdx, data.rewritten);
                                  toast.success('Bullet rewritten with AI');
                                }
                              } catch (err: any) {
                                toast.error(err?.message || 'Failed to rewrite bullet');
                              } finally {
                                setRewritingBullet(null);
                              }
                            }}
                          >
                            {isRewriting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                          </Button>
                          {exp.bullets.length > 1 && (
                            <Button type="button" variant="ghost" size="icon" aria-label="Remove bullet point" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => removeBullet(expIdx, bulletIdx)}>
                              <Minus className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="gap-1" onClick={addExperience}>
            <Plus className="h-4 w-4" /> Add Experience
          </Button>
        </div>
      </SectionCard>

      {/* Education */}
      <SectionCard title={`Education (${content.education.length})`} icon={GraduationCap}>
        <div className="space-y-4">
          {content.education.map((edu, idx) => (
            <div key={idx} className="rounded-lg border bg-accent/30 p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-muted-foreground">Education #{idx + 1}</span>
                <AddRemoveBtn onRemove={() => removeEducation(idx)} showRemove={content.education.length > 1} label="education entry" />
              </div>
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
          <Button type="button" variant="outline" size="sm" className="gap-1" onClick={addEducation}>
            <Plus className="h-4 w-4" /> Add Education
          </Button>
        </div>
      </SectionCard>

      {/* Skills */}
      <SectionCard title={`Skills (${content.skills.length} categories)`} icon={Wrench}>
        <div className="space-y-4">
          {content.skills.map((cat, idx) => (
            <div key={idx} className="rounded-lg border bg-accent/30 p-3">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs text-muted-foreground">Category</label>
                <AddRemoveBtn onRemove={() => removeSkillCategory(idx)} showRemove={content.skills.length > 1} label="skill category" />
              </div>
              <Input value={cat.category} onChange={(e) => updateSkillCategory(idx, { category: e.target.value })} className="max-w-xs mb-2" />
              <div className="flex flex-wrap gap-2 mb-2">
                {cat.skills.map((skill, sIdx) => (
                  <Badge key={sIdx} variant="secondary" className="text-sm">{skill}</Badge>
                ))}
              </div>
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
          ))}
          <Button type="button" variant="outline" size="sm" className="gap-1" onClick={addSkillCategory}>
            <Plus className="h-4 w-4" /> Add Skill Category
          </Button>
        </div>
      </SectionCard>

      {/* Certifications */}
      <SectionCard title={`Certifications (${content.certifications.length})`} icon={Award}>
        <div className="space-y-2">
          {content.certifications.map((cert, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <Input
                value={cert}
                onChange={(e) => updateCertification(idx, e.target.value)}
                placeholder="Certification name"
                className="flex-1"
              />
              <Button type="button" variant="ghost" size="icon" aria-label="Remove certification" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => removeCertification(idx)}>
                <Minus className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="gap-1" onClick={addCertification}>
            <Plus className="h-4 w-4" /> Add Certification
          </Button>
        </div>
      </SectionCard>

      {/* Custom Sections */}
      {customSections.map((section, secIdx) => (
        <SectionCard key={secIdx} title={section.title || 'Custom Section'} icon={Layers}>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex-1 mr-2">
                <label className="mb-1 block text-xs text-muted-foreground">Section Title</label>
                <Input value={section.title} onChange={(e) => updateCustomSectionTitle(secIdx, e.target.value)} placeholder="e.g. Projects, Languages, Awards" className="max-w-xs" />
              </div>
              <Button type="button" variant="ghost" size="icon" aria-label="Remove custom section" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => removeCustomSection(secIdx)}>
                <Minus className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-2">
              {section.items.map((item, itemIdx) => (
                <div key={itemIdx} className="flex items-start gap-2">
                  <span className="mt-2.5 text-xs text-muted-foreground">•</span>
                  <Textarea
                    value={item}
                    onChange={(e) => updateCustomItem(secIdx, itemIdx, e.target.value)}
                    rows={2}
                    className="flex-1 resize-none text-sm"
                    placeholder="Enter item..."
                  />
                  {section.items.length > 1 && (
                    <Button type="button" variant="ghost" size="icon" aria-label="Remove item" className="h-7 w-7 mt-1 text-destructive hover:text-destructive" onClick={() => removeCustomItem(secIdx, itemIdx)}>
                      <Minus className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => addCustomItem(secIdx)}>
                <Plus className="h-4 w-4" /> Add Item
              </Button>
            </div>
          </div>
        </SectionCard>
      ))}

      {/* Add Custom Section Button */}
      <Button type="button" variant="outline" className="w-full gap-2 border-dashed" onClick={addCustomSection}>
        <Plus className="h-4 w-4" /> Add Custom Section
      </Button>

      {/* Bottom Actions */}
      <div className="flex flex-wrap justify-end gap-3 pb-8">
        <Button variant="outline" onClick={() => setView('dashboard')}>Cancel</Button>
        <Button variant="outline" onClick={() => confirmResumeUpload(resumeName, content, 'dashboard')} className="gap-2">
          <Check className="h-4 w-4" /> Save to Library
        </Button>
        <Button onClick={() => confirmResumeUpload(resumeName, content, 'job-intake')} size="lg" className="gap-2 bg-[#7569DE] hover:bg-[#6558d3] text-white">
          <Sparkles className="h-4 w-4" /> Save & Tailor for Job
        </Button>
      </div>
    </div>
  );
}
