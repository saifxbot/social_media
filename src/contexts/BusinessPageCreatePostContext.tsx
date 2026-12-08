'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useOverlayTriggerState } from 'react-stately';
import { AnimatePresence } from 'framer-motion';
import { Modal } from '@/components/shared/modals';

const BusinessPageCreatePostDialog = dynamic(
  () =>
    import('@/components/pages/BusinessPageCreatePostDialog').then(
      (mod) => mod.BusinessPageCreatePostDialog,
    ),
  { ssr: false },
);

export type BusinessPagePostTarget = {
  pageId: string;
  pageName: string;
  pageLogo: string | null;
  initialContent?: string;
  autoOpenUpload?: boolean;
  onSuccess?: () => void;
};

const BusinessPageCreatePostContextData = createContext<{
  target: BusinessPagePostTarget | null;
}>({ target: null });

const BusinessPageCreatePostContextApi = createContext<{
  openComposer: (target: BusinessPagePostTarget) => void;
  closeComposer: () => void;
}>({
  openComposer: () => {},
  closeComposer: () => {},
});

export function BusinessPageCreatePostProvider({ children }: { children: React.ReactNode }) {
  const state = useOverlayTriggerState({});
  const [target, setTarget] = useState<BusinessPagePostTarget | null>(null);

  const openComposer = useCallback(
    (next: BusinessPagePostTarget) => {
      setTarget(next);
      state.setOpen(true);
    },
    [state],
  );

  const closeComposer = useCallback(() => {
    state.setOpen(false);
    setTimeout(() => setTarget(null), 300);
  }, [state]);

  const dataValue = useMemo(() => ({ target }), [target]);
  const apiValue = useMemo(() => ({ openComposer, closeComposer }), [openComposer, closeComposer]);

  return (
    <BusinessPageCreatePostContextData.Provider value={dataValue}>
      <BusinessPageCreatePostContextApi.Provider value={apiValue}>
        {children}
        <AnimatePresence>
          {state.isOpen && target && (
            <Modal state={state} isKeyboardDismissDisabled>
              <BusinessPageCreatePostDialog target={target} onClose={closeComposer} />
            </Modal>
          )}
        </AnimatePresence>
      </BusinessPageCreatePostContextApi.Provider>
    </BusinessPageCreatePostContextData.Provider>
  );
}

export const useBusinessPageCreatePostData = () => useContext(BusinessPageCreatePostContextData);
export const useBusinessPageCreatePostApi = () => useContext(BusinessPageCreatePostContextApi);
