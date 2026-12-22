import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type ModalEntry =
  | { type: 'story'; storyId: string }
  | { type: 'comments'; postId: string }
  | { type: 'share'; postId: string }
  | { type: 'createPost' }
  | { type: 'notifications' }
  | { type: 'search' };

export interface ToastItem {
  id: string;
  message: string;
  variant: 'info' | 'success' | 'error';
}

export interface UploadJob {
  id: string;
  fileName: string;
  progress: number;
  status: 'compressing' | 'uploading' | 'done' | 'error';
}

export interface UIState {
  theme: 'dark' | 'light';
  language: 'en' | 'ar';
  globalMuted: boolean;
  sidebarCollapsed: boolean;
  isAuthenticated: boolean;
  modalStack: ModalEntry[];
  toasts: ToastItem[];
  uploads: UploadJob[];
  unreadNotifications: number;
  unreadMessages: number;
  onlineUserIds: string[];
  typingThreadIds: string[];
}

const initialState: UIState = {
  theme: 'dark',
  language: 'en',
  globalMuted: true,
  sidebarCollapsed: false,
  isAuthenticated: true,
  modalStack: [],
  toasts: [],
  uploads: [],
  unreadNotifications: 3,
  unreadMessages: 2,
  onlineUserIds: ['u-2', 'u-3', 'u-5'],
  typingThreadIds: [],
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setTheme(state, action: PayloadAction<'dark' | 'light'>) {
      state.theme = action.payload;
    },
    setLanguage(state, action: PayloadAction<'en' | 'ar'>) {
      state.language = action.payload;
    },
    toggleGlobalMuted(state) {
      state.globalMuted = !state.globalMuted;
    },
    toggleSidebarCollapsed(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    setAuthenticated(state, action: PayloadAction<boolean>) {
      state.isAuthenticated = action.payload;
    },
    pushModal(state, action: PayloadAction<ModalEntry>) {
      state.modalStack.push(action.payload);
    },
    popModal(state) {
      state.modalStack.pop();
    },
    clearModals(state) {
      state.modalStack = [];
    },
    addToast(state, action: PayloadAction<Omit<ToastItem, 'id'>>) {
      state.toasts.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...action.payload,
      });
    },
    dismissToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
    upsertUpload(state, action: PayloadAction<UploadJob>) {
      const idx = state.uploads.findIndex((u) => u.id === action.payload.id);
      if (idx >= 0) {
        state.uploads[idx] = action.payload;
      } else {
        state.uploads.push(action.payload);
      }
    },
    removeUpload(state, action: PayloadAction<string>) {
      state.uploads = state.uploads.filter((u) => u.id !== action.payload);
    },
    setUnreadNotifications(state, action: PayloadAction<number>) {
      state.unreadNotifications = action.payload;
    },
    setUnreadMessages(state, action: PayloadAction<number>) {
      state.unreadMessages = action.payload;
    },
    setOnlineUsers(state, action: PayloadAction<string[]>) {
      state.onlineUserIds = action.payload;
    },
    setThreadTyping(state, action: PayloadAction<{ threadId: string; isTyping: boolean }>) {
      if (action.payload.isTyping) {
        if (!state.typingThreadIds.includes(action.payload.threadId)) {
          state.typingThreadIds.push(action.payload.threadId);
        }
      } else {
        state.typingThreadIds = state.typingThreadIds.filter((id) => id !== action.payload.threadId);
      }
    },
  },
});

export const {
  setTheme,
  setLanguage,
  toggleGlobalMuted,
  toggleSidebarCollapsed,
  setAuthenticated,
  pushModal,
  popModal,
  clearModals,
  addToast,
  dismissToast,
  upsertUpload,
  removeUpload,
  setUnreadNotifications,
  setUnreadMessages,
  setOnlineUsers,
  setThreadTyping,
} = uiSlice.actions;

export default uiSlice.reducer;
