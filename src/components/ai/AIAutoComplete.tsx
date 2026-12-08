'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { cn } from '@/lib/cn';
import { useDebounce } from '@/hooks/useDebounce';

interface AIAutoCompleteProps {
  content: string;
  onAcceptSuggestion: (suggestion: string) => void;
  className?: string;
}

/**
 * Gmail-style AI autocomplete that shows inline suggestions
 * as the user types. Press Tab to accept.
 */
export function AIAutoComplete({ content, onAcceptSuggestion, className }: AIAutoCompleteProps) {
  const [suggestion, setSuggestion] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Debounce the content to avoid too many API calls
  const debouncedContent = useDebounce(content, 800);

  // Fetch AI completion when content changes
  useEffect(() => {
    const fetchCompletion = async () => {
      // Only suggest if content is meaningful (more than 10 chars)
      if (!debouncedContent || debouncedContent.length < 10) {
        setSuggestion('');
        return;
      }

      // Cancel previous request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      abortControllerRef.current = new AbortController();
      setIsLoading(true);

      try {
        const response = await fetch('/api/completion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: debouncedContent }),
          signal: abortControllerRef.current.signal,
        });

        if (!response.ok) {
          setSuggestion('');
          return;
        }

        const data = await response.json();
        const completion = data.completion || '';

        // Only show if it's a meaningful continuation
        if (completion && completion.length > 3 && !debouncedContent.endsWith(completion)) {
          setSuggestion(completion);
        } else {
          setSuggestion('');
        }
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          console.error('AI completion error:', error);
        }
        setSuggestion('');
      } finally {
        setIsLoading(false);
      }
    };

    fetchCompletion();

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [debouncedContent]);

  // Accept suggestion with Tab key
  const handleAccept = useCallback(() => {
    if (suggestion) {
      onAcceptSuggestion(content + suggestion);
      setSuggestion('');
    }
  }, [suggestion, content, onAcceptSuggestion]);

  // Clear suggestion when content changes significantly
  useEffect(() => {
    if (content !== debouncedContent) {
      // User is still typing, don't clear yet
    }
  }, [content, debouncedContent]);

  if (!suggestion && !isLoading) return null;

  return (
    <div className={cn('mt-2 flex items-center gap-2', className)}>
      {isLoading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-block h-3 w-3 animate-spin rounded-full border border-primary border-t-transparent" />
          <span>AI is thinking...</span>
        </div>
      ) : suggestion ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs italic text-muted-foreground">
            {suggestion.slice(0, 50)}
            {suggestion.length > 50 ? '...' : ''}
          </span>
          <button
            type="button"
            onClick={handleAccept}
            className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20">
            <kbd className="rounded border border-primary/30 bg-primary/5 px-1 py-0.5 text-[10px]">Tab</kbd>
            Accept
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Hook to capture Tab key for accepting AI suggestions
 */
export function useAIAutoCompleteKeyboard(
  textareaRef: React.RefObject<HTMLTextAreaElement>,
  suggestion: string,
  onAccept: () => void,
) {
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && suggestion) {
        e.preventDefault();
        onAccept();
      }
    };

    textarea.addEventListener('keydown', handleKeyDown);
    return () => textarea.removeEventListener('keydown', handleKeyDown);
  }, [textareaRef, suggestion, onAccept]);
}
