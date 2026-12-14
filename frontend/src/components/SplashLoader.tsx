"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";

export function BrandPotLoader({ label = "Simmering something fresh..." }: { label?: string }) {
  const reduced = useReducedMotion();
  return (
    <div className="flex flex-col items-center justify-center gap-3">
      <div className="relative w-16 h-16 flex items-center justify-center">
        <svg viewBox="0 0 64 64" className="w-16 h-16" fill="none" aria-hidden="true">
          <motion.path
            d="M24 20c0-4 3-5 3-9M32 18c0-4 3-5 3-9M40 20c0-4 3-5 3-9"
            stroke="#E8A317"
            strokeWidth="2.5"
            strokeLinecap="round"
            animate={reduced ? undefined : { y: [2, -4, 2], opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          />
          <path d="M14 28h36l-3 18a6 6 0 0 1-6 5H23a6 6 0 0 1-6-5l-3-18Z" fill="#C8102E" />
          <path d="M10 28h44" stroke="#2B1D14" strokeWidth="3" strokeLinecap="round" />
          <path d="M26 24h12" stroke="#E8A317" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </div>
      <p className="font-serif text-lg font-semibold text-cocoa">{label}</p>
    </div>
  );
}

export function SplashLoader() {
  const reduced = useReducedMotion();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const duration = reduced ? 300 : 1000;
    const t = setTimeout(() => setVisible(false), duration);
    return () => clearTimeout(t);
  }, [reduced]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.04 }}
          transition={{ duration: 0.3 }}
          className="fixed inset-0 z-50 bg-cream flex items-center justify-center"
        >
          <BrandPotLoader label="SheKitchen" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
