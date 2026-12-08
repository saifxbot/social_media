import { DialogsContext } from '@/contexts/DialogsContext';
import { useContext } from 'react';

export function useDialogs() {
  const { setShown, setDialog } = useContext(DialogsContext);

  const show = () => {
    setShown(true);
  };

  const alert = ({ title, message }: { title: string; message: string }) => {
    setDialog({
      type: 'alert',
      title,
      message,
    });
    show();
  };

  const confirm = ({
    title,
    message,
    onConfirm,
    confirmLabel,
    destructive,
  }: {
    title: string;
    message: string;
    onConfirm: () => void;
    confirmLabel?: string;
    destructive?: boolean;
  }) => {
    setDialog({
      type: 'confirm',
      title,
      message,
      onConfirm,
      confirmLabel,
      destructive,
    });
    show();
  };

  const prompt = ({
    title,
    message = '',
    promptLabel,
    initialPromptValue,
    promptType = 'input',
    onSubmit,
    confirmLabel,
  }: {
    title: string;
    message?: string;
    promptLabel?: string;
    initialPromptValue?: string;
    promptType?: 'input' | 'textarea';
    onSubmit: (value: string) => void;
    confirmLabel?: string;
  }) => {
    setDialog({
      type: 'prompt',
      title,
      message,
      promptLabel,
      initialPromptValue,
      promptType,
      onSubmit,
      confirmLabel,
    });
    show();
  };

  return { alert, confirm, prompt };
}
