import { motion } from 'motion/react'
import { useEffect, useRef, type ReactNode } from 'react'
import { EASE_OUT_EXPO } from '../lib/motion'
import { drive, exitProgress, lerp } from '../lib/scroll'

/** One headline line that rises out of a mask. The padding keeps italic descenders inside the mask. */
function RevealLine({ children, delay, className }: { children: ReactNode; delay: number; className: string }) {
  return (
    <span className="block overflow-hidden pb-[0.12em]">
      <motion.span
        className={`block ${className}`}
        initial={{ y: '110%' }}
        animate={{ y: '0%' }}
        transition={{ duration: 1.25, ease: EASE_OUT_EXPO, delay }}
      >
        {children}
      </motion.span>
    </span>
  )
}

export function Hero({ children }: { children: ReactNode }) {
  const sectionRef = useRef<HTMLElement>(null)
  const imageLayerRef = useRef<HTMLDivElement>(null)

  // As the hero scrolls away, the image sinks and dims: the far layer moves slower than the page.
  // Driven by the shared scroll loop; only transform and opacity change, so nothing repaints.
  useEffect(() => {
    const section = sectionRef.current
    if (!section) return
    return drive(
      section,
      (p) => {
        const layer = imageLayerRef.current
        if (!layer) return
        layer.style.transform = `translate3d(0, ${lerp(0, 22, p)}vh, 0)`
        layer.style.opacity = String(lerp(1, 0.25, p))
      },
      exitProgress,
    )
  }, [])

  return (
    <section ref={sectionRef} id="top" className="relative isolate flex min-h-svh flex-col justify-end overflow-hidden">
      <div ref={imageLayerRef} aria-hidden="true" className="absolute inset-0 -z-10 will-change-transform">
        <motion.picture
          className="absolute inset-0 block"
          initial={{ scale: 1.12, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 2.6, ease: EASE_OUT_EXPO }}
        >
          <source
            media="(max-width: 767px)"
            type="image/webp"
            srcSet="/images/hero-mobile-600.webp 600w, /images/hero-mobile-941.webp 941w"
            sizes="100vw"
          />
          <source
            type="image/webp"
            srcSet="/images/hero-desktop-960.webp 960w, /images/hero-desktop-1672.webp 1672w"
            sizes="100vw"
          />
          <img
            src="/images/hero-desktop-1672.webp"
            alt=""
            fetchPriority="high"
            decoding="async"
            className="size-full object-cover object-[50%_0%]"
          />
        </motion.picture>
        <div className="scanlines" />
        <div className="scanline-roll" />
        {/* Soft vignette, then a fade to pure black so the hero meets the page with no edge. */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,transparent_35%,rgb(0_0_0/0.7)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-black via-black/80 to-transparent" />
      </div>

      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1.4, delay: 1.1 }}
        className="pointer-events-none absolute inset-x-0 top-28 hidden justify-between px-8 text-white/40 lg:flex xl:px-12"
      >
        <p className="mono-label leading-relaxed">
          /Studio tool 01
          <br />
          Titles · Description · Hashtags
        </p>
        <p className="text-right mono-label leading-relaxed">
          AI film &amp; music
          <br />
          V_1.0
        </p>
      </motion.div>

      <div className="mx-auto w-full max-w-7xl px-5 pt-[40svh] pb-10 sm:px-8 sm:pb-14 md:pt-[34svh] lg:pb-16">
        <h1 className="mx-auto text-center text-display text-balance">
          <RevealLine delay={0.5} className="font-serif text-[1.08em] tracking-[-0.02em] italic">
            Every release
          </RevealLine>
          <RevealLine delay={0.62} className="font-medium">
            deserves a name that lands.
          </RevealLine>
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, ease: EASE_OUT_EXPO, delay: 0.9 }}
          className="mx-auto mt-5 max-w-lg text-center text-[0.975rem] leading-relaxed text-pretty text-white/60 sm:mt-6 sm:text-lg"
        >
          Give Slate a song or film idea. Get YouTube titles, a description and hashtags in seconds.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.1, ease: EASE_OUT_EXPO, delay: 1.05 }}
          className="mt-8 sm:mt-10"
        >
          {children}
        </motion.div>
      </div>
    </section>
  )
}
