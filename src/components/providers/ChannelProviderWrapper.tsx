'use client';

import { ChannelProvider } from '@/contexts/ChannelContext';
import { ReactNode } from 'react';

interface ChannelProviderWrapperProps {
  children: ReactNode;
}

export default function ChannelProviderWrapper({ children }: ChannelProviderWrapperProps) {
  return <ChannelProvider>{children}</ChannelProvider>;
}
