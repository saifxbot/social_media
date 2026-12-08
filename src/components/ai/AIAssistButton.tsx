/* eslint-disable react-perf/jsx-no-new-object-as-prop */

'use client';

import { useState, useCallback, useEffect, useRef, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import {
  Bot,
  Briefcase,
  Check,
  Flame,
  Hash,
  Heart,
  Laugh,
  Rocket,
  Scissors,
  Sparkles,
  SpellCheck,
  X,
  type LucideIcon,
} from 'lucide-react';

interface AIAssistButtonProps {
  content: string;
  onApplySuggestion: (text: string) => void;
  disabled?: boolean;
}

type AIAction =
  | 'improve'
  | 'grammar'
  | 'funnier'
  | 'professional'
  | 'emotional'
  | 'concise'
  | 'engaging'
  | 'hashtags'
  | 'viral_hook';

const AI_ACTIONS: { action: AIAction; labelKey: string; icon: LucideIcon }[] = [
  { action: 'improve', labelKey: 'aiActionImprove', icon: Sparkles },
  { action: 'grammar', labelKey: 'aiActionGrammar', icon: SpellCheck },
  { action: 'funnier', labelKey: 'aiActionFunnier', icon: Laugh },
  { action: 'professional', labelKey: 'aiActionProfessional', icon: Briefcase },
  { action: 'emotional', labelKey: 'aiActionEmotional', icon: Heart },
  { action: 'concise', labelKey: 'aiActionConcise', icon: Scissors },
  { action: 'engaging', labelKey: 'aiActionEngaging', icon: Flame },
  { action: 'hashtags', labelKey: 'aiActionHashtags', icon: Hash },
  { action: 'viral_hook', labelKey: 'aiActionViralHook', icon: Rocket },
];

const PANEL_WIDTH = 288; // w-72
const PANEL_HEIGHT = 340;
const GAP = 8;
const EDGE = 8;

export function AIAssistButton({ content, onApplySuggestion, disabled }: AIAssistButtonProps) {
  const t = useTranslations('posts');
  const tCommon = useTranslations('common');
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<AIAction | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();

    let left = rect.left;
    left = Math.min(Math.max(left, EDGE), window.innerWidth - PANEL_WIDTH - EDGE);

    // Prefer above (composer is usually bottom-docked); flip below if needed.
    let top = rect.top - PANEL_HEIGHT - GAP;
    if (top < EDGE) {
      const below = rect.bottom + GAP;
      if (below + PANEL_HEIGHT <= window.innerHeight - EDGE) top = below;
      else top = Math.max(EDGE, window.innerHeight - PANEL_HEIGHT - EDGE);
    }

    setCoords({ top, left });
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    updatePosition();

    const handleOutside = (e: globalThis.MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setIsOpen(false);
      setSuggestion(null);
      setActiveAction(null);
    };
    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [isOpen, updatePosition]);

  const handleAction = useCallback(
    async (action: AIAction) => {
      if (!content.trim()) return;

      setIsLoading(true);
      setActiveAction(action);

      try {
        const response = await fetch('/api/ai/assist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: content, action }),
        });

        const data = await response.json();

        if (data.success && data.result) {
          setSuggestion(data.result);
        }
      } catch (error) {
        console.error('AI assist error:', error);
      } finally {
        setIsLoading(false);
      }
    },
    [content],
  );

  const handleActionClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      handleAction(event.currentTarget.dataset.action as AIAction);
    },
    [handleAction],
  );

  const handleApply = useCallback(() => {
    if (suggestion) {
      onApplySuggestion(suggestion);
      setSuggestion(null);
      setActiveAction(null);
      setIsOpen(false);
    }
  }, [suggestion, onApplySuggestion]);

  const handleDiscard = useCallback(() => {
    setSuggestion(null);
    setActiveAction(null);
  }, []);

  const handleToggle = useCallback(() => {
    if (!isOpen) updatePosition();
    setIsOpen((open) => !open);
  }, [isOpen, updatePosition]);

  const handleBackdropClick = useCallback(() => {
    setIsOpen(false);
    setSuggestion(null);
    setActiveAction(null);
  }, []);

  const activeLabel = AI_ACTIONS.find((a) => a.action === activeAction)?.labelKey;

  return (
    <div ref={triggerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleToggle}
        disabled={disabled || !content.trim()}
        aria-label={tCommon('aiAssist')}
        title={tCommon('aiAssist')}
        className={cn(
          'inline-flex h-8 max-w-full shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium',
          'whitespace-nowrap transition-all',
          'bg-gradient-to-r from-purple-500 to-pink-500 text-white',
          'hover:from-purple-600 hover:to-pink-600',
          'disabled:cursor-not-allowed disabled:opacity-50',
          'shadow-sm hover:shadow-md',
          isOpen && 'ring-2 ring-purple-300',
        )}>
        <Bot className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{tCommon('aiAssist')}</span>
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && coords && (
              <>
                <button
                  type="button"
                  aria-label={t('aiCloseAssistant')}
                  className="fixed inset-0 z-[100]"
                  onClick={handleBackdropClick}
                />
                <motion.div
                  ref={panelRef}
                  initial={{ opacity: 0, y: -10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  style={{ position: 'fixed', top: coords.top, left: coords.left, width: PANEL_WIDTH }}
                  className="z-[101] overflow-hidden rounded-xl border border-border/50 bg-card shadow-xl">
                  <div className="border-b border-border/50 bg-gradient-to-r from-purple-500/10 to-pink-500/10 px-4 py-3">
                    <h3 className="text-sm font-semibold text-foreground">{t('aiWritingAssistant')}</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">{t('aiChooseTransform')}</p>
                  </div>

                  {!suggestion ? (
                    <div className="grid max-h-64 grid-cols-3 gap-1.5 overflow-y-auto p-2">
                      {AI_ACTIONS.map(({ action, labelKey, icon: Icon }) => (
                        <button
                          key={action}
                          type="button"
                          data-action={action}
                          onClick={handleActionClick}
                          disabled={isLoading}
                          className={cn(
                            'flex flex-col items-center gap-1 rounded-lg p-2 transition-all',
                            'text-center hover:bg-accent',
                            'disabled:opacity-50',
                            isLoading && activeAction === action && 'animate-pulse bg-accent',
                          )}>
                          <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
                          <span className="text-xs font-medium text-foreground">{t(labelKey)}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4">
                      <div className="mb-3">
                        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          {t('aiResult', { action: activeLabel ? t(activeLabel) : '' })}
                        </span>
                      </div>
                      <div className="mb-3 max-h-32 overflow-y-auto rounded-lg bg-accent/50 p-3 text-sm text-foreground">
                        {suggestion}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleApply}
                          className="flex-1 rounded-lg bg-gradient-to-r from-purple-500 to-pink-500 px-3 py-2 text-sm font-medium text-white transition-all hover:from-purple-600 hover:to-pink-600">
                          <Check className="mr-1 inline h-4 w-4" aria-hidden="true" />
                          {t('aiApply')}
                        </button>
                        <button
                          type="button"
                          onClick={handleDiscard}
                          className="flex-1 rounded-lg bg-muted px-3 py-2 text-sm font-medium text-muted-foreground transition-all hover:bg-muted/80">
                          <X className="mr-1 inline h-4 w-4" aria-hidden="true" />
                          {t('aiDiscard')}
                        </button>
                      </div>
                    </div>
                  )}

                  {isLoading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-card/80 backdrop-blur-sm">
                      <div className="flex flex-col items-center gap-2">
                        <div className="h-6 w-6 animate-spin rounded-full border-2 border-purple-500 border-t-transparent" />
                        <span className="text-xs text-muted-foreground">{t('aiGenerating')}</span>
                      </div>
                    </div>
                  )}
                </motion.div>
              </>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
