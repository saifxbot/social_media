import React from 'react';
import { motion } from 'framer-motion';
import { Loader2, ShieldCheck, Ban } from 'lucide-react';

interface ImageAnalyzingOverlayProps {
  isAnalyzing: boolean;
  result?: 'safe' | 'blurred' | 'blocked';
}

export function ImageAnalyzingOverlay({ isAnalyzing, result }: ImageAnalyzingOverlayProps) {
  if (isAnalyzing) {
    return (
      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/50 backdrop-blur-[2px]">
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center text-white">
          <Loader2 className="mb-2 h-8 w-8 animate-spin" />
          <span className="text-xs font-medium tracking-wide">Scanning...</span>
        </motion.div>

        {/* Scanning Line Animation */}
        <motion.div
          className="absolute inset-x-0 h-[2px] bg-primary shadow-[0_0_8px_rgba(var(--primary),0.8)]"
          initial={{ top: '0%' }}
          animate={{ top: ['0%', '100%', '0%'] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
        />
      </div>
    );
  }

  if (result === 'blurred') {
    return (
      <div className="absolute right-2 top-2 z-10">
        <div className="flex items-center gap-1 rounded-full border border-white/10 bg-black/60 px-2 py-1 text-[10px] font-medium text-white backdrop-blur-sm">
          <ShieldCheck className="h-3 w-3 text-emerald-400" />
          <span>Modesty Filter</span>
        </div>
      </div>
    );
  }

  if (result === 'blocked') {
    return (
      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-red-900/80 backdrop-blur-sm">
        <Ban className="mb-2 h-10 w-10 text-white" />
        <span className="text-sm font-bold text-white">Blocked</span>
      </div>
    );
  }

  return null;
}
