import React, { useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface ThemeContextType {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
}

import {ThemeContext} from './ThemeContextState';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try{const saved=localStorage.getItem('kaiwriter-theme');if(saved==='light'||saved==='dark'||saved==='system')return saved;}catch{/* Appearance still works when browser storage is unavailable. */}
    return 'dark';
  });

  useEffect(() => {
    try{localStorage.setItem('kaiwriter-theme',theme);}catch{/* Keep the selected appearance for this session. */}
    
    const applyTheme = () => {
      const isDark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme=isDark?'dark':'light';
      document.documentElement.style.colorScheme=isDark?'dark':'only light';
      if (isDark) {
        document.documentElement.classList.add('dark-theme');
      } else {
        document.documentElement.classList.remove('dark-theme');
      }
    };

    applyTheme();

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      mediaQuery.addEventListener('change', applyTheme);
      return () => mediaQuery.removeEventListener('change', applyTheme);
    }
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

