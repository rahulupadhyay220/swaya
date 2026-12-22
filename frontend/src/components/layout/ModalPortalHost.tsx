import React, { Suspense, lazy } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { popModal } from '@/store/uiSlice';
import type { AppDispatch, RootState } from '@/store';
import { StoryViewerModal } from './StoryViewerModal';
import { NotificationDrawer } from './NotificationDrawer';
import { SearchDrawer } from './SearchDrawer';

const CreatePostModal = lazy(() =>
  import('@/components/feed/CreatePostModal').then((m) => ({ default: m.CreatePostModal }))
);
const CommentSectionModal = lazy(() =>
  import('@/components/feed/CommentSection').then((m) => ({ default: m.CommentSectionModal }))
);
const ShareDialog = lazy(() =>
  import('@/components/feed/ShareDialog').then((m) => ({ default: m.ShareDialog }))
);

export const ModalPortalHost: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const modalStack = useSelector((s: RootState) => s.ui.modalStack);
  const top = modalStack[modalStack.length - 1];

  if (!top) return null;

  const closeTop = () => dispatch(popModal());

  return (
    <Suspense fallback={null}>
      {top.type === 'story' && <StoryViewerModal storyId={top.storyId} onClose={closeTop} />}
      {top.type === 'notifications' && <NotificationDrawer onClose={closeTop} />}
      {top.type === 'search' && <SearchDrawer onClose={closeTop} />}
      {top.type === 'createPost' && <CreatePostModal onClose={closeTop} />}
      {top.type === 'comments' && <CommentSectionModal postId={top.postId} onClose={closeTop} />}
      {top.type === 'share' && <ShareDialog postId={top.postId} onClose={closeTop} />}
    </Suspense>
  );
};
