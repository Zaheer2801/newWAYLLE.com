import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload, FileText, Search, Trash2, Eye, Sparkles, Copy, Pencil, Loader2,
  LayoutGrid, List, Building2, MapPin, Mail, Phone, Crown, Sliders, Bot,
  Receipt, Puzzle, ExternalLink, MessageSquare, CheckCircle2, Flame, FileSpreadsheet, Download, Coins, HelpCircle,
} from 'lucide-react';
import OnboardingGuide, { GuideStepAction } from './OnboardingGuide';
import StickFigureAnimation from './StickFigureAnimation';
import MatchFeedQueue, { FeedReceipt } from './MatchFeedQueue';
import ApplyHubSection from './ApplyHubSection';
import OutreachPrepModal from './OutreachPrepModal';
import PricingDialog from './PricingDialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useApp } from '@/context/AppContext';
import { useSubscription } from '@/hooks/useSubscription';
import { Resume, TailoringIntensity } from '@/types/resume';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { getFunctionErrorMessage } from '@/lib/functionError';
import { extractTextFromFile } from '@/lib/pdfTextExtractor';
import {
  buildDailyApplicationsCsv,
  CreditWalletState,
  DashboardFeatureToggles,
  DEFAULT_FEATURE_TOGGLES,
  EMPTY_WALLET_STATE,
  FEATURE_CREDIT_COSTS,
  fetchServerFeatureToggles,
  fetchServerWallet,
  saveServerFeatureToggles,
  spendServerCredits,
} from '@/lib/creditLedger';
import { disconnectGoogleAuth, getStoredGoogleAuth, initiateGoogleOAuth } from '@/lib/googleOAuth';
import { disconnectCloudGmail, fetchCloudGmailStatus, sendDailyCsvReportViaGmail } from '@/lib/gmailDraftService';
import DashboardFeatureWallet from './DashboardFeatureWallet';

const INTENSITY_OPTIONS: Array<{ id: TailoringIntensity; label: string }> = [
  { id: 'surgical', label: 'Human Surgical' },
  { id: 'honest', label: 'Strict Honest' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'aggressive', label: 'Aggressive' },
];

export default function Dashboard({ hideGuide = false }: { hideGuide?: boolean } = {}) {
  const {
    resumes, addResume, deleteResume, renameResume, selectResume, setView,
    setPendingResume, setIsAiLoading, isAiLoading,
    historyRecords, trackedCompanies, discoveredJobs, applications,
    fetchApplications, fetchHistory, fetchTrackedCompanies, fetchDiscoveredJobs,
    tailoringIntensity, setTailoringIntensity, session, candidateProfile, updateApplicationStatus,
  } = useApp();

  const { isPremium, remaining, refetch: refetchSub } = useSubscription(session?.user?.id);
  const [dashboardTab, setDashboardTab] = useState<'feed' | 'library' | 'apply' | 'receipts'>('feed');
  const [applyMode, setApplyMode] = useState<'review-diff' | 'cloud-auto-apply'>('review-diff');
  const [sessionReceipts, setSessionReceipts] = useState<FeedReceipt[]>([]);
  const [dismissedFeedIds, setDismissedFeedIds] = useState<string[]>([]);
  const [appliedFeedIds, setAppliedFeedIds] = useState<string[]>([]);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [topUpModalOpen, setTopUpModalOpen] = useState(false);
  const [controlsExpanded, setControlsExpanded] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [sendingEod, setSendingEod] = useState(false);
  const [wallet, setWallet] = useState<CreditWalletState>(EMPTY_WALLET_STATE);
  const [featureToggles, setFeatureToggles] = useState<DashboardFeatureToggles>(DEFAULT_FEATURE_TOGGLES);
  const [gmailAuth, setGmailAuth] = useState(() => getStoredGoogleAuth(session?.user?.id));
  const [outreachTarget, setOutreachTarget] = useState<{ title: string; company: string } | null>(null);

  const [search, setSearch] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState('');
  const [previewResume, setPreviewResume] = useState<Resume | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (session?.user?.id) {
      fetchApplications();
      fetchHistory();
      fetchTrackedCompanies();
      fetchDiscoveredJobs();
      const stored = getStoredGoogleAuth(session.user.id);
      setGmailAuth(stored);
      if (!stored.token) {
        void fetchCloudGmailStatus().then((cloud) => {
          if (cloud.connected && cloud.email) {
            setGmailAuth((prev) => ({
              isConnected: true,
              token: prev.token || 'cloud-synced',
              email: prev.email || cloud.email,
            }));
          }
        });
      }
      void fetchServerWallet(session.user.id).then(setWallet);
      void fetchServerFeatureToggles(session.user.id).then(setFeatureToggles);

      const params = new URLSearchParams(window.location.search);
      if (params.get('payment') === 'success') {
        void refetchSub();
        toast({
          title: 'Payment Successful!',
          description: 'Your Waylle credit wallet and subscription limits have been updated.',
        });
        params.delete('payment');
        const nextUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : '');
        window.history.replaceState(null, '', nextUrl);
      }
    }
  }, [session?.user?.id, fetchApplications, fetchHistory, fetchTrackedCompanies, fetchDiscoveredJobs, refetchSub, toast]);

  const handleUpdateToggles = (next: DashboardFeatureToggles) => {
    setFeatureToggles(next);
    void saveServerFeatureToggles(session?.user?.id, next);
  };

  const handleChargeCredits = async (amount: number, label: string): Promise<boolean> => {
    const res = await spendServerCredits(session?.user?.id, amount, 'apply', label, true);
    setWallet(res.state);
    if (!res.ok) {
      toast({
        title: 'Insufficient usage credits',
        description: res.error,
        variant: 'destructive',
      });
      setTopUpModalOpen(true);
      return false;
    }
    return true;
  };

  const handleTopUp = async (credits: number, _label: string, packId = 'pack_1000') => {
    if (!session?.user?.id) {
      toast({ title: 'Sign in required', description: 'Please sign in with Google to add credits.', variant: 'destructive' });
      return;
    }
    toast({
      title: 'Opening Checkout...',
      description: `Preparing secure Dodo Payments checkout for ${credits.toLocaleString()} credits.`,
    });
    try {
      const { data, error } = await supabase.functions.invoke('create-dodo-checkout', {
        body: {
          plan_id: packId,
          return_url: window.location.origin + '/?payment=success',
        },
      });
      if (!error && data?.checkout_url) {
        window.location.href = data.checkout_url;
        return;
      }
    } catch {
      // Fallback to PricingDialog below
    }
    setPricingOpen(true);
  };

  const handleConnectGmail = async () => {
    const res = await initiateGoogleOAuth(undefined, session?.user?.id);
    if (res.ok) {
      setGmailAuth(getStoredGoogleAuth(session?.user?.id));
      toast({
        title: 'Gmail Connected for Direct Send & EOD CSV',
        description: res.email ? `Connected as ${res.email}` : 'Ready to send directly via Gmail API.',
      });
    } else {
      toast({
        title: 'Gmail Connect Notice',
        description: res.error || 'Could not authorize Google popup.',
        variant: 'destructive',
      });
    }
  };

  const handleDisconnectGmail = () => {
    disconnectGoogleAuth(session?.user?.id);
    void disconnectCloudGmail();
    setGmailAuth(getStoredGoogleAuth(session?.user?.id));
    toast({ title: 'Disconnected Gmail' });
  };

  const todayCsvReport = buildDailyApplicationsCsv(applications);

  const handleDownloadCsv = () => {
    const blob = new Blob([todayCsvReport.csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = todayCsvReport.filename;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      title: `Downloaded ${todayCsvReport.filename}`,
      description: `${todayCsvReport.todayCount} applied today (${todayCsvReport.totalCount} total tracked).`,
    });
  };

  const handleSendEodReport = async () => {
    const charge = await spendServerCredits(
      session?.user?.id,
      FEATURE_CREDIT_COSTS.eodCsvReport,
      'eod_csv',
      `End-of-Day CSV Report (${todayCsvReport.dateStr})`,
      false
    );
    if (!charge.ok) {
      toast({ title: 'Not enough credits', description: charge.error, variant: 'destructive' });
      setTopUpModalOpen(true);
      return;
    }
    setWallet(charge.state);
    setSendingEod(true);
    try {
      const targetEmail = gmailAuth.email || candidateProfile.email || session?.user?.email || '';
      if (targetEmail && (gmailAuth.token || session?.user?.id)) {
        const res = await sendDailyCsvReportViaGmail(
          {
            toEmail: targetEmail,
            candidateName: candidateProfile.full_name || 'Candidate',
            dateStr: todayCsvReport.dateStr,
            todayCount: todayCsvReport.todayCount,
            totalCount: todayCsvReport.totalCount,
            csvFilename: todayCsvReport.filename,
            csvContent: todayCsvReport.csv,
          },
          gmailAuth.token === 'cloud-synced' ? undefined : gmailAuth.token || undefined
        );
        if (res.ok) {
          toast({
            title: 'End-of-Day CSV Emailed to Your Gmail!',
            description: `Sent ${todayCsvReport.filename} (${todayCsvReport.todayCount} applied today) to ${targetEmail}.`,
          });
          return;
        }
        toast({
          title: 'Gmail Send Notice — Downloading CSV Instead',
          description: res.error || 'Could not reach Gmail API; saved CSV locally.',
        });
      } else {
        toast({
          title: `End-of-Day Report Ready (-${FEATURE_CREDIT_COSTS.eodCsvReport} cr)`,
          description: `Generated ${todayCsvReport.filename} (${todayCsvReport.todayCount} today). Connect Gmail for 1-click inbox delivery.`,
        });
      }
      handleDownloadCsv();
    } finally {
      setSendingEod(false);
    }
  };

  const filtered = resumes.filter((r) => r.filename.toLowerCase().includes(search.toLowerCase()));
  const receiptKey = (company: string, title: string) =>
    `${company.trim().toLowerCase()}::${title.trim().toLowerCase()}`;
  const receiptMetaByKey = new Map(
    sessionReceipts.map((r) => [receiptKey(r.company, r.jobTitle), r])
  );
  const uniqueApplicationsMap = new Map<string, (typeof applications)[number]>();
  for (const app of applications) {
    const key = receiptKey(app.company_name, app.job_title);
    if (!uniqueApplicationsMap.has(key)) {
      uniqueApplicationsMap.set(key, app);
    }
  }
  const uniqueApplications = Array.from(uniqueApplicationsMap.values());
  const unmatchedSessionReceipts = sessionReceipts.filter(
    (r) => !uniqueApplicationsMap.has(receiptKey(r.company, r.jobTitle))
  );
  const totalReceipts = uniqueApplications.length + unmatchedSessionReceipts.length;
  const feedCount = Math.max(0, discoveredJobs.length + 4 - dismissedFeedIds.length - appliedFeedIds.length);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];

    setIsAiLoading(true);
    toast({ title: 'Extracting resume...', description: 'Parsing your resume content.' });

    try {
      const text = await extractTextFromFile(file);

      if (!text || text.trim().length < 20) {
        toast({ title: 'Could not read file', description: 'Please upload a readable PDF or DOCX, or paste the resume text.', variant: 'destructive' });
        setIsAiLoading(false);
        return;
      }

      const filename = file.name.replace(/\.\w+$/, '').replace(/[_-]/g, ' ');
      const { data, error, response } = await supabase.functions.invoke('extract-resume', {
        body: { text },
      });

      if (error || data?.error) {
        const message = data?.error || await getFunctionErrorMessage(error, response);
        toast({ title: 'Extraction failed', description: message, variant: 'destructive' });
        setIsAiLoading(false);
        return;
      }

      setPendingResume(filename, data);
      setView('resume-review');
    } catch (err: unknown) {
      toast({ title: 'Error', description: err instanceof Error ? err.message : 'Failed to extract resume.', variant: 'destructive' });
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleGuideNavigate = (target: GuideStepAction['target']) => {
    if (target === 'configure') {
      setControlsExpanded(true);
      return;
    }
    setDashboardTab(target);
  };

  return (
    <div className="space-y-5">
      {!hideGuide && (
        <OnboardingGuide
          forceOpen={guideOpen}
          onClose={() => setGuideOpen(false)}
          onNavigate={handleGuideNavigate}
        />
      )}

      {/* Top Command Center Header (Clean: Balance + Guide + Primary CTA) */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-3xl font-bold text-foreground">Career Command Center</h1>
            <button
              type="button"
              onClick={() => setTopUpModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#9ECB45]/20 border border-[#9ECB45]/40 px-3 py-1 text-xs font-bold text-[#486810] dark:text-[#9ECB45] hover:bg-[#9ECB45]/30 transition-colors"
            >
              <Coins className="h-3.5 w-3.5" />
              {wallet.balance.toLocaleString()} credits (~${(wallet.balance * 0.005).toFixed(2)})
            </button>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Review matched roles, choose credits per feature, autofill ATS forms, and track applications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setGuideOpen((prev) => !prev)}
            className="gap-1.5 rounded-full text-xs"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#7569DE]" /> Guide
          </Button>
          <Button onClick={() => setView('job-intake')} className="gap-2 bg-[#7569DE] hover:bg-[#6558d3] text-white rounded-full px-5">
            <Sparkles className="h-4 w-4" /> Tailor for Custom Job
          </Button>
        </div>
      </div>

      {/* Unified Collapsible Mode & Feature Credit Bar */}
      <DashboardFeatureWallet
        wallet={wallet}
        toggles={featureToggles}
        onUpdateToggles={handleUpdateToggles}
        tailoringIntensity={tailoringIntensity}
        onChangeIntensity={setTailoringIntensity}
        applyMode={applyMode}
        onChangeApplyMode={setApplyMode}
        onTopUp={handleTopUp}
        onSendEodReport={handleSendEodReport}
        sendingEod={sendingEod}
        gmailEmail={gmailAuth.email}
        gmailConnected={gmailAuth.isConnected}
        onConnectGmail={handleConnectGmail}
        onDisconnectGmail={handleDisconnectGmail}
        todayAppliedCount={todayCsvReport.todayCount}
        topUpModalOpen={topUpModalOpen}
        onTopUpModalOpenChange={setTopUpModalOpen}
        expanded={controlsExpanded}
        onExpandedChange={setControlsExpanded}
      />

      {/* 4 Vibrant Color-Coded Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card
          className="p-4 flex items-center gap-3 cursor-pointer hover:border-[#FFA046] transition-colors"
          onClick={() => setDashboardTab('feed')}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFA046] text-slate-950">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono text-xl font-bold text-foreground">{feedCount}</p>
            <p className="text-xs text-muted-foreground">Match Queue</p>
          </div>
        </Card>

        <Card
          className="p-4 flex items-center gap-3 cursor-pointer hover:border-[#7569DE] transition-colors"
          onClick={() => setDashboardTab('library')}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#7569DE] text-white">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono text-xl font-bold text-foreground">{resumes.length}</p>
            <p className="text-xs text-muted-foreground">Base Resumes</p>
          </div>
        </Card>

        <Card
          className="p-4 flex items-center gap-3 cursor-pointer hover:border-[#9ECB45] transition-colors"
          onClick={() => setDashboardTab('receipts')}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#9ECB45] text-slate-950">
            <Receipt className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono text-xl font-bold text-foreground">{totalReceipts}</p>
            <p className="text-xs text-muted-foreground">Applied & Receipts</p>
          </div>
        </Card>

        <Card
          className="p-4 flex items-center gap-3 cursor-pointer hover:border-[#FE6845] transition-colors"
          onClick={() => setView('watchlist')}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FE6845] text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono text-xl font-bold text-foreground">{trackedCompanies.length}</p>
            <p className="text-xs text-muted-foreground">Watched Companies</p>
          </div>
        </Card>
      </div>

      {/* Main Command Center Tabs */}
      <Tabs value={dashboardTab} onValueChange={(v) => setDashboardTab(v as 'feed' | 'library' | 'apply' | 'receipts')} className="space-y-6">
        <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 h-auto p-1 bg-muted rounded-2xl">
          <TabsTrigger value="feed" className="gap-1.5 py-2.5 text-xs font-semibold rounded-xl">
            <Flame className="h-3.5 w-3.5 text-[#FFA046]" /> Match Feed
          </TabsTrigger>
          <TabsTrigger value="library" className="gap-1.5 py-2.5 text-xs font-semibold rounded-xl">
            <FileText className="h-3.5 w-3.5 text-[#7569DE]" /> Resume Library ({resumes.length})
          </TabsTrigger>
          <TabsTrigger value="apply" className="gap-1.5 py-2.5 text-xs font-semibold rounded-xl">
            <Puzzle className="h-3.5 w-3.5 text-[#FE6845]" /> Auto-Apply & Extension
          </TabsTrigger>
          <TabsTrigger value="receipts" className="gap-1.5 py-2.5 text-xs font-semibold rounded-xl">
            <Receipt className="h-3.5 w-3.5 text-[#9ECB45]" /> Receipts & Follow-Ups ({totalReceipts})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Quick-Approve / Swipe Match Feed */}
        <TabsContent value="feed">
          <MatchFeedQueue
            applyMode={applyMode}
            dismissedIds={dismissedFeedIds}
            appliedIds={appliedFeedIds}
            onDismiss={(id) => setDismissedFeedIds((prev) => [...prev, id])}
            onRestoreDismissed={() => setDismissedFeedIds([])}
            featureToggles={featureToggles}
            onChargeCredits={handleChargeCredits}
            onLogReceipt={(rcpt, itemId) => {
              setSessionReceipts((prev) => [rcpt, ...prev]);
              setAppliedFeedIds((prev) => [...prev, itemId]);
            }}
          />
        </TabsContent>

        {/* TAB 2: Resume Library (Full Existing Controls) */}
        <TabsContent value="library" className="space-y-6">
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
            className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 transition-colors bg-card ${
              dragOver ? 'border-[#7569DE] bg-[#7569DE]/5' : 'border-border hover:border-[#7569DE]/60'
            } ${isAiLoading ? 'pointer-events-none opacity-60' : ''}`}
          >
            {isAiLoading ? (
              <>
                <Loader2 className="h-10 w-10 text-[#7569DE] animate-spin" />
                <div className="text-center">
                  <p className="font-medium text-foreground">Extracting resume...</p>
                  <p className="text-sm text-muted-foreground">This may take a few seconds</p>
                </div>
                <StickFigureAnimation />
              </>
            ) : (
              <>
                <div className="h-12 w-12 rounded-2xl bg-[#7569DE]/15 text-[#7569DE] flex items-center justify-center">
                  <Upload className="h-6 w-6" />
                </div>
                <div className="text-center">
                  <p className="font-semibold text-foreground">Drag & drop or click to upload</p>
                  <p className="text-sm text-muted-foreground">PDF, DOCX supported</p>
                </div>
              </>
            )}
            <input ref={fileRef} type="file" accept=".pdf,.docx,.doc,.txt" className="hidden" onChange={(e) => handleUpload(e.target.files)} />
          </div>

          <div className={viewMode === 'grid' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'flex flex-col gap-3'}>
            <AnimatePresence>
              {filtered.map((resume) => (
                <motion.div key={resume.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} layout>
                  {viewMode === 'grid' ? (
                    <Card className="group relative overflow-hidden p-5 transition-shadow hover:shadow-lg">
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#7569DE]/10">
                          <FileText className="h-5 w-5 text-[#7569DE]" />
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
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        <Button variant="ghost" size="sm" className="gap-1" onClick={() => setPreviewResume(resume)}>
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
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#7569DE]/10">
                        <FileText className="h-5 w-5 text-[#7569DE]" />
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
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label={`View ${resume.filename}`} onClick={() => setPreviewResume(resume)}>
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

          {filtered.length === 0 && (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              {search.trim()
                ? `No resumes matching "${search.trim()}".`
                : 'No resumes stored yet. Upload a PDF or DOCX above to get started.'}
            </Card>
          )}
        </TabsContent>

        {/* TAB 3: Auto-Apply & Chrome Extension Hub */}
        <TabsContent value="apply">
          <ApplyHubSection />
        </TabsContent>

        {/* TAB 4: Submission Receipts & Follow-Ups */}
        <TabsContent value="receipts" className="space-y-4">
          <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-[#9ECB45]/35 bg-[#9ECB45]/[0.04]">
            <div>
              <h4 className="font-display text-sm font-bold text-foreground flex items-center gap-1.5">
                <FileSpreadsheet className="h-4 w-4 text-[#5d801c] dark:text-[#9ECB45]" />
                End-of-Day Application CSV Report ({todayCsvReport.dateStr})
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                {todayCsvReport.todayCount} logged today · {todayCsvReport.totalCount} total tracked across your pipeline.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={handleDownloadCsv} className="gap-1.5 text-xs">
                <Download className="h-3.5 w-3.5" /> Download CSV (Free)
              </Button>
              <Button
                size="sm"
                disabled={sendingEod}
                onClick={handleSendEodReport}
                className="gap-1.5 text-xs bg-[#7569DE] hover:bg-[#6558d3] text-white"
              >
                {sendingEod ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                Email CSV to Gmail (-{FEATURE_CREDIT_COSTS.eodCsvReport} cr)
              </Button>
            </div>
          </Card>

          {totalReceipts === 0 ? (
            <Card className="p-10 text-center space-y-3">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-[#9ECB45]/20 text-[#5d801c] dark:text-[#9ECB45] flex items-center justify-center">
                <Receipt className="h-6 w-6" />
              </div>
              <h3 className="font-display text-lg font-bold text-foreground">No submission receipts yet</h3>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                Approve roles from your Match Feed or add applications in the Pipeline to see submission receipts, outreach kits, and follow-up reminders here.
              </p>
              <Button size="sm" onClick={() => setDashboardTab('feed')} className="bg-[#7569DE] text-white">
                Go to Match Feed
              </Button>
            </Card>
          ) : (
            <div className="space-y-3">
              {uniqueApplications.map((app) => {
                const meta = receiptMetaByKey.get(receiptKey(app.company_name, app.job_title));
                return (
                  <Card
                    key={app.id}
                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      app.status === 'applied' || meta ? 'border-l-4 border-l-[#9ECB45]' : ''
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-display font-bold text-foreground">{app.job_title}</h4>
                        <Badge
                          variant={app.status === 'applied' ? 'default' : 'secondary'}
                          className={`text-[10px] capitalize ${
                            app.status === 'applied'
                              ? 'bg-[#9ECB45]/20 text-[#486810] dark:text-[#9ECB45] border-0'
                              : ''
                          }`}
                        >
                          {app.status === 'applied' && <CheckCircle2 className="h-3 w-3 mr-1" />}
                          {meta ? `Applied (${meta.appliedAt})` : app.status}
                        </Badge>
                        {meta?.ats && (
                          <Badge variant="outline" className="text-[10px] font-mono">{meta.ats}</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {app.company_name}
                        {meta
                          ? ` • ${meta.score}% Tailored Fit • Mode: ${meta.mode === 'cloud-auto-apply' ? 'Cloud Auto-Apply' : 'Assisted Apply'}`
                          : ` • Updated ${new Date(app.updated_at).toLocaleDateString()}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {app.status !== 'interviewing' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs"
                          onClick={() => updateApplicationStatus(app.id, 'interviewing')}
                        >
                          Mark Interviewing
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5 text-xs"
                        onClick={() => setOutreachTarget({ title: app.job_title, company: app.company_name })}
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-[#FFA046]" /> Follow-Up & Prep
                      </Button>
                      {(app.job_url || meta?.jobUrl) && (
                        <a href={app.job_url || meta?.jobUrl || '#'} target="_blank" rel="noopener noreferrer">
                          <Button size="sm" variant="ghost" className="gap-1 text-xs">
                            <ExternalLink className="h-3.5 w-3.5" /> Posting
                          </Button>
                        </a>
                      )}
                    </div>
                  </Card>
                );
              })}

              {unmatchedSessionReceipts.map((rcpt) => (
                <Card key={rcpt.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-4 border-l-[#9ECB45]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-display font-bold text-foreground">{rcpt.jobTitle}</h4>
                      <Badge className="bg-[#9ECB45]/20 text-[#486810] dark:text-[#9ECB45] border-0 text-[10px]">
                        <CheckCircle2 className="h-3 w-3 mr-1" /> Receipt Logged ({rcpt.appliedAt})
                      </Badge>
                      <Badge variant="outline" className="text-[10px] font-mono">{rcpt.ats}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {rcpt.company} • {rcpt.score}% Tailored Fit • Mode: {rcpt.mode === 'cloud-auto-apply' ? 'Cloud Auto-Apply' : 'Assisted Apply'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 text-xs"
                      onClick={() => setOutreachTarget({ title: rcpt.jobTitle, company: rcpt.company })}
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-[#FFA046]" /> Follow-Up & Prep
                    </Button>
                    {rcpt.jobUrl && (
                      <a href={rcpt.jobUrl} target="_blank" rel="noopener noreferrer">
                        <Button size="sm" variant="ghost" className="gap-1 text-xs">
                          <ExternalLink className="h-3.5 w-3.5" /> Posting
                        </Button>
                      </a>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Resume Quick-View Dialog */}
      <Dialog open={!!previewResume} onOpenChange={(open) => { if (!open) setPreviewResume(null); }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {previewResume && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center justify-between gap-2 pr-6">
                  <span>{previewResume.filename}</span>
                  <Badge variant="secondary">{previewResume.fileSize}</Badge>
                </DialogTitle>
                <DialogDescription>
                  Uploaded {previewResume.uploadDate} • Last modified {previewResume.lastModified}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5 pt-2 text-sm">
                <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-1.5">
                  <h4 className="font-bold text-base text-foreground">{previewResume.content.name}</h4>
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                    {previewResume.content.email && (
                      <span className="flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> {previewResume.content.email}</span>
                    )}
                    {previewResume.content.phone && (
                      <span className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {previewResume.content.phone}</span>
                    )}
                    {previewResume.content.location && (
                      <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {previewResume.content.location}</span>
                    )}
                  </div>
                </div>

                {previewResume.content.summary && (
                  <div className="space-y-1">
                    <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Summary</h5>
                    <p className="text-foreground/90 leading-relaxed">{previewResume.content.summary}</p>
                  </div>
                )}

                {previewResume.content.experience?.length > 0 && (
                  <div className="space-y-3">
                    <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Experience</h5>
                    {previewResume.content.experience.map((exp, idx) => (
                      <div key={idx} className="space-y-1 border-l-2 border-[#7569DE]/40 pl-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="font-semibold text-foreground">{exp.title} — {exp.company}</p>
                          <span className="text-xs text-muted-foreground">{exp.dateRange}</span>
                        </div>
                        <ul className="list-disc list-inside space-y-0.5 text-xs text-muted-foreground">
                          {exp.bullets?.slice(0, 4).map((b, bi) => (
                            <li key={bi}>{b}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}

                {previewResume.content.skills?.length > 0 && (
                  <div className="space-y-2">
                    <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Skills</h5>
                    <div className="flex flex-wrap gap-1.5">
                      {previewResume.content.skills.flatMap((cat) => cat.skills || []).slice(0, 20).map((skill) => (
                        <Badge key={skill} variant="secondary" className="text-xs">{skill}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-border">
                  <Button variant="outline" onClick={() => setPreviewResume(null)}>Close</Button>
                  <Button
                    className="gap-1.5"
                    onClick={() => {
                      selectResume(previewResume.id);
                      setPreviewResume(null);
                      setView('job-intake');
                    }}
                  >
                    <Sparkles className="h-4 w-4" /> Optimize for Job
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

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

      <PricingDialog open={pricingOpen} onOpenChange={setPricingOpen} onSuccess={refetchSub} />

      {outreachTarget && (
        <OutreachPrepModal
          open={!!outreachTarget}
          onOpenChange={(open) => { if (!open) setOutreachTarget(null); }}
          resume={resumes[0]?.content || {
            name: candidateProfile.full_name || 'Candidate',
            email: candidateProfile.email || '',
            phone: candidateProfile.phone || '',
            location: candidateProfile.current_location || '',
            linkedin: candidateProfile.linkedin_url || '',
            summary: candidateProfile.bio || '',
            experience: [],
            education: [],
            skills: [],
            certifications: [],
          }}
          job={{
            id: 'rcpt-job',
            title: outreachTarget.title,
            company: outreachTarget.company,
            location: '',
            requirements: [],
            responsibilities: [],
            skills: [],
            rawText: '',
          }}
          profile={candidateProfile}
        />
      )}
    </div>
  );
}
