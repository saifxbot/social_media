'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/cn';
import { useCreatePostModal } from '@/hooks/useCreatePostModal';
import { useSessionUserData } from '@/hooks/useSessionUserData';
import { ISLAMIC_CATEGORIES, ISLAMIC_TAGS } from '@/lib/aiPrompts';
import Button from '@/components/shared/ui/button';
import { ArrowRight, Check, Lightbulb, Loader2, Pencil, RefreshCw, Sparkles, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface AIPostSuggestionsProps {
  className?: string;
}

export function AIPostSuggestions({ className }: AIPostSuggestionsProps) {
  const t = useTranslations('pages');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approving, setApproving] = useState<number | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [showOptions, setShowOptions] = useState(false);

  const { launchCreatePost } = useCreatePostModal();
  const [userData] = useSessionUserData();

  const toggleTag = useCallback((tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 5 ? [...prev, tag] : prev,
    );
  }, []);

  const generateSuggestions = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Use selected category, user's bio, or random category
      const category =
        selectedCategory ||
        (userData?.bio ? userData.bio.split(' ').slice(0, 5).join(' ') : '') ||
        ISLAMIC_CATEGORIES[Math.floor(Math.random() * ISLAMIC_CATEGORIES.length)];

      // Use selected tags or random 5 tags
      const tags =
        selectedTags.length > 0 ? selectedTags : [...ISLAMIC_TAGS].sort(() => Math.random() - 0.5).slice(0, 5);

      const response = await fetch('/api/posts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'generate',
          category,
          tags,
        }),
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
      setShowOptions(false);
    } catch (err) {
      setError(t('failedToGenerateIdeas'));
      console.error('AI generation error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [selectedCategory, selectedTags, userData?.bio, t]);

  const handleApprove = useCallback(
    async (index: number) => {
      const post = suggestions[index];
      if (!post) return;

      setApproving(index);

      try {
        // Create FormData for the API (it expects FormData, not JSON)
        const formData = new FormData();
        formData.append('content', post);
        formData.append('visualMedia', JSON.stringify([]));

        const response = await fetch('/api/posts', {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          console.error('Post creation failed:', errorData);
          throw new Error('Failed to create post');
        }

        // Remove approved suggestion
        setSuggestions((prev) => prev.filter((_, i) => i !== index));

        // Force page refresh to show new post
        window.location.reload();
      } catch (err) {
        console.error('Error creating post:', err);
        setError(t('failedToPost'));
      } finally {
        setApproving(null);
      }
    },
    [suggestions, t],
  );

  const handleEdit = useCallback(
    (content: string) => {
      launchCreatePost({ initialContent: content });
    },
    [launchCreatePost],
  );

  const visibleSuggestions = isExpanded ? suggestions : suggestions.slice(0, 3);
  const hasMoreSuggestions = suggestions.length > 3;

  return (
    <div className={cn('mb-2', className)}>
      {/* Generate Button - Always visible when no suggestions */}
      {suggestions.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#5FA0FA] to-[#253C5D] p-4 shadow-sm sm:rounded-full sm:px-5 sm:py-3">
          <div className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 text-white">
              <p className="text-base font-semibold leading-tight">Need inspiration?</p>
              <p className="mt-1 text-sm leading-snug text-white/80">Let AI help you craft the perfect post.</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {/* <button
                onClick={() => setShowOptions(!showOptions)}
                className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-white/70 transition-colors hover:bg-white/10 hover:text-white">
                ⚙️ Options
              </button> */}
              <Button
                onPress={generateSuggestions}
                loading={isLoading}
                size="small"
                className="w-full shrink-0 justify-center rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-[#4A7FD4] shadow-sm hover:bg-white/90 sm:w-auto sm:py-2">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Generate Ideas
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          {/* Category & Tag Selector */}
          <AnimatePresence>
            {showOptions && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-4 overflow-hidden">
                {/* Category Selector */}
                <div className="mb-3">
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Category</label>
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary">
                    <option value="">Random Category</option>
                    {ISLAMIC_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tag Chips */}
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                    Tags (select up to 5)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ISLAMIC_TAGS.slice(0, 12).map((tag) => (
                      <button
                        key={tag}
                        onClick={() => toggleTag(tag)}
                        className={cn(
                          'rounded-full px-2.5 py-1 text-xs font-medium transition-all',
                          selectedTags.includes(tag)
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted/50 text-muted-foreground hover:bg-primary/10 hover:text-primary',
                        )}>
                        #{tag}
                      </button>
                    ))}
                  </div>
                  {selectedTags.length > 0 && (
                    <p className="mt-1.5 text-xs text-muted-foreground">Selected: {selectedTags.join(', ')}</p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {error && (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 text-sm text-red-500">
              {error}
            </motion.p>
          )}
        </motion.div>
      )}

      {/* Suggestions List */}
      <AnimatePresence mode="popLayout">
        {suggestions.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden rounded-xl border border-primary/30 bg-gradient-to-br from-primary/5 via-blue-500/5 to-cyan-500/5 shadow-sm">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-primary/20 bg-gradient-to-r from-primary/10 to-blue-500/10 px-4 py-3">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-5 w-5 text-primary" aria-hidden="true" />
                <h3 className="font-semibold text-foreground">AI Suggestions</h3>
                <span className="rounded-full bg-primary/20 px-2 py-0.5 text-xs font-medium text-primary">
                  {suggestions.length} ideas
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={generateSuggestions}
                  disabled={isLoading}
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-primary transition-colors hover:bg-primary/10 disabled:opacity-50">
                  <RefreshCw className={`mr-1 inline h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                  {isLoading ? 'Generating...' : 'Refresh'}
                </button>
                <button
                  onClick={() => setSuggestions([])}
                  className="rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted/50">
                  <X className="mr-1 inline h-4 w-4" aria-hidden="true" />
                  Dismiss
                </button>
              </div>
            </div>

            {/* Suggestions */}
            <div className="divide-y divide-border/30">
              <AnimatePresence mode="popLayout">
                {visibleSuggestions.map((suggestion, index) => (
                  <motion.div
                    key={suggestion}
                    layout
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20, height: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="flex items-start gap-3 p-4">
                    <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary">
                      {index + 1}
                    </div>
                    <p className="flex-1 text-sm leading-relaxed text-foreground">{suggestion}</p>
                    <div className="flex flex-shrink-0 gap-2">
                      <button
                        onClick={() => handleEdit(suggestion)}
                        className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-muted-foreground transition-all hover:border-primary hover:bg-primary/5 hover:text-primary">
                        <Pencil className="mr-1 inline h-4 w-4" aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        onClick={() => handleApprove(index)}
                        disabled={approving === index}
                        className={cn(
                          'rounded-lg px-3 py-1.5 text-sm font-medium text-white transition-all',
                          'bg-gradient-to-r from-primary to-blue-600 hover:from-primary/90 hover:to-blue-600/90',
                          'disabled:opacity-50',
                          approving === index && 'animate-pulse',
                        )}>
                        {approving === index ? (
                          <Loader2 className="mr-1 inline h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Check className="mr-1 inline h-4 w-4" aria-hidden="true" />
                        )}
                        Approve
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            {/* Show More/Less */}
            {hasMoreSuggestions && (
              <div className="border-t border-border/30 p-2">
                <button
                  onClick={() => setIsExpanded(!isExpanded)}
                  className="w-full rounded-lg py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/5">
                  {isExpanded ? '▲ Show less' : `▼ Show ${suggestions.length - 3} more`}
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
