'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Icon, type IconName } from '@/components/icons';
import { WA_NUMBER } from '@/lib/site';

type HeroProductSliderProps = {
  /** In-stock product counts keyed by lower-cased category slug. */
  categoryCounts: Record<string, number>;
};

/** How long each slide stays up. The tab progress bar runs for the same time. */
const SLIDE_MS = 7000;

const CATEGORY_SLIDES = [
  {
    key: 'laptops',
    tab: 'Laptops',
    noun: 'laptops',
    eyebrow: 'Work, Study, Create',
    title: 'Laptops that keep up with your day.',
    description: 'Business-ready, student-friendly and performance laptops, with local warranty support.',
    href: '/products/category/laptops',
    image: '/images/hero/laptops-hero.png',
    imageAlt: 'Laptops arranged on a bright modern workspace',
  },
  {
    key: 'printing',
    tab: 'Printers',
    noun: 'printers',
    eyebrow: 'Print with Confidence',
    title: 'Printers for home, school and office.',
    description: 'Reliable inkjet and laser printers, plus honest advice on running costs before you buy.',
    href: '/products/category/printing',
    image: '/images/hero/printers-hero.png',
    imageAlt: 'Modern printers arranged in a contemporary office',
  },
  {
    key: 'desktops',
    tab: 'Desktops',
    noun: 'desktops',
    eyebrow: 'Build Your Workstation',
    title: 'Desktops made for serious work.',
    description: 'Dependable desktops and monitors for productive home and business setups.',
    href: '/products/category/desktops',
    image: '/images/hero/desktops-hero.png',
    imageAlt: 'Desktop computer and monitor in a modern office',
  },
  {
    key: 'accessories',
    tab: 'Accessories',
    noun: 'accessories',
    eyebrow: 'Complete Your Setup',
    title: 'Small upgrades. Big difference.',
    description: 'Keyboards, mice, hubs, stands, storage and the everyday essentials that make tech work better.',
    href: '/products/category/accessories',
    image: '/images/hero/accessories-hero.png',
    imageAlt: 'Computer accessories arranged on a clean desk',
  },
] as const;

const TRUST_POINTS: { icon: IconName; label: string }[] = [
  { icon: 'shieldCheck', label: 'Warranty-backed' },
  { icon: 'truck', label: 'Fast delivery' },
  { icon: 'chat', label: 'WhatsApp orders' },
];

const WHATSAPP_HREF = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(
  "Hi Cansan, I'd like help choosing a product.",
)}`;

export function HeroProductSlider({ categoryCounts }: HeroProductSliderProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [paused, setPaused] = useState(false);
  const active = CATEGORY_SLIDES[activeIndex];
  const activeCount = categoryCounts[active.key] ?? 0;

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const go = (delta: number) =>
    setActiveIndex((current) => (current + delta + CATEGORY_SLIDES.length) % CATEGORY_SLIDES.length);

  // Autoplay is driven by the active tab's progress bar finishing, so the bar and
  // the slide change can never drift apart, and pausing the bar pauses autoplay.
  const autoplay = !reducedMotion;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured categories"
      className="bg-white px-4 pb-8 pt-4 sm:px-6 sm:pb-12 sm:pt-8"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
      }}
      onKeyDown={(event) => {
        if (event.target instanceof HTMLInputElement) return;
        if (event.key === 'ArrowRight') go(1);
        if (event.key === 'ArrowLeft') go(-1);
      }}
    >
      <div className="mx-auto max-w-7xl">
        <article className="relative isolate overflow-hidden rounded-panel bg-zinc-950 text-white shadow-[0_24px_70px_rgba(24,24,27,0.18)]">
          <div className="relative grid grid-cols-1 lg:min-h-[520px] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
            {/* Hides the 1px anti-aliased seam where the photo layer meets the dark panel. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-[calc(1.05/2.05*100%-3px)] z-[1] hidden w-1.5 bg-zinc-950 lg:block"
            />
            {/* Media: on top for phones, right-hand side on desktop */}
            <div className="relative aspect-[16/11] overflow-hidden sm:aspect-[16/9] lg:order-2 lg:aspect-auto">
              {CATEGORY_SLIDES.map((slide, index) => (
                <Image
                  key={slide.key}
                  src={slide.image}
                  alt={index === activeIndex ? slide.imageAlt : ''}
                  aria-hidden={index !== activeIndex}
                  fill
                  priority={index === 0}
                  sizes="(max-width: 1024px) 100vw, 640px"
                  className={`object-cover object-center transition-[opacity,transform] duration-700 ease-out motion-reduce:transition-none ${
                    index === activeIndex ? 'scale-100 opacity-100' : 'scale-[1.04] opacity-0'
                  }`}
                />
              ))}
              {/* Blend the photo into the dark panel: downward on phones, leftward on desktop */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[linear-gradient(180deg,transparent_55%,rgba(9,9,11,0.95)_100%)] lg:bg-[linear-gradient(90deg,rgba(9,9,11,1)_0%,rgba(9,9,11,0.35)_22%,transparent_45%)]"
              />

              {activeCount > 0 && (
                <div className="absolute right-3 top-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-zinc-950/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md sm:right-5 sm:top-5 lg:bottom-6 lg:left-auto lg:right-6 lg:top-auto">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                  </span>
                  <span className="tabular-nums">{activeCount}</span> {active.noun} in stock
                </div>
              )}
            </div>

            {/* Copy */}
            <div className="relative z-10 flex flex-col justify-center px-5 pb-6 pt-2 sm:px-10 sm:pb-8 sm:pt-4 lg:order-1 lg:px-14 lg:py-14">
              <div key={active.key} aria-live={reducedMotion ? 'polite' : 'off'} className="hero-slide-in">
                <p className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/85">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                  {active.eyebrow}
                </p>
                <h1 className="mt-4 max-w-lg font-heading text-[2.15rem] font-extrabold leading-[1.04] tracking-[-0.03em] text-balance sm:text-5xl lg:mt-5 lg:text-[3.5rem]">
                  {active.title}
                </h1>
                <p className="mt-3 max-w-md text-[15px] leading-relaxed text-white/70 sm:mt-4 sm:text-base">
                  {active.description}
                </p>
              </div>

              {/* Search */}
              <form action="/products" method="get" role="search" className="mt-6 max-w-md">
                <label htmlFor="hero-search" className="sr-only">
                  Search products
                </label>
                <div className="flex items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.07] p-1.5 pl-4 transition focus-within:border-white/40 focus-within:bg-white/10">
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-4 w-4 shrink-0 text-white/50">
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" strokeLinecap="round" />
                  </svg>
                  <input
                    id="hero-search"
                    name="q"
                    type="search"
                    enterKeyHint="search"
                    autoComplete="off"
                    placeholder="Search laptops, printers, CCTV…"
                    className="min-w-0 flex-1 bg-transparent py-2 text-[15px] text-white placeholder:text-white/45 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="press inline-flex h-10 shrink-0 items-center rounded-xl bg-white px-4 text-sm font-bold text-zinc-950 hover:bg-zinc-100"
                  >
                    Search
                  </button>
                </div>
              </form>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
                <Link
                  href={active.href}
                  className="press inline-flex min-h-12 items-center justify-center gap-2 rounded-button bg-red-600 px-5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(220,38,38,0.35)] hover:bg-red-500 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-300 sm:px-6"
                >
                  {activeCount > 0 ? `Shop ${activeCount} ${active.noun}` : `Shop ${active.noun}`}
                  <Icon name="arrowRight" className="h-4 w-4" strokeWidth={2} />
                </Link>
                <a
                  href={WHATSAPP_HREF}
                  target="_blank"
                  rel="noreferrer"
                  className="press inline-flex min-h-12 items-center justify-center gap-2 rounded-button border border-white/20 bg-white/5 px-5 text-sm font-semibold text-white hover:border-white/45 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/60"
                >
                  <Icon name="chat" className="h-4 w-4" />
                  Ask for advice
                </a>
              </div>

              <ul className="mt-6 flex flex-wrap gap-2 text-xs font-medium text-white/75">
                {TRUST_POINTS.map((point) => (
                  <li
                    key={point.label}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1"
                  >
                    <Icon name={point.icon} className="h-3.5 w-3.5 text-red-400" />
                    {point.label}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Soft brand glow: above the photo (so it bleeds across the seam), below the copy */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-24 -top-24 z-[5] h-80 w-[28rem] rounded-full bg-red-600/20 blur-3xl"
          />

          {/* Category tabs double as slide controls; the active one shows autoplay progress. */}
          <div className="relative z-10 border-t border-white/10">
            <div
              role="tablist"
              aria-label="Choose a category"
              className="flex snap-x gap-1 overflow-x-auto px-3 py-2 [scrollbar-width:none] sm:grid sm:grid-cols-4 sm:gap-0 sm:px-0 sm:py-0 [&::-webkit-scrollbar]:hidden"
            >
              {CATEGORY_SLIDES.map((slide, index) => {
                const selected = index === activeIndex;
                const count = categoryCounts[slide.key] ?? 0;
                return (
                  <button
                    key={slide.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveIndex(index)}
                    className={`relative min-h-11 shrink-0 snap-start overflow-hidden rounded-full px-4 text-sm font-semibold transition-colors sm:rounded-none sm:border-l sm:border-white/10 sm:px-6 sm:py-4 sm:text-left sm:first:border-l-0 ${
                      selected ? 'bg-white text-zinc-950 sm:bg-white/[0.06] sm:text-white' : 'text-white/60 hover:text-white sm:hover:bg-white/[0.03]'
                    }`}
                  >
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      {slide.tab}
                      {count > 0 && (
                        <span
                          className={`hidden rounded-full px-1.5 text-[11px] font-semibold tabular-nums sm:inline ${
                            selected ? 'bg-red-600 text-white' : 'bg-white/10 text-white/60'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </span>
                    {/* Progress bar (desktop/tablet): runs SLIDE_MS, then advances. */}
                    <span aria-hidden="true" className="absolute inset-x-0 bottom-0 hidden h-0.5 bg-white/10 sm:block">
                      {selected && (
                        <span
                          key={`${slide.key}-${activeIndex}`}
                          className={`block h-full origin-left bg-red-500 ${autoplay ? 'hero-progress' : ''}`}
                          style={{
                            animationDuration: `${SLIDE_MS}ms`,
                            animationPlayState: paused ? 'paused' : 'running',
                            transform: autoplay ? undefined : 'scaleX(1)',
                          }}
                          onAnimationEnd={() => go(1)}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
