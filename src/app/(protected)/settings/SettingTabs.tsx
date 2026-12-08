'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import AccountSettings from './AccountSettings';
import PrivacySettings from './PrivacySettings';
import NotificationSetting from './NotificationSetting';
import WatchlaterSetting from './WatchlaterSetting';
import WatchHistory from './WatchHistory';
import InterestsLocationSettings from './InterestsLocationSettings';

interface TabItem {
  id: string;
  label: string;
}

const SettingTabs: React.FC = () => {
  const tInterests = useTranslations('interests');
  const [activeTab, setActiveTab] = useState<string>('ACCOUNT');

  const tabs: TabItem[] = [
    { id: 'ACCOUNT', label: 'ACCOUNT' },
    { id: 'NOTIFICATIONS', label: 'NOTIFICATIONS' },
    { id: 'PRIVACY', label: 'PRIVACY' },
    { id: 'INTERESTS', label: tInterests('tabLabel').toUpperCase() },
    { id: 'WATCH_LATER', label: 'WATCH LATER' },
    { id: 'WATCH_HISTORY', label: 'WATCH HISTORY' },
  ];

  return (
    <div className="w-full">
      {/* <div className="flex flex-wrap items-center space-x-2 bg-gray-100/50 p-1 rounded-full w-max border border-gray-200">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-6 py-2 text-[10px] md:text-xs font-bold tracking-wider rounded-full transition-all duration-300 ${activeTab === tab.id
              ? 'bg-[#4A90E2] text-white shadow-sm' // Image jaisa blue shade
              : 'text-gray-400 hover:text-gray-600'
              }`}
          >
            {tab.label}
          </button>
        ))}
      </div> */}
      <div className="flex w-full flex-wrap items-center gap-1 rounded-full border border-border bg-muted/50 p-1 sm:w-max sm:gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 rounded-full px-2 py-2 text-[10px] font-bold tracking-wider transition-all duration-300 sm:flex-none sm:px-6 md:text-xs ${
              activeTab === tab.id ? 'bg-[#4A90E2] text-white shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}>
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-8">
        {activeTab === 'ACCOUNT' && <div className=" ">{<AccountSettings />}</div>}

        {activeTab === 'NOTIFICATIONS' && <div className="">{<NotificationSetting />}</div>}

        {activeTab === 'PRIVACY' && <div className="">{<PrivacySettings />}</div>}

        {activeTab === 'INTERESTS' && <InterestsLocationSettings />}

        {activeTab === 'WATCH_LATER' && <div className="">{<WatchlaterSetting />}</div>}

        {activeTab === 'WATCH_HISTORY' && (
          <div className="">
            <WatchHistory />
          </div>
        )}
      </div>
    </div>
  );
};

export default SettingTabs;
