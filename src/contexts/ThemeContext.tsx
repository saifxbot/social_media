'use client';

import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';

type Themes = 'system' | 'light' | 'dark';
export const ThemeContext = createContext<{
  theme: Themes;
  handleThemeChange: (theme: Themes) => void;
}>({ theme: 'system', handleThemeChange: () => {} });

const LS_THEME_KEY = 'theme';

// Get initial theme from localStorage (or default to 'system')
const getInitialTheme = (): Themes => {
  if (typeof window === 'undefined') return 'system';
  return (localStorage.getItem(LS_THEME_KEY) as Themes) || 'system';
};

export function ThemeContextProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Themes>('system');

  const setToDarkTheme = useCallback(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.style.colorScheme = 'dark';
  }, []);
  const setToLightTheme = useCallback(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = 'light';
  }, []);

  const applyTheme = useCallback(
    (themeValue: Themes) => {
      if (themeValue === 'dark') {
        setToDarkTheme();
      } else if (themeValue === 'light') {
        setToLightTheme();
      } else if (themeValue === 'system' && typeof window !== 'undefined') {
        if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
          setToDarkTheme();
        } else {
          setToLightTheme();
        }
      }
    },
    [setToDarkTheme, setToLightTheme],
  );

  const handleThemeChange = useCallback(
    (themeValue: Themes) => {
      localStorage.setItem(LS_THEME_KEY, themeValue);
      setTheme(themeValue);
      applyTheme(themeValue);
    },
    [applyTheme],
  );

  const value = useMemo(() => ({ theme, handleThemeChange }), [theme, handleThemeChange]);

  useEffect(() => {
    // Sync state with localStorage on mount (theme is already applied by script in layout)
    const savedTheme = getInitialTheme();
    setTheme(savedTheme);
  }, []);

  // Listen for system theme changes
  useEffect(() => {
    if (theme !== 'system') return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => applyTheme('system');

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [theme, applyTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
