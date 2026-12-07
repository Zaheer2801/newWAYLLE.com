import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, X, Send, Bot, User, Loader2 } from 'lucide-react';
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

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/waylle-chat`;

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

type ChatMsg = { role: 'user' | 'assistant'; content: string };

export default function WaylleChat() {
  const { setView, session } = useApp();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { id: '0', role: 'bot', text: "Hi! I'm **Waylle**, your career workspace assistant! Ask me anything – how to use the app, pricing, tips, or just chat!" },
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastJokeIndexRef = useRef(-1);
  const chatHistoryRef = useRef<ChatMsg[]>([]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const sendLocalJoke = useCallback(() => {
    let idx: number;
    do {
      idx = Math.floor(Math.random() * jokes.length);
    } while (idx === lastJokeIndexRef.current && jokes.length > 1);
    lastJokeIndexRef.current = idx;
    setMessages((prev) => [
      ...prev,
      { id: `user-joke-${Date.now()}`, role: 'user', text: 'Tell me a resume joke' },
      { id: `joke-${Date.now()}`, role: 'bot', text: jokes[idx] },
    ]);
  }, []);

  const processAIResponse = useCallback((fullText: string, userText: string) => {
    // Parse navigation commands
    const navMatch = fullText.match(/\[NAV:(\S+?)\]/);
    if (navMatch) {
      const target = navMatch[1] as any;
      if (!session && target !== 'home') {
        // don't navigate if not logged in
      } else {
        setTimeout(() => setView(target), 600);
      }
    }

    // Parse service request flag
    if (fullText.includes('[SERVICE_REQUEST]')) {
      saveServiceRequest(userText, session);
    }

    // Clean tags from visible text
    return fullText.replace(/\[NAV:\S+?\]/g, '').replace(/\[SERVICE_REQUEST\]/g, '').trim();
  }, [session, setView]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || isTyping) return;

    const userMsg: Message = { id: Date.now().toString(), role: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    // Add to conversation history
    chatHistoryRef.current.push({ role: 'user', content: text });

    // Keep last 20 messages for context
    if (chatHistoryRef.current.length > 20) {
      chatHistoryRef.current = chatHistoryRef.current.slice(-20);
    }

    const botMsgId = (Date.now() + 1).toString();

    try {
      const resp = await fetch(CHAT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ messages: chatHistoryRef.current }),
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        const errMsg = errData.error || "I'm having trouble connecting right now. Please try again! 🔄";
        setMessages((prev) => [...prev, { id: botMsgId, role: 'bot', text: errMsg }]);
        setIsTyping(false);
        return;
      }

      // Stream the response
      const reader = resp.body!.getReader();
      const decoder = new TextDecoder();
      let fullText = '';
      let buffer = '';

      // Create initial bot message
      setMessages((prev) => [...prev, { id: botMsgId, role: 'bot', text: '▍' }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let newlineIndex: number;
        while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
          let line = buffer.slice(0, newlineIndex);
          buffer = buffer.slice(newlineIndex + 1);
          if (line.endsWith('\r')) line = line.slice(0, -1);
          if (line.startsWith(':') || line.trim() === '') continue;
          if (!line.startsWith('data: ')) continue;

          const jsonStr = line.slice(6).trim();
          if (jsonStr === '[DONE]') break;

          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) {
              fullText += content;
              const displayText = fullText.replace(/\[NAV:\S+?\]/g, '').replace(/\[SERVICE_REQUEST\]/g, '');
              setMessages((prev) =>
                prev.map((m) => (m.id === botMsgId ? { ...m, text: displayText + '▍' } : m))
              );
            }
          } catch {
            buffer = line + '\n' + buffer;
            break;
          }
        }
      }

      // Final flush
      if (buffer.trim()) {
        for (let raw of buffer.split('\n')) {
          if (!raw) continue;
          if (raw.endsWith('\r')) raw = raw.slice(0, -1);
          if (raw.startsWith(':') || raw.trim() === '' || !raw.startsWith('data: ')) continue;
          const jsonStr = raw.slice(6).trim();
          if (jsonStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) fullText += content;
          } catch { /* ignore */ }
        }
      }

      // Process response for nav/service tags
      const cleanText = processAIResponse(fullText, text);
      setMessages((prev) =>
        prev.map((m) => (m.id === botMsgId ? { ...m, text: cleanText || "I'm here to help! What would you like to know? 😊" } : m))
      );

      // Add to history
      chatHistoryRef.current.push({ role: 'assistant', content: fullText });

    } catch (err) {
      console.error('Waylle chat error:', err);
      setMessages((prev) => [
        ...prev,
        { id: botMsgId, role: 'bot', text: "Oops! Something went wrong. Let me try again — just resend your message! 🔄" },
      ]);
    } finally {
      setIsTyping(false);
    }
  }, [input, isTyping, processAIResponse]);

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
            aria-label="Open Waylle chat assistant"
            className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 h-12 w-12 sm:h-14 sm:w-14 rounded-full bg-[#7569DE] text-white shadow-lg flex items-center justify-center hover:bg-[#6558d3] active:scale-95 transition-all"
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
            className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[380px] max-h-[70vh] sm:max-h-[520px] rounded-2xl border border-border bg-card shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/60">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-[#7569DE]" />
                <span className="font-display font-semibold text-foreground">Waylle</span>
                <span className="text-[10px] bg-[#7569DE]/15 text-[#7569DE] px-1.5 py-0.5 rounded-full font-semibold">Helper</span>
              </div>
              <Button variant="ghost" size="icon" aria-label="Close chat" className="h-7 w-7" onClick={() => setOpen(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[280px] max-h-[380px]">
              {messages.map((msg) => (
                <div key={msg.id} className={cn('flex gap-2', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                  {msg.role === 'bot' && (
                    <div className="h-6 w-6 rounded-full bg-[#7569DE]/15 flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="h-3.5 w-3.5 text-[#7569DE]" />
                    </div>
                  )}
                  <div className={cn(
                    'rounded-xl px-3 py-2 text-sm max-w-[80%] whitespace-pre-line',
                    msg.role === 'user'
                      ? 'bg-[#7569DE] text-white rounded-br-sm'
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
              {isTyping && messages[messages.length - 1]?.role !== 'bot' && (
                <div className="flex gap-2 justify-start">
                  <div className="h-6 w-6 rounded-full bg-[#7569DE]/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="h-3.5 w-3.5 text-[#7569DE]" />
                  </div>
                  <div className="rounded-xl px-3 py-2 bg-muted rounded-bl-sm">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                </div>
              )}
            </div>

            {/* Quick Prompts */}
            {messages.length <= 2 && (
              <div className="px-3 pb-2 flex flex-wrap gap-1.5">
                {['How does Waylle work?', 'Show pricing', 'How to track companies?'].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isTyping}
                    onClick={() => setInput(prompt)}
                    className="text-[11px] rounded-full border border-border bg-muted/50 hover:bg-muted px-2.5 py-1 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={isTyping}
                  onClick={sendLocalJoke}
                  className="text-[11px] rounded-full border border-border bg-muted/50 hover:bg-muted px-2.5 py-1 text-muted-foreground hover:text-foreground transition-colors"
                >
                  Tell me a joke
                </button>
              </div>
            )}

            {/* Input */}
            <div className="border-t border-border px-3 py-2 flex gap-2">
              <Input
                placeholder="Ask Waylle anything..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && send()}
                className="flex-1 text-sm h-9"
                maxLength={500}
                disabled={isTyping}
              />
              <Button size="icon" aria-label="Send message" className="h-9 w-9 bg-[#7569DE] hover:bg-[#6558d3] text-white" onClick={send} disabled={!input.trim() || isTyping}>
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
