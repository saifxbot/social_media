'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/cn';
import { useBusinessPageCreatePost } from '@/hooks/useBusinessPageCreatePost';
import { useWriteBusinessPagePostMutation } from '@/hooks/useWriteBusinessPagePostMutation';
import { ISLAMIC_CATEGORIES, ISLAMIC_TAGS } from '@/lib/aiPrompts';
import { AmanahButton } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

type BusinessPageAIPostSuggestionsProps = {
  pageId: string;
  pageName: string;
  pageLogo?: string | null;
  pageCategory?: string;
  onPostCreated?: () => void;
  className?: string;
};

export function BusinessPageAIPostSuggestions({
  pageId,
  pageName,
  pageLogo,
  pageCategory,
  onPostCreated,
  className,
}: BusinessPageAIPostSuggestionsProps) {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approving, setApproving] = useState<number | null>(null);

  const { launchCreateBusinessPagePost } = useBusinessPageCreatePost();
  const { mutateAsync: publishPost } = useWriteBusinessPagePostMutation(pageId, onPostCreated);

  const generateSuggestions = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const category = pageCategory || ISLAMIC_CATEGORIES[Math.floor(Math.random() * ISLAMIC_CATEGORIES.length)];
      const tags = [...ISLAMIC_TAGS].sort(() => Math.random() - 0.5).slice(0, 5);

      const response = await fetch('/api/posts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'generate', category, tags }),
      });

      if (!response.ok) {
        if (response.status === 429) {
          const data = await response.json().catch(() => null);
          setError(data?.message || 'Too many requests. Please wait a moment and try again.');
        } else if (response.status === 401) {
          setError('Your session has expired. Please refresh the page and sign in again.');
        } else {
          setError(t('failedToGenerateIdeas'));
        }
        return;
      }
      const data = await response.json();
      setSuggestions(data.result || []);
    } catch {
      setError(t('failedToGenerateIdeas'));
    } finally {
      setIsLoading(false);
    }
  }, [pageCategory, t]);

  const handleApprove = useCallback(
    async (index: number) => {
      const post = suggestions[index];
      if (!post) return;
      setApproving(index);
      try {
        await publishPost({ content: post, visibility: 'PUBLIC' });
        setSuggestions((prev) => prev.filter((_, i) => i !== index));
      } catch {
        setError(t('failedToPost'));
      } finally {
        setApproving(null);
      }
    },
    [publishPost, suggestions, t],
  );

  const handleEdit = useCallback(
    (content: string) => {
      launchCreateBusinessPagePost({
        pageId,
        pageName,
        pageLogo,
        initialContent: content,
        onSuccess: onPostCreated,
      });
    },
    [launchCreateBusinessPagePost, onPostCreated, pageId, pageLogo, pageName],
  );

  const visibleSuggestions = isExpanded ? suggestions : suggestions.slice(0, 3);
  const hasMoreSuggestions = suggestions.length > 3;

  return (
    <div className={cn('mb-4', className)}>
      {suggestions.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="overflow-hidden rounded-full bg-gradient-to-r from-[#5FA0FA] to-[#253C5D] px-5 py-2.5 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm font-medium text-white/90">{t('aiInspirationBanner')}</p>
            <AmanahButton
              onClick={generateSuggestions}
              loading={isLoading}
              size="small"
              className="!shrink-0 !rounded-full !bg-white !text-[#4A7FD4] hover:!bg-white/90">
              {t('generateIdeas')}
            </AmanahButton>
          </div>
          {error && <p className="mt-3 text-sm text-red-200">{error}</p>}
        </motion.div>
      )}

      <AnimatePresence mode="popLayout">
        {suggestions.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden rounded-xl border border-primary/30 bg-gradient-to-br from-primary/5 via-blue-500/5 to-cyan-500/5 shadow-sm">
            <div className="flex items-center justify-between border-b border-primary/20 bg-gradient-to-r from-primary/10 to-blue-500/10 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">💡</span>
                <h3 className="font-semibold text-foreground">{t('aiSuggestions')}</h3>
              </div>
              <div className="flex items-center gap-2">
                <AmanahButton
                  variant="ghost"
                  size="small"
                  onClick={generateSuggestions}
                  disabled={isLoading}
                  className="!text-primary">
                  {isLoading ? tCommon('generating') : tCommon('refresh')}
                </AmanahButton>
                <AmanahButton variant="ghost" size="small" onClick={() => setSuggestions([])}>
                  {tCommon('dismiss')}
                </AmanahButton>
              </div>
            </div>

            <div className="divide-y divide-border/30">
              {visibleSuggestions.map((suggestion, index) => (
                <div key={suggestion} className="flex items-start gap-3 p-4">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary">
                    {index + 1}
                  </div>
                  <p className="flex-1 text-sm leading-relaxed text-foreground">{suggestion}</p>
                  <div className="flex shrink-0 gap-2">
                    <AmanahButton variant="outline" size="small" onClick={() => handleEdit(suggestion)}>
                      {tCommon('edit')}
                    </AmanahButton>
                    <AmanahButton size="small" onClick={() => handleApprove(index)} loading={approving === index}>
                      {tCommon('post')}
                    </AmanahButton>
                  </div>
                </div>
              ))}
            </div>

            {hasMoreSuggestions && (
              <div className="border-t border-border/30 p-2">
                <AmanahButton
                  variant="ghost"
                  fullWidth
                  onClick={() => setIsExpanded(!isExpanded)}
                  className="!text-primary">
                  {isExpanded ? tCommon('showLess') : t('showMoreSuggestions', { count: suggestions.length - 3 })}
                </AmanahButton>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
