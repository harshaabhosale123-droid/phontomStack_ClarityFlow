import { useRef, useState, type ReactNode } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'motion/react';

const REVEAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

/**
 * Thin luminous cyan-purple glass progress bar pinned to the bottom edge of the header.
 * Uses GPU-composited scaleX transform only.
 */
export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left bg-gradient-to-r from-[#42DDF2] via-[#7CEBFA] to-[#A18BFF] shadow-[0_0_12px_rgba(66,221,242,0.55)]"
      style={{ scaleX }}
    />
  );
}

/**
 * Multidirectional 3D scroll reveal: elements enter smoothly from below ('up'), above ('down'),
 * left ('left'), or right ('right') with subtle 3D perspective pitch and re-animate cleanly on scroll.
 */
export function ScrollReveal({
  children,
  delay = 0,
  y = 32,
  distance,
  direction = 'up',
  once = false,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  distance?: number;
  direction?: 'up' | 'down' | 'left' | 'right';
  once?: boolean;
  className?: string;
}) {
  const verticalDist = Math.abs(distance ?? y);
  const horizontalDist = Math.abs(distance ?? 44);

  const initialX =
    direction === 'left' ? -horizontalDist : direction === 'right' ? horizontalDist : 0;
  const initialY =
    direction === 'down' ? -verticalDist : direction === 'up' ? verticalDist : 0;
  const initialRotateX = direction === 'down' ? -8 : direction === 'up' ? 8 : 0;
  const initialRotateY = direction === 'left' ? -8 : direction === 'right' ? 8 : 0;

  return (
    <div style={{ perspective: 1100 }} className={className}>
      <motion.div
        initial={{
          opacity: 0.08,
          x: initialX,
          y: initialY,
          rotateX: initialRotateX,
          rotateY: initialRotateY,
          scale: 0.97,
        }}
        whileInView={{
          opacity: 1,
          x: 0,
          y: 0,
          rotateX: 0,
          rotateY: 0,
          scale: 1,
        }}
        viewport={{ once, amount: 0.06 }}
        transition={{ duration: 0.54, delay, ease: REVEAL_EASE }}
        className="h-full will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Scroll-scrubbed 3D depth wrapper for charts & large visual diagrams.
 * Gently pitches in 3D and glides vertically as the user scrolls up and down through the viewport.
 */
export function Scroll3DChartStage({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ['start end', 'end start'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 26,
    mass: 0.5,
  });

  const rotateX = useTransform(smoothProgress, [0, 0.45, 0.55, 1], [10, 0, 0, -9]);
  const y = useTransform(smoothProgress, [0, 0.5, 1], [38, 0, -34]);
  const scale = useTransform(smoothProgress, [0, 0.35, 0.65, 1], [0.95, 1, 1, 0.96]);

  return (
    <div ref={stageRef} style={{ perspective: 1300 }} className={className}>
      <motion.div
        style={{ rotateX, y, scale, transformStyle: 'preserve-3d' }}
        className="will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Interactive 3D glass card that responds to pointer coordinates with spring-damped rotateX/rotateY.
 */
export function Tilt3DGlassCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * 8).toFixed(2)),
      ry: Number((px * 9).toFixed(2)),
    });
  };

  return (
    <div style={{ perspective: 1000 }} className="h-full">
      <motion.div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
        animate={{ rotateX: tilt.rx, rotateY: tilt.ry }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        style={{ transformStyle: 'preserve-3d' }}
        className={`h-full will-change-transform ${className}`}
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Subtle scroll-driven ambient orb parallax so frosted glass cards refract shifting light.
 */
export function ScrollParallaxGlow() {
  const { scrollY } = useScroll();
  const cyanY = useTransform(scrollY, [0, 3200], [0, 190]);
  const purpleY = useTransform(scrollY, [0, 3200], [0, -210]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <motion.div
        style={{
          y: cyanY,
          background:
            'radial-gradient(circle, rgba(66,221,242,0.18) 0%, rgba(66,221,242,0) 70%)',
        }}
        className="cf-ambient-drift absolute -top-28 -left-24 w-[34rem] h-[34rem] rounded-full blur-3xl opacity-50"
      />
      <motion.div
        style={{
          y: purpleY,
          background:
            'radial-gradient(circle, rgba(161,139,255,0.18) 0%, rgba(161,139,255,0) 70%)',
        }}
        className="cf-ambient-drift absolute top-1/3 -right-24 w-[36rem] h-[36rem] rounded-full blur-3xl opacity-45"
      />
    </div>
  );
}
