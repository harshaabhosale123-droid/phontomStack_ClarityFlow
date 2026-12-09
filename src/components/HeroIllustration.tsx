import { useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';

export function HeroIllustration() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pointerTilt, setPointerTilt] = useState({ rx: 0, ry: 0, hovered: false });
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start end', 'end start'],
  });

  const parallaxY = useTransform(scrollYProgress, [0, 1], [16, -28]);
  const scrollRotateX = useTransform(scrollYProgress, [0, 1], [5, -6]);
  const scrollRotateY = useTransform(scrollYProgress, [0, 1], [-4, 5]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setPointerTilt({
      rx: Number((-py * 10).toFixed(2)),
      ry: Number((px * 12).toFixed(2)),
      hovered: true,
    });
  };

  return (
    <motion.div
      ref={containerRef}
      initial={
        prefersReducedMotion
          ? { opacity: 1 }
          : { opacity: 0, y: 24, scale: 0.94, rotateX: 8, rotateY: -8 }
      }
      animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0, rotateY: 0 }}
      transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setPointerTilt({ rx: 0, ry: 0, hovered: false })}
      className="relative w-full max-w-[580px] mx-auto select-none cf-3d-stage"
      aria-label="ClarityFlow AI requirements verification checklist illustration"
    >
      {/* Breathing ambient cyan & violet backdrop aura */}
      <div className="cf-hero-backdrop-glow cf-ambient-drift absolute -inset-6 rounded-full blur-3xl pointer-events-none" />

      {/* Subtle counter-rotating orbital energy rings framing the document */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 flex items-center justify-center"
      >
        <div className="cf-hero-orbit-cw w-[84%] aspect-square rounded-full border border-[#42DDF2]/15 border-dashed" />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-10 flex items-center justify-center"
      >
        <div className="cf-hero-orbit-ccw w-[72%] aspect-square rounded-full border border-[#A18BFF]/15 border-dotted" />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-16 flex items-center justify-center"
      >
        <div className="cf-hero-pulse-wave w-[62%] aspect-square rounded-full blur-xl" />
      </div>

      {/* Interactive pointer-reactive 3D stage */}
      <motion.div
        animate={{
          rotateX: pointerTilt.rx,
          rotateY: pointerTilt.ry,
          scale: pointerTilt.hovered ? 1.02 : 1,
        }}
        transition={{ type: 'spring', stiffness: 170, damping: 20 }}
        className="relative cf-3d-preserve"
      >
        {/* Scroll-linked depth parallax + continuous subtle 3D levitation */}
        <motion.div
          style={
            prefersReducedMotion
              ? undefined
              : { y: parallaxY, rotateX: scrollRotateX, rotateY: scrollRotateY }
          }
          className="cf-3d-preserve"
        >
          <motion.div
            animate={
              prefersReducedMotion
                ? undefined
                : {
                    y: [0, -10, 0],
                    rotateX: [1.5, -1.5, 1.5],
                    rotateY: [-2.2, 2.2, -2.2],
                  }
            }
            transition={
              prefersReducedMotion
                ? undefined
                : {
                    duration: 6.4,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }
            }
            className="relative cf-3d-preserve"
          >
            {/* Masked hero illustration with diagonal reflective glass sheen */}
            <div className="cf-hero-image-mask cf-hero-sheen-layer relative rounded-2xl bg-[#0B192B]/40">
              <img
                src="/assets/aistudio/Screenshot_2026-12-09_220004_422410d9.png"
                alt="ClarityFlow glowing checklist document with network node inputs and Gap Identified and Clarity Achieved badges"
                referrerPolicy="no-referrer"
                className="w-full h-auto block drop-shadow-[0_26px_52px_rgba(66,221,242,0.24)]"
                loading="eager"
              />

              {/* Next-level floating holographic floating badge overlays */}
              {!prefersReducedMotion && (
                <>
                  <motion.div
                    aria-hidden="true"
                    animate={{ y: [-4, 6, -4], x: [0, 3, 0] }}
                    transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute right-4 top-8 px-3 py-1.5 rounded-xl bg-[#071321]/80 backdrop-blur-md border border-[#42DDF2]/40 shadow-[0_8px_24px_rgba(66,221,242,0.25)] flex items-center gap-2 text-[11px] font-medium text-[#42DDF2]"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#42DDF2] animate-ping" />
                    <span>AI Verifying 4 Constraints</span>
                  </motion.div>

                  <motion.div
                    aria-hidden="true"
                    animate={{ y: [6, -5, 6], x: [0, -3, 0] }}
                    transition={{ duration: 5.2, delay: 0.8, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute left-6 bottom-10 px-3 py-1.5 rounded-xl bg-[#071321]/80 backdrop-blur-md border border-[#A18BFF]/40 shadow-[0_8px_24px_rgba(161,139,255,0.25)] flex items-center gap-2 text-[11px] font-medium text-[#A18BFF]"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#A18BFF] animate-pulse" />
                    <span>Scope Version v2 Locked</span>
                  </motion.div>
                </>
              )}

              {/* Compositor-animated energy motes gliding from left input nodes into the checklist ring */}
              {!prefersReducedMotion && (
                <>
                  <motion.span
                    aria-hidden="true"
                    animate={{
                      x: [0, 96],
                      opacity: [0, 0.95, 0],
                      scale: [0.75, 1.25, 0.8],
                    }}
                    transition={{
                      duration: 2.6,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="pointer-events-none absolute left-[11%] top-[47%] w-3 h-3 rounded-full bg-[#42DDF2] blur-[2px] shadow-[0_0_12px_#42DDF2]"
                  />
                  <motion.span
                    aria-hidden="true"
                    animate={{
                      x: [0, 88],
                      y: [0, 22],
                      opacity: [0, 0.85, 0],
                      scale: [0.7, 1.15, 0.75],
                    }}
                    transition={{
                      duration: 2.9,
                      delay: 0.7,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="pointer-events-none absolute left-[13%] top-[36%] w-2.5 h-2.5 rounded-full bg-[#7DEEFF] blur-[2px] shadow-[0_0_10px_#7DEEFF]"
                  />
                  <motion.span
                    aria-hidden="true"
                    animate={{
                      x: [0, 88],
                      y: [0, -22],
                      opacity: [0, 0.85, 0],
                      scale: [0.7, 1.15, 0.75],
                    }}
                    transition={{
                      duration: 3.1,
                      delay: 1.4,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="pointer-events-none absolute left-[13%] top-[57%] w-2.5 h-2.5 rounded-full bg-[#A18BFF] blur-[2px] shadow-[0_0_10px_#A18BFF]"
                  />
                  <motion.span
                    aria-hidden="true"
                    animate={{
                      scale: [0.92, 1.16, 0.92],
                      opacity: [0.16, 0.5, 0.16],
                    }}
                    transition={{
                      duration: 3.4,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="pointer-events-none absolute right-[10%] top-[28%] w-28 h-14 rounded-xl bg-[#42DDF2]/20 blur-xl"
                  />
                  <motion.span
                    aria-hidden="true"
                    animate={{
                      scale: [0.92, 1.16, 0.92],
                      opacity: [0.16, 0.48, 0.16],
                    }}
                    transition={{
                      duration: 3.8,
                      delay: 1.1,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="pointer-events-none absolute right-[11%] bottom-[24%] w-28 h-14 rounded-xl bg-[#A18BFF]/25 blur-xl"
                  />
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
