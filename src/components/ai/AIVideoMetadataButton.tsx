'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/cn';
import { Clapperboard } from 'lucide-react';

interface AIVideoMetadataButtonProps {
  videoUrl?: string;
  thumbnailUrl?: string;
  onApplyTitle?: (title: string) => void;
  onApplyDescription?: (description: string) => void;
  onApplyToContent: (content: string) => void;
}

export function AIVideoMetadataButton({ videoUrl, thumbnailUrl, onApplyToContent }: AIVideoMetadataButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<{
    titles: string[];
    descriptions: { short: string; long: string };
    tags: string[];
  } | null>(null);
  const [selectedTitle, setSelectedTitle] = useState<string | null>(null);

  const handleGenerate = useCallback(async () => {
    setIsLoading(true);

    try {
      const response = await fetch('/api/ai/video-metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoUrl, thumbnailUrl }),
      });

      const data = await response.json();

      if (data.success) {
        setResult({
          titles: data.titles,
          descriptions: data.descriptions,
          tags: data.tags,
        });
        setSelectedTitle(data.titles[0]);
      }
    } catch (error) {
      console.error('Video metadata error:', error);
    } finally {
      setIsLoading(false);
    }
  }, [videoUrl, thumbnailUrl]);

  const handleApply = useCallback(
    (type: 'short' | 'long') => {
      if (result && selectedTitle) {
        const description = type === 'short' ? result.descriptions.short : result.descriptions.long;
        const tags = result.tags.map((t) => `#${t}`).join(' ');
        const content = `${selectedTitle}\n\n${description}\n\n${tags}`;
        onApplyToContent(content);
        setIsOpen(false);
        setResult(null);
      }
    },
    [result, selectedTitle, onApplyToContent],
  );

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
        <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
        <span>AI Describe</span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="absolute right-2 top-10 z-20 max-h-80 w-72 overflow-hidden overflow-y-auto rounded-xl border border-border/50 bg-card shadow-xl">
            <div className="sticky top-0 border-b border-border/50 bg-card bg-gradient-to-r from-orange-500/10 to-red-500/10 px-3 py-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
                AI Video Assistant
              </h3>
            </div>

            {isLoading ? (
              <div className="flex flex-col items-center gap-2 p-4">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
                <span className="text-xs text-muted-foreground">Generating ideas...</span>
              </div>
            ) : result ? (
              <div className="space-y-3 p-3">
                {/* Titles */}
                <div>
                  <span className="text-xs font-medium text-muted-foreground">Title Ideas</span>
                  <div className="mt-1 space-y-1">
                    {result.titles.map((title, i) => (
                      <button
                        key={i}
                        onClick={() => setSelectedTitle(title)}
                        className={cn(
                          'w-full rounded-lg p-2 text-left text-xs transition-all',
                          selectedTitle === title
                            ? 'bg-orange-500/20 text-orange-700 ring-1 ring-orange-500/50'
                            : 'bg-accent/50 text-foreground hover:bg-accent',
                        )}>
                        {title}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tags */}
                <div>
                  <span className="text-xs font-medium text-muted-foreground">Tags</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {result.tags.slice(0, 6).map((tag, i) => (
                      <span key={i} className="rounded-full bg-orange-500/10 px-2 py-0.5 text-xs text-orange-600">
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Apply Buttons */}
                <div className="flex flex-col gap-1.5">
                  <button
                    onClick={() => handleApply('short')}
                    className="w-full rounded-lg bg-gradient-to-r from-orange-500 to-red-500 px-3 py-1.5 text-xs font-medium text-white hover:from-orange-600 hover:to-red-600">
                    Apply Short Description
                  </button>
                  <button
                    onClick={() => handleApply('long')}
                    className="w-full rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent/80">
                    Apply Long Description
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
