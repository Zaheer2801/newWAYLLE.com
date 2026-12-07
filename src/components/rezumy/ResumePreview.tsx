import { useRef, useState } from 'react';
import { Download, ArrowLeft, Loader2, Mail, Check, Pencil, Sparkles, RefreshCw, Clock, FileText, FileDown, Layout, Zap, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/hooks/use-toast';
import { useSubscription } from '@/hooks/useSubscription';
import ScorePanel from './ScorePanel';
import TailoringStepper from './TailoringStepper';
import OutreachPrepModal from './OutreachPrepModal';
import AssistedApplyModal from './AssistedApplyModal';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { TemplateStyle } from '@/types/resume';
import { cleanSpacedText } from '@/lib/pdfTextExtractor';
import { generateLocalCoverLetter } from '@/lib/localParsers';
import { proofreadText } from '@/lib/humanProofreader';
import { summarizeAuthenticity } from '@/lib/authenticityAudit';
// jspdf/docx are only needed at export-click time, and are heavy (jspdf
// pulls in html2canvas transitively) — dynamically imported inside each
// download handler below instead of loaded into the initial bundle.

const TEMPLATE_OPTIONS: Array<{ id: TemplateStyle; label: string; description: string }> = [
  { id: 'ats-standard', label: 'ATS Standard Clean', description: 'Classic 1-column layout with right-aligned dates & high ATS compatibility' },
  { id: 'modern-tech', label: 'Modern Tech', description: 'Sleek modern styling with skill badges & primary accents' },
  { id: 'executive-classic', label: 'Executive Classic', description: 'Formal serif typography & elegant divider rules' },
  { id: 'minimalist', label: 'Minimalist', description: 'Ultra-clean, high-density 1-page compact layout' },
];

export default function ResumePreview() {
  const { getSelectedResume, suggestions, currentScore, setView, currentJob, saveTailoredResume, session, pendingResumeData, pendingResumeFilename, resumes, candidateProfile, matchResults, selectedResumeId, addApplication } = useApp();
  const { toast } = useToast();
  const { canCreateResume, remaining, incrementUsage } = useSubscription(session?.user?.id);
  const resume = getSelectedResume() || (pendingResumeData ? { id: 'pending', filename: pendingResumeFilename || 'Tailored Resume', uploadDate: '', fileSize: '', lastModified: '', content: pendingResumeData } : resumes[0]);
  const resumeRef = useRef<HTMLDivElement>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateStyle>('ats-standard');
  const [coverLetter, setCoverLetter] = useState<string | null>(null);
  const [coverLetterOpen, setCoverLetterOpen] = useState(false);
  const [coverLetterEditing, setCoverLetterEditing] = useState(false);
  const [coverLetterEditText, setCoverLetterEditText] = useState('');
  const [isGeneratingCL, setIsGeneratingCL] = useState(false);
  const [hasSaved, setHasSaved] = useState(false);
  const [downloadDialogOpen, setDownloadDialogOpen] = useState(false);
  const [outreachOpen, setOutreachOpen] = useState(false);
  const [assistedApplyOpen, setAssistedApplyOpen] = useState(false);
  const currentMatch = matchResults.find((m) => m.resumeId === (selectedResumeId || resume?.id));
  const authSummary = summarizeAuthenticity(suggestions, currentJob);

  if (!resume) return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4 p-8 text-center">
      <h3 className="text-xl font-bold text-foreground">No Resume Available for Preview</h3>
      <p className="text-xs text-muted-foreground">Please select or upload a resume to view.</p>
      <Button onClick={() => setView('dashboard')}>Back to Resume Library</Button>
    </div>
  );
  const content = resume.content;

  const getSummaryText = () => {
    const sug = suggestions.find((s) => s.section === 'summary');
    const raw = sug?.status === 'accepted' ? sug.suggestedText : content.summary;
    return proofreadText(cleanSpacedText(raw), { enforceSentenceEnd: true }).text;
  };

  const getBulletText = (expIdx: number, bulletIdx: number, original: string) => {
    const sug = suggestions.find(
      (s) => s.section === 'experience' && s.experienceIndex === expIdx && s.bulletIndex === bulletIdx
    );
    const raw = sug?.status === 'accepted' ? sug.suggestedText : original;
    return proofreadText(cleanSpacedText(raw), { enforceSentenceEnd: true }).text;
  };

  const handleDownloadPDF = async () => {
    toast({ title: 'Generating PDF...', description: 'Please wait a moment.' });
    const { default: jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = selectedTemplate === 'minimalist' ? 15 : 20;
    const usableWidth = pageWidth - margin * 2;
    let y = margin;

    const fontName = selectedTemplate === 'executive-classic' ? 'times' : 'helvetica';
    const primaryRGB = selectedTemplate === 'modern-tech' ? [15, 118, 110] : [33, 37, 41];

    const checkPage = (needed: number) => {
      if (y + needed > 275) { doc.addPage(); y = margin; }
    };

    doc.setFontSize(selectedTemplate === 'modern-tech' ? 20 : 18);
    doc.setFont(fontName, 'bold');
    doc.setTextColor(primaryRGB[0], primaryRGB[1], primaryRGB[2]);
    doc.text(content.name, selectedTemplate === 'modern-tech' ? margin : pageWidth / 2, y, {
      align: selectedTemplate === 'modern-tech' ? 'left' : 'center',
    });
    y += 7;

    doc.setFontSize(9);
    doc.setFont(fontName, 'normal');
    doc.setTextColor(100, 100, 100);
    const contactLine = [content.location, content.email, content.phone, content.linkedin].filter(Boolean).join(' • ');
    doc.text(contactLine, selectedTemplate === 'modern-tech' ? margin : pageWidth / 2, y, {
      align: selectedTemplate === 'modern-tech' ? 'left' : 'center',
    });
    y += 10;

    const addSection = (title: string) => {
      checkPage(12);
      doc.setFontSize(11);
      doc.setFont(fontName, 'bold');
      doc.setTextColor(primaryRGB[0], primaryRGB[1], primaryRGB[2]);
      doc.text(title.toUpperCase(), margin, y);
      y += 1.5;
      doc.setDrawColor(primaryRGB[0], primaryRGB[1], primaryRGB[2]);
      doc.setLineWidth(selectedTemplate === 'executive-classic' ? 0.75 : 0.5);
      doc.line(margin, y, pageWidth - margin, y);
      y += 6;
      doc.setTextColor(30, 30, 30);
    };

    if (getSummaryText()) {
      addSection('Professional Summary');
      doc.setFontSize(9.5);
      doc.setFont(fontName, 'normal');
      const summaryLines = doc.splitTextToSize(getSummaryText(), usableWidth);
      checkPage(summaryLines.length * 5);
      doc.text(summaryLines, margin, y);
      y += summaryLines.length * 5 + 4;
    }

    if (content.experience && content.experience.length > 0) {
      addSection('Professional Experience');
      content.experience.forEach((exp, expIdx) => {
        checkPage(15);
        doc.setFontSize(10.5);
        doc.setFont(fontName, 'bold');
        doc.setTextColor(20, 20, 20);
        doc.text(exp.title, margin, y);
        if (exp.dateRange) {
          doc.setFont(fontName, 'normal');
          doc.setFontSize(9);
          doc.setTextColor(90, 90, 90);
          doc.text(exp.dateRange, pageWidth - margin, y, { align: 'right' });
        }
        y += 4.5;
        doc.setFont(fontName, 'italic');
        doc.setFontSize(9);
        doc.setTextColor(80, 80, 80);
        doc.text(`${exp.company}${exp.location ? ` • ${exp.location}` : ''}`, margin, y);
        y += 5;

        doc.setFont(fontName, 'normal');
        doc.setTextColor(30, 30, 30);
        exp.bullets.forEach((bullet, bulletIdx) => {
          const text = `• ${getBulletText(expIdx, bulletIdx, bullet)}`;
          doc.setFontSize(9.5);
          const lines = doc.splitTextToSize(text, usableWidth - 3);
          checkPage(lines.length * 4.5);
          doc.text(lines, margin + 2, y);
          y += lines.length * 4.5 + 1;
        });
        y += 2.5;
      });
    }

    if (content.education && content.education.length > 0) {
      addSection('Education');
      content.education.forEach((edu) => {
        checkPage(10);
        doc.setFontSize(10.5);
        doc.setFont(fontName, 'bold');
        doc.setTextColor(20, 20, 20);
        doc.text(edu.degree, margin, y);
        if (edu.year) {
          doc.setFont(fontName, 'normal');
          doc.setFontSize(9);
          doc.setTextColor(90, 90, 90);
          doc.text(edu.year, pageWidth - margin, y, { align: 'right' });
        }
        y += 4.5;
        doc.setFont(fontName, 'normal');
        doc.setFontSize(9);
        doc.setTextColor(80, 80, 80);
        doc.text(`${edu.university}${edu.location ? ` • ${edu.location}` : ''}`, margin, y);
        y += 6;
      });
    }

    if (content.skills && content.skills.length > 0) {
      addSection('Skills & Technical Expertise');
      content.skills.forEach((cat) => {
        checkPage(7);
        doc.setFontSize(9.5);
        doc.setFont(fontName, 'bold');
        doc.setTextColor(20, 20, 20);
        doc.text(`${cat.category}: `, margin, y);
        const catWidth = doc.getTextWidth(`${cat.category}: `);
        doc.setFont(fontName, 'normal');
        doc.setTextColor(50, 50, 50);
        const skillLines = doc.splitTextToSize(cat.skills.join(', '), usableWidth - catWidth);
        doc.text(skillLines, margin + catWidth, y);
        y += skillLines.length * 4.5 + 2;
      });
    }

    if (content.certifications && content.certifications.length > 0) {
      addSection('Certifications');
      content.certifications.forEach((cert) => {
        checkPage(6);
        doc.setFontSize(9.5);
        doc.setFont(fontName, 'normal');
        doc.setTextColor(30, 30, 30);
        doc.text(`• ${cert}`, margin, y);
        y += 4.5;
      });
    }

    doc.save(`${content.name.replace(/\s+/g, '_')}_Resume.pdf`);
    toast({ title: 'PDF Downloaded!', description: `Your resume has been saved in ${TEMPLATE_OPTIONS.find(t => t.id === selectedTemplate)?.label || 'ATS'} format.` });
    logActivity('resume_downloaded', { format: 'pdf', template: selectedTemplate, resumeName: resume.filename });
  };

  const handleDownloadDOCX = async () => {
    toast({ title: 'Generating DOCX...', description: 'Please wait a moment.' });
    const { Document, Packer, Paragraph, TextRun, AlignmentType, BorderStyle } = await import('docx');

    const font = selectedTemplate === 'executive-classic' ? 'Times New Roman' : 'Calibri';
    const primaryColor = selectedTemplate === 'modern-tech' ? '0F766E' : '222222';

    const sectionTitle = (text: string) =>
      new Paragraph({
        children: [new TextRun({ text: text.toUpperCase(), bold: true, size: 22, font, color: primaryColor })],
        spacing: { before: 280, after: 100 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: primaryColor } },
      });

    const children: any[] = [
      new Paragraph({
        children: [new TextRun({ text: content.name, bold: true, size: 36, font, color: primaryColor })],
        alignment: selectedTemplate === 'modern-tech' ? AlignmentType.LEFT : AlignmentType.CENTER,
      }),
      new Paragraph({
        children: [new TextRun({
          text: [content.location, content.email, content.phone, content.linkedin].filter(Boolean).join(' • '),
          size: 18, font, color: '666666',
        })],
        alignment: selectedTemplate === 'modern-tech' ? AlignmentType.LEFT : AlignmentType.CENTER,
        spacing: { after: 200 },
      }),
    ];

    if (getSummaryText()) {
      children.push(
        sectionTitle('Professional Summary'),
        new Paragraph({
          children: [new TextRun({ text: getSummaryText(), size: 20, font })],
          spacing: { after: 180 },
        })
      );
    }

    if (content.experience && content.experience.length > 0) {
      children.push(sectionTitle('Professional Experience'));
      content.experience.forEach((exp, expIdx) => {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: exp.title, bold: true, size: 22, font }),
              new TextRun({ text: `\t${exp.dateRange || ''}`, size: 18, font, color: '666666' }),
            ],
            spacing: { before: 180 },
          }),
          new Paragraph({
            children: [new TextRun({ text: `${exp.company}${exp.location ? ` | ${exp.location}` : ''}`, italics: true, size: 18, font, color: '666666' })],
            spacing: { after: 80 },
          })
        );
        exp.bullets.forEach((bullet, bulletIdx) => {
          children.push(
            new Paragraph({
              children: [new TextRun({ text: getBulletText(expIdx, bulletIdx, bullet), size: 20, font })],
              bullet: { level: 0 },
            })
          );
        });
      });
    }

    if (content.education && content.education.length > 0) {
      children.push(sectionTitle('Education'));
      content.education.forEach((edu) => {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: edu.degree, bold: true, size: 22, font }),
              new TextRun({ text: `\t${edu.year || ''}`, size: 18, font, color: '666666' }),
            ],
            spacing: { before: 150 },
          }),
          new Paragraph({
            children: [new TextRun({ text: `${edu.university}${edu.location ? ` • ${edu.location}` : ''}`, size: 18, font, color: '666666' })],
            spacing: { after: 100 },
          })
        );
      });
    }

    if (content.skills && content.skills.length > 0) {
      children.push(sectionTitle('Skills & Technical Expertise'));
      content.skills.forEach((cat) => {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: `${cat.category}: `, bold: true, size: 20, font }),
              new TextRun({ text: cat.skills.join(', '), size: 20, font }),
            ],
            spacing: { after: 60 },
          })
        );
      });
    }

    if (content.certifications && content.certifications.length > 0) {
      children.push(sectionTitle('Certifications'));
      content.certifications.forEach((cert) => {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: cert, size: 20, font })],
            bullet: { level: 0 },
          })
        );
      });
    }

    const docFile = new Document({ sections: [{ children }] });
    const blob = await Packer.toBlob(docFile);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${content.name.replace(/\s+/g, '_')}_Resume.docx`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: 'DOCX Downloaded!', description: `Your resume has been saved in ${TEMPLATE_OPTIONS.find(t => t.id === selectedTemplate)?.label || 'ATS'} format.` });
    logActivity('resume_downloaded', { format: 'docx', template: selectedTemplate, resumeName: resume.filename });
  };

  const handleGenerateCoverLetter = async () => {
    if (!currentJob) {
      toast({ title: 'No job description', description: 'Please go back and add a job description first.', variant: 'destructive' });
      return;
    }
    setIsGeneratingCL(true);
    try {
      if (session?.user?.id === 'local-dev-user-id') {
        const letter = generateLocalCoverLetter(content, currentJob);
        setCoverLetter(letter);
        setCoverLetterOpen(true);
        logActivity('cover_letter_generated', { jobTitle: currentJob.title, company: currentJob.company });
        return;
      }
      const { data, error } = await supabase.functions.invoke('generate-cover-letter', {
        body: { resume: content, job: currentJob, companyProfile: currentJob.companyProfile },
      });
      if (error || data?.error) {
        const fallback = generateLocalCoverLetter(content, currentJob);
        setCoverLetter(fallback);
        setCoverLetterOpen(true);
        toast({ title: 'Cover letter generated', description: 'Built locally from your tailored resume and target job.' });
        return;
      }
      setCoverLetter(data.coverLetter);
      setCoverLetterOpen(true);
      logActivity('cover_letter_generated', { jobTitle: currentJob.title, company: currentJob.company });
    } catch {
      const fallback = generateLocalCoverLetter(content, currentJob);
      setCoverLetter(fallback);
      setCoverLetterOpen(true);
      toast({ title: 'Cover letter generated', description: 'Built locally from your tailored resume and target job.' });
    } finally {
      setIsGeneratingCL(false);
    }
  };

  const downloadCoverLetterPDF = async () => {
    if (!coverLetter) return;
    const { default: jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const margin = 20;
    const usableWidth = doc.internal.pageSize.getWidth() - margin * 2;
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(coverLetter, usableWidth);
    doc.text(lines, margin, 25);
    doc.save(`${content.name.replace(/\s+/g, '_')}_Cover_Letter.pdf`);
    toast({ title: 'Cover Letter PDF Downloaded!' });
  };

  const downloadCoverLetterDOCX = async () => {
    if (!coverLetter) return;
    const { Document, Packer, Paragraph, TextRun } = await import('docx');
    const paragraphs = coverLetter.split('\n').filter(Boolean).map(
      (line) => new Paragraph({
        children: [new TextRun({ text: line, size: 22, font: 'Calibri' })],
        spacing: { after: 120 },
      })
    );
    const docFile = new Document({ sections: [{ children: paragraphs }] });
    const blob = await Packer.toBlob(docFile);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${content.name.replace(/\s+/g, '_')}_Cover_Letter.docx`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: 'Cover Letter DOCX Downloaded!' });
  };

  const saveIfNeeded = async () => {
    if (hasSaved) return true;
    if (!canCreateResume) {
      toast({ title: 'Limit reached', description: `You've used all ${remaining === 0 ? 'your' : remaining} resume slots. Upgrade to continue.`, variant: 'destructive' });
      return false;
    }
    await saveTailoredResume();
    await incrementUsage();
    setHasSaved(true);
    logActivity('tailored_resume_saved', { jobTitle: currentJob?.title, company: currentJob?.company, score: currentScore });
    toast({ title: 'Saved to history!', description: 'Your tailored resume has been recorded.' });
    return true;
  };

  const handleDownloadWithSave = async (format: 'pdf' | 'docx') => {
    setDownloadDialogOpen(false);
    const saved = await saveIfNeeded();
    if (!saved) return;
    if (format === 'pdf') await handleDownloadPDF();
    else await handleDownloadDOCX();
  };

  const handleSaveAndCreateAnother = async () => {
    const saved = await saveIfNeeded();
    if (saved) setView('dashboard');
  };

  return (
    <div className="mx-auto max-w-7xl p-3 sm:p-4 md:p-8">
      <TailoringStepper current="preview" />
      <div className="flex flex-col gap-3 mb-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" aria-label="Back to editor" className="shrink-0" onClick={() => setView('editor')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h2 className="text-xl sm:text-2xl font-bold text-foreground">Resume Preview</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <Badge className="bg-success/10 text-success font-semibold px-2.5 py-1">{currentScore}% Match</Badge>
          <Badge
            variant="outline"
            className={`font-semibold px-2.5 py-1 text-xs ${
              authSummary.aiTraceCount === 0 && authSummary.metricsFlagCount === 0
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
            }`}
          >
            {authSummary.aiTraceCount === 0 && authSummary.metricsFlagCount === 0
              ? `Human Voice ${authSummary.humanVoiceScore}% · Clean`
              : `${authSummary.aiTraceCount + authSummary.metricsFlagCount} audit check${authSummary.aiTraceCount + authSummary.metricsFlagCount > 1 ? 's' : ''}`}
          </Badge>
          <Button onClick={handleSaveAndCreateAnother} size="sm" className="gap-2 font-semibold">
            <RefreshCw className="h-4 w-4" /> <span className="hidden sm:inline">Save &</span> Create Another
          </Button>
          <Button variant="outline" size="sm" onClick={() => setDownloadDialogOpen(true)} className="gap-1.5 font-semibold">
            <Download className="h-4 w-4" /> Download
          </Button>
          <Button variant="secondary" size="sm" onClick={handleGenerateCoverLetter} disabled={isGeneratingCL} className="gap-1.5 font-semibold">
            {isGeneratingCL ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
            {isGeneratingCL ? 'Generating...' : 'Cover Letter'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setOutreachOpen(true)} className="gap-1.5 font-semibold">
            <MessageSquare className="h-4 w-4 text-[#FFA046]" /> Outreach & Prep
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAssistedApplyOpen(true)} className="gap-1.5 font-semibold border-[#7569DE]/40 text-[#7569DE] hover:bg-[#7569DE]/10">
            <Zap className="h-4 w-4" /> Assisted Apply
          </Button>
        </div>
      </div>

      {/* Template Selector Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent shadow-sm mb-6">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/20 flex items-center justify-center text-primary shrink-0">
            <Layout className="h-5 w-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-foreground">Resume Formatting & Layout</h4>
            <p className="text-xs text-muted-foreground">Select a standard professional format for viewing and exporting</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {TEMPLATE_OPTIONS.map((t) => (
            <Button
              key={t.id}
              type="button"
              size="sm"
              variant={selectedTemplate === t.id ? 'default' : 'outline'}
              onClick={() => setSelectedTemplate(t.id)}
              className="h-8 text-xs font-semibold"
              title={t.description}
            >
              {t.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Resume Sheet Preview Container */}
        <div className="flex-1 space-y-6 lg:max-w-[68%]">
          <Card ref={resumeRef} className={`bg-white dark:bg-zinc-950 text-slate-900 dark:text-slate-100 p-6 sm:p-10 md:p-12 shadow-2xl border border-slate-200 dark:border-zinc-800 rounded-sm max-w-[850px] mx-auto min-h-[1000px] transition-all ${
            selectedTemplate === 'executive-classic' ? 'font-serif' : 'font-sans'
          }`}>
            {/* Header */}
            <div className={`pb-4 border-b ${
              selectedTemplate === 'modern-tech'
                ? 'border-primary/40 text-left'
                : selectedTemplate === 'executive-classic'
                ? 'border-slate-400 text-center'
                : 'border-slate-300 dark:border-zinc-700 text-center'
            }`}>
              <h1 className={`font-bold tracking-tight text-slate-900 dark:text-slate-50 ${
                selectedTemplate === 'modern-tech' ? 'text-3xl text-primary' : 'text-2xl sm:text-3xl'
              }`}>
                {content.name}
              </h1>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 font-medium">
                {[content.location, content.email, content.phone, content.linkedin].filter(Boolean).join('  •  ')}
              </p>
            </div>

            {/* Professional Summary */}
            {getSummaryText() && (
              <div className="mt-6">
                <h2 className={`text-xs font-bold uppercase tracking-wider pb-1 border-b ${
                  selectedTemplate === 'modern-tech'
                    ? 'text-primary border-primary/30'
                    : selectedTemplate === 'executive-classic'
                    ? 'text-slate-800 dark:text-slate-200 border-slate-400 font-serif'
                    : 'text-slate-800 dark:text-slate-200 border-slate-300 dark:border-zinc-700'
                }`}>
                  Professional Summary
                </h2>
                <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {getSummaryText()}
                </p>
              </div>
            )}

            {/* Experience */}
            {content.experience && content.experience.length > 0 && (
              <div className="mt-6">
                <h2 className={`text-xs font-bold uppercase tracking-wider pb-1 border-b ${
                  selectedTemplate === 'modern-tech'
                    ? 'text-primary border-primary/30'
                    : selectedTemplate === 'executive-classic'
                    ? 'text-slate-800 dark:text-slate-200 border-slate-400 font-serif'
                    : 'text-slate-800 dark:text-slate-200 border-slate-300 dark:border-zinc-700'
                }`}>
                  Professional Experience
                </h2>
                <div className="space-y-4 mt-3">
                  {content.experience.map((exp, expIdx) => (
                    <div key={expIdx} className="space-y-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-1">
                        <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                          {exp.title}
                        </h3>
                        {exp.dateRange && (
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {exp.dateRange}
                          </span>
                        )}
                      </div>
                      <p className="text-xs italic text-slate-600 dark:text-slate-400 font-medium">
                        {exp.company} {exp.location ? `• ${exp.location}` : ''}
                      </p>
                      <ul className="mt-1.5 space-y-1 text-xs text-slate-700 dark:text-slate-300 pl-4 list-disc">
                        {exp.bullets.map((bullet, bulletIdx) => (
                          <li key={bulletIdx} className="leading-relaxed">
                            {getBulletText(expIdx, bulletIdx, bullet)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Education */}
            {content.education && content.education.length > 0 && (
              <div className="mt-6">
                <h2 className={`text-xs font-bold uppercase tracking-wider pb-1 border-b ${
                  selectedTemplate === 'modern-tech'
                    ? 'text-primary border-primary/30'
                    : selectedTemplate === 'executive-classic'
                    ? 'text-slate-800 dark:text-slate-200 border-slate-400 font-serif'
                    : 'text-slate-800 dark:text-slate-200 border-slate-300 dark:border-zinc-700'
                }`}>
                  Education
                </h2>
                <div className="space-y-3 mt-3">
                  {content.education.map((edu, i) => (
                    <div key={i} className="flex flex-wrap items-baseline justify-between gap-1">
                      <div>
                        <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100">{edu.degree}</h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">{edu.university} {edu.location ? `• ${edu.location}` : ''}</p>
                      </div>
                      {edu.year && (
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{edu.year}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Skills */}
            {content.skills && content.skills.length > 0 && (
              <div className="mt-6">
                <h2 className={`text-xs font-bold uppercase tracking-wider pb-1 border-b ${
                  selectedTemplate === 'modern-tech'
                    ? 'text-primary border-primary/30'
                    : selectedTemplate === 'executive-classic'
                    ? 'text-slate-800 dark:text-slate-200 border-slate-400 font-serif'
                    : 'text-slate-800 dark:text-slate-200 border-slate-300 dark:border-zinc-700'
                }`}>
                  Skills & Technical Expertise
                </h2>
                <div className="mt-3 space-y-2">
                  {selectedTemplate === 'modern-tech' ? (
                    <div className="space-y-2">
                      {content.skills.map((cat) => (
                        <div key={cat.category} className="space-y-1">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{cat.category}:</span>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {cat.skills.map((sk) => (
                              <Badge key={sk} variant="secondary" className="text-[10px] bg-primary/10 text-primary border-0 font-medium px-2 py-0.5">
                                {sk}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    content.skills.map((cat) => (
                      <p key={cat.category} className="text-xs text-slate-700 dark:text-slate-300">
                        <span className="font-bold text-slate-900 dark:text-slate-100">{cat.category}:</span> {cat.skills.join(', ')}
                      </p>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Certifications */}
            {content.certifications && content.certifications.length > 0 && (
              <div className="mt-6">
                <h2 className={`text-xs font-bold uppercase tracking-wider pb-1 border-b ${
                  selectedTemplate === 'modern-tech'
                    ? 'text-primary border-primary/30'
                    : selectedTemplate === 'executive-classic'
                    ? 'text-slate-800 dark:text-slate-200 border-slate-400 font-serif'
                    : 'text-slate-800 dark:text-slate-200 border-slate-300 dark:border-zinc-700'
                }`}>
                  Certifications
                </h2>
                <ul className="mt-3 space-y-1 text-xs text-slate-700 dark:text-slate-300 pl-4 list-disc">
                  {content.certifications.map((cert, i) => (
                    <li key={i}>{cert}</li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          {/* What's Next Section */}
          <Card className="p-8 text-center">
            <Sparkles className="mx-auto h-10 w-10 text-primary" />
            <h3 className="mt-4 text-xl font-bold text-foreground">Great work! What's next?</h3>
            <p className="mt-2 text-muted-foreground">
              Your tailored resume is ready. Save it to your history and start another application.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button onClick={handleSaveAndCreateAnother} className="gap-2 font-semibold">
                <RefreshCw className="h-4 w-4" /> Save & Create Another
              </Button>
              <Button variant="outline" onClick={async () => {
                const saved = await saveIfNeeded();
                if (saved) setView('history');
              }} className="gap-2 font-semibold">
                <Clock className="h-4 w-4" /> Save & View History
              </Button>
            </div>
          </Card>
        </div>

        {/* Score Panel - Right */}
        <div className="lg:sticky lg:top-24 lg:w-[32%] lg:self-start">
          <ScorePanel />
        </div>
      </div>

      {/* Download Format Picker Dialog */}
      <Dialog open={downloadDialogOpen} onOpenChange={setDownloadDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Choose Download Format</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 pt-2">
            <Button variant="outline" className="justify-start gap-3 h-14 text-left" onClick={() => handleDownloadWithSave('pdf')}>
              <FileText className="h-5 w-5 text-red-500" />
              <div>
                <div className="font-semibold">PDF Resume</div>
                <div className="text-xs text-muted-foreground">Formatted as {TEMPLATE_OPTIONS.find(t => t.id === selectedTemplate)?.label}</div>
              </div>
            </Button>
            <Button variant="outline" className="justify-start gap-3 h-14 text-left" onClick={() => handleDownloadWithSave('docx')}>
              <FileDown className="h-5 w-5 text-blue-500" />
              <div>
                <div className="font-semibold">DOCX Resume</div>
                <div className="text-xs text-muted-foreground">Formatted as {TEMPLATE_OPTIONS.find(t => t.id === selectedTemplate)?.label}</div>
              </div>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cover Letter Generation Dialog */}
      <Dialog open={coverLetterOpen} onOpenChange={setCoverLetterOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Generated Cover Letter</DialogTitle>
          </DialogHeader>
          {coverLetterEditing ? (
            <textarea
              className="w-full min-h-[300px] rounded-lg border border-input bg-background p-4 text-sm leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              value={coverLetterEditText}
              onChange={(e) => setCoverLetterEditText(e.target.value)}
            />
          ) : (
            <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{coverLetter}</div>
          )}
          <div className="flex flex-wrap justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => { navigator.clipboard.writeText(coverLetter || ''); toast({ title: 'Copied to clipboard!' }); }}>
              Copy
            </Button>
            {coverLetterEditing ? (
              <>
                <Button variant="outline" onClick={() => { setCoverLetterEditing(false); setCoverLetterEditText(coverLetter || ''); }}>
                  Cancel
                </Button>
                <Button variant="secondary" onClick={() => { setCoverLetter(coverLetterEditText); setCoverLetterEditing(false); }} className="gap-2">
                  <Check className="h-4 w-4" /> Save
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={() => { setCoverLetterEditText(coverLetter || ''); setCoverLetterEditing(true); }} className="gap-2">
                <Pencil className="h-4 w-4" /> Edit
              </Button>
            )}
            <Button variant="secondary" onClick={downloadCoverLetterDOCX} className="gap-2">
              <Download className="h-4 w-4" /> DOCX
            </Button>
            <Button onClick={downloadCoverLetterPDF} className="gap-2">
              <Download className="h-4 w-4" /> PDF
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <OutreachPrepModal
        open={outreachOpen}
        onOpenChange={setOutreachOpen}
        resume={content}
        job={currentJob}
        profile={candidateProfile}
        match={currentMatch}
      />

      <AssistedApplyModal
        open={assistedApplyOpen}
        onOpenChange={setAssistedApplyOpen}
        profile={candidateProfile}
        resume={content}
        job={currentJob}
        coverLetter={coverLetter}
        onMarkApplied={async () => {
          try {
            await addApplication({
              companyName: currentJob?.company || 'Target Company',
              jobTitle: currentJob?.title || 'Target Role',
              jobUrl: currentJob?.url || null,
            });
            toast({ title: 'Application logged to pipeline' });
            setAssistedApplyOpen(false);
          } catch {
            toast({ title: 'Opened posting', description: 'Sign in with Google to save applications to your pipeline.' });
          }
        }}
      />
    </div>
  );
}
