export interface ToastType {
  title: string;
  message?: string;
  type?: 'default' | 'success' | 'warning' | 'error';
}

export const toastVariants = {
  initial: { opacity: 0, x: '80%' },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: '80%' },
};

export const toastColors = {
  default: {
    bg: 'bg-blue-50/95 dark:bg-slate-900',
    text: 'text-blue-950 dark:text-blue-100',
    title: 'text-blue-950 dark:text-blue-100 font-bold',
    message: 'text-blue-900/80 dark:text-slate-300',
    border: 'border-blue-400/50 dark:border-slate-800',
    accent: 'border-l-blue-500',
    icon: 'stroke-blue-700 dark:stroke-blue-400',
    iconBackground: 'bg-blue-500/20',
  },
  success: {
    bg: 'bg-emerald-50/95 dark:bg-slate-900',
    text: 'text-emerald-950 dark:text-emerald-100',
    title: 'text-emerald-950 dark:text-emerald-300 font-bold',
    message: 'text-emerald-900/80 dark:text-slate-300',
    border: 'border-emerald-400/60 dark:border-slate-800',
    accent: 'border-l-emerald-500',
    icon: 'stroke-emerald-600 dark:stroke-emerald-400',
    iconBackground: 'bg-emerald-500/25',
  },
  warning: {
    bg: 'bg-amber-50/95 dark:bg-slate-900',
    text: 'text-amber-950 dark:text-amber-100',
    title: 'text-amber-950 dark:text-amber-300 font-bold',
    message: 'text-amber-900/80 dark:text-slate-300',
    border: 'border-amber-400/60 dark:border-slate-800',
    accent: 'border-l-amber-500',
    icon: 'stroke-amber-600 dark:stroke-amber-400',
    iconBackground: 'bg-amber-500/25',
  },
  error: {
    bg: 'bg-red-50/95 dark:bg-slate-900',
    text: 'text-red-950 dark:text-red-100',
    title: 'text-red-700 dark:text-red-400 font-bold',
    message: 'text-red-900/90 dark:text-slate-200',
    border: 'border-red-400/60 dark:border-slate-800',
    accent: 'border-l-red-500',
    icon: 'stroke-red-600 dark:stroke-red-400',
    iconBackground: 'bg-red-500/20 dark:bg-red-500/30',
  },
};
