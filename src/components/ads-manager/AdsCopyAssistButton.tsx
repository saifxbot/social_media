'use client';

import { useCallback, useState } from 'react';
import { Bot, Check, PencilLine, Sparkles, X, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useTranslations } from 'next-intl';
import {
  AmanahButton,
  AmanahMenu,
  AmanahMenuItem,
  AmanahSpinner,
  AmanahTypography,
} from '@/components/shared/amanah';

type AdCopyField = 'headline' | 'description';
type AdCopyAction =
  | 'ad_write_headline'
  | 'ad_write_description'
  | 'ad_improve_headline'
  | 'ad_improve_description'
  | 'improve'
  | 'concise'
  | 'engaging'
  | 'professional'
  | 'emotional';

type ActionDef = { action: AdCopyAction; labelKey: string; icon: LucideIcon; needsDraft?: boolean };

const HEADLINE_ACTIONS: ActionDef[] = [
  { action: 'ad_write_headline', labelKey: 'writeHeadline', icon: Sparkles },
  { action: 'ad_improve_headline', labelKey: 'improve', icon: PencilLine, needsDraft: true },
  { action: 'concise', labelKey: 'shorter', icon: PencilLine, needsDraft: true },
  { action: 'engaging', labelKey: 'moreEngaging', icon: Sparkles, needsDraft: true },
];

const DESCRIPTION_ACTIONS: ActionDef[] = [
  { action: 'ad_write_description', labelKey: 'writeDescription', icon: Sparkles },
  { action: 'ad_improve_description', labelKey: 'improve', icon: PencilLine, needsDraft: true },
  { action: 'professional', labelKey: 'professional', icon: PencilLine, needsDraft: true },
  { action: 'emotional', labelKey: 'heartfelt', icon: Sparkles, needsDraft: true },
  { action: 'engaging', labelKey: 'moreEngaging', icon: Sparkles, needsDraft: true },
  { action: 'concise', labelKey: 'shorter', icon: PencilLine, needsDraft: true },
];

export function AdsCopyAssistButton({
  field,
  value,
  context,
  onApply,
  disabled,
}: {
  field: AdCopyField;
  value: string;
  /** Campaign/ad brief used when generating from scratch. */
  context: string;
  onApply: (text: string) => void;
  disabled?: boolean;
}) {
  const t = useTranslations('adsManager');
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<AdCopyAction | null>(null);
  const [error, setError] = useState('');

  const actions = field === 'headline' ? HEADLINE_ACTIONS : DESCRIPTION_ACTIONS;
  const hasDraft = value.trim().length > 0;
  const canGenerate = context.trim().length > 0 || hasDraft;

  const close = useCallback(() => {
    setIsOpen(false);
    setSuggestion(null);
    setActiveAction(null);
    setError('');
  }, []);

  const handleAction = useCallback(
    async (action: AdCopyAction, needsDraft?: boolean) => {
      if (needsDraft && !hasDraft) {
        setError(t('aiNeedDraft'));
        return;
      }
      if (!canGenerate) {
        setError(t('aiNeedContext'));
        return;
      }

      setIsLoading(true);
      setActiveAction(action);
      setError('');
      setSuggestion(null);

      try {
        const response = await fetch('/api/ai/assist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: value,
            action,
            context,
          }),
        });
        const data = (await response.json()) as { success?: boolean; result?: string; error?: string };
        if (!response.ok || !data.success || !data.result) {
          setError(data.error || t('aiAssistFailed'));
          return;
        }
        setSuggestion(data.result);
      } catch {
        setError(t('aiAssistFailed'));
      } finally {
        setIsLoading(false);
      }
    },
    [canGenerate, context, hasDraft, t, value],
  );

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        disabled={disabled}
        className={cn(
          'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-all',
          'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white',
          'hover:from-violet-600 hover:to-fuchsia-600',
          'disabled:cursor-not-allowed disabled:opacity-50',
          isOpen && 'ring-2 ring-violet-300/60',
        )}>
        <Bot className="h-3.5 w-3.5" />
        {t('aiAssist')}
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={close} />
          <div className="absolute right-0 top-full z-50 mt-2 min-w-[288px]">
            <AmanahMenu fullWidth className="relative">
              <div className="border-b border-[var(--amanah-border)] bg-gradient-to-r from-violet-500/10 to-fuchsia-500/10 px-4 py-2.5">
                <AmanahTypography variant="label" className="text-sm font-semibold">
                  {field === 'headline' ? t('aiHeadline') : t('aiDescription')}
                </AmanahTypography>
                <AmanahTypography variant="caption" muted>
                  {hasDraft ? t('aiImproveHint') : t('aiGenerateHint')}
                </AmanahTypography>
              </div>

              {!suggestion ? (
                actions.map(({ action, labelKey, icon: Icon, needsDraft }) => (
                  <AmanahMenuItem
                    key={action}
                    disabled={isLoading || (needsDraft && !hasDraft) || (!needsDraft && !canGenerate)}
                    selected={isLoading && activeAction === action}
                    onClick={() => handleAction(action, needsDraft)}
                    icon={<Icon className="h-4 w-4 text-[var(--amanah-primary)]" />}
                    className="!px-4 !py-2.5">
                    {t(labelKey)}
                  </AmanahMenuItem>
                ))
              ) : (
                <div className="p-3">
                  <AmanahTypography variant="caption" muted className="mb-2 uppercase tracking-wide">
                    {t('suggestion')}
                  </AmanahTypography>
                  <div className="mb-3 max-h-36 overflow-y-auto rounded-lg bg-[var(--amanah-hover)] p-2.5 text-sm">
                    {suggestion}
                  </div>
                  <div className="flex gap-2">
                    <AmanahButton
                      variant="primary"
                      size="small"
                      fullWidth
                      leadingIcon={<Check className="h-3.5 w-3.5" />}
                      onClick={() => {
                        onApply(suggestion);
                        close();
                      }}>
                      {t('applySuggestion')}
                    </AmanahButton>
                    <AmanahButton
                      variant="ghost"
                      size="small"
                      fullWidth
                      leadingIcon={<X className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setSuggestion(null);
                        setActiveAction(null);
                      }}>
                      {t('discard')}
                    </AmanahButton>
                  </div>
                </div>
              )}

              {error && (
                <p className="border-t border-[var(--amanah-border)] px-4 py-2 text-xs text-[var(--amanah-danger)]">
                  {error}
                </p>
              )}

              {isLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-[var(--amanah-surface)]/80 backdrop-blur-sm">
                  <div className="flex flex-col items-center gap-2">
                    <AmanahSpinner size="small" />
                    <AmanahTypography variant="caption" muted>
                      {t('writing')}
                    </AmanahTypography>
                  </div>
                </div>
              )}
            </AmanahMenu>
          </div>
        </>
      )}
    </div>
  );
}
