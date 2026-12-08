'use client';

import { createContext, useContext, useState, ReactNode } from 'react';

export interface Channel {
  firstName: string;
  handle: string;
  avatar: string | null;
  uploadedImage: string | null;
}

interface ChannelContextType {
  channel: Channel | null;
  setChannel: (channel: Channel | null) => void;
  hasChannel: boolean;
}

const ChannelContext = createContext<ChannelContextType | undefined>(undefined);

interface ChannelProviderProps {
  children: ReactNode;
}

export function ChannelProvider({ children }: ChannelProviderProps) {
  const [channel, setChannel] = useState<Channel | null>(null);

  return (
    <ChannelContext.Provider
      value={{
        channel,
        setChannel,
        hasChannel: !!channel,
      }}>
      {children}
    </ChannelContext.Provider>
  );
}

export function useChannel() {
  const context = useContext(ChannelContext);
  if (context === undefined) {
    throw new Error('useChannel must be used within a ChannelProvider');
  }
  return context;
}
