import { motion } from 'framer-motion';

/**
 * Animated stick figure pulling information from a document.
 * Progresses through: pulling → thumbs up pointing at screen.
 */
export default function StickFigureAnimation() {
  return (
    <div className="mt-4 flex items-center justify-center">
      <svg width="220" height="120" viewBox="0 0 220 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Document/Paper */}
        <motion.g
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
        >
          <rect x="10" y="20" width="50" height="65" rx="4" className="stroke-muted-foreground/40" strokeWidth="2" fill="none" />
          {/* Text lines on paper */}
          <motion.line x1="18" y1="35" x2="52" y2="35" className="stroke-muted-foreground/30" strokeWidth="2" strokeLinecap="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.3, duration: 0.4 }} />
          <motion.line x1="18" y1="43" x2="48" y2="43" className="stroke-muted-foreground/30" strokeWidth="2" strokeLinecap="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.5, duration: 0.4 }} />
          <motion.line x1="18" y1="51" x2="50" y2="51" className="stroke-muted-foreground/30" strokeWidth="2" strokeLinecap="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.7, duration: 0.4 }} />
          <motion.line x1="18" y1="59" x2="44" y2="59" className="stroke-muted-foreground/30" strokeWidth="2" strokeLinecap="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.9, duration: 0.4 }} />
        </motion.g>

        {/* Thread being pulled from paper */}
        <motion.path
          d="M 55 45 Q 75 40 90 50 Q 105 60 120 45"
          className="stroke-primary"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
          strokeDasharray="4 3"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ delay: 1, duration: 1.5, ease: 'easeInOut' }}
        />

        {/* Info particles along thread */}
        {[0, 1, 2].map((i) => (
          <motion.circle
            key={i}
            r="2.5"
            className="fill-primary/60"
            initial={{ opacity: 0 }}
            animate={{
              opacity: [0, 1, 1, 0],
              cx: [60, 80, 100, 120],
              cy: [45, 42, 55, 45],
            }}
            transition={{
              delay: 1.2 + i * 0.4,
              duration: 1.5,
              repeat: Infinity,
              repeatDelay: 1,
            }}
          />
        ))}

        {/* Stick figure */}
        <motion.g
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.8, duration: 0.6 }}
        >
          {/* Head */}
          <circle cx="140" cy="30" r="9" className="stroke-foreground/70" strokeWidth="2" fill="none" />
          {/* Eyes */}
          <circle cx="137" cy="28" r="1.2" className="fill-foreground/60" />
          <circle cx="143" cy="28" r="1.2" className="fill-foreground/60" />
          {/* Smile */}
          <motion.path
            d="M 136 33 Q 140 36 144 33"
            className="stroke-foreground/50"
            strokeWidth="1.2"
            fill="none"
            strokeLinecap="round"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 2.5, duration: 0.3 }}
          />
          {/* Body */}
          <line x1="140" y1="39" x2="140" y2="70" className="stroke-foreground/70" strokeWidth="2" strokeLinecap="round" />
          {/* Left arm — pulling thread */}
          <motion.path
            d="M 140 50 L 125 48"
            className="stroke-foreground/70"
            strokeWidth="2"
            strokeLinecap="round"
            animate={{ d: ['M 140 50 L 125 48', 'M 140 50 L 122 45', 'M 140 50 L 125 48'] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
          />
          {/* Right arm — pointing at screen (after pulling) */}
          <motion.path
            className="stroke-foreground/70"
            strokeWidth="2"
            strokeLinecap="round"
            initial={{ d: 'M 140 50 L 155 55' }}
            animate={{ d: ['M 140 50 L 155 55', 'M 140 50 L 165 40', 'M 140 50 L 165 40'] }}
            transition={{ delay: 2, duration: 1, ease: 'easeOut' }}
          />
          {/* Pointing finger tip */}
          <motion.circle
            cx="165"
            cy="40"
            r="2"
            className="fill-primary"
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 3, duration: 0.3, type: 'spring', stiffness: 300 }}
          />
          {/* Legs */}
          <line x1="140" y1="70" x2="130" y2="90" className="stroke-foreground/70" strokeWidth="2" strokeLinecap="round" />
          <line x1="140" y1="70" x2="150" y2="90" className="stroke-foreground/70" strokeWidth="2" strokeLinecap="round" />
        </motion.g>

        {/* Screen/monitor the figure points at */}
        <motion.g
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 2.5, duration: 0.5 }}
        >
          <rect x="170" y="25" width="40" height="30" rx="3" className="stroke-primary/50" strokeWidth="1.5" fill="none" />
          <line x1="190" y1="55" x2="190" y2="62" className="stroke-primary/40" strokeWidth="1.5" />
          <line x1="182" y1="62" x2="198" y2="62" className="stroke-primary/40" strokeWidth="1.5" strokeLinecap="round" />
          {/* Screen content lines */}
          <motion.line x1="176" y1="33" x2="204" y2="33" className="stroke-primary/30" strokeWidth="1.5" strokeLinecap="round"
            initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 2.8, duration: 0.3 }} />
          <motion.line x1="176" y1="39" x2="200" y2="39" className="stroke-primary/30" strokeWidth="1.5" strokeLinecap="round"
            initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 3, duration: 0.3 }} />
          <motion.line x1="176" y1="45" x2="196" y2="45" className="stroke-primary/30" strokeWidth="1.5" strokeLinecap="round"
            initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 3.2, duration: 0.3 }} />
        </motion.g>

        {/* "Done!" sparkle */}
        <motion.text
          x="175"
          y="18"
          className="fill-primary text-[10px] font-bold"
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: [0, 1, 1], y: [5, 0, 0] }}
          transition={{ delay: 3.5, duration: 0.5 }}
        >
          ✨ Extracting...
        </motion.text>
      </svg>
    </div>
  );
}
