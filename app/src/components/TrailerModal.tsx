"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";

interface Props {
  videoKey: string | null;
  title: string;
  onClose: () => void;
}

export function TrailerModal({ videoKey, title, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (videoKey) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [videoKey, onClose]);

  return (
    <AnimatePresence>
      {videoKey && (
        <motion.div
          className="fixed inset-0 z-[85] grid place-items-center bg-ink/85 p-4 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={`${title} trailer`}
        >
          <motion.div
            className="w-full max-w-4xl overflow-hidden rounded-2xl border border-line bg-black shadow-[0_40px_120px_rgba(0,0,0,0.8)]"
            initial={{ scale: 0.96, y: 16 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.97, y: 10 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3">
              <p className="font-display text-lg tracking-wider text-cream">
                {title}
              </p>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close trailer"
                className="grid size-8 place-items-center rounded-full border border-line text-muted transition-colors hover:border-amber hover:text-amber"
              >
                ×
              </button>
            </div>
            <div className="aspect-video w-full">
              <iframe
                src={`https://www.youtube.com/embed/${videoKey}?autoplay=1&rel=0`}
                title={`${title} trailer`}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                className="size-full"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
