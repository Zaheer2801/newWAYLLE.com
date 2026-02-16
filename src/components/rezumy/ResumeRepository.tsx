import { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload, FileText, Trash2, Download, Pencil, Loader2, Tag, Star, StarOff, X, Plus, Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useApp } from '@/context/AppContext';

interface ResumeFile {
  id: string;
  user_id: string;
  file_name: string;
  display_name: string;
  file_path: string;
  file_size: number | null;
  file_type: string | null;
  tags: string[];
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export default function ResumeRepository() {
  const { session } = useApp();
  const { toast } = useToast();
  const [resumes, setResumes] = useState<ResumeFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Rename state
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState('');

  // Tag state
  const [tagId, setTagId] = useState<string | null>(null);
  const [newTag, setNewTag] = useState('');

  const userId = session?.user?.id;

  const fetchResumes = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from('user_resumes')
      .select('*')
      .eq('user_id', userId)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });

    if (!error && data) setResumes(data);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    fetchResumes();
  }, [fetchResumes]);

  const formatFileSize = (bytes: number | null) => {
    if (!bytes) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || !userId) return;
    setUploading(true);

    for (const file of Array.from(files)) {
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (!['pdf', 'docx', 'doc', 'txt'].includes(ext || '')) {
        toast({ title: 'Unsupported format', description: `${file.name} is not supported. Use PDF, DOCX, or TXT.`, variant: 'destructive' });
        continue;
      }
      if (file.size > 20 * 1024 * 1024) {
        toast({ title: 'File too large', description: `${file.name} exceeds 20MB limit.`, variant: 'destructive' });
        continue;
      }

      const filePath = `${userId}/${Date.now()}_${file.name}`;

      const { error: uploadError } = await supabase.storage
        .from('user-resumes')
        .upload(filePath, file);

      if (uploadError) {
        toast({ title: 'Upload failed', description: uploadError.message, variant: 'destructive' });
        continue;
      }

      const displayName = file.name.replace(/\.\w+$/, '').replace(/[_-]/g, ' ');

      const { error: dbError } = await (supabase as any).from('user_resumes').insert({
        user_id: userId,
        file_name: file.name,
        display_name: displayName,
        file_path: filePath,
        file_size: file.size,
        file_type: ext,
        tags: [],
        is_default: resumes.length === 0,
      });

      if (dbError) {
        toast({ title: 'Save failed', description: dbError.message, variant: 'destructive' });
      } else {
        toast({ title: 'Uploaded', description: `${displayName} added to your repository.` });
      }
    }

    setUploading(false);
    fetchResumes();
  };

  const handleDownload = async (resume: ResumeFile) => {
    const { data, error } = await supabase.storage
      .from('user-resumes')
      .download(resume.file_path);

    if (error || !data) {
      toast({ title: 'Download failed', description: error?.message || 'Could not download file.', variant: 'destructive' });
      return;
    }

    const url = URL.createObjectURL(data);
    const a = document.createElement('a');
    a.href = url;
    a.download = resume.file_name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async (resume: ResumeFile) => {
    await supabase.storage.from('user-resumes').remove([resume.file_path]);
    await (supabase as any).from('user_resumes').delete().eq('id', resume.id);
    toast({ title: 'Deleted', description: `${resume.display_name} removed.` });
    fetchResumes();
  };

  const handleRename = async () => {
    if (!renameId || !renameName.trim()) return;
    await (supabase as any).from('user_resumes').update({ display_name: renameName.trim() }).eq('id', renameId);
    setRenameId(null);
    toast({ title: 'Renamed' });
    fetchResumes();
  };

  const handleSetDefault = async (resume: ResumeFile) => {
    if (!userId) return;
    // Unset all defaults first
    await (supabase as any).from('user_resumes').update({ is_default: false }).eq('user_id', userId);
    await (supabase as any).from('user_resumes').update({ is_default: true }).eq('id', resume.id);
    toast({ title: 'Default set', description: `${resume.display_name} is now your default resume.` });
    fetchResumes();
  };

  const handleAddTag = async () => {
    if (!tagId || !newTag.trim()) return;
    const resume = resumes.find(r => r.id === tagId);
    if (!resume) return;
    const updatedTags = [...new Set([...resume.tags, newTag.trim()])];
    await (supabase as any).from('user_resumes').update({ tags: updatedTags }).eq('id', tagId);
    setNewTag('');
    fetchResumes();
  };

  const handleRemoveTag = async (resumeId: string, tag: string) => {
    const resume = resumes.find(r => r.id === resumeId);
    if (!resume) return;
    const updatedTags = resume.tags.filter(t => t !== tag);
    await (supabase as any).from('user_resumes').update({ tags: updatedTags }).eq('id', resumeId);
    fetchResumes();
  };

  const filtered = resumes.filter(r => {
    if (!search) return true;
    const q = search.toLowerCase();
    return r.display_name.toLowerCase().includes(q) ||
      r.file_name.toLowerCase().includes(q) ||
      r.tags.some(t => t.toLowerCase().includes(q));
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Resume Repository</h2>
          <p className="text-sm text-muted-foreground">{resumes.length} resume{resumes.length !== 1 ? 's' : ''} stored</p>
        </div>
        <Button onClick={() => fileRef.current?.click()} disabled={uploading} className="gap-2">
          <Upload className="h-4 w-4" /> Upload Resume
        </Button>
      </div>

      {resumes.length > 3 && (
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search by name or tag..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
        </div>
      )}

      {/* Upload Zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); handleUpload(e.dataTransfer.files); }}
        onClick={() => fileRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 transition-colors ${
          dragOver ? 'border-primary bg-accent' : 'border-border hover:border-primary/50 hover:bg-accent/50'
        } ${uploading ? 'pointer-events-none opacity-60' : ''}`}
      >
        {uploading ? (
          <>
            <Loader2 className="h-10 w-10 text-primary animate-spin" />
            <p className="font-medium text-foreground">Uploading...</p>
          </>
        ) : (
          <>
            <Upload className="h-10 w-10 text-primary" />
            <div className="text-center">
              <p className="font-medium text-foreground">Drag & drop or click to upload</p>
              <p className="text-sm text-muted-foreground">PDF, DOCX, TXT — up to 20MB</p>
            </div>
          </>
        )}
        <input ref={fileRef} type="file" accept=".pdf,.docx,.doc,.txt" multiple className="hidden" onChange={(e) => handleUpload(e.target.files)} />
      </div>

      {/* Resume Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          {resumes.length === 0 ? 'Upload your first resume to get started.' : 'No resumes match your search.'}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence>
            {filtered.map((resume) => (
              <motion.div key={resume.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} layout>
                <Card className="group relative overflow-hidden p-5 transition-shadow hover:shadow-lg">
                  {resume.is_default && (
                    <div className="absolute top-2 right-2">
                      <Badge className="bg-emerald-500/15 text-emerald-500 border-emerald-500/30 text-[10px]">
                        <Star className="h-3 w-3 mr-1 fill-current" /> Default
                      </Badge>
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent">
                      <FileText className="h-5 w-5 text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-semibold text-foreground pr-16">{resume.display_name}</h3>
                      <p className="text-xs text-muted-foreground">{resume.file_name}</p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="secondary">{formatFileSize(resume.file_size)}</Badge>
                    <Badge variant="secondary" className="uppercase">{resume.file_type}</Badge>
                    <span>{new Date(resume.created_at).toLocaleDateString()}</span>
                  </div>

                  {/* Tags */}
                  {resume.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {resume.tags.map(tag => (
                        <Badge key={tag} variant="outline" className="text-[10px] gap-1 pr-1">
                          {tag}
                          <button onClick={() => handleRemoveTag(resume.id, tag)} className="hover:text-destructive ml-0.5">
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    <Button variant="ghost" size="sm" className="gap-1 text-xs h-8" onClick={() => handleDownload(resume)}>
                      <Download className="h-3.5 w-3.5" /> Download
                    </Button>
                    <Button variant="ghost" size="sm" className="gap-1 text-xs h-8" onClick={() => {
                      setRenameId(resume.id);
                      setRenameName(resume.display_name);
                    }}>
                      <Pencil className="h-3.5 w-3.5" /> Rename
                    </Button>
                    <Button variant="ghost" size="sm" className="gap-1 text-xs h-8" onClick={() => {
                      setTagId(tagId === resume.id ? null : resume.id);
                      setNewTag('');
                    }}>
                      <Tag className="h-3.5 w-3.5" /> Tag
                    </Button>
                    <Button variant="ghost" size="sm" className="gap-1 text-xs h-8" onClick={() => handleSetDefault(resume)}>
                      {resume.is_default ? <StarOff className="h-3.5 w-3.5" /> : <Star className="h-3.5 w-3.5" />}
                      {resume.is_default ? 'Unset' : 'Default'}
                    </Button>
                    <Button variant="ghost" size="sm" className="gap-1 text-xs h-8 text-destructive hover:text-destructive" onClick={() => handleDelete(resume)}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </Button>
                  </div>

                  {/* Inline tag input */}
                  <AnimatePresence>
                    {tagId === resume.id && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="mt-3 flex gap-2">
                          <Input
                            placeholder="Add tag (e.g. Tech, Marketing)"
                            value={newTag}
                            onChange={(e) => setNewTag(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') handleAddTag(); }}
                            className="h-8 text-xs"
                          />
                          <Button size="sm" className="h-8 px-3" onClick={handleAddTag} disabled={!newTag.trim()}>
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Rename Dialog */}
      <Dialog open={!!renameId} onOpenChange={(open) => { if (!open) setRenameId(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rename Resume</DialogTitle>
          </DialogHeader>
          <Input value={renameName} onChange={(e) => setRenameName(e.target.value)} placeholder="Resume name" />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRenameId(null)}>Cancel</Button>
            <Button onClick={handleRename}>Save</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
