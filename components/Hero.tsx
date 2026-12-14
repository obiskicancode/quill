'use client';

import { motion } from 'framer-motion';
import { MessageCircle } from 'lucide-react';

import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { whatsappHref } from '@/lib/site';
import { useSite } from '@/providers/site.provider';

import { HeroVideo } from './HeroVideo';
import { TextReveal } from './motion/TextReveal';
import { EASE_OUT, fadeUp, stagger } from './motion/variants';
import { ButtonLink } from './ui/button';
import { Photo } from './ui/Photo';

/** Full-width hero. The photo is the poster for the optional video; a dark gradient keeps the text above 4.5:1 on any image. */
export function Hero({
  bookLabel,
  chatLabel,
}: {
  bookLabel: string;
  chatLabel: string;
}) {
  const site = useSite();
  const { headline, subheadline, image, video } = site.hero;
  const reduced = useReducedMotion();

  return (
    <section
      aria-labelledby="hero-heading"
      className="on-dark relative isolate flex min-h-[34rem] items-end overflow-hidden bg-ink text-white md:min-h-[40rem] xl:min-h-[44rem]"
    >
      <motion.div
        className="absolute inset-0 z-0"
        initial={reduced ? false : { scale: 1.08 }}
        animate={reduced ? undefined : { scale: 1 }}
        transition={{ duration: 7, ease: EASE_OUT }}
      >
        {image.src && (
          <Photo
            src={image.src}
            unoptimized={image.src.startsWith('https://')}
            alt={image.alt}
            sizes="100vw"
            priority
            className="h-full w-full"
          />
        )}
      </motion.div>
      {video && <HeroVideo src={video.src} type={video.type} />}
      <motion.div
        aria-hidden
        className="absolute inset-0 z-[2] bg-gradient-to-t from-ink/90 via-ink/60 to-ink/50"
        initial={reduced ? false : { opacity: 0 }}
        animate={reduced ? undefined : { opacity: 1 }}
        transition={{ duration: 1.2, ease: EASE_OUT }}
      />

      <motion.div
        className="relative z-10 container-page pt-32 pb-24 md:pb-32"
        variants={stagger(0.14, 0.9)}
        initial={reduced ? false : 'hidden'}
        animate={reduced ? undefined : 'visible'}
      >
        <TextReveal
          id="hero-heading"
          as="h1"
          text={headline}
          onScroll={false}
          delayChildren={0.15}
          staggerChildren={0.06}
          className="max-w-3xl font-display text-display text-balance"
        />
        <motion.p
          variants={fadeUp}
          className="mt-5 max-w-xl text-body-lg text-white/90"
        >
          {subheadline}
        </motion.p>
        <motion.div
          variants={fadeUp}
          className="mt-8 flex flex-col flex-wrap gap-3 sm:flex-row"
        >
          <ButtonLink href={site.bookingHref} size="lg">
            {bookLabel}
          </ButtonLink>
          <ButtonLink
            href={whatsappHref(site)}
            external
            variant="secondaryOnDark"
            size="lg"
            icon={<MessageCircle className="size-5" aria-hidden />}
          >
            {chatLabel}
          </ButtonLink>
        </motion.div>
      </motion.div>
    </section>
  );
}
