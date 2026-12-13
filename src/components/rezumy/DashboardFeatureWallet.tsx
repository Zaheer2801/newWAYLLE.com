import { useState } from 'react';
import {
  Coins, Plus, Mail, FileSpreadsheet, Sparkles, ShieldCheck, Send,
  History, CheckCircle2, Loader2, Bot, Filter, ChevronDown, ChevronUp, Sliders,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import {
  computeApplicationCredits,
  CreditWalletState,
  DashboardFeatureToggles,
  FEATURE_CREDIT_COSTS,
  TOPUP_PACKS,
} from '@/lib/creditLedger';
import { shouldAutoReplyRecruiterEmail } from '@/lib/gmailDraftService';
import { TailoringIntensity } from '@/types/resume';
import { useToast } from '@/hooks/use-toast';

const INTENSITY_LABELS: Record<TailoringIntensity, string> = {
  surgical: 'Human Surgical (0 AI)',
  honest: 'Strict Honest',
  balanced: 'Balanced',
  aggressive: 'Aggressive',
};

interface DashboardFeatureWalletProps {
  wallet: CreditWalletState;
  toggles: DashboardFeatureToggles;
  onUpdateToggles: (next: DashboardFeatureToggles) => void;
  tailoringIntensity: TailoringIntensity;
  onChangeIntensity: (mode: TailoringIntensity) => void;
  applyMode: 'review-diff' | 'cloud-auto-apply';
  onChangeApplyMode: (mode: 'review-diff' | 'cloud-auto-apply') => void;
  onTopUp: (credits: number, label: string, packId?: string) => void;
  onSendEodReport: () => Promise<void> | void;
  sendingEod: boolean;
  gmailEmail: string | null;
  gmailConnected: boolean;
  onConnectGmail: () => void;
  onDisconnectGmail: () => void;
  todayAppliedCount: number;
  topUpModalOpen: boolean;
  onTopUpModalOpenChange: (open: boolean) => void;
  expanded: boolean;
  onExpandedChange: (open: boolean) => void;
}

export default function DashboardFeatureWallet({
  wallet,
  toggles,
  onUpdateToggles,
  tailoringIntensity,
  onChangeIntensity,
  applyMode,
  onChangeApplyMode,
  onTopUp,
  onSendEodReport,
  sendingEod,
  gmailEmail,
  gmailConnected,
  onConnectGmail,
  onDisconnectGmail,
  todayAppliedCount,
  topUpModalOpen,
  onTopUpModalOpenChange,
  expanded,
  onExpandedChange,
}: DashboardFeatureWalletProps) {
  const { toast } = useToast();
  const [ledgerOpen, setLedgerOpen] = useState(false);

  const costBreakdown = computeApplicationCredits(toggles);
  const dollarEquivalent = (wallet.balance * 0.005).toFixed(2);
  const isLow = wallet.balance < Math.max(10, costBreakdown.total);

  const setToggle = (
    key: keyof Pick<DashboardFeatureToggles, 'aiTailor' | 'aiCoverLetter' | 'gmailAutoSend' | 'gmailAutoReply' | 'eodCsvReport'>,
    val: boolean
  ) => {
    onUpdateToggles({ ...toggles, [key]: val });
  };

  const runFilterSelfCheck = () => {
    const recruiterCheck = shouldAutoReplyRecruiterEmail({
      from: 'recruiter@acme.com',
      subject: 'Interview availability for Senior Engineer role',
      snippet: 'Hi! Are you available this week for a 20-minute chat? Please send your latest resume.',
    });
    const noreplyCheck = shouldAutoReplyRecruiterEmail({
      from: 'no-reply@greenhouse.io',
      subject: 'Thank you for applying to Acme',
      snippet: 'We received your application. Unfortunately if your profile does not match...',
    });
    toast({
      title: 'Auto-Reply Guard Verified',
      description: `Recruiter invite → ${recruiterCheck.shouldReply ? 'Auto-Reply' : 'Skip'} | ATS/Rejection → ${noreplyCheck.shouldReply ? 'Auto-Reply' : 'Blocked cleanly'}`,
    });
  };

  return (
    <>
      <Card className="p-3.5 sm:p-4 space-y-3 border-[#7569DE]/25">
        {/* Compact Single-Line Summary Bar (Reduces Dashboard button clutter cleanly) */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <Sliders className="h-3.5 w-3.5 text-[#7569DE]" />
              {INTENSITY_LABELS[tailoringIntensity]}
            </span>
            <span className="text-muted-foreground">•</span>
            <span className="text-muted-foreground">
              {applyMode === 'cloud-auto-apply' ? 'Cloud Auto-Apply' : 'Review Diff First'}
            </span>
            <span className="text-muted-foreground">•</span>
            <Badge variant="secondary" className="font-mono text-[11px] px-2 py-0.5">
              {costBreakdown.total} credits / app (${(costBreakdown.total * 0.005).toFixed(2)})
            </Badge>
            <span className={`text-[11px] font-medium ${isLow ? 'text-[#FE6845]' : 'text-muted-foreground'}`}>
              · {wallet.balance.toLocaleString()} left (~${dollarEquivalent})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onExpandedChange(!expanded)}
              className="h-8 gap-1.5 text-xs"
            >
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {expanded ? 'Hide Mode & Credits' : 'Customize Mode & Add-ons'}
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={() => onTopUpModalOpenChange(true)}
              className="h-8 gap-1 text-xs bg-[#7569DE] hover:bg-[#6558d3] text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Top Up ($5)
            </Button>
          </div>
        </div>

        {/* Expanded Panel: Mode Selectors + Opt-In Feature Toggles + Gmail + Ledger */}
        {expanded && (
          <div className="space-y-4 border-t border-border pt-4">
            {/* Compact Mode Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Tailoring Mode
                </label>
                <Select
                  value={tailoringIntensity}
                  onValueChange={(v) => {
                    const mode = v as TailoringIntensity;
                    onChangeIntensity(mode);
                    toast({ title: `Mode set to ${INTENSITY_LABELS[mode]}` });
                  }}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="surgical">Human Surgical (0 AI · natural voice)</SelectItem>
                    <SelectItem value="honest">Strict Honest (0 fabricated numbers)</SelectItem>
                    <SelectItem value="balanced">Balanced (JD keywords + readability)</SelectItem>
                    <SelectItem value="aggressive">Aggressive (Max keyword boost)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Apply Mode
                </label>
                <Select
                  value={applyMode}
                  onValueChange={(v) => onChangeApplyMode(v as 'review-diff' | 'cloud-auto-apply')}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="review-diff">Review Diff First (Recommended)</SelectItem>
                    <SelectItem value="cloud-auto-apply">Cloud Auto-Apply Agent</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                {gmailConnected ? (
                  <div className="inline-flex items-center gap-2 rounded-lg border border-[#9ECB45]/40 bg-[#9ECB45]/10 px-2.5 py-1.5 text-xs">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#5d801c] dark:text-[#9ECB45]" />
                    <span className="font-medium text-foreground max-w-[140px] truncate">{gmailEmail || 'Gmail Ready'}</span>
                    <button
                      type="button"
                      onClick={onDisconnectGmail}
                      className="text-[11px] text-muted-foreground hover:text-[#FE6845] underline"
                    >
                      Disconnect
                    </button>
                  </div>
                ) : (
                  <Button type="button" size="sm" variant="outline" onClick={onConnectGmail} className="h-9 gap-1.5 text-xs">
                    <Mail className="h-3.5 w-3.5 text-[#FE6845]" /> Connect Gmail
                  </Button>
                )}

                <Button type="button" size="sm" variant="outline" onClick={() => setLedgerOpen(true)} className="h-9 gap-1.5 text-xs">
                  <History className="h-3.5 w-3.5" /> Usage Ledger
                </Button>
              </div>
            </div>

            {/* Opt-In Credit Add-Ons */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Optional Add-Ons (Base Match + Proofread = {FEATURE_CREDIT_COSTS.baseApply} cr)
                </p>
                <span className="text-[11px] text-muted-foreground">
                  45 free starter credits · 1,000 credits = $5
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <label className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/25 px-3 py-2.5 cursor-pointer hover:border-[#7569DE]/40 transition-colors">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Sparkles className="h-3.5 w-3.5 text-[#7569DE] shrink-0" />
                      <span className="truncate">AI Resume Tailor</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">+{FEATURE_CREDIT_COSTS.aiTailor} credits / app</p>
                  </div>
                  <Switch
                    checked={toggles.aiTailor}
                    onCheckedChange={(v) => setToggle('aiTailor', v)}
                    aria-label="Toggle AI Resume Tailor"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/25 px-3 py-2.5 cursor-pointer hover:border-[#FFA046]/40 transition-colors">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Mail className="h-3.5 w-3.5 text-[#FFA046] shrink-0" />
                      <span className="truncate">AI Cover Letter</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">+{FEATURE_CREDIT_COSTS.aiCoverLetter} credits / app</p>
                  </div>
                  <Switch
                    checked={toggles.aiCoverLetter}
                    onCheckedChange={(v) => setToggle('aiCoverLetter', v)}
                    aria-label="Toggle AI Cover Letter"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/25 px-3 py-2.5 cursor-pointer hover:border-[#FE6845]/40 transition-colors">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Send className="h-3.5 w-3.5 text-[#FE6845] shrink-0" />
                      <span className="truncate">Gmail Direct Send</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">+{FEATURE_CREDIT_COSTS.gmailAutoSend} credits (No Drafts)</p>
                  </div>
                  <Switch
                    checked={toggles.gmailAutoSend}
                    onCheckedChange={(v) => setToggle('gmailAutoSend', v)}
                    aria-label="Toggle Gmail Direct Auto-Send"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/25 px-3 py-2.5 cursor-pointer hover:border-[#9ECB45]/40 transition-colors">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <FileSpreadsheet className="h-3.5 w-3.5 text-[#5d801c] dark:text-[#9ECB45] shrink-0" />
                      <span className="truncate">EOD CSV to Gmail</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">+{FEATURE_CREDIT_COSTS.eodCsvReport} credits / day</p>
                  </div>
                  <Switch
                    checked={toggles.eodCsvReport}
                    onCheckedChange={(v) => setToggle('eodCsvReport', v)}
                    aria-label="Toggle End-of-Day CSV Report"
                  />
                </label>
              </div>
            </div>

            {/* Auto-Reply Rules & EOD Strip */}
            {(toggles.gmailAutoSend || toggles.eodCsvReport) && (
              <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2.5">
                {toggles.gmailAutoSend && (
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-foreground">
                          <Bot className="h-3.5 w-3.5 text-[#FE6845]" /> Recruiter Thread Auto-Reply Rules
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          <ShieldCheck className="h-3 w-3 mr-1 text-[#9ECB45]" /> Skips no-reply & rejections
                        </Badge>
                      </div>
                      <Input
                        value={toggles.autoReplyRules.availabilityNote}
                        onChange={(e) =>
                          onUpdateToggles({
                            ...toggles,
                            autoReplyRules: { ...toggles.autoReplyRules, availabilityNote: e.target.value },
                          })
                        }
                        placeholder="Auto-reply availability snippet..."
                        className="h-8 text-xs bg-background"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                        <Switch
                          checked={toggles.gmailAutoReply}
                          onCheckedChange={(v) => setToggle('gmailAutoReply', v)}
                        />
                        <span>Thread Auto-Reply</span>
                      </label>
                      <Button type="button" size="sm" variant="outline" onClick={runFilterSelfCheck} className="h-8 gap-1 text-xs">
                        <Filter className="h-3 w-3" /> Test Filter
                      </Button>
                    </div>
                  </div>
                )}

                {toggles.eodCsvReport && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 border-t border-border/60">
                    <p className="text-xs text-muted-foreground">
                      <strong className="text-foreground">End-of-Day Report:</strong> {todayAppliedCount} application{todayAppliedCount === 1 ? '' : 's'} tracked today — ready to attach <code className="font-mono">.csv</code> & email to your Gmail.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={sendingEod}
                      onClick={onSendEodReport}
                      className="h-8 gap-1.5 text-xs shrink-0"
                    >
                      {sendingEod ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5 text-[#5d801c] dark:text-[#9ECB45]" />}
                      Send EOD CSV Now (-{FEATURE_CREDIT_COSTS.eodCsvReport} cr)
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Credit Top-Up Modal ($5 = 1,000 Credits) */}
      <Dialog open={topUpModalOpen} onOpenChange={onTopUpModalOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <Coins className="h-5 w-5 text-[#7569DE]" /> Recharge Usage Credits
            </DialogTitle>
            <DialogDescription>
              Pay only for the features you turn on (2 credits base · up to 16 credits full AI + Gmail auto-send). Credits never expire.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-3 pt-2">
            {TOPUP_PACKS.map((pack, idx) => (
              <Card key={pack.id} className={`p-5 space-y-3 border-2 ${idx === 0 ? 'border-[#7569DE]' : 'border-border'}`}>
                <Badge variant="secondary" className="text-[10px]">{pack.badge}</Badge>
                <div>
                  <h4 className="font-display font-bold text-foreground">{pack.label}</h4>
                  <p className="text-3xl font-extrabold text-foreground mt-1">{pack.priceUSD}</p>
                  <p className="text-xs font-semibold text-[#7569DE] mt-0.5">
                    {pack.credits.toLocaleString()} Credits (~{Math.floor(pack.credits / Math.max(2, costBreakdown.total))} apps at current toggles)
                  </p>
                </div>
                <Button
                  className="w-full bg-[#7569DE] hover:bg-[#6558d3] text-white"
                  onClick={() => {
                    onTopUp(pack.credits, `${pack.priceUSD} ${pack.label}`, pack.id);
                    onTopUpModalOpenChange(false);
                  }}
                >
                  Add {pack.credits.toLocaleString()} Credits
                </Button>
              </Card>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Credit Ledger Dialog */}
      <Dialog open={ledgerOpen} onOpenChange={setLedgerOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Credit Usage Ledger</DialogTitle>
            <DialogDescription>
              Exact per-feature deductions and top-ups ({wallet.balance.toLocaleString()} credits remaining).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 pt-2">
            {wallet.ledger.map((item) => (
              <div key={item.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-xs">
                <div>
                  <p className="font-medium text-foreground">{item.label}</p>
                  <p className="text-[11px] text-muted-foreground">{new Date(item.createdAt).toLocaleString()}</p>
                </div>
                <div className="text-right">
                  <span className={`font-mono font-bold ${item.delta >= 0 ? 'text-[#5d801c] dark:text-[#9ECB45]' : 'text-[#FE6845]'}`}>
                    {item.delta >= 0 ? `+${item.delta}` : item.delta} cr
                  </span>
                  <p className="text-[10px] text-muted-foreground">Bal: {item.balanceAfter}</p>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
