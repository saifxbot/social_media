'use client';

import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Check, RefreshCw, BookOpen, AlertCircle, HeartHandshake, Compass, Flame } from 'lucide-react';
import { cn } from '@/lib/cn';
import Button from '@/components/shared/ui/button';
import { IslamicPostVariation } from '@/lib/aiThoughtTransformer';

interface IslamicThoughtTransformerModalProps {
  thought: string;
  onSelectVariation: (variation: { text: string; signature: string; timestamp: number }) => void;
  onClose?: () => void;
}

export function IslamicThoughtTransformerModal({
  thought,
  onSelectVariation,
  onClose,
}: IslamicThoughtTransformerModalProps) {
  const [loading, setLoading] = useState(false);
  const [variations, setVariations] = useState<IslamicPostVariation[]>([]);
  const [isScripture, setIsScripture] = useState(false);
  const [guidanceMessage, setGuidanceMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const transformThought = useCallback(async () => {
    if (!thought.trim()) {
      setError('Please type your thought first.');
      return;
    }

    setLoading(true);
    setError(null);
    setGuidanceMessage(null);
    setIsScripture(false);

    try {
      const res = await fetch('/api/ai/transform-thought', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ thought }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data.guidanceMessage) {
          setGuidanceMessage(data.guidanceMessage);
        } else {
          setError(data.error || 'Failed to transform thought. Please try again.');
        }
        return;
      }

      setIsScripture(Boolean(data.isScripture));
      setVariations(data.variations || []);
      if (data.variations && data.variations.length > 0) {
        setSelectedId(data.variations[0].id);
      }
    } catch (err) {
      console.error('Thought transformation failed:', err);
      setError('Connection error. Please check your network and try again.');
    } finally {
      setLoading(false);
    }
  }, [thought]);

  const handleSelect = (v: IslamicPostVariation) => {
    setSelectedId(v.id);
    onSelectVariation({
      text: v.text,
      signature: v.signature,
      timestamp: v.timestamp,
    });
  };

  const getStyleIcon = (styleKey: string) => {
    switch (styleKey) {
      case 'reflective':
        return <Compass className="h-4 w-4 text-emerald-500" />;
      case 'actionable':
        return <Flame className="h-4 w-4 text-amber-500" />;
      case 'community_dua':
        return <HeartHandshake className="h-4 w-4 text-blue-500" />;
      default:
        return <Sparkles className="h-4 w-4 text-primary" />;
    }
  };

  return (
    <div className="w-full rounded-2xl border border-primary/20 bg-card p-4 shadow-lg sm:p-5">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between border-b border-border/50 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 text-emerald-600 dark:text-emerald-400">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground">Islamic AI Thought Refiner</h3>
            <p className="text-xs text-muted-foreground">
              Elevating thoughts into verified, Islamic-values aligned posts
            </p>
          </div>
        </div>

        {variations.length > 0 && (
          <button
            onClick={transformThought}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 disabled:opacity-50">
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Re-generate
          </button>
        )}
      </div>

      {/* Initial Trigger State */}
      {variations.length === 0 && !loading && !guidanceMessage && !error && (
        <div className="my-3 flex flex-col items-center justify-center rounded-xl border border-dashed border-primary/30 bg-primary/5 p-6 text-center">
          <Sparkles className="mb-2 h-8 w-8 text-primary animate-pulse" />
          <p className="text-sm font-medium text-foreground">
            Amanah requires all posts to be verified Islamic reflections or Scripture.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Click below to generate 3 halal, moral, and reflective variations of your thoughts.
          </p>
          <Button
            onPress={transformThought}
            size="small"
            className="mt-4 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2 text-sm font-semibold text-white shadow-md hover:from-emerald-700 hover:to-teal-700">
            <Sparkles className="mr-1.5 h-4 w-4" />
            Refine into Islamic Post 🕌
          </Button>
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="my-6 flex flex-col items-center justify-center py-6 text-center">
          <div className="h-10 w-10 animate-spin rounded-full border-3 border-primary border-t-transparent" />
          <p className="mt-3 text-sm font-semibold text-foreground">Consulting Islamic Knowledge Base...</p>
          <p className="text-xs text-muted-foreground">Formulating moral, reflective, and community variations</p>
        </div>
      )}

      {/* Sacred Scripture Recognition */}
      {isScripture && variations.length > 0 && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-emerald-800 dark:text-emerald-200">
          <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider">Authentic Sacred Scripture Detected</p>
            <p className="text-xs mt-0.5 text-emerald-700 dark:text-emerald-300">
              Your quote was verified against our Quran and Hadith database and is pre-approved for posting.
            </p>
          </div>
        </div>
      )}

      {/* Constructive Islamic Guidance */}
      {guidanceMessage && (
        <div className="my-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-900 dark:text-amber-200">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider">Islamic Etiquette (Adab) Reminder</p>
              <p className="mt-1 text-xs leading-relaxed italic">{guidanceMessage}</p>
            </div>
          </div>
        </div>
      )}

      {/* Error message */}
      {error && (
        <div className="my-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          {error}
        </div>
      )}

      {/* Variations List */}
      {variations.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Select Your Preferred Islamic Version:
          </p>

          <div className="grid gap-2.5">
            {variations.map((v) => {
              const isSelected = selectedId === v.id;
              return (
                <motion.div
                  key={v.id}
                  whileHover={{ scale: 1.01 }}
                  className={cn(
                    'cursor-pointer rounded-xl border p-3.5 transition-all',
                    isSelected
                      ? 'border-emerald-500 bg-emerald-500/5 shadow-sm ring-1 ring-emerald-500'
                      : 'border-border/70 bg-card hover:border-primary/50 hover:bg-accent/40',
                  )}
                  onClick={() => handleSelect(v)}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                      {getStyleIcon(v.styleKey)}
                      <span className="text-xs font-bold text-foreground">{v.style}</span>
                    </div>

                    <div
                      className={cn(
                        'flex h-5 w-5 items-center justify-center rounded-full border transition-all',
                        isSelected
                          ? 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-muted-foreground/30',
                      )}>
                      {isSelected && <Check className="h-3 w-3" />}
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-foreground/90">{v.text}</p>

                  {v.hashtags && v.hashtags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {v.hashtags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
