'use client';

import React, { useState } from 'react';
import { Users } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface BlockedUser {
  id: string;
  name: string;
}

const PrivacySettings: React.FC = () => {
  const t = useTranslations('settings');
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([
    { id: '1', name: 'Adam Al-Sharif' },
    { id: '2', name: 'Adam Al-Sharif' },
    { id: '3', name: 'Adam Al-Sharif' },
    { id: '4', name: 'Adam Al-Sharif' },
  ]);

  const [keepSubscriptionsPrivate, setKeepSubscriptionsPrivate] = useState(true);
  const [allowMentions, setAllowMentions] = useState(true);
  const [notifyActivity, setNotifyActivity] = useState(true);

  const handleUnblock = (userId: string) => {
    setBlockedUsers((prev) => prev.filter((user) => user.id !== userId));
  };

  return (
    <div className="min-h-screen bg-transparent">
      <div className="max-w-3xl px-3 py-4 sm:px-6">
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('privacyTitle')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('privacyDescription')}</p>
        </header>
        <div className="space-y-6">
          <Section title={t('blockedAccounts')}>
            <div>
              <div className="divide-y divide-gray-100 dark:divide-gray-700">
                {blockedUsers.map((user) => (
                  <div
                    key={user.id}
                    className="flex items-center justify-between p-4 transition-colors hover:bg-gray-50 dark:hover:bg-gray-700/50">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-gray-200 to-gray-300 dark:from-gray-700 dark:to-gray-600">
                        <span className="text-sm font-medium text-gray-600 dark:text-gray-300">
                          {user.name.charAt(0)}
                        </span>
                      </div>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">{user.name}</span>
                    </div>
                    <button
                      onClick={() => handleUnblock(user.id)}
                      className="rounded-lg px-4 py-2 text-sm font-medium text-blue-600 transition-all hover:bg-blue-50 hover:text-blue-700 dark:text-blue-400 dark:hover:bg-blue-900/20 dark:hover:text-blue-300">
                      {t('unblock')}
                    </button>
                  </div>
                ))}
              </div>

              {blockedUsers.length === 0 && (
                <div className="p-8 text-center">
                  <div className="mb-3 inline-flex rounded-full bg-gray-100 p-3 dark:bg-gray-700">
                    <Users className="h-6 w-6 text-gray-400" />
                  </div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">{t('noBlockedAccounts')}</p>
                </div>
              )}
            </div>
          </Section>
          <Section title={t('general')}>
            <div>
              <div className="space-y-6 p-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <button
                      onClick={() => setKeepSubscriptionsPrivate(!keepSubscriptionsPrivate)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        keepSubscriptionsPrivate ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
                      }`}>
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          keepSubscriptionsPrivate ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                    <div className="ml-2 flex-1">
                      <label className="text-sm font-medium text-gray-900 dark:text-white">
                        {t('keepSubscriptionsPrivate')}
                      </label>
                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        {t('keepSubscriptionsPrivateDescription')}
                        <a href="#" className="ml-1 text-blue-600 hover:underline dark:text-blue-400">
                          {t('learnMore')}
                        </a>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={() => setAllowMentions(!allowMentions)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      allowMentions ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
                    }`}>
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        allowMentions ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  <div className="ml-2 flex-1">
                    <label className="text-sm font-medium text-gray-900 dark:text-white">
                      {t('allowMentions')}
                    </label>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      {t('allowMentionsDescription')}
                      <a href="#" className="ml-1 text-blue-600 hover:underline dark:text-blue-400">
                        {t('manageNotifications')}
                      </a>
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={() => setNotifyActivity(!notifyActivity)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      notifyActivity ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
                    }`}>
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        notifyActivity ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  <div className="ml-2 flex-1">
                    <label className="text-sm font-medium text-gray-900 dark:text-white">
                      {t('activityOnMyChannel')}
                    </label>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('notifyAboutComments')}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={() => setNotifyActivity(!notifyActivity)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      notifyActivity ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
                    }`}>
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        notifyActivity ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  <div className="ml-2 flex-1">
                    <label className="text-sm font-medium text-gray-900 dark:text-white">{t('adsOnAmanah')}</label>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t('adsOnAmanahDescription')}</p>
                  </div>
                </div>
              </div>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
};

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="space-y-4">
    <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-200">{title}</h3>
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lg dark:border-slate-700 dark:bg-slate-800">
      {children}
    </div>
  </div>
);

export default PrivacySettings;
