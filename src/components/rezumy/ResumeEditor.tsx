import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, X, Undo, CheckCheck, RotateCcw, Eye, FileText, Pencil, Download, Plus, Minus, Briefcase, GraduationCap, Wrench, Award, Layers, ShieldCheck, AlertTriangle, Sparkles, SpellCheck2, ArrowUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/hooks/use-toast';
import { Suggestion, ResumeContent, Experience, Education, SkillCategory, CustomSection, JobDescription, TailoringIntensity } from '@/types/resume';
import { auditSuggestion } from '@/lib/authenticityAudit';
import { proofreadResume, reorderForJob } from '@/lib/humanProofreader';
import ScorePanel from './ScorePanel';
import TailoringStepper from './TailoringStepper';

const INTENSITY_MODES: Array<{ id: TailoringIntensity; label: string; desc: string }> = [
  { id: 'surgical', label: 'Human Surgical', desc: '0 AI rewrite — proofread + evidenced JD keyword bridges only' },
  { id: 'honest', label: 'Strict Honest', desc: 'Zero new claims or numbers' },
  { id: 'balanced', label: 'Balanced ATS', desc: 'Natural JD keyword fit' },
  { id: 'aggressive', label: 'Aggressive Boost', desc: 'Maximum keyword density' },
];

function SuggestionLine({ suggestion, job, onAccept, onReject, onUndo, onEdit }: {
  suggestion: Suggestion;
  job?: JobDescription | null;
  onAccept: () => void;
  onReject: () => void;
  onUndo: () => void;
  onEdit: (text: string) => void;
}) {
  const isPending = suggestion.status === 'pending';
  const isAccepted = suggestion.status === 'accepted';
  const isRejected = suggestion.status === 'rejected';
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(suggestion.suggestedText);
  const audit = auditSuggestion(suggestion.originalText, suggestion.suggestedText, job);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-lg p-4 ${
        isAccepted ? 'suggestion-accepted' : isRejected ? 'suggestion-rejected' : 'suggestion-pending'
      }`}
    >
      {(isPending || isRejected) && (
        <p className={`text-sm ${isRejected ? 'text-foreground' : 'line-through text-muted-foreground'}`}>
          {suggestion.originalText}
        </p>
      )}
      {editing ? (
        <div className="mt-2 space-y-2">
          <Textarea
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            className="min-h-[80px] text-sm"
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => { onEdit(editText); setEditing(false); }} className="h-7 gap-1 text-xs">
              <Check className="h-3 w-3" /> Save
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setEditText(suggestion.suggestedText); setEditing(false); }} className="h-7 text-xs">
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <>
          {(isPending || isAccepted) && (
            <p className={`text-sm ${isAccepted ? 'font-medium text-foreground' : 'mt-2 text-success'}`}>
              {isAccepted ? '' : '→ '}{suggestion.suggestedText}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {audit.riskLevel === 'verified' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#9ECB45]/15 px-2 py-0.5 text-[10px] font-semibold text-[#5d801c] dark:text-[#9ECB45]">
                <ShieldCheck className="h-3 w-3" /> Verified Factual ({audit.authenticityScore}%)
              </span>
            ) : audit.riskLevel === 'check-metrics' ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFA046]/15 px-2 py-0.5 text-[10px] font-semibold text-[#b55e0d] dark:text-[#FFA046]">
                <AlertTriangle className="h-3 w-3" /> Verify added metrics: {audit.addedMetrics.join(', ')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#7569DE]/15 px-2 py-0.5 text-[10px] font-semibold text-[#7569DE]">
                Heavy Rewrite ({audit.authenticityScore}% overlap)
              </span>
            )}
            {audit.gainedKeywords.slice(0, 3).map((kw) => (
              <span key={kw} className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                +{kw}
              </span>
            ))}
            {audit.aiCliches.length === 0 && audit.aiSyntaxFlags.length === 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                Human Voice Clean
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                AI Tell: {audit.aiCliches[0] || audit.aiSyntaxFlags[0]}
              </span>
            )}
          </div>
          <div className="mt-2 flex gap-2">
            {isPending && (
              <>
                <Button size="sm" variant="outline" onClick={onAccept} className="h-7 gap-1 text-xs text-success hover:bg-success/10">
                  <Check className="h-3 w-3" /> Accept
                </Button>
                <Button size="sm" variant="outline" onClick={onReject} className="h-7 gap-1 text-xs text-destructive hover:bg-destructive/10">
                  <X className="h-3 w-3" /> Reject
                </Button>
                <Button size="sm" variant="outline" onClick={() => { setEditText(suggestion.suggestedText); setEditing(true); }} className="h-7 gap-1 text-xs text-primary hover:bg-primary/10">
                  <Pencil className="h-3 w-3" /> Edit
                </Button>
              </>
            )}
            {!isPending && (
              <>
                <Button size="sm" variant="ghost" onClick={onUndo} className="h-7 gap-1 text-xs">
                  <Undo className="h-3 w-3" /> Undo
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setEditText(suggestion.suggestedText); setEditing(true); }} className="h-7 gap-1 text-xs text-primary">
                  <Pencil className="h-3 w-3" /> Edit
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </motion.div>
  );
}

function AddRemoveBtn({ onAdd, onRemove, showRemove = true, label = 'item' }: { onAdd?: () => void; onRemove?: () => void; showRemove?: boolean; label?: string }) {
  return (
    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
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
}

export default function ResumeEditor() {
  const { getSelectedResume, selectedResumeId, updateResumeContent, suggestions, acceptSuggestion, rejectSuggestion, editSuggestion, acceptAll, resetSuggestions, setView, isAiLoading, currentJob, tailoringIntensity, setTailoringIntensity, generateOptimizations } = useApp();
  const { toast } = useToast();
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const resume = getSelectedResume();

  const handleModeRegenerate = async (mode: TailoringIntensity) => {
    setTailoringIntensity(mode);
    const res = await generateOptimizations(undefined, mode);
    if (!res.ok) {
      toast({ title: 'Could not regenerate', description: res.error || 'Try again.', variant: 'destructive' });
    } else {
      toast({ title: `Regenerated in ${INTENSITY_MODES.find((m) => m.id === mode)?.label} mode` });
    }
  };

  if (!resume) {
    return (
      <div className="mx-auto max-w-md text-center py-16 space-y-4">
        <h3 className="text-xl font-bold text-foreground">No Resume Selected</h3>
        <p className="text-sm text-muted-foreground">Please select a resume from your library to edit and optimize.</p>
        <Button onClick={() => setView('dashboard')}>Back to Resume Library</Button>
      </div>
    );
  }

  if (isAiLoading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-lg font-medium text-foreground">Generating tailored suggestions...</p>
        <p className="text-sm text-muted-foreground">Analyzing your resume against the job description</p>
      </div>
    );
  }

  const content = resume.content;

  const updateContent = (updated: ResumeContent) => {
    if (selectedResumeId) updateResumeContent(selectedResumeId, updated);
  };

  // Bullet helpers
  const addBullet = (expIdx: number) => {
    const exp = [...content.experience];
    exp[expIdx] = { ...exp[expIdx], bullets: [...exp[expIdx].bullets, ''] };
    updateContent({ ...content, experience: exp });
  };
  const removeBullet = (expIdx: number, bulletIdx: number) => {
    const exp = [...content.experience];
    exp[expIdx] = { ...exp[expIdx], bullets: exp[expIdx].bullets.filter((_, i) => i !== bulletIdx) };
    updateContent({ ...content, experience: exp });
  };
  const addExperience = () => {
    updateContent({ ...content, experience: [...content.experience, { title: '', company: '', location: '', dateRange: '', bullets: [''] }] });
  };
  const removeExperience = (idx: number) => {
    updateContent({ ...content, experience: content.experience.filter((_, i) => i !== idx) });
  };

  // Education helpers
  const addEducation = () => {
    updateContent({ ...content, education: [...content.education, { degree: '', university: '', location: '', year: '' }] });
  };
  const removeEducation = (idx: number) => {
    updateContent({ ...content, education: content.education.filter((_, i) => i !== idx) });
  };

  // Skills helpers
  const addSkillCategory = () => {
    updateContent({ ...content, skills: [...content.skills, { category: '', skills: [] }] });
  };
  const removeSkillCategory = (idx: number) => {
    updateContent({ ...content, skills: content.skills.filter((_, i) => i !== idx) });
  };

  // Certification helpers
  const addCertification = () => {
    updateContent({ ...content, certifications: [...content.certifications, ''] });
  };
  const removeCertification = (idx: number) => {
    updateContent({ ...content, certifications: content.certifications.filter((_, i) => i !== idx) });
  };

  // Custom section helpers
  const customSections = content.customSections || [];
  const addCustomSection = () => {
    updateContent({ ...content, customSections: [...customSections, { title: '', items: [''] }] });
  };
  const removeCustomSection = (idx: number) => {
    updateContent({ ...content, customSections: customSections.filter((_, i) => i !== idx) });
  };
  const addCustomItem = (secIdx: number) => {
    const sections = [...customSections];
    sections[secIdx] = { ...sections[secIdx], items: [...sections[secIdx].items, ''] };
    updateContent({ ...content, customSections: sections });
  };
  const removeCustomItem = (secIdx: number, itemIdx: number) => {
    const sections = [...customSections];
    sections[secIdx] = { ...sections[secIdx], items: sections[secIdx].items.filter((_, i) => i !== itemIdx) };
    updateContent({ ...content, customSections: sections });
  };

  const handleProofreadResume = () => {
    const { cleaned, fixCount, fixSummary } = proofreadResume(content);
    if (fixCount === 0) {
      toast({
        title: 'Already spotless!',
        description: 'Zero spacing, punctuation, capitalization, or typo issues detected.',
      });
      return;
    }
    updateContent(cleaned);
    toast({
      title: `Proofread complete (${fixCount} deterministic fixes)`,
      description: fixSummary.slice(0, 3).join(' • '),
    });
  };

  const handlePrioritizeForJob = () => {
    if (!currentJob) {
      toast({ title: 'No job selected', description: 'Select a target job first to reorder bullets by relevance.' });
      return;
    }
    const { reordered, reorderedCount } = reorderForJob(content, currentJob);
    if (reorderedCount === 0) {
      toast({ title: 'Already prioritized', description: 'Your most relevant bullets and skills are already ranked first.' });
      return;
    }
    updateContent(reordered);
    toast({
      title: `Prioritized ${reorderedCount} section${reorderedCount > 1 ? 's' : ''} for ${currentJob.title}`,
      description: 'Top JD-matching bullets and skills moved to the top without changing your wording.',
    });
  };

  const summarySuggestion = suggestions.find((s) => s.section === 'summary');
  const experienceSuggestions = suggestions.filter((s) => s.section === 'experience');

  return (
    <div className="mx-auto max-w-7xl p-4 md:p-8">
      <TailoringStepper current="editor" />
      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Editor - Left */}
        <div className="flex-1 space-y-6 lg:max-w-[65%]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold text-foreground">Optimize Resume</h2>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={handleProofreadResume} className="gap-1.5 text-xs">
                <SpellCheck2 className="h-3.5 w-3.5 text-[#9ECB45]" /> Proofread (0 AI)
              </Button>
              <Button variant="outline" size="sm" onClick={handlePrioritizeForJob} className="gap-1.5 text-xs">
                <ArrowUpDown className="h-3.5 w-3.5 text-[#7569DE]" /> Prioritize for Job
              </Button>
              <Button variant="outline" size="sm" onClick={acceptAll} className="gap-1">
                <CheckCheck className="h-4 w-4" /> Accept All
              </Button>
              <Button variant="outline" size="sm" onClick={resetSuggestions} className="gap-1">
                <RotateCcw className="h-4 w-4" /> Reset
              </Button>
              <Button size="sm" onClick={() => setView('preview')} className="gap-1">
                <Eye className="h-4 w-4" /> Preview
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setView('preview')} className="gap-1">
                <Download className="h-4 w-4" /> Download
              </Button>
            </div>
          </div>

          {/* Tailoring Intensity Mode Bar */}
          <Card className="p-4 border-[#7569DE]/25 bg-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#7569DE] flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" /> Tailoring Intensity Mode
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {INTENSITY_MODES.find((m) => m.id === tailoringIntensity)?.desc}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {INTENSITY_MODES.map((mode) => (
                  <Button
                    key={mode.id}
                    type="button"
                    size="sm"
                    variant={tailoringIntensity === mode.id ? 'default' : 'outline'}
                    onClick={() => handleModeRegenerate(mode.id)}
                    className="h-8 text-xs font-semibold"
                  >
                    {mode.label}
                  </Button>
                ))}
              </div>
            </div>
          </Card>

          {/* Professional Summary */}
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                <FileText className="h-5 w-5 text-primary" /> Professional Summary
              </h3>
              {summarySuggestion && (
                <Button variant="outline" size="sm" onClick={() => setSummaryModalOpen(true)}>
                  Compare Versions
                </Button>
              )}
            </div>
            {summarySuggestion && (
              <div className="mt-3">
                <SuggestionLine
                  suggestion={summarySuggestion}
                  job={currentJob}
                  onAccept={() => acceptSuggestion(summarySuggestion.id)}
                  onReject={() => rejectSuggestion(summarySuggestion.id)}
                  onUndo={() => resetSuggestions()}
                  onEdit={(text) => editSuggestion(summarySuggestion.id, text)}
                />
              </div>
            )}
          </Card>

          {/* Experience */}
          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                <Briefcase className="h-5 w-5 text-primary" /> Experience ({content.experience.length})
              </h3>
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={addExperience}>
                <Plus className="h-4 w-4" /> Add
              </Button>
            </div>
            <div className="space-y-6">
              {content.experience.map((exp, expIdx) => (
                <div key={expIdx} className="group rounded-lg border bg-accent/30 p-4">
                  <div className="flex items-center justify-between mb-2 group/header">
                    <div>
                      <h4 className="text-lg font-semibold text-foreground">{exp.title || 'New Experience'}</h4>
                      <p className="text-sm text-muted-foreground">{exp.company} | {exp.location} | {exp.dateRange}</p>
                    </div>
                    <AddRemoveBtn onRemove={() => removeExperience(expIdx)} showRemove={content.experience.length > 1} label="experience entry" />
                  </div>
                  <div className="mt-3 space-y-3">
                    {exp.bullets.map((bullet, bulletIdx) => {
                      const sug = experienceSuggestions.find(
                        (s) => s.experienceIndex === expIdx && s.bulletIndex === bulletIdx
                      );
                      if (sug) {
                        return (
                          <div key={sug.id} className="group/bullet flex items-start gap-2">
                            <div className="flex-1">
                              <SuggestionLine
                                suggestion={sug}
                                job={currentJob}
                                onAccept={() => acceptSuggestion(sug.id)}
                                onReject={() => rejectSuggestion(sug.id)}
                                onUndo={() => resetSuggestions()}
                                onEdit={(text) => editSuggestion(sug.id, text)}
                              />
                            </div>
                            {exp.bullets.length > 1 && (
                              <Button type="button" variant="ghost" size="icon" aria-label="Remove bullet point" className="h-7 w-7 mt-1 text-destructive hover:text-destructive opacity-0 group-hover/bullet:opacity-100 transition-opacity" onClick={() => removeBullet(expIdx, bulletIdx)}>
                                <Minus className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        );
                      }
                      return (
                        <div key={bulletIdx} className="group/bullet flex items-start gap-2">
                          <span className="mt-2.5 text-xs text-muted-foreground">•</span>
                          <Textarea
                            value={bullet}
                            onChange={(e) => {
                              const exp = [...content.experience];
                              const bullets = [...exp[expIdx].bullets];
                              bullets[bulletIdx] = e.target.value;
                              exp[expIdx] = { ...exp[expIdx], bullets };
                              updateContent({ ...content, experience: exp });
                            }}
                            rows={2}
                            className="flex-1 resize-none text-sm"
                          />
                          {exp.bullets.length > 1 && (
                            <Button type="button" variant="ghost" size="icon" aria-label="Remove bullet point" className="h-7 w-7 mt-1 text-destructive hover:text-destructive opacity-0 group-hover/bullet:opacity-100 transition-opacity" onClick={() => removeBullet(expIdx, bulletIdx)}>
                              <Minus className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      );
                    })}
                    <Button type="button" variant="ghost" size="sm" className="gap-1 text-primary" onClick={() => addBullet(expIdx)}>
                      <Plus className="h-3 w-3" /> Add Bullet
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Education */}
          <Card className="p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                <GraduationCap className="h-5 w-5 text-primary" /> Education ({content.education.length})
              </h3>
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={addEducation}>
                <Plus className="h-4 w-4" /> Add
              </Button>
            </div>
            {content.education.map((edu, i) => (
              <div key={i} className="group flex items-center justify-between mt-2">
                <p className="text-sm text-foreground">{edu.degree} — {edu.university}, {edu.year}</p>
                <AddRemoveBtn onRemove={() => removeEducation(i)} showRemove={content.education.length > 1} label="education entry" />
              </div>
            ))}
          </Card>

          {/* Skills */}
          <Card className="p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                <Wrench className="h-5 w-5 text-primary" /> Skills ({content.skills.length} categories)
              </h3>
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={addSkillCategory}>
                <Plus className="h-4 w-4" /> Add Category
              </Button>
            </div>
            <div className="space-y-2">
              {content.skills.map((cat, idx) => (
                <div key={idx} className="group flex items-center justify-between">
                  <div>
                    <span className="text-sm font-medium text-muted-foreground">{cat.category}: </span>
                    <span className="text-sm text-foreground">{cat.skills.join(', ')}</span>
                  </div>
                  <AddRemoveBtn onRemove={() => removeSkillCategory(idx)} showRemove={content.skills.length > 1} label="skill category" />
                </div>
              ))}
            </div>
          </Card>

          {/* Certifications */}
          {content.certifications.length > 0 && (
            <Card className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                  <Award className="h-5 w-5 text-primary" /> Certifications ({content.certifications.length})
                </h3>
                <Button type="button" variant="outline" size="sm" className="gap-1" onClick={addCertification}>
                  <Plus className="h-4 w-4" /> Add
                </Button>
              </div>
              {content.certifications.map((cert, idx) => (
                <div key={idx} className="group flex items-center justify-between mt-2">
                  <p className="text-sm text-foreground">• {cert}</p>
                  <AddRemoveBtn onRemove={() => removeCertification(idx)} label="certification" />
                </div>
              ))}
            </Card>
          )}

          {/* Custom Sections */}
          {customSections.map((section, secIdx) => (
            <Card key={secIdx} className="group p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                  <Layers className="h-5 w-5 text-primary" /> {section.title || 'Custom Section'}
                </h3>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Button type="button" variant="ghost" size="icon" aria-label="Remove custom section" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => removeCustomSection(secIdx)}>
                    <Minus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              {section.items.map((item, itemIdx) => (
                <div key={itemIdx} className="group/item flex items-start justify-between mt-2 gap-2">
                  <p className="text-sm text-foreground flex-1">• {item}</p>
                  {section.items.length > 1 && (
                    <Button type="button" variant="ghost" size="icon" aria-label="Remove item" className="h-7 w-7 text-destructive hover:text-destructive opacity-0 group-hover/item:opacity-100 transition-opacity" onClick={() => removeCustomItem(secIdx, itemIdx)}>
                      <Minus className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              ))}
              <Button type="button" variant="ghost" size="sm" className="gap-1 mt-2 text-primary" onClick={() => addCustomItem(secIdx)}>
                <Plus className="h-3 w-3" /> Add Item
              </Button>
            </Card>
          ))}

          {/* Add Custom Section */}
          <Button type="button" variant="outline" className="w-full gap-2 border-dashed" onClick={addCustomSection}>
            <Plus className="h-4 w-4" /> Add Custom Section
          </Button>
        </div>

        {/* Score Panel - Right */}
        <div className="lg:sticky lg:top-24 lg:w-[35%] lg:self-start">
          <ScorePanel />
        </div>
      </div>

      {/* Summary Comparison Modal */}
      <Dialog open={summaryModalOpen} onOpenChange={setSummaryModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Professional Summary Comparison</DialogTitle>
          </DialogHeader>
          {summarySuggestion && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <h4 className="font-semibold text-destructive">Original Version</h4>
                <p className="rounded-lg border border-destructive/20 bg-destructive/5 p-4 text-sm">{summarySuggestion.originalText}</p>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => { rejectSuggestion(summarySuggestion.id); setSummaryModalOpen(false); }}
                >
                  Keep Original
                </Button>
              </div>
              <div className="space-y-2">
                <h4 className="font-semibold text-success">Optimized Version</h4>
                <p className="rounded-lg border border-success/20 bg-success/5 p-4 text-sm">{summarySuggestion.suggestedText}</p>
                <Button
                  className="w-full"
                  onClick={() => { acceptSuggestion(summarySuggestion.id); setSummaryModalOpen(false); }}
                >
                  Use Optimized
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
