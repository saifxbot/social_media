'use client';

import React, { createContext, HTMLAttributes, KeyboardEvent, useContext, useId, useMemo, useState } from 'react';
import { cn } from '@/lib/cn';

export type AmanahTabsVariant = 'underline' | 'pill';
interface TabsContextValue {
  value: string;
  setValue: (value: string) => void;
  baseId: string;
  variant: AmanahTabsVariant;
}
const TabsContext = createContext<TabsContextValue | null>(null);
function useTabsContext() {
  const context = useContext(TabsContext);
  if (!context) throw new Error('Amanah tab components must be used inside AmanahTabs');
  return context;
}

export interface AmanahTabsProps extends HTMLAttributes<HTMLDivElement> {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  variant?: AmanahTabsVariant;
}
export function AmanahTabs({
  value: controlledValue,
  defaultValue,
  onValueChange,
  variant = 'underline',
  className,
  children,
  ...props
}: AmanahTabsProps) {
  const [internalValue, setInternalValue] = useState(defaultValue ?? controlledValue ?? '');
  const baseId = useId();
  const value = controlledValue ?? internalValue;
  const context = useMemo<TabsContextValue>(
    () => ({
      value,
      variant,
      baseId,
      setValue: (next) => {
        if (controlledValue === undefined) setInternalValue(next);
        onValueChange?.(next);
      },
    }),
    [baseId, controlledValue, onValueChange, value, variant],
  );
  return (
    <TabsContext.Provider value={context}>
      <div {...props} className={cn('amanah-tabs w-full', className)}>
        {children}
      </div>
    </TabsContext.Provider>
  );
}

export type AmanahTabListProps = React.HTMLAttributes<HTMLDivElement>;
export function AmanahTabList({ className, onKeyDown, ...props }: AmanahTabListProps) {
  const { setValue } = useTabsContext();
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'));
    if (!tabs.length) return;
    const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    let next = current;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else {
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      next = (current + (rtl ? -delta : delta) + tabs.length) % tabs.length;
    }
    event.preventDefault();
    tabs[next]?.focus();
    const nextValue = tabs[next]?.dataset.value;
    if (nextValue) setValue(nextValue);
  };
  return (
    <div
      {...props}
      role="tablist"
      onKeyDown={handleKeyDown}
      className={cn('amanah-tab-list flex max-w-full items-center gap-1 overflow-x-auto', className)}
    />
  );
}

export interface AmanahTabProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
}
export function AmanahTab({ value, disabled, className, children, ...props }: AmanahTabProps) {
  const tabs = useTabsContext();
  const selected = tabs.value === value;
  return (
    <button
      {...props}
      type={props.type ?? 'button'}
      role="tab"
      id={`${tabs.baseId}-tab-${value}`}
      aria-controls={`${tabs.baseId}-panel-${value}`}
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      disabled={disabled}
      data-value={value}
      onClick={(event) => {
        props.onClick?.(event);
        if (!event.defaultPrevented) tabs.setValue(value);
      }}
      className={cn(
        'amanah-tab relative shrink-0 whitespace-nowrap px-4 py-3 text-sm font-medium text-[var(--amanah-text-muted)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)] disabled:cursor-not-allowed disabled:opacity-40',
        tabs.variant === 'underline' &&
          selected &&
          'text-[var(--amanah-primary)] after:absolute after:inset-x-4 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[var(--amanah-primary)]',
        tabs.variant === 'pill' && 'rounded-full py-2',
        tabs.variant === 'pill' && selected && 'bg-[var(--amanah-primary)] text-[var(--amanah-on-primary)]',
        className,
      )}>
      {children}
    </button>
  );
}

export interface AmanahTabPanelProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
}
export function AmanahTabPanel({ value, className, ...props }: AmanahTabPanelProps) {
  const tabs = useTabsContext();
  if (tabs.value !== value) return null;
  return (
    <div
      {...props}
      role="tabpanel"
      id={`${tabs.baseId}-panel-${value}`}
      aria-labelledby={`${tabs.baseId}-tab-${value}`}
      tabIndex={0}
      className={cn(
        'amanah-tab-panel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)]',
        className,
      )}
    />
  );
}
