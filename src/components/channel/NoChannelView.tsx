'use client';

import Image from 'next/image';
import { motion } from 'framer-motion';
import { useOverlayTriggerState } from 'react-stately';
import { AnimatePresence } from 'framer-motion';
import { Modal } from '@/components/shared/modals';
import { CreateChannelDialog } from './CreateChannelDialog';

interface NoChannelViewProps {
  onChannelCreated: () => void;
}

export function NoChannelView({ onChannelCreated }: NoChannelViewProps) {
  const modalState = useOverlayTriggerState({});

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex w-full max-w-sm flex-col items-center justify-center px-8 py-12 text-center">
        {/* Illustration */}
        <div className="mb-6">
          <Image src="/images/Mask Group 5.png" alt="No Channel" width={150} height={150} unoptimized />
        </div>

        {/* Title */}
        <h2 className="mb-2.5 text-xl font-semibold text-foreground">
          You Haven&apos;t Started
          <br />
          Your Channel Yet
        </h2>

        {/* Subtitle */}
        <p className="mb-8 max-w-[240px] text-sm leading-relaxed text-muted-foreground">
          Start your content creator journey by creating your own channel
        </p>

        {/* Button */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => modalState.open()}
          className="inline-flex cursor-pointer items-center justify-center rounded-full border-[1.5px] border-primary/55 bg-transparent px-9 py-3 text-[0.9375rem] font-medium text-primary outline-none transition-all duration-200 hover:border-primary hover:bg-primary/5">
          Start Your Channel
        </motion.button>
      </motion.div>

      <AnimatePresence>
        {modalState.isOpen && (
          <Modal state={modalState} isKeyboardDismissDisabled>
            <CreateChannelDialog setShown={modalState.setOpen} onSuccess={onChannelCreated} />
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
