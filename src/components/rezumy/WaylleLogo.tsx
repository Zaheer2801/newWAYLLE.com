import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface WaylleLogoProps {
  size?: number;
  className?: string;
}

/**
 * Concept 6 — Waypoint Trajectory W:
 * Lime origin dot -> Violet left V -> Orange center rise -> Coral upward launch arrow.
 */
export function WaylleLogo({ size = 34, className = '' }: WaylleLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Violet left V stroke */}
      <path
        d="M11 22 L21 47 L31 27"
        stroke="#7569DE"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Orange center valley */}
      <path
        d="M31 27 L41 47"
        stroke="#FFA046"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Coral upward launch shaft */}
      <path
        d="M41 47 L53 19"
        stroke="#FE6845"
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      {/* Coral launch arrowhead */}
      <path
        d="M44 17 L56 12 L57 25 Z"
        fill="#FE6845"
      />
      {/* Lime origin waypoint dot */}
      <circle
        cx="11"
        cy="22"
        r="5.5"
        fill="#9ECB45"
        stroke="hsl(var(--background))"
        strokeWidth="2"
      />
    </svg>
  );
}

interface WaylleIntroAnimationProps {
  open: boolean;
  onComplete: () => void;
}

const INTRO_DOTS = [
  { color: '#7569DE', delay: 0 },
  { color: '#FE6845', delay: 0.09 },
  { color: '#FFA046', delay: 0.18 },
  { color: '#9ECB45', delay: 0.27 },
];

/**
 * Google-style 4-color intro sequence:
 * 1) 4-color bouncing dots
 * 2) Trace Concept 6 W + reveal "Way to Launch, Land, Earn" (intro-only)
 * 3) Settle into "waylle" wordmark and exit smoothly
 */
export function WaylleIntroAnimation({ open, onComplete }: WaylleIntroAnimationProps) {
  const [phase, setPhase] = useState<'dots' | 'trace' | 'wordmark'>('dots');

  useEffect(() => {
    if (!open) return;
    setPhase('dots');
    const t1 = setTimeout(() => setPhase('trace'), 1400);
    const t2 = setTimeout(() => setPhase('wordmark'), 3700);
    const t3 = setTimeout(() => onComplete(), 5400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [open, onComplete]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="waylle-intro-overlay"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.02 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background px-6 select-none"
          aria-label="Waylle intro animation"
        >
          <button
            type="button"
            onClick={onComplete}
            className="absolute top-5 right-6 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            Skip
          </button>

          <div className="flex flex-col items-center justify-center min-h-[220px]">
            <AnimatePresence mode="wait">
              {phase === 'dots' && (
                <motion.div
                  key="phase-dots"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.6 }}
                  transition={{ duration: 0.35 }}
                  className="flex items-center gap-4"
                >
                  {INTRO_DOTS.map((d, i) => (
                    <motion.span
                      key={i}
                      className="h-5 w-5 rounded-full"
                      style={{ backgroundColor: d.color }}
                      animate={{
                        y: [0, -26, 0],
                        scale: [1, 1.15, 1],
                      }}
                      transition={{
                        duration: 0.62,
                        delay: d.delay,
                        repeat: 2,
                        ease: 'easeInOut',
                      }}
                    />
                  ))}
                </motion.div>
              )}

              {(phase === 'trace' || phase === 'wordmark') && (
                <motion.div
                  key="phase-logo"
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-col items-center gap-6"
                >
                  <div className="flex items-center gap-4">
                    {/* Animated Concept 6 SVG Trace */}
                    <svg
                      width="84"
                      height="84"
                      viewBox="0 0 64 64"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <motion.path
                        d="M11 22 L21 47 L31 27"
                        stroke="#7569DE"
                        strokeWidth="7.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.55, ease: 'easeOut' }}
                      />
                      <motion.path
                        d="M31 27 L41 47"
                        stroke="#FFA046"
                        strokeWidth="7.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.38, delay: 0.48, ease: 'easeOut' }}
                      />
                      <motion.path
                        d="M41 47 L53 19"
                        stroke="#FE6845"
                        strokeWidth="7.5"
                        strokeLinecap="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.42, delay: 0.8, ease: 'easeOut' }}
                      />
                      <motion.path
                        d="M44 17 L56 12 L57 25 Z"
                        fill="#FE6845"
                        initial={{ opacity: 0, scale: 0.4 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.3, delay: 1.15, type: 'spring', stiffness: 280 }}
                      />
                      <motion.circle
                        cx="11"
                        cy="22"
                        r="5.5"
                        fill="#9ECB45"
                        stroke="hsl(var(--background))"
                        strokeWidth="2"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: 0.35, type: 'spring', stiffness: 300 }}
                      />
                    </svg>

                    {phase === 'wordmark' && (
                      <motion.span
                        initial={{ opacity: 0, x: -16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                        className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-foreground"
                      >
                        waylle
                      </motion.span>
                    )}
                  </div>

                  {/* Intro-Only Tagline: "Way to Launch, Land, Earn" */}
                  <AnimatePresence mode="wait">
                    {phase === 'trace' ? (
                      <motion.p
                        key="intro-slogan"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.45, delay: 0.35 }}
                        className="font-display text-xl sm:text-2xl font-bold tracking-tight text-foreground text-center"
                      >
                        Way to{' '}
                        <span className="text-[#7569DE]">Launch</span>,{' '}
                        <span className="text-[#FFA046]">Land</span>,{' '}
                        <span className="text-[#9ECB45]">Earn</span>
                      </motion.p>
                    ) : (
                      <motion.p
                        key="intro-domain"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4 }}
                        className="font-mono text-xs uppercase tracking-[0.22em] text-muted-foreground"
                      >
                        waylle.com
                      </motion.p>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
