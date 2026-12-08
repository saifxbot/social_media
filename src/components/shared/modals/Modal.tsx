import React, { useEffect, useRef } from 'react';
import { AriaModalOverlayProps, Overlay, useModalOverlay } from 'react-aria';
import { OverlayTriggerState } from 'react-stately';
import { motion } from 'framer-motion';

interface ModalProps extends AriaModalOverlayProps {
  children: React.ReactNode;
  state: OverlayTriggerState;
}

const overlayTransition = { duration: 0.15, ease: 'easeOut' } as const;

export function Modal({ state, children, ...rest }: ModalProps) {
  const ref = useRef(null);
  const { modalProps, underlayProps } = useModalOverlay(rest, state, ref);

  useEffect(() => {
    const count = Number(document.body.dataset.modalOpenCount || 0) + 1;
    document.body.dataset.modalOpenCount = String(count);
    document.body.setAttribute('data-modal-open', 'true');
    return () => {
      const next = Number(document.body.dataset.modalOpenCount || 1) - 1;
      if (next <= 0) {
        delete document.body.dataset.modalOpenCount;
        document.body.removeAttribute('data-modal-open');
      } else {
        document.body.dataset.modalOpenCount = String(next);
      }
    };
  }, []);

  return (
    <Overlay>
      {/* pointer-events-auto: Radix RemoveScroll sets body pointer-events:none; without this, portaled confirms over a Radix Dialog cannot be clicked. */}
      <div
        {...underlayProps}
        className="pointer-events-auto fixed inset-0 z-[100] h-dvh w-full max-w-full overflow-x-hidden">
        {/* Opacity-only: animating backdrop-filter recasts a full-viewport blur every frame. */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={overlayTransition}
          className="pointer-events-none absolute inset-0 bg-black/40 backdrop-blur-sm"
          aria-hidden
        />
        <div {...modalProps} ref={ref} className="relative h-full w-full">
          {children}
        </div>
      </div>
    </Overlay>
  );
}
