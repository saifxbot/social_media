'use client';

import { useEffect, useRef, useState } from 'react';
import { useWebSocket } from '@/hooks/useWebSocket';
import { Heart, Send, Sparkles, MessageSquare } from 'lucide-react';
import { FloatingHearts } from './FloatingHearts';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { useFeatureFlag } from '@/hooks/useFeatureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';

interface ChatMessage {
  id: number;
  content: string;
  createdAt: string;
  userId: string;
  user: {
    id: string;
    name: string | null;
    username: string | null;
    image: string | null;
  };
}

interface LiveChatProps {
  postId: number;
}

export function LiveChat({ postId }: LiveChatProps) {
  const { data: session } = useSession();
  const { on, joinLiveRoom, leaveLiveRoom, sendLiveComment, sendLiveLike, isConnected } = useWebSocket();

  const [comments, setComments] = useState<ChatMessage[]>([]);
  const [likeCount, setLikeCount] = useState(0);
  const [isLiked, setIsLiked] = useState(false);
  const [inputText, setInputText] = useState('');
  const commentsEnabled = useFeatureFlag(FeatureFlagKey.COMMENTS_ENABLED);
  const tComments = useTranslations('comments');
  const [heartTrigger, setHeartTrigger] = useState(0);

  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll chat tray to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [comments]);

  // Connect to live stream room and register event listeners
  useEffect(() => {
    if (!postId) return;

    // Join room
    joinLiveRoom(postId);

    // Listen for chat history
    const removeHistoryListener = on(
      'live:history',
      (data: { comments: ChatMessage[]; likeCount: number; isLiked: boolean }) => {
        setComments(data.comments || []);
        setLikeCount(data.likeCount || 0);
        setIsLiked(data.isLiked || false);
      },
    );

    // Listen for new comments
    const removeCommentListener = on('live:comment_received', (comment: ChatMessage) => {
      setComments((prev) => [...prev, comment]);
    });

    // Listen for likes
    const removeLikeListener = on(
      'live:like_received',
      (data: { postId: number; userId: string; isLiked: boolean; likeCount: number }) => {
        if (data.postId === postId) {
          setLikeCount(data.likeCount);
          // Only trigger float animation if like is received (or toggle self-state if matching current user)
          if (data.userId === session?.user?.id) {
            setIsLiked(data.isLiked);
          }
          setHeartTrigger((prev) => prev + 1);
        }
      },
    );

    return () => {
      leaveLiveRoom(postId);
      removeHistoryListener();
      removeCommentListener();
      removeLikeListener();
    };
  }, [postId, joinLiveRoom, leaveLiveRoom, on, session?.user?.id]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    sendLiveComment(postId, inputText.trim());
    setInputText('');
  };

  const handleLike = () => {
    sendLiveLike(postId);
    // Optimistic local animation trigger
    setHeartTrigger((prev) => prev + 1);
  };

  return (
    <div className="flex h-full flex-col border-l border-slate-800 bg-slate-900/60 text-white backdrop-blur-md">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/40 px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold tracking-wide">Live Chat</h2>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${isConnected ? 'animate-pulse bg-green-500' : 'bg-red-500'}`} />
          <span className="text-xs font-medium text-slate-400">{isConnected ? 'Connected' : 'Connecting...'}</span>
        </div>
      </div>

      {/* Messages area */}
      <div
        ref={scrollRef}
        className="scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent flex-1 space-y-3 overflow-y-auto p-4">
        {comments.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-slate-500">
            <Sparkles className="mb-2 h-8 w-8 text-primary opacity-40" />
            <p className="text-xs italic">Welcome to the stream chat!</p>
            <p className="mt-1 text-[10px] opacity-70">Say something nice in the box below...</p>
          </div>
        ) : (
          comments.map((msg) => (
            <div key={msg.id} className="animate-fade-in-up group flex items-start gap-2.5">
              <img
                src={msg.user.image || '/images/default-avatar.png'}
                alt={msg.user.name || 'User'}
                className="h-7 w-7 rounded-full border border-slate-800 object-cover"
                onError={(e) => {
                  (e.target as HTMLImageElement).src =
                    'https://www.gravatar.com/avatar/00000000000000000000000000000000?d=mp&f=y';
                }}
              />
              <div className="min-w-0 flex-1 rounded-xl border border-slate-800/30 bg-slate-950/20 px-3 py-2 transition-colors group-hover:bg-slate-950/40">
                <div className="mb-0.5 flex items-baseline justify-between">
                  <span className="max-w-[150px] truncate text-xs font-semibold text-primary">
                    {msg.user.name || msg.user.username || 'Anonymous'}
                  </span>
                  <span className="text-[9px] text-slate-500">
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-200">{msg.content}</p>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Footer controls & Likes */}
      <div className="border-t border-slate-800 bg-slate-950/30 p-3">
        {/* Likes indicators */}
        <div className="relative mb-3 flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <div className="flex h-5 w-5 items-center justify-center rounded-full bg-red-500/10 text-red-500">
              <Heart className="h-3 w-3 fill-red-500" />
            </div>
            <span className="text-[11px] font-bold text-slate-300">
              {likeCount} {likeCount === 1 ? 'like' : 'likes'}
            </span>
          </div>

          <div className="relative">
            {/* Overlay float animation containers */}
            <FloatingHearts triggerCount={heartTrigger} />
            <button
              onClick={handleLike}
              className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-all duration-300 ${
                isLiked
                  ? 'scale-105 border-red-500 bg-red-500 text-white shadow-lg shadow-red-500/20'
                  : 'border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-600 hover:text-white active:scale-95'
              }`}>
              <Heart className={`h-3.5 w-3.5 ${isLiked ? 'fill-white' : ''}`} />
              {isLiked ? 'Liked' : 'Like'}
            </button>
          </div>
        </div>

        {/* Input box */}
        {commentsEnabled ? (
          <form onSubmit={handleSend} className="flex gap-2">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Send a live message..."
              maxLength={200}
              className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 transition-all focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/20"
            />
            <button
              type="submit"
              disabled={!inputText.trim()}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-white transition-all hover:bg-primary/90 active:scale-95 disabled:pointer-events-none disabled:opacity-50">
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <p className="text-xs text-slate-400">{tComments('commentsTurnedOff')}</p>
        )}
      </div>
    </div>
  );
}
