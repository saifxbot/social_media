'use client';

import { useEffect, useRef, useState } from 'react';
import { Columns3, Download, Printer, ChevronDown, RotateCcw, Search, Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import {
  AmanahButton,
  AmanahInput,
  AmanahMenu,
  AmanahMenuItem,
  AmanahMenuSeparator,
  AmanahTab,
  AmanahTabList,
  AmanahTabs,
} from '@/components/shared/amanah';

export type AdsManagerTab = 'campaigns' | 'ad-sets' | 'ads';
export type BreakdownKey = 'none' | 'objective' | 'status' | 'day';

const BREAKDOWN_OPTIONS: { id: BreakdownKey; labelKey: 'breakdownNone' | 'breakdownObjective' | 'breakdownStatus' | 'breakdownDay' }[] = [
  { id: 'none', labelKey: 'breakdownNone' },
  { id: 'objective', labelKey: 'breakdownObjective' },
  { id: 'status', labelKey: 'breakdownStatus' },
  { id: 'day', labelKey: 'breakdownDay' },
];

export function AdsManagerToolbar({
  search,
  onSearchChange,
  columns,
  isColumnVisible,
  onToggleColumn,
  onResetColumns,
  breakdown,
  onBreakdownChange,
  onDownload,
  onPrint,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  columns: ReadonlyArray<{ id: string; label: string }>;
  isColumnVisible: (id: string) => boolean;
  onToggleColumn: (id: string) => void;
  onResetColumns: () => void;
  breakdown: BreakdownKey;
  onBreakdownChange: (value: BreakdownKey) => void;
  onDownload: () => void;
  onPrint: () => void;
}) {
  const t = useTranslations('adsManager');
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const columnsRef = useRef<HTMLDivElement>(null);
  const breakdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (columnsRef.current && !columnsRef.current.contains(e.target as Node)) setColumnsOpen(false);
      if (breakdownRef.current && !breakdownRef.current.contains(e.target as Node)) setBreakdownOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <div className="mb-4 space-y-2 print:hidden">
      <AmanahInput
        type="search"
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={t('searchPlaceholder')}
        leadingElement={<Search className="h-4 w-4" />}
        className="w-full"
      />

      <div className="flex flex-wrap items-center justify-end gap-2">
        <div className="relative" ref={columnsRef}>
          <AmanahButton
            type="button"
            variant="outline"
            size="medium"
            aria-expanded={columnsOpen}
            aria-haspopup="menu"
            onClick={() => {
              setColumnsOpen((o) => !o);
              setBreakdownOpen(false);
            }}
            leadingIcon={<Columns3 className="h-4 w-4" />}
            trailingIcon={
              <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', columnsOpen && 'rotate-180')} />
            }>
            {t('columns')}
          </AmanahButton>
          {columnsOpen && (
            <AmanahMenu className="absolute right-0 top-full z-50 mt-2 min-w-[220px] border border-[var(--amanah-border)] shadow-[var(--amanah-shadow-lg)]">
              <p className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--amanah-text-muted)]">
                {t('visibleColumns')}
              </p>
              {columns.map((column) => {
                const visible = isColumnVisible(column.id);
                return (
                  <AmanahMenuItem
                    key={column.id}
                    onClick={() => onToggleColumn(column.id)}
                    className="!px-4 !py-2"
                    icon={
                      <span
                        className={cn(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border',
                          visible
                            ? 'border-[var(--amanah-primary)] bg-[var(--amanah-primary)]'
                            : 'border-[var(--amanah-field-border)] bg-[var(--amanah-field-bg)]',
                        )}>
                        {visible && <Check className="h-3.5 w-3.5 text-[var(--amanah-on-primary)]" />}
                      </span>
                    }>
                    {column.label}
                  </AmanahMenuItem>
                );
              })}
              <AmanahMenuSeparator className="!my-1" />
              <AmanahMenuItem
                onClick={onResetColumns}
                icon={<RotateCcw className="h-4 w-4 text-[var(--amanah-primary)]" />}
                className="!mx-2 !mb-2 !w-auto rounded-md bg-[var(--amanah-surface-muted)] !px-3 !py-2.5 font-semibold text-[var(--amanah-text)] hover:bg-[var(--amanah-hover)]">
                {t('resetColumns')}
              </AmanahMenuItem>
            </AmanahMenu>
          )}
        </div>

        <div className="relative" ref={breakdownRef}>
          <AmanahButton
            type="button"
            variant="outline"
            size="medium"
            aria-expanded={breakdownOpen}
            aria-haspopup="menu"
            onClick={() => {
              setBreakdownOpen((o) => !o);
              setColumnsOpen(false);
            }}
            trailingIcon={
              <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', breakdownOpen && 'rotate-180')} />
            }>
            {t('breakdown')}
          </AmanahButton>
          {breakdownOpen && (
            <AmanahMenu className="absolute right-0 top-full z-50 mt-2 min-w-[220px]">
              <p className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--amanah-text-muted)]">
                {t('breakdownPopular')}
              </p>
              {BREAKDOWN_OPTIONS.map((option) => (
                <AmanahMenuItem
                  key={option.id}
                  selected={breakdown === option.id}
                  onClick={() => {
                    onBreakdownChange(option.id);
                    setBreakdownOpen(false);
                  }}
                  className="!px-4 !py-2.5"
                  trailing={
                    breakdown === option.id ? (
                      <Check className="h-3.5 w-3.5 text-[var(--amanah-primary)]" />
                    ) : undefined
                  }>
                  {t(option.labelKey)}
                </AmanahMenuItem>
              ))}
            </AmanahMenu>
          )}
        </div>

        <AmanahButton
          type="button"
          variant="outline"
          size="medium"
          onClick={onDownload}
          title={t('downloadCsv')}
          leadingIcon={<Download className="h-4 w-4" />}>
          <span className="hidden sm:inline">{t('download')}</span>
        </AmanahButton>

        <AmanahButton
          type="button"
          variant="outline"
          size="medium"
          onClick={onPrint}
          title={t('printList')}
          leadingIcon={<Printer className="h-4 w-4" />}>
          <span className="hidden sm:inline">{t('print')}</span>
        </AmanahButton>
      </div>
    </div>
  );
}

export function AdsManagerTabs({
  tab,
  onTabChange,
  counts,
}: {
  tab: AdsManagerTab;
  onTabChange: (tab: AdsManagerTab) => void;
  counts: { campaigns: number; adSets: number; ads: number };
}) {
  const t = useTranslations('adsManager');
  const items: { id: AdsManagerTab; label: string; count: number }[] = [
    { id: 'campaigns', label: t('tabCampaigns'), count: counts.campaigns },
    { id: 'ad-sets', label: t('tabAdSets'), count: counts.adSets },
    { id: 'ads', label: t('tabAds'), count: counts.ads },
  ];

  return (
    <AmanahTabs
      value={tab}
      onValueChange={(value) => onTabChange(value as AdsManagerTab)}
      className={cn('mb-4 border-b border-border/50 print:hidden')}>
      <AmanahTabList>
        {items.map((item) => (
          <AmanahTab key={item.id} value={item.id}>
            {item.label}
            <span className="ml-1.5 text-xs text-muted-foreground">({item.count})</span>
          </AmanahTab>
        ))}
      </AmanahTabList>
    </AmanahTabs>
  );
}
