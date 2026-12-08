'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTheme } from '@/hooks/useTheme';
import { DeviceLaptop, WeatherMoon, WeatherSun } from '@/svg_components';

export function ThemeSwitch() {
  const { theme, switchTheme } = useTheme();
  const [isSwitching, setIsSwitching] = useState(false);
  const isSwitchingRef = useRef(false);
  const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
      isSwitchingRef.current = false;
    };
  }, []);

  const handleThemeSwitch = useCallback(() => {
    if (isSwitchingRef.current) return;

    isSwitchingRef.current = true;
    setIsSwitching(true);
    switchTheme();
    unlockTimerRef.current = setTimeout(() => {
      isSwitchingRef.current = false;
      setIsSwitching(false);
      unlockTimerRef.current = null;
    }, 250);
  }, [switchTheme]);

  return (
    <button
      type="button"
      className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border/60 bg-card/80 text-foreground shadow-sm transition-[background-color,box-shadow] hover:bg-muted/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-75"
      aria-label="Switch theme"
      aria-busy={isSwitching}
      disabled={isSwitching}
      onClick={handleThemeSwitch}>
      {theme === 'system' && <DeviceLaptop className="h-5 w-5 stroke-foreground" />}
      {theme === 'light' && <WeatherSun className="h-5 w-5 stroke-foreground" />}
      {theme === 'dark' && <WeatherMoon className="h-5 w-5 stroke-foreground" />}
    </button>
  );
}
