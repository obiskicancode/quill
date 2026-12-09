'use client';

import { motion } from 'framer-motion';
import { MessageCircle } from 'lucide-react';

import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { whatsappHref } from '@/lib/site';
import { useSite } from '@/providers/site.provider';

import { spring } from './motion/variants';

export function WhatsAppFab() {
  const site = useSite();
  const reduced = useReducedMotion();

  return (
    <motion.a
      href={whatsappHref(site)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp (opens in a new tab)"
      initial={reduced ? false : { opacity: 0, scale: 0.5 }}
      animate={reduced ? undefined : { opacity: 1, scale: 1 }}
      transition={{ ...spring, delay: 1.3 }}
      whileHover={reduced ? undefined : { scale: 1.07 }}
      whileTap={reduced ? undefined : { scale: 0.93 }}
      className="fixed right-4 bottom-3 z-(--z-fab) grid size-12 place-items-center rounded-full bg-whatsapp text-white shadow-float transition-[background-color] hover:bg-whatsapp-hover md:right-6 md:bottom-6"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      {!reduced && (
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full bg-whatsapp"
          initial={{ opacity: 0.35, scale: 1 }}
          animate={{ opacity: 0, scale: 1.6 }}
          transition={{
            duration: 1.6,
            repeat: Infinity,
            repeatDelay: 3.4,
            ease: 'easeOut',
            delay: 2,
          }}
        />
      )}
      <MessageCircle className="relative size-7" aria-hidden />
    </motion.a>
  );
}
