import { useEffect, useState } from 'react';
import { Plus, X, Loader2, Settings2, Sparkles, FileQuestion } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { getFunctionErrorMessage } from '@/lib/functionError';
import { EmploymentType, WorkAuthorization } from '@/types/resume';

const EMPLOYMENT_TYPE_OPTIONS: { value: EmploymentType; label: string }[] = [
  { value: 'full-time', label: 'Full-time' },
  { value: 'part-time', label: 'Part-time' },
  { value: 'internship', label: 'Internship' },
  { value: 'contract', label: 'Contract' },
];

const WORK_AUTH_OPTIONS: { value: WorkAuthorization; label: string }[] = [
  { value: 'us_citizen_gc', label: 'US Citizen / Green Card — no sponsorship needed' },
  { value: 'need_sponsorship', label: 'I need visa sponsorship now' },
  { value: 'visa_no_sponsorship_needed', label: 'On a visa, no future sponsorship needed' },
  { value: 'no_restriction', label: 'No restriction / not US-based' },
];

function TagInput({ label, placeholder, values, onChange }: { label: string; placeholder: string; values: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const addTag = () => {
    const v = draft.trim();
    if (!v || values.includes(v)) return;
    onChange([...values, v]);
    setDraft('');
  };
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex gap-2">
        <Input
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
        />
        <Button type="button" variant="outline" size="icon" aria-label={`Add ${label}`} onClick={addTag} className="shrink-0">
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <Badge key={v} variant="secondary" className="gap-1">
              {v}
              <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} className="ml-0.5 hover:text-destructive">
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

export default function JobPreferencesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { jobPreferences, saveJobPreferences, resumes, setView } = useApp();
  const { toast } = useToast();
  const [targetRoles, setTargetRoles] = useState<string[]>([]);
  const [experienceYears, setExperienceYears] = useState('');
  const [employmentTypes, setEmploymentTypes] = useState<string[]>([]);
  const [workAuthorization, setWorkAuthorization] = useState<WorkAuthorization>('no_restriction');
  const [locations, setLocations] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [suggestPanelOpen, setSuggestPanelOpen] = useState(false);
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [suggesting, setSuggesting] = useState(false);
  const [suggestedRoles, setSuggestedRoles] = useState<string[] | null>(null);

  useEffect(() => {
    if (!open) return;
    setTargetRoles(jobPreferences?.target_roles || []);
    setExperienceYears(jobPreferences?.experience_years != null ? String(jobPreferences.experience_years) : '');
    setEmploymentTypes(jobPreferences?.employment_types || []);
    setWorkAuthorization(jobPreferences?.work_authorization || 'no_restriction');
    setLocations(jobPreferences?.locations || []);
    setSuggestPanelOpen(false);
    setSuggestedRoles(null);
    setSelectedResumeId(resumes[0]?.id || '');
  }, [open, jobPreferences, resumes]);

  const toggleEmploymentType = (type: string, checked: boolean) => {
    setEmploymentTypes((prev) => (checked ? [...prev, type] : prev.filter((t) => t !== type)));
  };

  const handleSuggestRoles = async () => {
    const resume = resumes.find((r) => r.id === selectedResumeId);
    if (!resume) return;
    setSuggesting(true);
    setSuggestedRoles(null);
    try {
      const { data, error, response } = await supabase.functions.invoke('suggest-job-roles', { body: { resume: resume.content } });
      if (error || data?.error) throw new Error(data?.error || await getFunctionErrorMessage(error, response));
      setSuggestedRoles((data.suggestions || []).filter((r: string) => !targetRoles.includes(r)));
    } catch (err: any) {
      toast({ title: 'Could not generate suggestions', description: err.message || 'Try again.', variant: 'destructive' });
    } finally {
      setSuggesting(false);
    }
  };

  const addSuggestedRole = (role: string) => {
    setTargetRoles((prev) => (prev.includes(role) ? prev : [...prev, role]));
    setSuggestedRoles((prev) => (prev || []).filter((r) => r !== role));
  };

  const handleSave = async () => {
    if (targetRoles.length === 0) {
      toast({ title: 'Add at least one role', description: 'e.g. "Software Engineer" — this is what we\'ll match postings against.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      await saveJobPreferences({
        targetRoles,
        experienceYears: experienceYears.trim() ? Number(experienceYears) : null,
        employmentTypes,
        workAuthorization,
        locations,
      });
      toast({ title: 'Preferences saved', description: 'Every company you track will now be filtered against this.' });
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: 'Failed to save', description: err.message || 'Try again.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-primary" /> Job Search Preferences
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-5 pt-2">
          <p className="text-sm text-muted-foreground">
            Set this up once. Every company you track will be scanned for postings matching this profile — no need to repeat it per company.
          </p>

          <TagInput label="Target roles" placeholder="e.g. Software Engineer" values={targetRoles} onChange={setTargetRoles} />

          {!suggestPanelOpen ? (
            <button
              type="button"
              onClick={() => setSuggestPanelOpen(true)}
              className="flex items-center gap-1.5 text-xs font-medium text-primary hover:underline -mt-2"
            >
              <Sparkles className="h-3.5 w-3.5" /> Not sure? Suggest roles from my resume
            </button>
          ) : (
            <div className="-mt-2 space-y-3 rounded-xl border border-border bg-accent/30 p-4">
              {resumes.length === 0 ? (
                <div className="flex items-start gap-2 text-sm text-muted-foreground">
                  <FileQuestion className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    You don't have a resume in your library yet.{' '}
                    <button type="button" onClick={() => { onOpenChange(false); setView('dashboard'); }} className="font-medium text-primary hover:underline">
                      Upload one
                    </button>{' '}
                    first, then come back.
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    <Select value={selectedResumeId} onValueChange={setSelectedResumeId}>
                      <SelectTrigger className="h-9"><SelectValue placeholder="Choose a resume" /></SelectTrigger>
                      <SelectContent>
                        {resumes.map((r) => <SelectItem key={r.id} value={r.id}>{r.filename}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Button type="button" size="sm" variant="outline" onClick={handleSuggestRoles} disabled={!selectedResumeId || suggesting} className="gap-1.5 shrink-0">
                      {suggesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Suggest
                    </Button>
                  </div>
                  {suggestedRoles && suggestedRoles.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs text-muted-foreground">Click to add:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {suggestedRoles.map((role) => (
                          <button
                            key={role}
                            type="button"
                            onClick={() => addSuggestedRole(role)}
                            className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-background px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                          >
                            <Plus className="h-3 w-3" /> {role}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {suggestedRoles && suggestedRoles.length === 0 && (
                    <p className="text-xs text-muted-foreground">All suggested roles are already added.</p>
                  )}
                </>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label>Years of experience</Label>
            <Input type="number" min={0} placeholder="e.g. 3" value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} className="max-w-[140px]" />
          </div>

          <div className="space-y-2">
            <Label>Employment type</Label>
            <div className="flex flex-wrap gap-4">
              {EMPLOYMENT_TYPE_OPTIONS.map((opt) => (
                <label key={opt.value} className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <Checkbox checked={employmentTypes.includes(opt.value)} onCheckedChange={(c) => toggleEmploymentType(opt.value, !!c)} />
                  {opt.label}
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Work authorization</Label>
            <Select value={workAuthorization} onValueChange={(v) => setWorkAuthorization(v as WorkAuthorization)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {WORK_AUTH_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <TagInput label="Preferred locations (optional)" placeholder="e.g. Remote, San Francisco CA" values={locations} onChange={setLocations} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving} className="gap-2">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Save Preferences
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
