import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, X, Undo, CheckCheck, RotateCcw, Eye, FileText, Pencil, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useApp } from '@/context/AppContext';
import { Suggestion } from '@/types/resume';
import ScorePanel from './ScorePanel';

function SuggestionLine({ suggestion, onAccept, onReject, onUndo, onEdit }: {
  suggestion: Suggestion;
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

export default function ResumeEditor() {
  const { getSelectedResume, suggestions, acceptSuggestion, rejectSuggestion, editSuggestion, acceptAll, resetSuggestions, setView, isAiLoading } = useApp();
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const resume = getSelectedResume();

  if (!resume) return null;

  if (isAiLoading) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-lg font-medium text-foreground">AI is generating tailored suggestions...</p>
        <p className="text-sm text-muted-foreground">Analyzing your resume against the job description</p>
      </div>
    );
  }

  const summarySuggestion = suggestions.find((s) => s.section === 'summary');
  const experienceSuggestions = suggestions.filter((s) => s.section === 'experience');

  return (
    <div className="mx-auto max-w-7xl p-4 md:p-8">
      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Editor - Left */}
        <div className="flex-1 space-y-6 lg:max-w-[65%]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold text-foreground">Optimize Resume</h2>
            <div className="flex gap-2">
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
                  onAccept={() => acceptSuggestion(summarySuggestion.id)}
                  onReject={() => rejectSuggestion(summarySuggestion.id)}
                  onUndo={() => resetSuggestions()}
                  onEdit={(text) => editSuggestion(summarySuggestion.id, text)}
                />
              </div>
            )}
          </Card>

          {/* Experience */}
          {resume.content.experience.map((exp, expIdx) => (
            <Card key={expIdx} className="p-5">
              <h3 className="text-lg font-semibold text-foreground">{exp.title}</h3>
              <p className="text-sm text-muted-foreground">{exp.company} | {exp.location} | {exp.dateRange}</p>
              <div className="mt-4 space-y-3">
                {exp.bullets.map((bullet, bulletIdx) => {
                  const sug = experienceSuggestions.find(
                    (s) => s.experienceIndex === expIdx && s.bulletIndex === bulletIdx
                  );
                  if (sug) {
                    return (
                      <SuggestionLine
                        key={sug.id}
                        suggestion={sug}
                        onAccept={() => acceptSuggestion(sug.id)}
                        onReject={() => rejectSuggestion(sug.id)}
                        onUndo={() => resetSuggestions()}
                        onEdit={(text) => editSuggestion(sug.id, text)}
                      />
                    );
                  }
                  return (
                    <p key={bulletIdx} className="rounded-lg bg-muted p-3 text-sm text-foreground">• {bullet}</p>
                  );
                })}
              </div>
            </Card>
          ))}

          {/* Education & Skills */}
          <Card className="p-5">
            <h3 className="text-lg font-semibold text-foreground">Education</h3>
            {resume.content.education.map((edu, i) => (
              <p key={i} className="mt-2 text-sm text-foreground">{edu.degree} — {edu.university}, {edu.year}</p>
            ))}
          </Card>

          <Card className="p-5">
            <h3 className="text-lg font-semibold text-foreground">Skills</h3>
            <div className="mt-2 space-y-2">
              {resume.content.skills.map((cat) => (
                <div key={cat.category}>
                  <span className="text-sm font-medium text-muted-foreground">{cat.category}: </span>
                  <span className="text-sm text-foreground">{cat.skills.join(', ')}</span>
                </div>
              ))}
            </div>
          </Card>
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
