import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const { user, updateUserProfile } = useAuth();
  const [theme, setTheme] = useState(() => localStorage.getItem('nexaai_theme') || 'light');

  useEffect(() => {
    if (user?.settings?.theme && user.settings.theme !== theme) {
      setTheme(user.settings.theme);
    }
  }, [user?.settings?.theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('nexaai_theme', theme);
  }, [theme]);

  const toggleTheme = async () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    if (user) {
      try {
        await updateUserProfile({ settings: { theme: next } });
      } catch {
        // local preference still saved
      }
    }
  };

  const setSpecificTheme = (next) => {
    setTheme(next === 'dark' ? 'dark' : 'light');
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setSpecificTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
