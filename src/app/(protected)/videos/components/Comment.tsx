'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { ThumbsUp, MoreVertical } from 'lucide-react';
import { useLocale } from 'next-intl';
import { CommentProps } from '../types';
import { timeAgo } from '../utils';
import { ReportVideoCommentButton } from './ReportComment';

export function Comment({ comment, isOwner = false, onReply, onDelete, onLike, level = 0 }: CommentProps) {
  const { data: session } = useSession();
  const router = useRouter();
  const locale = useLocale();
  const [showReplyInput, setShowReplyInput] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [showMenu, setShowMenu] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [liked, setLiked] = useState(false);

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const handleReplySubmit = () => {
    if (!session) {
      router.push('/login');
      return;
    }
    if (replyText.trim()) {
      onReply?.(comment.id, replyText);
      setReplyText('');
      setShowReplyInput(false);
    }
  };

  const handleLike = () => {
    if (!session) {
      router.push('/login');
      return;
    }
    setLiked(!liked);
    onLike?.(comment.id);
  };

  const handleReplyClick = () => {
    if (!session) {
      router.push('/login');
      return;
    }
    setShowReplyInput(!showReplyInput);
  };

  const isAuthor = !!session?.user.id && session.user.id === comment.user.id;
  const canDelete = isOwner || isAuthor;

  const avatarSize = level > 0 ? 'h-8 w-8' : 'h-10 w-10';

  const maxNestingLevel = 2;
  const canReply = level < maxNestingLevel;

  return (
    <div className={level > 0 ? `mt-4 ${level <= maxNestingLevel ? 'sm:ms-12' : ''} ${level === 1 ? 'ms-4' : ''}` : ''}>
      <div className="flex gap-2 sm:gap-3">
        <div className="flex-shrink-0">
          {comment.user.image ? (
            <img
              src={comment.user.image || '/default-avatar.png'}
              alt={comment.user.name}
              className={`${avatarSize} rounded-full object-cover`}
            />
          ) : (
            <div
              className={`flex ${avatarSize} items-center justify-center rounded-full bg-accent text-accent-foreground`}>
              {getInitials(comment.user.name)}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-col items-start gap-0.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
            <span className="min-w-0 break-words text-foreground">{comment.user.name}</span>
            <span className="shrink-0 whitespace-nowrap text-sm text-muted-foreground">{timeAgo(comment.createdAt, locale)}</span>
          </div>

          <p className="mb-2 text-foreground">{comment.content}</p>

          <div className="flex flex-wrap items-center gap-4">
            <button
              onClick={handleLike}
              className={`flex items-center gap-1 text-sm transition-colors ${
                liked ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
              }`}>
              <ThumbsUp className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} />
              <span>{comment._count.likes}</span>
            </button>

            {canReply && (
              <button
                onClick={handleReplyClick}
                className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                Reply
              </button>
            )}
          </div>

          {/* Reply Input */}
          {showReplyInput && (
            <div className="mt-3 flex gap-2">
              <div className="flex-shrink-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-sm text-accent-foreground">
                  CU
                </div>
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onClick={() => !session && router.push('/login')}
                  placeholder={session ? 'Add a reply...' : 'Sign in to reply'}
                  className="w-full border-b border-border bg-transparent px-3 py-2 text-sm transition-colors focus:border-primary focus:outline-none"
                  autoFocus
                />
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    onClick={() => {
                      setShowReplyInput(false);
                      setReplyText('');
                    }}
                    className="rounded-full px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-accent">
                    Cancel
                  </button>
                  <button
                    onClick={handleReplySubmit}
                    disabled={!replyText.trim()}
                    className="rounded-full bg-primary px-3 py-1.5 text-sm text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
                    Reply
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Comment Menu: delete for author or video owner, report for others' comments */}
        {/* self-start: a stretched wrapper would cover nested replies' menu buttons */}
        <div className="relative flex-shrink-0 self-start">
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-accent">
            <MoreVertical className="h-4 w-4 text-muted-foreground" />
          </button>

          {showMenu && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowMenu(false)} />
              <div className="absolute right-0 top-10 z-20 w-48 overflow-hidden rounded-lg border border-border bg-card shadow-lg">
                {canDelete && (
                  <button
                    onClick={() => {
                      setShowDeleteModal(true);
                      setShowMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent">
                    Delete comment
                  </button>
                )}

                {!isAuthor && (
                  <ReportVideoCommentButton commentId={Number(comment.id)} onMenuClose={() => setShowMenu(false)} />
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Keep replies outside the parent's text column so avatars and menus do not compound the indentation. */}
      {comment.replies && comment.replies.length > 0 && (
        <div className="mt-4 space-y-4">
          {comment.replies.map((reply) => (
            <Comment
              key={reply.id}
              comment={reply}
              isOwner={isOwner}
              onReply={onReply}
              onDelete={onDelete}
              onLike={onLike}
              level={level + 1}
            />
          ))}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowDeleteModal(false)} />
          <div className="relative w-full max-w-sm space-y-4 rounded-lg border border-border bg-card p-6 shadow-lg">
            <h3 className="text-foreground">Delete comment?</h3>
            <p className="text-sm text-muted-foreground">
              This will permanently delete this comment and all its replies.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="rounded-full px-4 py-2 text-foreground transition-colors hover:bg-accent">
                Cancel
              </button>
              <button
                onClick={() => {
                  onDelete?.(comment.id);
                  setShowDeleteModal(false);
                }}
                className="rounded-full bg-destructive px-4 py-2 text-destructive-foreground transition-colors hover:bg-destructive/90">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
