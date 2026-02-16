import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, X, Send, Bot, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useApp } from '@/context/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

interface Message {
  id: string;
  role: 'bot' | 'user';
  text: string;
}

const jokes = [
  "Why did the resume go to therapy? It had too many gaps! 😄",
  "What's a recruiter's favorite key? The 'hire' key! 🔑",
  "Why don't resumes ever get lost? They always have a clear objective! 📋",
  "What did the cover letter say to the resume? 'I've got you covered!' 💌",
  "Why did the job applicant bring a ladder? They wanted a higher position! 🪜",
  "How does a resume flirt? 'Are you a job posting? Because you check all my boxes!' ✅",
  "What's the best font for a resume? 'Hire Sans'! 🖋️",
  "Why was the resume so confident? It had great references! 💪",
  "Why did the HR manager bring a broom? To sweep the competition! 🧹",
  "What do you call a resume with no experience? A blank canvas of potential! 🎨",
  "Why did the interviewer go to the gym? To exercise better judgment! 🏋️",
  "What's an applicant's favorite movie? The Pursuit of Happyness! 🎬",
  "Why did the job offer break up with the candidate? Too many red flags! 🚩",
  "What do recruiters and fishermen have in common? They both look for the best catch! 🎣",
  "Why don't hiring managers play cards? Too many jokers in the deck! 🃏",
];

const navigationMap: Record<string, { view: string; label: string }> = {
  dashboard: { view: 'dashboard', label: 'Resume Library' },
  library: { view: 'dashboard', label: 'Resume Library' },
  resume: { view: 'dashboard', label: 'Resume Library' },
  upload: { view: 'dashboard', label: 'Resume Library' },
  job: { view: 'job-intake', label: 'Job Details' },
  history: { view: 'history', label: 'Application History' },
  home: { view: 'home', label: 'Home' },
  pricing: { view: 'home', label: 'Home (scroll to pricing)' },
};

async function saveServiceRequest(message: string, session: any) {
  try {
    await (supabase as any).from('service_requests').insert({
      user_id: session?.user?.id || null,
      user_email: session?.user?.email || 'anonymous',
      user_name: session?.user?.user_metadata?.full_name || 'Anonymous User',
      message,
    });
  } catch (err) {
    console.error('Failed to save service request:', err);
  }
}

function getResponse(input: string, setView: (v: any) => void, session: any): { text: string; isEnquiry: boolean } {
  const lower = input.toLowerCase().trim();

  if (lower.includes('joke') || lower.includes('funny') || lower.includes('laugh') || lower.includes('refresh')) {
    return { text: jokes[Math.floor(Math.random() * jokes.length)], isEnquiry: false };
  }

  for (const [keyword, nav] of Object.entries(navigationMap)) {
    if (lower.includes(keyword)) {
      if (!session && nav.view !== 'home') {
        return { text: `You need to sign in first to access ${nav.label}. Click "Get Started" on the landing page to sign in with Google! 🔐`, isEnquiry: false };
      }
      setView(nav.view as any);
      return { text: `Taking you to **${nav.label}**! 🚀`, isEnquiry: false };
    }
  }

  if (lower.includes('how') && (lower.includes('work') || lower.includes('use') || lower.includes('start'))) {
    return { text: "Here's how ProudCV works:\n1️⃣ **Upload** your resume\n2️⃣ **Paste** the job link or description\n3️⃣ **AI optimizes** your resume\n4️⃣ **Download** and apply!\n\nSay 'dashboard' to get started!", isEnquiry: false };
  }

  if (lower.includes('price') || lower.includes('plan') || lower.includes('cost') || lower.includes('pay')) {
    return { text: "We have **4 plans**:\n• **Free** – 10 resumes, forever free\n• **Pro** – ₹229 for 50 resumes\n• **Elite** – ₹449 for 100 resumes (Best Value!)\n• **Enterprise** – Custom pricing\n\nSay 'pricing' to see them!", isEnquiry: false };
  }

  if (lower.includes('promo') || lower.includes('coupon') || lower.includes('discount')) {
    return { text: "You can apply promo codes during checkout! Just enter your code in the payment dialog and it'll be validated. 🎟️", isEnquiry: false };
  }

  if (lower.includes('export') || lower.includes('download')) {
    return { text: "You can export your tailored resume as **PDF** or **DOCX** from the Preview page. After AI optimization, click 'Preview & Download'! 📥", isEnquiry: false };
  }

  if (lower.includes('help') || lower.includes('support') || lower.includes('issue') || lower.includes('problem') || lower.includes('bug') || lower.includes('error')) {
    return { text: "I'm sorry you're facing issues! 🛠️ I've forwarded your message to our team. They'll look into it ASAP.\n\nIn the meantime, I can help with:\n• **Navigation** – Say where you want to go\n• **How it works** – Say 'how does it work'\n• **Pricing** – Say 'pricing'", isEnquiry: true };
  }

  if (lower.includes('contact admin') || lower.includes('contact team') || lower.includes('talk to human') || lower.includes('escalate') || lower.includes('admin')) {
    return { text: "I've sent your request to our team! 📧 They'll respond within 24 hours. You can also email us at **support@proudcv.com**.", isEnquiry: true };
  }

  if (lower.includes('hi') || lower.includes('hello') || lower.includes('hey')) {
    return { text: "Hey there! 👋 I'm **Waylle**, your ProudCV assistant! I can help you navigate the app, tell jokes, or answer questions. What do you need?", isEnquiry: false };
  }

  return { text: "I'm not sure I understand that. Here's what I can help with:\n• **Navigate** – 'go to dashboard', 'history', etc.\n• **Info** – 'how does it work', 'pricing'\n• **Fun** – 'tell me a joke'\n• **Issues** – 'I need help' or 'contact admin'\n\nTry one of these! 😊", isEnquiry: false };
}

const JOKE_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

export default function WaylleChat() {
  const { setView, session } = useApp();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { id: '0', role: 'bot', text: "Hi! I'm **Waylle** 🤖, your ProudCV buddy! Ask me anything – navigation, pricing, or just say 'joke' for a laugh!" },
  ]);
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const jokeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastJokeIndexRef = useRef(-1);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  // Auto-send jokes every 5 minutes
  useEffect(() => {
    jokeTimerRef.current = setInterval(() => {
      let idx: number;
      do {
        idx = Math.floor(Math.random() * jokes.length);
      } while (idx === lastJokeIndexRef.current && jokes.length > 1);
      lastJokeIndexRef.current = idx;

      setMessages((prev) => [
        ...prev,
        { id: `joke-${Date.now()}`, role: 'bot', text: `😄 **Random joke time!**\n\n${jokes[idx]}` },
      ]);
    }, JOKE_INTERVAL_MS);

    return () => {
      if (jokeTimerRef.current) clearInterval(jokeTimerRef.current);
    };
  }, []);

  const send = useCallback(() => {
    const text = input.trim();
    if (!text) return;
    const userMsg: Message = { id: Date.now().toString(), role: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    setTimeout(() => {
      const { text: reply, isEnquiry } = getResponse(text, setView, session);
      setMessages((prev) => [...prev, { id: (Date.now() + 1).toString(), role: 'bot', text: reply }]);
      if (isEnquiry) {
        saveServiceRequest(text, session);
      }
    }, 400);
  }, [input, setView, session]);

  return (
    <>
      {/* FAB */}
      <AnimatePresence>
        {!open && (
          <motion.button
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
            onClick={() => setOpen(true)}
            className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 h-12 w-12 sm:h-14 sm:w-14 rounded-full bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-xl shadow-emerald-500/30 flex items-center justify-center hover:scale-110 active:scale-95 transition-transform"
          >
            <MessageCircle className="h-6 w-6" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Chat Window */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[360px] max-h-[70vh] sm:max-h-[500px] rounded-2xl border border-border bg-card shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-gradient-to-r from-emerald-500/10 to-teal-500/10">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-emerald-500" />
                <span className="font-semibold text-foreground">Waylle</span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5 rounded-full">Online</span>
              </div>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[280px] max-h-[360px]">
              {messages.map((msg) => (
                <div key={msg.id} className={cn('flex gap-2', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                  {msg.role === 'bot' && (
                    <div className="h-6 w-6 rounded-full bg-emerald-500/20 flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="h-3.5 w-3.5 text-emerald-500" />
                    </div>
                  )}
                  <div className={cn(
                    'rounded-xl px-3 py-2 text-sm max-w-[75%] whitespace-pre-line',
                    msg.role === 'user'
                      ? 'bg-emerald-500 text-white rounded-br-sm'
                      : 'bg-muted text-foreground rounded-bl-sm'
                  )}>
                    {msg.text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
                      part.startsWith('**') && part.endsWith('**')
                        ? <strong key={i}>{part.slice(2, -2)}</strong>
                        : <span key={i}>{part}</span>
                    )}
                  </div>
                  {msg.role === 'user' && (
                    <div className="h-6 w-6 rounded-full bg-primary/20 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="h-3.5 w-3.5 text-primary" />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Input */}
            <div className="border-t border-border px-3 py-2 flex gap-2">
              <Input
                placeholder="Ask Waylle..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && send()}
                className="flex-1 text-sm h-9"
                maxLength={200}
              />
              <Button size="icon" className="h-9 w-9 bg-emerald-500 hover:bg-emerald-400" onClick={send} disabled={!input.trim()}>
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
