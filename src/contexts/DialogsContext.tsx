'use client';

import React, {
  Dispatch,
  SetStateAction,
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useOverlayTriggerState } from 'react-stately';
import { useTranslations } from 'next-intl';
import { AmanahButton } from '@/components/shared/amanah/amanah-buttons/AmanahButton';
import { TextInput } from '@/components/shared/ui/form';
import { TextAreaWithMentionsAndHashTags } from '@/components/shared/misc';
import { AnimatePresence } from 'framer-motion';
import { AlertDialog } from '@/components/shared/modals';
import { Modal } from '@/components/shared/modals';

interface BasicDialogType {
  type: 'alert' | 'confirm' | 'prompt';
  title: string;
  message: string;
  onConfirm?: () => void;
  promptLabel?: string;
  initialPromptValue?: string;
  promptType?: 'input' | 'textarea';
  onSubmit?: (value: string) => void;
  confirmLabel?: string;
  destructive?: boolean;
}

export const DialogsContext = createContext<{
  setShown: (isOpen: boolean) => void;
  setDialog: Dispatch<SetStateAction<BasicDialogType>>;
}>({
  setShown: () => {},
  setDialog: () => {},
});

export function DialogsContextProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations('common');
  const state = useOverlayTriggerState({});
  const [dialog, setDialog] = useState<BasicDialogType>({
    type: 'alert',
    title: '',
    message: '',
  });

  const [promptValue, setPromptValue] = useState('');
  const [inputError, setInputError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (dialog.initialPromptValue) setPromptValue(dialog.initialPromptValue);
  }, [dialog.initialPromptValue]);

  useEffect(() => {
    if (state.isOpen === false) return;

    // If there is a prompt (input or textarea), focus it on initial render
    if (dialog.promptType === 'input') {
      if (inputRef.current === null) return;
      inputRef.current.focus();
    } else {
      if (textareaRef.current === null) return;
      textareaRef.current.focus();
    }
  }, [state.isOpen, dialog.promptType]);

  const hide = useCallback(() => {
    state.close();
    setDialog({
      type: 'alert',
      title: '',
      message: '',
      onConfirm: undefined,
      onSubmit: undefined,
      initialPromptValue: '',
    });
    setPromptValue('');
    setInputError('');
  }, [state, setDialog]);

  const handleAffirmative = useCallback(() => {
    if (dialog.type === 'alert') {
      hide();
      return;
    }
    if (dialog.type === 'confirm') {
      dialog?.onConfirm?.();
      hide();
      return;
    }
    if (dialog.type === 'prompt') {
      if (promptValue === '') {
        setInputError(t('cannotBeEmpty'));
        return;
      }
      dialog?.onSubmit?.(promptValue);
      hide();
    }
  }, [dialog, hide, promptValue, t]);

  const affirmativeTexts = {
    alert: t('okay'),
    confirm: t('confirm'),
    prompt: t('submit'),
  };

  // This prevents unncessesary rerenders of the `DialogsContext` consumers
  // Even if the states change, the consumers will not rerender
  const memoizedValues = useMemo(
    () => ({
      setShown: state.setOpen,
      setDialog,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [], // Don't add `state.setOpen` here, otherwise our memoization technique won't work
  );

  return (
    <DialogsContext.Provider value={memoizedValues}>
      {children}
      <AnimatePresence>
        {state.isOpen && (
          <Modal state={state}>
            <AlertDialog title={dialog.title} onClose={hide} compact>
              {dialog.message && (
                <p className="w-full min-w-0 text-sm leading-6 text-muted-foreground [overflow-wrap:anywhere]">
                  {dialog.message}
                </p>
              )}
              {dialog.type === 'prompt' && (
                <div className="w-full rounded-xl border border-border bg-background p-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 [&:has(textarea)]:min-h-24">
                  {dialog.promptType === 'input' ? (
                    <TextInput
                      value={promptValue}
                      onChange={setPromptValue}
                      placeholder={dialog.promptLabel || t('inputHere')}
                      ref={inputRef}
                      errorMessage={inputError || undefined}
                    />
                  ) : (
                    <TextAreaWithMentionsAndHashTags
                      content={promptValue}
                      setContent={setPromptValue}
                      placeholder={dialog.promptLabel || t('inputHere')}
                      errorMessage={inputError || undefined}
                    />
                  )}
                </div>
              )}
              <div className="flex w-full flex-wrap justify-end gap-2 border-t border-border pt-4">
                {dialog.type !== 'alert' && (
                  <AmanahButton onClick={hide} variant="outline" size="small" className="min-h-10 whitespace-nowrap">
                    {t('cancel')}
                  </AmanahButton>
                )}
                <AmanahButton
                  onClick={handleAffirmative}
                  variant={dialog.destructive ? 'danger' : 'primary'}
                  size="small"
                  className="min-h-10 whitespace-nowrap">
                  {dialog.confirmLabel || affirmativeTexts[dialog.type]}
                </AmanahButton>
              </div>
            </AlertDialog>
          </Modal>
        )}
      </AnimatePresence>
    </DialogsContext.Provider>
  );
}
