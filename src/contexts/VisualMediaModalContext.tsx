'use client';

import React, { Dispatch, SetStateAction, createContext, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useOverlayTriggerState } from 'react-stately';
import { VisualMediaModalType } from '@/types/definitions';
import { AnimatePresence } from 'framer-motion';
import { Modal, VisualMediaDialog } from '@/components/shared/modals';

// The slider (Swiper + its CSS) only loads when someone opens a photo or video.
const VisualMediaSlider = dynamic(() => import('@/components/shared/modals/VisualMediaSlider'), { ssr: false });

const VisualMediaModalContextApi = createContext<{
  show: () => void;
  setModal: Dispatch<SetStateAction<VisualMediaModalType>>;
}>({
  show: () => {},
  setModal: () => {},
});

function VisualMediaModalContextProvider({ children }: { children: React.ReactNode }) {
  const state = useOverlayTriggerState({});
  const [modal, setModal] = useState<VisualMediaModalType>({
    visualMedia: [],
    initialSlide: 0,
  });

  // Memoize to prevent unnecessary re-rendering of API consumers when `state` changes
  const memoizedContextApiValue = useMemo(
    () => ({
      show: state.open,
      setModal,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [], // Don't add `state.open` here, otherwise our memoization technique won't work
  );

  return (
    <VisualMediaModalContextApi.Provider value={memoizedContextApiValue}>
      {children}
      <AnimatePresence>
        {state.isOpen && (
          <Modal state={state}>
            <VisualMediaDialog>
              <VisualMediaSlider {...modal} onClose={state.close} />
            </VisualMediaDialog>
          </Modal>
        )}
      </AnimatePresence>
    </VisualMediaModalContextApi.Provider>
  );
}

export { VisualMediaModalContextApi, VisualMediaModalContextProvider };
