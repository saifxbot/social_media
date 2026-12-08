import { useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Trash2,
  Search,
  Filter,
  Play,
  X,
  Download,
  ShieldAlert,
  Clock,
  Ban,
  CheckCircle,
  Eye,
  EyeOff,
  ArrowUpCircle,
} from 'lucide-react';
import {
  fetchModerationItems,
  fetchModerationStats,
  performModerationAction,
  performUserSanction,
} from '@/lib/moderation/moderation.service';
import { useToast } from '@/hooks/useToast';
import { useApiErrorHandler } from '@/hooks/useApiErrorHandler';
import { PriorityBadge } from '../ui/PriorityBadge';
import { ActionButton } from '../ui/ActionButton';
import { StatCard } from './StatCard';
import { ConfirmActionModal } from './ConfirmActionModal';
import { CasesPanel } from './CasesPanel';
import { AsyncState, DataTableSkeleton } from '@/components/shared/ui/feedback';
import { isApiError } from '@/lib/client/apiError';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { SortableHeader } from '../ui/SortableHeader';
import { useUrlQueryState } from '@/hooks/useUrlQueryState';
import { downloadCsv } from '@/lib/client/downloadCsv';
import { useColumnVisibility } from '@/hooks/useColumnVisibility';
import { TableColumnPreferences } from '../ui/TableColumnPreferences';
import { useLocalSortPreference } from '@/hooks/useLocalSortPreference';

type ContentType =
  | 'videos'
  | 'comments'
  | 'posts'
  | 'channels'
  | 'video_comments'
  | 'marketplace'
  | 'users';
type ModerationSortKey = 'reportCount' | 'priority' | 'createdAt';
type SortDirection = 'asc' | 'desc';
type PriorityFilter = 'all' | ModerationItem['priority'];
const moderationTabs: ContentType[] = [
  'videos',
  'comments',
  'posts',
  'channels',
  'video_comments',
  'marketplace',
  'users',
];
const moderationSortKeys: ModerationSortKey[] = ['reportCount', 'priority', 'createdAt'];
const priorityFilters: PriorityFilter[] = ['all', 'high', 'medium', 'low'];
const moderationOptionalColumns = [
  { id: 'reports', label: 'Reports' },
  { id: 'priority', label: 'Priority' },
  { id: 'reason', label: 'Flagged reason' },
  { id: 'time', label: 'Time' },
] as const;
const moderationOptionalColumnIds = moderationOptionalColumns.map((column) => column.id);
const targetTypeMap: Record<ContentType, string> = {
  videos: 'VIDEO',
  comments: 'COMMENT',
  posts: 'POST',
  channels: 'CHANNEL',
  video_comments: 'VIDEO_COMMENT',
  marketplace: 'MARKETPLACE_LISTING',
  users: 'USER',
};
const SUSPENSION_DAYS = 7;

type UserSanction = 'WARN' | 'SUSPEND' | 'BAN';
const userSanctionCopy: Record<UserSanction, { title: string; description: string; confirmLabel: string }> = {
  WARN: {
    title: 'Warn this account?',
    description: 'The user will be marked as WARNED and notified. Their open reports will be resolved.',
    confirmLabel: 'Warn user',
  },
  SUSPEND: {
    title: 'Suspend this account?',
    description: `The user will be suspended for ${SUSPENSION_DAYS} days and signed out of all sessions. Their open reports will be resolved.`,
    confirmLabel: 'Suspend user',
  },
  BAN: {
    title: 'Ban this account?',
    description:
      'The user will be banned and signed out of all sessions. Lifting a ban requires an explicit unban from User Management.',
    confirmLabel: 'Ban user',
  },
};

interface ModerationItem {
  id: string;
  targetId: string;
  caseId?: number | null;
  type: ContentType;
  thumbnail?: string;
  preview: string;
  reportCount: number;
  priority: 'high' | 'medium' | 'low';
  flaggedReason: string;
  reportedBy: string;
  createdAt: string;
  contentAuthor: string;
  moderationStatus?: string;
}

interface ModerationQueueProps {
  userRole: string;
  onViewContent: (item: ModerationItem) => void;
}

export function ModerationQueue({ userRole, onViewContent }: ModerationQueueProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const handleApiError = useApiErrorHandler();
  const { searchParams, updateQuery } = useUrlQueryState();
  const { isColumnVisible, toggleColumn, resetColumns } = useColumnVisibility(
    'admin-moderation-visible-columns',
    moderationOptionalColumnIds,
  );

  const [workMode, setWorkMode] = useState<'queue' | 'cases'>(() =>
    searchParams.get('moderationMode') === 'cases' ? 'cases' : 'queue',
  );

  const [activeTab, setActiveTab] = useState<ContentType>(() => {
    const tab = searchParams.get('moderationTab') as ContentType | null;
    return tab && moderationTabs.includes(tab) ? tab : 'videos';
  });
  const [searchInput, setSearchInput] = useState(() => searchParams.get('moderationSearch') ?? '');
  const searchQuery = useDebouncedValue(searchInput.trim());
  const [sortKey, setSortKey] = useState<ModerationSortKey>(() => {
    const sort = searchParams.get('moderationSort') as ModerationSortKey | null;
    return sort && moderationSortKeys.includes(sort) ? sort : 'createdAt';
  });
  const [sortDirection, setSortDirection] = useState<SortDirection>(() =>
    searchParams.get('moderationDirection') === 'asc' ? 'asc' : 'desc',
  );
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>(() => {
    const priority = searchParams.get('moderationPriority') as PriorityFilter | null;
    return priority && priorityFilters.includes(priority) ? priority : 'all';
  });
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const isValidModerationSortKey = (sortKey: string): sortKey is ModerationSortKey =>
    moderationSortKeys.includes(sortKey as ModerationSortKey);
  useLocalSortPreference({
    storageKey: 'admin-moderation-sort-preference',
    sortKey,
    sortDirection,
    setSortKey,
    setSortDirection,
    hasUrlPreference: Boolean(searchParams.get('moderationSort') || searchParams.get('moderationDirection')),
    isValidSortKey: isValidModerationSortKey,
  });

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<any>(null);
  const lastItemsError = useRef<unknown>(null);
  const lastStatsError = useRef<unknown>(null);
  const moderationActionInFlight = useRef(false);
  const isApplyingUrlState = useRef(false);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const filterMenuRef = useRef<HTMLDivElement>(null);

  const closeFilters = (restoreFocus = false) => {
    setIsFilterOpen(false);

    if (restoreFocus) {
      requestAnimationFrame(() => filterButtonRef.current?.focus());
    }
  };

  const {
    data: items,
    isLoading,
    isFetching: isSearching,
    error: itemsError,
    refetch: refetchItems,
  } = useQuery({
    queryKey: ['moderation', activeTab, searchQuery],
    queryFn: ({ signal }) => fetchModerationItems(activeTab, searchQuery, signal),
    placeholderData: keepPreviousData,
  });

  const { data: stats, error: statsError } = useQuery({
    queryKey: ['moderation-stats'],
    queryFn: fetchModerationStats,
    refetchInterval: 30_000, // auto refresh every 30s
  });

  useEffect(() => {
    const tab = searchParams.get('moderationTab') as ContentType | null;
    const sort = searchParams.get('moderationSort') as ModerationSortKey | null;
    const priority = searchParams.get('moderationPriority') as PriorityFilter | null;

    isApplyingUrlState.current = true;
    setActiveTab(tab && moderationTabs.includes(tab) ? tab : 'videos');
    setSearchInput(searchParams.get('moderationSearch') ?? '');
    setSortKey(sort && moderationSortKeys.includes(sort) ? sort : 'createdAt');
    setSortDirection(searchParams.get('moderationDirection') === 'asc' ? 'asc' : 'desc');
    setPriorityFilter(priority && priorityFilters.includes(priority) ? priority : 'all');
  }, [searchParams]);

  useEffect(() => {
    if (isApplyingUrlState.current) {
      isApplyingUrlState.current = false;
      return;
    }

    updateQuery({
      moderationTab: activeTab === 'videos' ? null : activeTab,
      moderationSearch: searchQuery || null,
      moderationSort: sortKey === 'createdAt' ? null : sortKey,
      moderationDirection: sortDirection === 'desc' ? null : sortDirection,
      moderationPriority: priorityFilter === 'all' ? null : priorityFilter,
    });
  }, [activeTab, priorityFilter, searchQuery, sortDirection, sortKey, updateQuery]);

  useEffect(() => {
    if (!isFilterOpen) return;

    const menu = filterMenuRef.current;
    menu?.querySelector<HTMLButtonElement>('[role="menuitemradio"][aria-checked="true"]')?.focus() ??
      menu?.querySelector<HTMLButtonElement>('[role="menuitemradio"]')?.focus();
  }, [isFilterOpen]);

  useEffect(() => {
    if (!itemsError) {
      lastItemsError.current = null;
      return;
    }

    if (lastItemsError.current !== itemsError) {
      lastItemsError.current = itemsError;
      handleApiError(itemsError);
    }
  }, [handleApiError, itemsError]);

  useEffect(() => {
    if (!statsError) {
      lastStatsError.current = null;
      return;
    }

    if (lastStatsError.current !== statsError) {
      lastStatsError.current = statsError;
      handleApiError(statsError);
    }
  }, [handleApiError, statsError]);

  const onActionSuccess = () => {
    moderationActionInFlight.current = false;
    showToast({ type: 'success', title: 'Action completed successfully' });
    queryClient.invalidateQueries({ queryKey: ['moderation'] });
    queryClient.invalidateQueries({ queryKey: ['moderation-stats'] });
    setConfirmOpen(false);
    setPendingAction(null);
  };
  const onActionError = (error: unknown) => {
    moderationActionInFlight.current = false;
    handleApiError(error);
  };

  const moderationMutation = useMutation({
    mutationFn: performModerationAction,
    onSuccess: onActionSuccess,
    onError: onActionError,
  });

  const userSanctionMutation = useMutation({
    mutationFn: performUserSanction,
    onSuccess: onActionSuccess,
    onError: onActionError,
  });
  const isActionPending = moderationMutation.isPending || userSanctionMutation.isPending;

  function openConfirm(action: any) {
    setPendingAction(action);
    setConfirmOpen(true);
  }

  function confirmAction() {
    if (!pendingAction || moderationActionInFlight.current || isActionPending) return;

    moderationActionInFlight.current = true;

    if (pendingAction.userSanction) {
      const action: UserSanction = pendingAction.userSanction;
      userSanctionMutation.mutate({
        userId: pendingAction.targetId,
        action,
        reason: pendingAction.reason,
        note: `Actioned from Report Queue (${pendingAction.reportCount} open reports)`,
        suspendedUntil:
          action === 'SUSPEND' ? new Date(Date.now() + SUSPENSION_DAYS * 24 * 60 * 60 * 1000).toISOString() : undefined,
        adminRole: userRole,
      });
      return;
    }

    moderationMutation.mutate({
      ...pendingAction,
    });
  }

  function openDismiss(item: ModerationItem) {
    openConfirm({
      actionType: 'DISMISS_REPORT',
      targetType: targetTypeMap[activeTab],
      targetId: item.targetId,
      dismiss: true,
    });
  }

  function renderActions(item: ModerationItem) {
    const reviewBtn = (
      <ActionButton
        onClick={() => onViewContent(item)}
        icon={<Eye className="h-4 w-4" />}
        variant="primary"
        tooltip="Open case / review"
      />
    );
    const dismissBtn = (
      <ActionButton
        onClick={() => openDismiss(item)}
        icon={<CheckCircle className="h-4 w-4" />}
        variant="secondary"
        tooltip="Dismiss (no violation)"
      />
    );
    const escalateBtn = (
      <ActionButton
        onClick={() =>
          openConfirm({
            actionType: 'ESCALATE_REPORT',
            targetType: targetTypeMap[activeTab],
            targetId: item.targetId,
            escalate: true,
          })
        }
        icon={<ArrowUpCircle className="h-4 w-4" />}
        variant="warning"
        tooltip="Escalate"
      />
    );

    if (activeTab === 'users') {
      const openSanction = (userSanction: UserSanction) =>
        openConfirm({
          userSanction,
          targetId: item.targetId,
          reason: item.flaggedReason,
          reportCount: item.reportCount,
        });

      return (
        <>
          {reviewBtn}
          {dismissBtn}
          {escalateBtn}
          {item.moderationStatus !== 'WARNED' && item.moderationStatus !== 'BANNED' && (
            <ActionButton
              onClick={() => openSanction('WARN')}
              icon={<ShieldAlert className="h-4 w-4" />}
              variant="warning"
              tooltip="Warn User"
            />
          )}
          {item.moderationStatus !== 'SUSPENDED' && item.moderationStatus !== 'BANNED' && (
            <ActionButton
              onClick={() => openSanction('SUSPEND')}
              icon={<Clock className="h-4 w-4" />}
              variant="secondary"
              tooltip={`Suspend User (${SUSPENSION_DAYS} days)`}
            />
          )}
          {item.moderationStatus !== 'BANNED' && (
            <ActionButton
              onClick={() => openSanction('BAN')}
              icon={<Ban className="h-4 w-4" />}
              variant="danger"
              tooltip="Ban User"
            />
          )}
        </>
      );
    }

    return (
      <>
        {reviewBtn}
        {dismissBtn}
        <ActionButton
          onClick={() =>
            openConfirm({
              actionType: 'HIDE_CONTENT',
              targetType: targetTypeMap[activeTab],
              targetId: item.targetId,
              hide: true,
            })
          }
          icon={<EyeOff className="h-4 w-4" />}
          variant="secondary"
          tooltip="Hide Content"
        />
        {escalateBtn}
        <ActionButton
          onClick={() =>
            openConfirm({
              actionType: 'DELETE_CONTENT',
              targetType: targetTypeMap[activeTab],
              targetId: item.targetId,
            })
          }
          icon={<Trash2 className="h-4 w-4" />}
          variant="danger"
          tooltip="Delete Content"
        />
      </>
    );
  }

  const confirmCopy = pendingAction?.userSanction
    ? userSanctionCopy[pendingAction.userSanction as UserSanction]
    : pendingAction?.dismiss
      ? {
          title: 'Dismiss reports?',
          description:
            'Marks this as no violation. Content and account stay unchanged; the item leaves the queue.',
          confirmLabel: 'Dismiss',
        }
      : pendingAction?.escalate
        ? {
            title: 'Escalate this case?',
            description: 'Marks the moderation case as ESCALATED and raises priority. Reports stay open.',
            confirmLabel: 'Escalate',
          }
        : pendingAction?.hide
          ? {
              title: 'Hide this content?',
              description: 'Soft-hides the content and resolves open reports.',
              confirmLabel: 'Hide',
            }
          : {
              title: 'Confirm moderation action',
              description: 'This action is irreversible. Are you sure you want to continue?',
              confirmLabel: 'Delete',
            };

  const filteredItems = items?.filter(
    (item) =>
      (priorityFilter === 'all' || item.priority === priorityFilter) &&
      (item.preview.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.contentAuthor.toLowerCase().includes(searchQuery.toLowerCase())),
  );

  const sortedItems = useMemo(() => {
    const priorityOrder = { high: 3, medium: 2, low: 1 };

    return [...(filteredItems ?? [])].sort((first, second) => {
      const firstValue =
        sortKey === 'priority'
          ? priorityOrder[first.priority]
          : sortKey === 'createdAt'
          ? new Date(first.createdAt).getTime()
          : first[sortKey];
      const secondValue =
        sortKey === 'priority'
          ? priorityOrder[second.priority]
          : sortKey === 'createdAt'
          ? new Date(second.createdAt).getTime()
          : second[sortKey];
      const result = Number(firstValue) - Number(secondValue);

      return sortDirection === 'asc' ? result : -result;
    });
  }, [filteredItems, sortDirection, sortKey]);

  function handleSort(column: string) {
    const nextSortKey = column as ModerationSortKey;
    if (nextSortKey === sortKey) {
      setSortDirection((currentDirection) => (currentDirection === 'asc' ? 'desc' : 'asc'));
      return;
    }

    setSortKey(nextSortKey);
    setSortDirection('desc');
  }

  const tabs = [
    { id: 'videos', label: 'Videos', count: stats?.tabCounts?.videos ?? 0 },
    { id: 'comments', label: 'Comments', count: stats?.tabCounts?.comments ?? 0 },
    { id: 'posts', label: 'Posts', count: stats?.tabCounts?.posts ?? 0 },
    { id: 'channels', label: 'Channels', count: stats?.tabCounts?.channels ?? 0 },
    { id: 'video_comments', label: 'Video Comments', count: stats?.tabCounts?.video_comments ?? 0 },
    { id: 'marketplace', label: 'Marketplace', count: stats?.tabCounts?.marketplace ?? 0 },
    { id: 'users', label: 'Users', count: stats?.tabCounts?.users ?? 0 },
  ];

  return (
    <div className="space-y-6 p-3 sm:p-6">
      {/* Header with Stats */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <StatCard
          label="Total Reports"
          value={stats?.totalReports}
          icon={<AlertTriangle className="h-8 w-8 text-yellow-500" />}
        />
        <StatCard
          label="High Priority"
          value={stats?.highPriorityReports}
          icon={<AlertTriangle className="h-8 w-8 text-yellow-500" />}
        />
        <StatCard
          label="Pending Review"
          value={stats?.pendingReviewReports}
          icon={<AlertTriangle className="h-8 w-8 text-yellow-500" />}
        />
        <StatCard
          label="Resolved Today"
          value={stats?.resolvedTodayReports}
          icon={<AlertTriangle className="h-8 w-8 text-yellow-500" />}
        />
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            setWorkMode('queue');
            updateQuery({ moderationMode: null });
          }}
          className={`rounded-lg px-4 py-2 text-xs font-semibold ${
            workMode === 'queue' ? 'bg-emerald-600 text-white' : 'bg-[#1a1a1a] text-gray-400'
          }`}>
          Report Queue
        </button>
        <button
          type="button"
          onClick={() => {
            setWorkMode('cases');
            updateQuery({ moderationMode: 'cases' });
          }}
          className={`rounded-lg px-4 py-2 text-xs font-semibold ${
            workMode === 'cases' ? 'bg-emerald-600 text-white' : 'bg-[#1a1a1a] text-gray-400'
          }`}>
          Cases
        </button>
      </div>

      {workMode === 'cases' ? (
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-4">
          <CasesPanel onOpenCase={(payload) => onViewContent(payload as ModerationItem)} />
        </div>
      ) : (
      <>
      {/* Tabs */}
      <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
        <div className="flex overflow-x-auto border-b border-gray-800">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as ContentType)}
              className={`relative flex items-center gap-2 whitespace-nowrap px-6 py-4 transition-colors ${
                activeTab === tab.id ? 'bg-[#1a1a1a] text-white' : 'text-gray-400 hover:bg-[#151515] hover:text-white'
              } `}>
              {tab.label}
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  activeTab === tab.id ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400'
                } `}>
                {tab.count}
              </span>
              {activeTab === tab.id && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600" />}
            </button>
          ))}
        </div>

        {/* Search and Filters */}
        <div className="flex flex-col gap-3 border-b border-gray-800 p-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 transform text-gray-500" />
            <input
              type="text"
              aria-label="Search moderation items"
              placeholder="Search by content or author..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-gray-700 bg-[#1a1a1a] py-2 pl-10 pr-28 text-white focus:border-blue-500 focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded text-gray-400 hover:bg-gray-700 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-400">
                <X className="h-4 w-4" />
              </button>
            )}
            {isSearching && !isLoading && (
              <span className="absolute right-9 top-1/2 -translate-y-1/2 text-xs text-gray-400" role="status">
                Searching...
              </span>
            )}
          </div>
          <div className="relative">
            <button
              ref={filterButtonRef}
              type="button"
              onClick={() => setIsFilterOpen((isOpen) => !isOpen)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') closeFilters(true);
              }}
              aria-expanded={isFilterOpen}
              aria-controls="moderation-priority-filters"
              className="flex min-h-11 items-center gap-2 rounded-lg border border-gray-700 bg-[#1a1a1a] px-4 py-2 text-gray-400 transition-colors hover:border-gray-600 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-400">
              <Filter className="h-5 w-5" />
              <span>{priorityFilter === 'all' ? 'Filters' : `Priority: ${priorityFilter}`}</span>
            </button>
            {isFilterOpen && (
              <div
                ref={filterMenuRef}
                id="moderation-priority-filters"
                role="menu"
                aria-label="Filter by priority"
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    closeFilters(true);
                  }
                }}
                className="absolute right-0 z-20 mt-2 w-48 rounded-lg border border-gray-700 bg-[#171717] p-2 shadow-xl">
                {priorityFilters.map((priority) => (
                  <button
                    key={priority}
                    type="button"
                    role="menuitemradio"
                    aria-checked={priorityFilter === priority}
                    onClick={() => {
                      setPriorityFilter(priority);
                      closeFilters(true);
                    }}
                    className={`flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm capitalize transition-colors hover:bg-[#252525] focus:outline-none focus:ring-2 focus:ring-blue-400 ${
                      priorityFilter === priority ? 'bg-blue-600/20 text-blue-300' : 'text-gray-300'
                    }`}>
                    {priority === 'all' ? 'All priorities' : priority}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `moderation-${activeTab}-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Content', 'Author', 'Reports', 'Priority', 'Flagged reason', 'Created at'],
                sortedItems.map((item) => [
                  item.preview,
                  item.contentAuthor,
                  item.reportCount,
                  item.priority,
                  item.flaggedReason,
                  item.createdAt,
                ]),
              )
            }
            disabled={sortedItems.length === 0}
            className="flex min-h-11 items-center gap-2 rounded-lg border border-gray-700 bg-[#1a1a1a] px-4 py-2 text-gray-300 transition-colors hover:border-gray-600 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-400 disabled:cursor-not-allowed disabled:opacity-50">
            <Download className="h-5 w-5" />
            <span>Export CSV</span>
          </button>
          <TableColumnPreferences
            label="Moderation"
            columns={moderationOptionalColumns}
            isColumnVisible={isColumnVisible}
            onToggleColumn={toggleColumn}
            onReset={resetColumns}
          />
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {isLoading ? (
            <DataTableSkeleton columns={6} />
          ) : itemsError ? (
            <AsyncState
              variant={
                isApiError(itemsError) && itemsError.status === 403
                  ? 'forbidden'
                  : isApiError(itemsError) && itemsError.status === 404
                  ? 'not-found'
                  : 'error'
              }
              message={itemsError instanceof Error ? itemsError.message : undefined}
              onAction={() => refetchItems()}
            />
          ) : sortedItems.length > 0 ? (
            <>
              <div className="space-y-3 p-3 md:hidden">
                {sortedItems.map((item) => (
                  <article key={item.id} className="rounded-lg border border-gray-800 bg-[#151515] p-4">
                    <div className="flex gap-3">
                      {item.thumbnail && (
                        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-gray-800">
                          <img src={item.thumbnail} alt="" className="h-full w-full object-cover" />
                          {activeTab === 'videos' && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                              <Play className="h-5 w-5 text-white" />
                            </div>
                          )}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm text-white">{item.preview}</p>
                        <p className="mt-1 text-xs text-gray-500">by {item.contentAuthor}</p>
                      </div>
                      <div className="flex shrink-0 items-start">{renderActions(item)}</div>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <p className="text-xs text-gray-500">Reports</p>
                        <p className="mt-1 flex items-center gap-1 text-white">
                          <AlertTriangle className="h-4 w-4 text-yellow-500" />
                          {item.reportCount}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Priority</p>
                        <div className="mt-1">
                          <PriorityBadge priority={item.priority} />
                        </div>
                      </div>
                      <div className="col-span-2">
                        <p className="text-xs text-gray-500">Flagged reason</p>
                        <p className="mt-1 text-gray-300">{item.flaggedReason}</p>
                      </div>
                      <div className="col-span-2 text-xs text-gray-500">{item.createdAt}</div>
                    </div>
                  </article>
                ))}
              </div>
              <div className="hidden md:block">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-800">
                      <th className="px-6 py-3 text-left text-xs uppercase tracking-wider text-gray-500">Content</th>
                      {isColumnVisible('reports') && (
                        <SortableHeader
                          label="Reports"
                          column="reportCount"
                          activeColumn={sortKey}
                          direction={sortDirection}
                          onSort={handleSort}
                        />
                      )}
                      {isColumnVisible('priority') && (
                        <SortableHeader
                          label="Priority"
                          column="priority"
                          activeColumn={sortKey}
                          direction={sortDirection}
                          onSort={handleSort}
                        />
                      )}
                      {isColumnVisible('reason') && (
                        <th className="px-6 py-3 text-left text-xs uppercase tracking-wider text-gray-500">
                          Flagged Reason
                        </th>
                      )}
                      {isColumnVisible('time') && (
                        <SortableHeader
                          label="Time"
                          column="createdAt"
                          activeColumn={sortKey}
                          direction={sortDirection}
                          onSort={handleSort}
                        />
                      )}
                      <th className="px-6 py-3 text-right text-xs uppercase tracking-wider text-gray-500">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {sortedItems.map((item) => (
                      <tr key={item.id} className="transition-colors hover:bg-[#151515]">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            {item.thumbnail && (
                              <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg bg-gray-800">
                                <img src={item.thumbnail} alt="" className="h-full w-full object-cover" />
                                {activeTab === 'videos' && (
                                  <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                                    <Play className="h-6 w-6 text-white" />
                                  </div>
                                )}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="line-clamp-1 text-sm text-white">{item.preview}</p>
                              <p className="mt-1 text-xs text-gray-500">by {item.contentAuthor}</p>
                            </div>
                          </div>
                        </td>
                        {isColumnVisible('reports') && (
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              <AlertTriangle className="h-4 w-4 text-yellow-500" />
                              <span className="text-white">{item.reportCount}</span>
                            </div>
                          </td>
                        )}
                        {isColumnVisible('priority') && (
                          <td className="px-6 py-4">
                            <PriorityBadge priority={item.priority} />
                          </td>
                        )}
                        {isColumnVisible('reason') && (
                          <td className="px-6 py-4">
                            <p className="text-sm text-gray-300">{item.flaggedReason}</p>
                          </td>
                        )}
                        {isColumnVisible('time') && (
                          <td className="px-6 py-4">
                            <p className="text-sm text-gray-400">{item.createdAt}</p>
                          </td>
                        )}
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-2">{renderActions(item)}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <AsyncState
              variant="empty"
              title={searchInput ? 'No matching items' : undefined}
              message={searchInput ? 'Try changing your search terms.' : undefined}
            />
          )}
        </div>
      </div>
      </>
      )}
      <ConfirmActionModal
        open={confirmOpen}
        title={confirmCopy.title}
        description={confirmCopy.description}
        confirmLabel={confirmCopy.confirmLabel}
        loading={isActionPending}
        onConfirm={confirmAction}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
