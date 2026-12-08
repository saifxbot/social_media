'use client';

import { WeatherSun, WeatherMoon } from '@/svg_components';
import { useMemo } from 'react';
import { useTranslations } from 'next-intl';

function getGreetingKey(hour: number): 'goodMorning' | 'goodAfternoon' | 'goodEvening' | 'goodNight' {
  if (hour >= 5 && hour < 12) return 'goodMorning';
  if (hour >= 12 && hour < 17) return 'goodAfternoon';
  if (hour >= 17 && hour < 20) return 'goodEvening';
  return 'goodNight';
}

function getGreetingMeta(hour: number): { icon: React.ReactNode; islamicGreeting: string } {
  if (hour >= 5 && hour < 12) {
    return {
      icon: <WeatherSun className="h-5 w-5 text-amber-500" />,
      islamicGreeting: 'صباح الخير',
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      icon: <WeatherSun className="h-5 w-5 text-yellow-500" />,
      islamicGreeting: 'مساء النور',
    };
  }
  if (hour >= 17 && hour < 20) {
    return {
      icon: <WeatherSun className="h-5 w-5 text-orange-500" />,
      islamicGreeting: 'مساء الخير',
    };
  }
  return {
    icon: <WeatherMoon className="h-5 w-5 text-indigo-400" />,
    islamicGreeting: 'تصبح على خير',
  };
}

export function FeedWelcome({ userName }: { userName: string }) {
  const t = useTranslations('feed');
  const hour = useMemo(() => new Date().getHours(), []);
  const greetingKey = getGreetingKey(hour);
  const greetingMeta = getGreetingMeta(hour);
  const firstName = userName.split(' ')[0];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border/50 bg-gradient-to-br from-primary/20 via-emerald-500/20 to-teal-500/20 p-4 sm:p-6">
      {/* Decorative elements */}
      <div className="absolute right-0 top-0 h-32 w-32 -translate-y-1/2 translate-x-1/2 rounded-full bg-gradient-to-br from-primary/30 to-transparent blur-3xl" />
      <div className="absolute bottom-0 left-0 h-24 w-24 -translate-x-1/2 translate-y-1/2 rounded-full bg-gradient-to-tr from-emerald-500/30 to-transparent blur-2xl" />

      {/* Islamic Pattern Overlay */}
      <div
        className="absolute inset-0 opacity-5"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23000000' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
        }}
      />

      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          {greetingMeta.icon}
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-foreground sm:text-xl">
                {t('greetingWithName', { greeting: t(greetingKey), name: firstName })}
              </h2>
              <span className="text-base opacity-70">{greetingMeta.islamicGreeting}</span>
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">{t('assalamuAlaikum')}</p>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="flex gap-4 text-sm">
          <div className="flex items-center gap-2 rounded-full bg-background/50 px-3 py-1.5 backdrop-blur-sm">
            <span className="text-lg">🤲</span>
            <div>
              <div className="font-semibold text-foreground">Fajr</div>
              <div className="text-xs text-muted-foreground">5:23 AM</div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full bg-background/50 px-3 py-1.5 backdrop-blur-sm">
            <span className="text-lg">📿</span>
            <div>
              <div className="font-semibold text-foreground">Dhikr</div>
              <div className="text-xs text-muted-foreground">33x left</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
