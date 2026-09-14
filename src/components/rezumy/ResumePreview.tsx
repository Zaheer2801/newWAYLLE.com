import { useRef, useState } from 'react';
import { Download, ArrowLeft, Loader2, Mail, Check, Pencil, Sparkles, RefreshCw, Clock, Send, FileText, FileDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/hooks/use-toast';
import { useSubscription } from '@/hooks/useSubscription';
import ScorePanel from './ScorePanel';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import jsPDF from 'jspdf';
import { Document, Packer, Paragraph, TextRun, AlignmentType, BorderStyle } from 'docx';

export default function ResumePreview() {
  const { getSelectedResume, suggestions, currentScore, setView, currentJob, saveTailoredResume, session, pendingResume, resumes } = useApp();
  const { toast } = useToast();
  const { canCreateResume, remaining, incrementUsage } = useSubscription(session?.user?.id);
  const resume = getSelectedResume() || (pendingResume ? { id: 'pending', filename: 'Tailored Resume', uploadDate: '', fileSize: '', lastModified: '', content: pendingResume } : resumes[0]);
  const resumeRef = useRef<HTMLDivElement>(null);
  const [coverLetter, setCoverLetter] = useState<string | null>(null);
  const [coverLetterOpen, setCoverLetterOpen] = useState(false);
  const [coverLetterEditing, setCoverLetterEditing] = useState(false);
  const [coverLetterEditText, setCoverLetterEditText] = useState('');
  const [isGeneratingCL, setIsGeneratingCL] = useState(false);
  const [hasSaved, setHasSaved] = useState(false);
  const [downloadDialogOpen, setDownloadDialogOpen] = useState(false);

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
    if (sug?.status === 'accepted') return sug.suggestedText;
    return content.summary;
  };

  const getBulletText = (expIdx: number, bulletIdx: number, original: string) => {
    const sug = suggestions.find(
      (s) => s.section === 'experience' && s.experienceIndex === expIdx && s.bulletIndex === bulletIdx
    );
    if (sug?.status === 'accepted') return sug.suggestedText;
    return original;
  };

  const handleDownloadPDF = () => {
    toast({ title: 'Generating PDF...', description: 'Please wait a moment.' });
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 20;
    const usableWidth = pageWidth - margin * 2;
    let y = 20;

    const checkPage = (needed: number) => {
      if (y + needed > 270) { doc.addPage(); y = 20; }
    };

    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(content.name, pageWidth / 2, y, { align: 'center' });
    y += 7;

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    const contactLine = [content.location, content.email, content.phone, content.linkedin].filter(Boolean).join(' • ');
    doc.text(contactLine, pageWidth / 2, y, { align: 'center' });
    y += 10;

    const addSection = (title: string) => {
      checkPage(12);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(title.toUpperCase(), margin, y);
      y += 1;
      doc.setDrawColor(41, 98, 255);
      doc.setLineWidth(0.5);
      doc.line(margin, y, pageWidth - margin, y);
      y += 6;
    };

    addSection('Professional Summary');
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    const summaryLines = doc.splitTextToSize(getSummaryText(), usableWidth);
    checkPage(summaryLines.length * 5);
    doc.text(summaryLines, margin, y);
    y += summaryLines.length * 5 + 4;

    addSection('Professional Experience');
    content.experience.forEach((exp, expIdx) => {
      checkPage(15);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(exp.title, margin, y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(exp.dateRange, pageWidth - margin, y, { align: 'right' });
      y += 5;
      doc.text(`${exp.company} | ${exp.location}`, margin, y);
      y += 5;

      exp.bullets.forEach((bullet, bulletIdx) => {
        const text = `• ${getBulletText(expIdx, bulletIdx, bullet)}`;
        doc.setFontSize(10);
        const lines = doc.splitTextToSize(text, usableWidth - 2);
        checkPage(lines.length * 5);
        doc.text(lines, margin + 2, y);
        y += lines.length * 5;
      });
      y += 3;
    });

    addSection('Education');
    content.education.forEach((edu) => {
      checkPage(10);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(edu.degree, margin, y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(edu.year, pageWidth - margin, y, { align: 'right' });
      y += 5;
      doc.text(`${edu.university} • ${edu.location}`, margin, y);
      y += 7;
    });

    addSection('Skills');
    content.skills.forEach((cat) => {
      checkPage(7);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(`${cat.category}: `, margin, y);
      const catWidth = doc.getTextWidth(`${cat.category}: `);
      doc.setFont('helvetica', 'normal');
      const skillLines = doc.splitTextToSize(cat.skills.join(', '), usableWidth - catWidth);
      doc.text(skillLines, margin + catWidth, y);
      y += skillLines.length * 5 + 2;
    });

    if (content.certifications.length > 0) {
      addSection('Certifications');
      content.certifications.forEach((cert) => {
        checkPage(7);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(`• ${cert}`, margin, y);
        y += 5;
      });
    }

    doc.save(`${content.name.replace(/\s+/g, '_')}_Resume.pdf`);
    toast({ title: 'PDF Downloaded!', description: 'Your resume has been saved.' });
    logActivity('resume_downloaded', { format: 'pdf', resumeName: resume.filename });
  };

  const handleDownloadDOCX = async () => {
    toast({ title: 'Generating DOCX...', description: 'Please wait a moment.' });

    const sectionTitle = (text: string) =>
      new Paragraph({
        children: [new TextRun({ text: text.toUpperCase(), bold: true, size: 22, font: 'Calibri' })],
        spacing: { before: 300, after: 100 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '2962FF' } },
      });

    const children: any[] = [
      new Paragraph({
        children: [new TextRun({ text: content.name, bold: true, size: 36, font: 'Calibri' })],
        alignment: AlignmentType.CENTER,
      }),
      new Paragraph({
        children: [new TextRun({
          text: [content.location, content.email, content.phone, content.linkedin].filter(Boolean).join(' • '),
          size: 18, font: 'Calibri', color: '666666',
        })],
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
      }),
      sectionTitle('Professional Summary'),
      new Paragraph({
        children: [new TextRun({ text: getSummaryText(), size: 20, font: 'Calibri' })],
        spacing: { after: 200 },
      }),
      sectionTitle('Professional Experience'),
    ];

    content.experience.forEach((exp, expIdx) => {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: exp.title, bold: true, size: 22, font: 'Calibri' }),
            new TextRun({ text: `\t${exp.dateRange}`, size: 18, font: 'Calibri', color: '666666' }),
          ],
          spacing: { before: 200 },
        }),
        new Paragraph({
          children: [new TextRun({ text: `${exp.company} | ${exp.location}`, size: 18, font: 'Calibri', color: '666666' })],
        })
      );
      exp.bullets.forEach((bullet, bulletIdx) => {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: getBulletText(expIdx, bulletIdx, bullet), size: 20, font: 'Calibri' })],
            bullet: { level: 0 },
          })
        );
      });
    });

    children.push(sectionTitle('Education'));
    content.education.forEach((edu) => {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: edu.degree, bold: true, size: 22, font: 'Calibri' }),
            new TextRun({ text: `\t${edu.year}`, size: 18, font: 'Calibri', color: '666666' }),
          ],
        }),
        new Paragraph({
          children: [new TextRun({ text: `${edu.university} • ${edu.location}`, size: 18, font: 'Calibri', color: '666666' })],
        })
      );
    });

    children.push(sectionTitle('Skills'));
    content.skills.forEach((cat) => {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${cat.category}: `, bold: true, size: 20, font: 'Calibri' }),
            new TextRun({ text: cat.skills.join(', '), size: 20, font: 'Calibri' }),
          ],
        })
      );
    });

    if (content.certifications.length > 0) {
      children.push(sectionTitle('Certifications'));
      content.certifications.forEach((cert) => {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: cert, size: 20, font: 'Calibri' })],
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
    toast({ title: 'DOCX Downloaded!', description: 'Your resume has been saved.' });
    logActivity('resume_downloaded', { format: 'docx', resumeName: resume.filename });
  };

  const handleGenerateCoverLetter = async () => {
    if (!currentJob) {
      toast({ title: 'No job description', description: 'Please go back and add a job description first.', variant: 'destructive' });
      return;
    }
    setIsGeneratingCL(true);
    try {
      const { data, error } = await supabase.functions.invoke('generate-cover-letter', {
        body: { resume: content, job: currentJob, companyProfile: currentJob.companyProfile },
      });
      if (error || data?.error) {
        toast({ title: 'Error', description: 'Failed to generate cover letter.', variant: 'destructive' });
        return;
      }
      setCoverLetter(data.coverLetter);
      setCoverLetterOpen(true);
      logActivity('cover_letter_generated', { jobTitle: currentJob.title, company: currentJob.company });
    } catch {
      toast({ title: 'Error', description: 'Failed to generate cover letter.', variant: 'destructive' });
    } finally {
      setIsGeneratingCL(false);
    }
  };

  const downloadCoverLetterPDF = () => {
    if (!coverLetter) return;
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
    if (format === 'pdf') handleDownloadPDF();
    else handleDownloadDOCX();
  };

  const handleSaveAndCreateAnother = async () => {
    const saved = await saveIfNeeded();
    if (saved) setView('dashboard');
  };

  return (
    <div className="mx-auto max-w-7xl p-3 sm:p-4 md:p-8">
      <div className="flex flex-col gap-3 mb-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="shrink-0" onClick={() => setView('editor')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h2 className="text-xl sm:text-2xl font-bold text-foreground">Resume Preview</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <Badge className="bg-success/10 text-success">{currentScore}% Match</Badge>
          <Button onClick={handleSaveAndCreateAnother} size="sm" className="gap-2">
            <RefreshCw className="h-4 w-4" /> <span className="hidden sm:inline">Save &</span> Create Another
          </Button>
          <Button variant="outline" size="sm" onClick={() => setDownloadDialogOpen(true)} className="gap-1.5">
            <Download className="h-4 w-4" /> Download
          </Button>
          <Button variant="outline" size="sm" onClick={() => {
            toast({ title: '🚧 Coming Soon', description: 'Gmail integration with file attachments is currently in development. Stay tuned!' });
          }} className="gap-1.5">
            <Send className="h-4 w-4" /> Gmail
          </Button>
          <Button variant="secondary" size="sm" onClick={handleGenerateCoverLetter} disabled={isGeneratingCL} className="gap-1.5">
            {isGeneratingCL ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
            {isGeneratingCL ? 'Generating...' : 'Cover Letter'}
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Resume Card */}
        <div className="flex-1 space-y-6 lg:max-w-[65%]">

      <Card ref={resumeRef} className="bg-card p-5 sm:p-8 md:p-12 shadow-lg overflow-x-auto">
        <h1 className="text-center text-2xl font-bold text-foreground">{content.name}</h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          {content.location} • {content.email} • {content.phone} • {content.linkedin}
        </p>

        <div className="mt-6">
          <h2 className="border-b-2 border-primary pb-1 text-sm font-bold uppercase tracking-wider text-foreground">Professional Summary</h2>
          <p className="mt-3 text-sm leading-relaxed text-foreground">{getSummaryText()}</p>
        </div>

        <div className="mt-6">
          <h2 className="border-b-2 border-primary pb-1 text-sm font-bold uppercase tracking-wider text-foreground">Professional Experience</h2>
          {content.experience.map((exp, expIdx) => (
            <div key={expIdx} className="mt-4">
              <div className="flex items-baseline justify-between">
                <h3 className="font-semibold text-foreground">{exp.title}</h3>
                <span className="text-xs text-muted-foreground">{exp.dateRange}</span>
              </div>
              <p className="text-sm text-muted-foreground">{exp.company} | {exp.location}</p>
              <ul className="mt-2 space-y-1">
                {exp.bullets.map((bullet, bulletIdx) => (
                  <li key={bulletIdx} className="text-sm text-foreground">• {getBulletText(expIdx, bulletIdx, bullet)}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-6">
          <h2 className="border-b-2 border-primary pb-1 text-sm font-bold uppercase tracking-wider text-foreground">Education</h2>
          {content.education.map((edu, i) => (
            <div key={i} className="mt-3 flex items-baseline justify-between">
              <div>
                <h3 className="font-semibold text-foreground">{edu.degree}</h3>
                <p className="text-sm text-muted-foreground">{edu.university} • {edu.location}</p>
              </div>
              <span className="text-xs text-muted-foreground">{edu.year}</span>
            </div>
          ))}
        </div>

        <div className="mt-6">
          <h2 className="border-b-2 border-primary pb-1 text-sm font-bold uppercase tracking-wider text-foreground">Skills</h2>
          <div className="mt-3 space-y-1">
            {content.skills.map((cat) => (
              <p key={cat.category} className="text-sm text-foreground">
                <span className="font-medium">{cat.category}:</span> {cat.skills.join(', ')}
              </p>
            ))}
          </div>
        </div>

        {content.certifications.length > 0 && (
          <div className="mt-6">
            <h2 className="border-b-2 border-primary pb-1 text-sm font-bold uppercase tracking-wider text-foreground">Certifications</h2>
            <ul className="mt-3 space-y-1">
              {content.certifications.map((cert, i) => (
                <li key={i} className="text-sm text-foreground">• {cert}</li>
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
          <Button onClick={handleSaveAndCreateAnother} className="gap-2">
            <RefreshCw className="h-4 w-4" /> Save & Create Another
          </Button>
          <Button variant="outline" onClick={async () => {
            const saved = await saveIfNeeded();
            if (saved) setView('history');
          }} className="gap-2">
            <Clock className="h-4 w-4" /> Save & View History
          </Button>
        </div>
      </Card>
      </div>

        {/* Score Panel - Right */}
        <div className="lg:sticky lg:top-24 lg:w-[35%] lg:self-start">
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
                <div className="font-semibold">PDF</div>
                <div className="text-xs text-muted-foreground">Best for sharing & printing</div>
              </div>
            </Button>
            <Button variant="outline" className="justify-start gap-3 h-14 text-left" onClick={() => handleDownloadWithSave('docx')}>
              <FileDown className="h-5 w-5 text-blue-500" />
              <div>
                <div className="font-semibold">DOCX</div>
                <div className="text-xs text-muted-foreground">Best for editing in Word</div>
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
    </div>
  );
}
