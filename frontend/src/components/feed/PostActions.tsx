import React from 'react';
import { motion } from 'framer-motion';
import { Bookmark, Heart, MessageCircle, Share2 } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { pushModal } from '@/store/uiSlice';
import type { AppDispatch } from '@/store';
import type { PostItem } from '@/types/social';

interface PostActionsProps {
  post: PostItem;
  onToggleLike: () => void;
  onToggleSave: () => void;
}

export const PostActions: React.FC<PostActionsProps> = React.memo(
  ({ post, onToggleLike, onToggleSave }) => {
    const dispatch = useDispatch<AppDispatch>();

    return (
      <div className="mt-3 flex items-center justify-between text-[var(--sw-text-secondary)]">
        <div className="flex items-center gap-4">
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            onClick={onToggleLike}
            aria-label={post.isLiked ? 'Unlike post' : 'Like post'}
            className={`flex items-center gap-1.5 text-xs font-medium transition-colors ${
              post.isLiked ? 'text-[var(--sw-like)]' : 'hover:text-[var(--sw-text)]'
            }`}
          >
            <Heart className={`h-4.5 w-4.5 ${post.isLiked ? 'fill-[var(--sw-like)]' : ''}`} />
            <span>{post.likesCount.toLocaleString()}</span>
          </motion.button>

          <button
            type="button"
            onClick={() => dispatch(pushModal({ type: 'comments', postId: post.id }))}
            aria-label="Comment on post"
            className="flex items-center gap-1.5 text-xs font-medium hover:text-[var(--sw-text)]"
          >
            <MessageCircle className="h-4.5 w-4.5" />
            <span>{post.commentsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => dispatch(pushModal({ type: 'share', postId: post.id }))}
            aria-label="Share post"
            className="flex items-center gap-1.5 text-xs font-medium hover:text-[var(--sw-text)]"
          >
            <Share2 className="h-4.5 w-4.5" />
          </button>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.88 }}
          onClick={onToggleSave}
          aria-label={post.isSaved ? 'Remove bookmark' : 'Save post'}
          className={`transition-colors ${
            post.isSaved ? 'text-[var(--sw-accent)]' : 'hover:text-[var(--sw-text)]'
          }`}
        >
          <Bookmark className={`h-4.5 w-4.5 ${post.isSaved ? 'fill-current' : ''}`} />
        </motion.button>
      </div>
    );
  }
);
PostActions.displayName = 'PostActions';
