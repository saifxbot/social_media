'use client';

import React, { useState } from 'react';
import { AmanahButton, AmanahNotificationItem } from '@/components/shared/amanah';

const AllNotifications = () => {
  const [activeTab, setActiveTab] = useState<'all' | 'mentions'>('all');

  return (
    <div className="min-h-screen bg-transparent">
      <main className="mx-auto max-w-5xl py-6 px-4">
        <div className="overflow-hidden rounded-[var(--amanah-radius-media)] border border-[var(--amanah-border)] bg-[var(--amanah-surface)] shadow-[var(--amanah-shadow-1)]">
          <div className="flex items-center justify-between border-b border-[var(--amanah-border)] px-8 py-5">
            <div className="flex gap-6">
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`border-b-2 pb-2 text-sm font-semibold transition-colors ${
                  activeTab === 'all'
                    ? 'border-[var(--amanah-primary)] text-[var(--amanah-primary)]'
                    : 'border-transparent text-[var(--amanah-text-muted)] hover:text-[var(--amanah-text)]'
                }`}>
                All (1)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('mentions')}
                className={`border-b-2 pb-2 text-sm font-semibold transition-colors ${
                  activeTab === 'mentions'
                    ? 'border-[var(--amanah-primary)] text-[var(--amanah-primary)]'
                    : 'border-transparent text-[var(--amanah-text-muted)] hover:text-[var(--amanah-text)]'
                }`}>
                Mentions
              </button>
            </div>
            <AmanahButton variant="ghost" size="small">
              Mark all as read
            </AmanahButton>
          </div>

          <div>
            <AmanahNotificationItem
              variant="page"
              actorName="Ashwin Bose"
              message="has sent you a friend request"
              avatarName="Ashwin Bose"
              time="15h"
              unread
              acceptLabel="Accept"
              declineLabel="Decline"
              onAccept={() => {}}
              onDecline={() => {}}
            />
          </div>
        </div>
      </main>
    </div>
  );
};

export default AllNotifications;

