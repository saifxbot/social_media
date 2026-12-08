'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

export function TagInput({
  values,
  onChange,
  placeholder,
  className,
}: {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  className?: string;
}) {
  const [draft, setDraft] = useState('');

  const addTag = () => {
    const value = draft.trim();
    if (value && !values.includes(value)) onChange([...values, value]);
    setDraft('');
  };

  return (
    <div
      className={cn(
        'flex flex-wrap gap-1.5 rounded-[var(--amanah-radius-sm)] border-[0.5px] border-[var(--amanah-field-border)] bg-[var(--amanah-field-bg)] px-2 py-2 focus-within:border-[var(--amanah-primary)] focus-within:ring-2 focus-within:ring-[var(--amanah-focus-ring)]',
        className,
      )}>
      {values.map((value) => (
        <span
          key={value}
          className="flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
          {value}
          <button
            type="button"
            onClick={() => onChange(values.filter((v) => v !== value))}
            aria-label={`Remove ${value}`}
            className="text-primary/70 hover:text-primary">
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            addTag();
          }
        }}
        onBlur={addTag}
        placeholder={values.length === 0 ? placeholder : undefined}
        className="min-w-[120px] flex-1 bg-transparent px-1 py-1 text-sm text-[var(--amanah-text)] outline-none placeholder:text-[var(--amanah-field-placeholder)]"
      />
    </div>
  );
}
