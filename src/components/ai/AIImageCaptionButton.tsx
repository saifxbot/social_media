'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/cn';
import { Image, Sparkles } from 'lucide-react';

interface AIImageCaptionButtonProps {
  imageUrl: string;
  onApplyCaption: (caption: string) => void;
  onApplyHashtags?: (hashtags: string[]) => void;
}

export function AIImageCaptionButton({ imageUrl, onApplyCaption, onApplyHashtags }: AIImageCaptionButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<{
    caption: string;
    altText: string;
    hashtags: string[];
  } | null>(null);

  const handleGenerate = useCallback(async () => {
    setIsLoading(true);

    try {
      const response = await fetch('/api/ai/image-caption', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageUrl }),
      });

      const data = await response.json();

      if (data.success) {
        setResult({
          caption: data.caption,
          altText: data.altText,
          hashtags: data.hashtags,
        });
      }
    } catch (error) {
      console.error('Image caption error:', error);
    } finally {
      setIsLoading(false);
    }
  }, [imageUrl]);

  const handleApplyCaption = useCallback(() => {
    if (result) {
      onApplyCaption(result.caption);
      setIsOpen(false);
      setResult(null);
    }
  }, [result, onApplyCaption]);

  const handleApplyCaptionWithHashtags = useCallback(() => {
    if (result) {
      const fullCaption = `${result.caption}\n\n${result.hashtags.join(' ')}`;
      onApplyCaption(fullCaption);
      setIsOpen(false);
      setResult(null);
    }
  }, [result, onApplyCaption]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setIsOpen(!isOpen);
          if (!result && !isLoading) {
            handleGenerate();
          }
        }}
        className={cn(
          'absolute right-2 top-2 z-10',
          'flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium',
          'bg-black/60 text-white backdrop-blur-sm',
          'transition-all hover:bg-black/80',
          'shadow-lg',
        )}>
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        <span>AI Caption</span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="absolute right-2 top-10 z-20 w-64 overflow-hidden rounded-xl border border-border/50 bg-card shadow-xl">
            <div className="border-b border-border/50 bg-gradient-to-r from-blue-500/10 to-cyan-500/10 px-3 py-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Image className="h-3.5 w-3.5" aria-hidden="true" />
                AI Image Caption
              </h3>
            </div>

            {isLoading ? (
              <div className="flex flex-col items-center gap-2 p-4">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
                <span className="text-xs text-muted-foreground">Analyzing image...</span>
              </div>
            ) : result ? (
              <div className="space-y-3 p-3">
                <div>
                  <span className="text-xs font-medium text-muted-foreground">Caption</span>
                  <p className="mt-1 rounded-lg bg-accent/50 p-2 text-sm text-foreground">{result.caption}</p>
                </div>

                <div>
                  <span className="text-xs font-medium text-muted-foreground">Hashtags</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {result.hashtags.map((tag, i) => (
                      <span key={i} className="rounded-full bg-blue-500/10 px-2 py-0.5 text-xs text-blue-600">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <button
                    onClick={handleApplyCaption}
                    className="w-full rounded-lg bg-gradient-to-r from-blue-500 to-cyan-500 px-3 py-1.5 text-xs font-medium text-white hover:from-blue-600 hover:to-cyan-600">
                    Apply Caption Only
                  </button>
                  <button
                    onClick={handleApplyCaptionWithHashtags}
                    className="w-full rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent/80">
                    Apply with Hashtags
                  </button>
                </div>
              </div>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>

      {isOpen && (
        <div
          className="fixed inset-0 z-10"
          onClick={() => {
            setIsOpen(false);
            setResult(null);
          }}
        />
      )}
    </div>
  );
}
