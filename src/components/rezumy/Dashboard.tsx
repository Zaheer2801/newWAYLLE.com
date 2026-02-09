import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, FileText, Search, Trash2, Eye, Briefcase, Sparkles, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useApp } from '@/context/AppContext';
import { Resume } from '@/types/resume';
import { mockResumes } from '@/data/mockData';
import { useToast } from '@/hooks/use-toast';

export default function Dashboard() {
  const { resumes, addResume, deleteResume, setView } = useApp();
  const [search, setSearch] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const filtered = resumes.filter((r) => r.filename.toLowerCase().includes(search.toLowerCase()));

  const handleUpload = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((file) => {
      const mockContent = mockResumes[Math.floor(Math.random() * mockResumes.length)].content;
      const newResume: Resume = {
        id: `resume-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        filename: file.name,
        uploadDate: new Date().toISOString().split('T')[0],
        fileSize: `${Math.round(file.size / 1024)} KB`,
        lastModified: new Date().toISOString().split('T')[0],
        content: { ...mockContent, name: file.name.replace(/\.\w+$/, '').replace(/[_-]/g, ' ') },
      };
      addResume(newResume);
    });
    toast({ title: 'Resume uploaded', description: `${files.length} file(s) added to your library.` });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-4 md:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Your Resume Library</h1>
          <p className="mt-1 text-muted-foreground">{resumes.length} resume{resumes.length !== 1 ? 's' : ''} stored</p>
        </div>
        <Button onClick={() => setView('job-intake')} className="gap-2" disabled={resumes.length === 0}>
          <Sparkles className="h-4 w-4" /> Optimize for Job
        </Button>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search resumes..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
      </div>

      {/* Upload Zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); handleUpload(e.dataTransfer.files); }}
        onClick={() => fileRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 transition-colors ${
          dragOver ? 'border-primary bg-accent' : 'border-border hover:border-primary/50 hover:bg-accent/50'
        }`}
      >
        <Upload className="h-10 w-10 text-primary" />
        <div className="text-center">
          <p className="font-medium text-foreground">Drag & drop or click to upload</p>
          <p className="text-sm text-muted-foreground">PDF, DOCX supported</p>
        </div>
        <input ref={fileRef} type="file" accept=".pdf,.docx,.doc" multiple className="hidden" onChange={(e) => handleUpload(e.target.files)} />
      </div>

      {/* Resume Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence>
          {filtered.map((resume) => (
            <motion.div key={resume.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} layout>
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
                  <Button variant="ghost" size="sm" className="gap-1" onClick={() => {
                    toast({ title: 'Preview', description: `Viewing ${resume.filename}` });
                  }}>
                    <Eye className="h-3.5 w-3.5" /> View
                  </Button>
                  <Button variant="ghost" size="sm" className="gap-1" onClick={() => {
                    const copy: Resume = { ...resume, id: `resume-${Date.now()}`, filename: `Copy of ${resume.filename}` };
                    addResume(copy);
                  }}>
                    <Copy className="h-3.5 w-3.5" /> Duplicate
                  </Button>
                  <Button variant="ghost" size="sm" className="gap-1 text-destructive hover:text-destructive" onClick={() => deleteResume(resume.id)}>
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                </div>
              </Card>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
