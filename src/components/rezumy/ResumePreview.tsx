import { Download, FileText, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/hooks/use-toast';

export default function ResumePreview() {
  const { getSelectedResume, suggestions, currentScore, setView } = useApp();
  const { toast } = useToast();
  const resume = getSelectedResume();

  if (!resume) return null;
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

  const handleDownload = (format: 'pdf' | 'docx') => {
    toast({ title: 'Download started', description: `Generating ${format.toUpperCase()} file...` });
    // In production, this would generate real files
    setTimeout(() => {
      toast({ title: 'Download ready', description: `${content.name}_Resume.${format} is ready.` });
    }, 1500);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => setView('editor')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h2 className="text-2xl font-bold text-foreground">Resume Preview</h2>
        </div>
        <div className="flex items-center gap-3">
          <Badge className="bg-success/10 text-success">{currentScore}% Match</Badge>
          <Button variant="outline" onClick={() => handleDownload('docx')} className="gap-2">
            <Download className="h-4 w-4" /> DOCX
          </Button>
          <Button onClick={() => handleDownload('pdf')} className="gap-2">
            <Download className="h-4 w-4" /> PDF
          </Button>
        </div>
      </div>

      <Card className="mx-auto max-w-[800px] bg-card p-8 shadow-lg md:p-12">
        {/* Name */}
        <h1 className="text-center text-2xl font-bold text-foreground">{content.name}</h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          {content.location} • {content.email} • {content.phone} • {content.linkedin}
        </p>

        {/* Summary */}
        <div className="mt-6">
          <h2 className="border-b-2 border-primary pb-1 text-sm font-bold uppercase tracking-wider text-foreground">Professional Summary</h2>
          <p className="mt-3 text-sm leading-relaxed text-foreground">{getSummaryText()}</p>
        </div>

        {/* Experience */}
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

        {/* Education */}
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

        {/* Skills */}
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

        {/* Certifications */}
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
    </div>
  );
}
