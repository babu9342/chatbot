import { useEffect } from 'react';

export function useKeyboardShortcuts({ onNewChat, onFocusSearch, onStopGeneration }) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onFocusSearch?.();
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        onNewChat?.();
      } else if (e.key === 'Escape') {
        onStopGeneration?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onNewChat, onFocusSearch, onStopGeneration]);
}
