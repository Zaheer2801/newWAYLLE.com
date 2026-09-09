import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, FileText, Search, Trash2, Eye, Sparkles, Copy, Pencil, Loader2, LayoutGrid, List, User } from 'lucide-react';
import OnboardingGuide from './OnboardingGuide';
import StickFigureAnimation from './StickFigureAnimation';
import CandidateProfileTab from './CandidateProfileTab';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApp } from '@/context/AppContext';
import { Resume } from '@/types/resume';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { getFunctionErrorMessage } from '@/lib/functionError';
import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';

// Set up PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs`;

export default function Dashboard() {
  const { resumes, addResume, deleteResume, renameResume, setView, setPendingResume, setIsAiLoading, isAiLoading } = useApp();
  const [activeTab, setActiveTab] = useState<'library' | 'profile'>('library');
  const [search, setSearch] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const filtered = resumes.filter((r) => r.filename.toLowerCase().includes(search.toLowerCase()));

  const extractTextFromFile = async (file: File): Promise<string> => {
    const ext = file.name.split('.').pop()?.toLowerCase();

    // PDF extraction
    if (ext === 'pdf') {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const pages: string[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        pages.push(content.items.map((item: any) => item.str).join(' '));
      }
      return pages.join('\n\n');
    }

    // DOCX extraction
    if (ext === 'docx' || ext === 'doc') {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      return result.value;
    }

    // Fallback: plain text
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve((e.target?.result as string) || '');
      reader.onerror = () => resolve('');
      reader.readAsText(file);
    });
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0]; // Process one at a time for review

    setIsAiLoading(true);
    toast({ title: 'Extracting resume...', description: 'Parsing your resume content.' });

    try {
      const text = await extractTextFromFile(file);

      if (!text || text.trim().length < 20) {
        toast({ title: 'Could not read file', description: 'Please upload a readable PDF or DOCX, or paste the resume text.', variant: 'destructive' });
        setIsAiLoading(false);
        return;
      }

      const { data, error, response } = await supabase.functions.invoke('extract-resume', {
        body: { text },
      });

      if (error || data?.error) {
        const message = data?.error || await getFunctionErrorMessage(error, response);
        toast({ title: 'Extraction failed', description: message, variant: 'destructive' });
        setIsAiLoading(false);
        return;
      }

      const filename = file.name.replace(/\.\w+$/, '').replace(/[_-]/g, ' ');
      setPendingResume(filename, data);
      setView('resume-review');
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to extract resume.', variant: 'destructive' });
    } finally {
      setIsAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Onboarding Guide */}
      <OnboardingGuide />

      <div className="space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Your Resume Library</h1>
            <p className="mt-1 text-muted-foreground">{resumes.length} resume{resumes.length !== 1 ? 's' : ''} stored</p>
          </div>
          <Button onClick={() => setView('job-intake')} className="gap-2">
            <Sparkles className="h-4 w-4" /> Optimize for Job
          </Button>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative max-w-md flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search resumes..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
          </div>
          <div className="flex items-center rounded-lg border border-border bg-muted p-1">
            <Button variant={viewMode === 'grid' ? 'default' : 'ghost'} size="sm" className="h-8 w-8 p-0" onClick={() => setViewMode('grid')}>
              <LayoutGrid className="h-4 w-4" />
            </Button>
            <Button variant={viewMode === 'list' ? 'default' : 'ghost'} size="sm" className="h-8 w-8 p-0" onClick={() => setViewMode('list')}>
              <List className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Upload Zone */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); handleUpload(e.dataTransfer.files); }}
          onClick={() => fileRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 transition-colors ${
            dragOver ? 'border-primary bg-accent' : 'border-border hover:border-primary/50 hover:bg-accent/50'
          } ${isAiLoading ? 'pointer-events-none opacity-60' : ''}`}
        >
          {isAiLoading ? (
            <>
              <Loader2 className="h-10 w-10 text-primary animate-spin" />
              <div className="text-center">
                <p className="font-medium text-foreground">Extracting resume...</p>
                <p className="text-sm text-muted-foreground">This may take a few seconds</p>
              </div>
              <StickFigureAnimation />
            </>
          ) : (
            <>
              <Upload className="h-10 w-10 text-primary" />
              <div className="text-center">
                <p className="font-medium text-foreground">Drag & drop or click to upload</p>
                <p className="text-sm text-muted-foreground">PDF, DOCX supported</p>
              </div>
            </>
          )}
          <input ref={fileRef} type="file" accept=".pdf,.docx,.doc,.txt" className="hidden" onChange={(e) => handleUpload(e.target.files)} />
        </div>

        {/* Resume Grid/List */}
        <div className={viewMode === 'grid' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'flex flex-col gap-3'}>
          <AnimatePresence>
            {filtered.map((resume) => (
              <motion.div key={resume.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} layout>
                {viewMode === 'grid' ? (
                  <Card className="group relative overflow-hidden p-5 transition-shadow hover:shadow-lg">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent">
                        <FileText className="h-5 w-5 text-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-semibold text-foreground">{resume.filename}</h3>
                        <p className="text-sm text-muted-foreground">{resume.content.name}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="secondary">{resume.fileSize}</Badge>
                      <span>Uploaded {resume.uploadDate}</span>
                    </div>
                    <div className="mt-4 flex gap-2">
                      <Button variant="ghost" size="sm" className="gap-1" onClick={() => toast({ title: 'Preview', description: `Viewing ${resume.filename}` })}>
                        <Eye className="h-3.5 w-3.5" /> View
                      </Button>
                      <Button variant="ghost" size="sm" className="gap-1" onClick={() => { setRenameId(resume.id); setRenameName(resume.filename); }}>
                        <Pencil className="h-3.5 w-3.5" /> Rename
                      </Button>
                      <Button variant="ghost" size="sm" className="gap-1" onClick={() => { const copy: Resume = { ...resume, id: `resume-${Date.now()}`, filename: `Copy of ${resume.filename}` }; addResume(copy); }}>
                        <Copy className="h-3.5 w-3.5" /> Duplicate
                      </Button>
                      <Button variant="ghost" size="sm" className="gap-1 text-destructive hover:text-destructive" onClick={() => deleteResume(resume.id)}>
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </Button>
                    </div>
                  </Card>
                ) : (
                  <Card className="group flex items-center gap-4 p-4 transition-shadow hover:shadow-lg">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent">
                      <FileText className="h-5 w-5 text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-semibold text-foreground">{resume.filename}</h3>
                      <p className="text-sm text-muted-foreground">{resume.content.name}</p>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="secondary">{resume.fileSize}</Badge>
                      <span className="hidden sm:inline">Uploaded {resume.uploadDate}</span>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => toast({ title: 'Preview', description: `Viewing ${resume.filename}` })}>
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => { setRenameId(resume.id); setRenameName(resume.filename); }}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => { const copy: Resume = { ...resume, id: `resume-${Date.now()}`, filename: `Copy of ${resume.filename}` }; addResume(copy); }}>
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-destructive hover:text-destructive" onClick={() => deleteResume(resume.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </Card>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>

      {/* Rename Dialog */}
      <Dialog open={!!renameId} onOpenChange={(open) => { if (!open) setRenameId(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rename Resume</DialogTitle>
          </DialogHeader>
          <Input value={renameName} onChange={(e) => setRenameName(e.target.value)} placeholder="Resume name" />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRenameId(null)}>Cancel</Button>
            <Button onClick={() => {
              if (renameId && renameName.trim()) {
                renameResume(renameId, renameName.trim());
                setRenameId(null);
                toast({ title: 'Renamed', description: 'Resume name updated.' });
              }
            }}>Save</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
