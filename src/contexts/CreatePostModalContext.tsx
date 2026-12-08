'use client';

import React, { Dispatch, SetStateAction, createContext, useContext, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useOverlayTriggerState } from 'react-stately';
import { AnimatePresence } from 'framer-motion';
import { Modal } from '@/components/shared/modals';
import { ToEditValues } from '@/lib/createPost';

const CreatePostDialog = dynamic(
  () => import('@/components/posts/CreatePostDialog').then((mod) => mod.CreatePostDialog),
  { ssr: false },
);

// Separate the `data` and `api` part of the context to prevent
// re-rendering of the `api` consumers when the `data` changes
const CreatePostModalContextData = createContext<{
  toEditValues: ToEditValues | null;
  hideMediaUpload: boolean;
}>({
  toEditValues: null,
  hideMediaUpload: false,
});

const CreatePostModalContextApi = createContext<{
  setShown: (isOpen: boolean) => void;
  setToEditValues: Dispatch<SetStateAction<ToEditValues | null>>;
  setHideMediaUpload: Dispatch<SetStateAction<boolean>>;
}>({
  setShown: () => {},
  setToEditValues: () => {},
  setHideMediaUpload: () => {},
});

export function CreatePostModalContextProvider({ children }: { children: React.ReactNode }) {
  const state = useOverlayTriggerState({});
  const [toEditValues, setToEditValues] = useState<ToEditValues | null>(null);
  const [hideMediaUpload, setHideMediaUpload] = useState(false);

  // Memoize to prevent re-rendering of consumers when the states change
  const dataValue = useMemo(() => ({ toEditValues, hideMediaUpload }), [toEditValues, hideMediaUpload]);
  const apiValue = useMemo(
    () => ({
      setShown: state.setOpen,
      setToEditValues,
      setHideMediaUpload,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [], // Don't add `state.setOpen` here, otherwise our memoization technique won't work
  );

  return (
    <CreatePostModalContextData.Provider value={dataValue}>
      <CreatePostModalContextApi.Provider value={apiValue}>
        {children}
        <AnimatePresence>
          {state.isOpen && (
            <Modal state={state} isKeyboardDismissDisabled>
              <CreatePostDialog
                toEditValues={toEditValues}
                setShown={state.setOpen}
                hideMediaUpload={hideMediaUpload}
              />
            </Modal>
          )}
        </AnimatePresence>
      </CreatePostModalContextApi.Provider>
    </CreatePostModalContextData.Provider>
  );
}

export const useCreatePostModalContextData = () => useContext(CreatePostModalContextData);
export const useCreatePostModalContextApi = () => useContext(CreatePostModalContextApi);
