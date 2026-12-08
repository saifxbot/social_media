'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useOverlayTriggerState } from 'react-stately';
import { GenericDialog, Modal } from '@/components/shared/modals';
import { AmanahButton, AmanahInput, AmanahSelect } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';
import {
EMPTY_BUSINESS_PAGE_POST_FILTER,
  getPostDaysForYearMonth,
  getPostMonthsForYear,
  getPostYears,
  monthLabel,
  type BusinessPagePostFilter,
  type PostContentTypeFilter,
  type PostMediaModeFilter,
  type PostSortFilter,
} from '@/lib/businessPage/postFilters';

type BusinessPagePostFiltersDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  posts: { createdAt: string }[];
  appliedFilter: BusinessPagePostFilter;
  onApply: (filter: BusinessPagePostFilter) => void;
};

export function BusinessPagePostFiltersDialog({
  open,
  onOpenChange,
  posts: _posts,
  appliedFilter,
  onApply,
}: BusinessPagePostFiltersDialogProps) {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const state = useOverlayTriggerState({ isOpen: open, onOpenChange });
  const [draft, setDraft] = useState<BusinessPagePostFilter>(appliedFilter);

  useEffect(() => {
    if (open) setDraft(appliedFilter);
  }, [open, appliedFilter]);

  const years = useMemo(() => getPostYears(), []);
  const months = useMemo(() => (draft.year !== null ? getPostMonthsForYear() : []), [draft.year]);
  const days = useMemo(
    () =>
      draft.year !== null && draft.month !== null ? getPostDaysForYearMonth(undefined, draft.year, draft.month) : [],
    [draft.year, draft.month],
  );

  const handleClose = () => onOpenChange(false);

  const handleClear = () => {
    setDraft(EMPTY_BUSINESS_PAGE_POST_FILTER);
  };

  const handleDone = () => {
    onApply({
      ...draft,
      keyword: draft.keyword.trim(),
    });
    onOpenChange(false);
  };

  return (
    <AnimatePresence>
      {state.isOpen && (
        <Modal state={state}>
          <GenericDialog title={t('postFilters')} handleClose={handleClose}>
            <div className="max-h-[min(70vh,32rem)] space-y-5 overflow-y-auto px-4 pb-2">
              {/* Facebook-style cascading row: Year → Month → Day */}
              <div className="space-y-2">
                <span className="text-sm font-medium text-foreground">{t('goTo')}</span>
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <AmanahSelect
                    id="post-filter-year"
                    aria-label={tCommon('year')}
                    value={draft.year ?? ''}
                    onChange={(e) => {
                      const { value } = e.target;
                      setDraft((prev) => ({
                        ...prev,
                        year: value ? Number(value) : null,
                        month: null,
                        day: null,
                      }));
                    }}
                    className="!min-h-0 min-w-[7.5rem] !py-2.5">
                    <option value="">{tCommon('year')}</option>
                    {years.map((year) => (
                      <option key={year} value={year}>
                        {year}
                      </option>
                    ))}
                  </AmanahSelect>

                  {draft.year !== null && (
                    <AmanahSelect
                      id="post-filter-month"
                      aria-label={tCommon('month')}
                      value={draft.month ?? ''}
                      onChange={(e) => {
                        const { value } = e.target;
                        setDraft((prev) => ({
                          ...prev,
                          month: value ? Number(value) : null,
                          day: null,
                        }));
                      }}
                      className="!min-h-0 min-w-[7.5rem] !py-2.5">
                      <option value="">{tCommon('month')}</option>
                      {months.map((month) => (
                        <option key={month} value={month}>
                          {monthLabel(month)}
                        </option>
                      ))}
                    </AmanahSelect>
                  )}

                  {draft.year !== null && draft.month !== null && (
                    <AmanahSelect
                      id="post-filter-day"
                      aria-label={tCommon('day')}
                      value={draft.day ?? ''}
                      onChange={(e) => {
                        const { value } = e.target;
                        setDraft((prev) => ({
                          ...prev,
                          day: value ? Number(value) : null,
                        }));
                      }}
                      className="!min-h-0 min-w-[7.5rem] !py-2.5">
                      <option value="">{tCommon('day')}</option>
                      {days.map((day) => (
                        <option key={day} value={day}>
                          {day}
                        </option>
                      ))}
                    </AmanahSelect>
                  )}
                </div>
              </div>

              <AmanahSelect
                id="post-filter-content-type"
                label="Content type"
                value={draft.contentType}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    contentType: e.target.value as PostContentTypeFilter,
                  }))
                }
                className="!min-h-0 !py-2.5">
                <option value="all">{t('tabAll')}</option>
                <option value="posts">{tCommon('posts')}</option>
                <option value="photos">{t('tabPhotos')}</option>
                <option value="videos">{t('tabVideos')}</option>
              </AmanahSelect>

              <AmanahSelect
                id="post-filter-sort"
                label="Sort by"
                value={draft.sort}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    sort: e.target.value as PostSortFilter,
                  }))
                }
                className="!min-h-0 !py-2.5">
                <option value="recent">Most recent</option>
                <option value="oldest">Oldest</option>
                <option value="liked">Most liked</option>
                <option value="engaged">Most engaged</option>
              </AmanahSelect>

              <AmanahSelect
                id="post-filter-media-mode"
                label={t('stepMedia')}
                value={draft.mediaMode}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    mediaMode: e.target.value as PostMediaModeFilter,
                  }))
                }
                className="!min-h-0 !py-2.5">
                <option value="all">{t('tabAll')}</option>
                <option value="media">Media only</option>
                <option value="text">Text only</option>
              </AmanahSelect>

              <AmanahInput
                id="post-filter-keyword"
                label="Keyword or tag"
                placeholder="Search posts or #tags"
                value={draft.keyword}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    keyword: e.target.value,
                  }))
                }
                className="!min-h-0 !py-2.5"
              />
            </div>

            <div className="flex items-center justify-between border-t border-border/40 px-4 py-4">
              <AmanahButton
                variant="ghost"
                onClick={handleClear}
                className="!min-h-0 !px-0 !py-0 !text-primary hover:!underline">
                {tCommon('clear')}
              </AmanahButton>
              <AmanahButton onClick={handleDone}>{tCommon('done')}</AmanahButton>
            </div>
          </GenericDialog>
        </Modal>
      )}
    </AnimatePresence>
  );
}
