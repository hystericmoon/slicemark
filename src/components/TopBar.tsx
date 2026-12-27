import { SlicemarkLogo } from './SlicemarkLogo';
import React from 'react';
import { ArrowLeft, History, Info, Keyboard, Moon, Sun, Upload } from 'lucide-react';
import { Menu } from './Menu';
import { OutputFormat, ThemeMode } from '../types/editor';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onImportClick: () => void;
  onOpenHistory: () => void;
  historyCount: number;
  onOpenShortcuts: () => void;
  onOpenShowcase?: () => void;
  onBack: () => void;
  hasMedia: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  theme,
  onToggleTheme,
  onImportClick,
  onOpenHistory,
  historyCount,
  onOpenShortcuts,
  onOpenShowcase,
  onBack,
  hasMedia,
}) => {
  return (
    <header className="h-14 shrink-0 pl-3 pr-1.5 lg:px-6 flex items-center gap-1 select-none text-[color:var(--on-ground)]">
      <button
        type="button"
        onClick={(e) => {
          // Safari doesn't focus a clicked button; the dialog returns focus to the focused one.
          e.currentTarget.focus();
          onBack();
        }}
        aria-label="Back to start"
        className="gbtn shrink-0"
      >
        <ArrowLeft className="w-[18px] h-[18px]" strokeWidth={2.5} />
        <span className="hidden sm:inline">Start</span>
      </button>
      <SlicemarkLogo className="h-6 lg:h-7 w-auto shrink-0 -mt-0.5" />

      <nav aria-label="Workspace" className="ml-auto flex items-center">
        {hasMedia && (
          <button type="button" onClick={onImportClick} aria-label="New video" className="gbtn">
            <Upload className="w-[18px] h-[18px]" strokeWidth={2.5} />
            <span className="hidden sm:inline">New video</span>
          </button>
        )}
        <PWAInstallButton compact />
        <Menu
          label="Menu"
          className="gbtn"
          items={[
            { label: 'History', hint: historyCount > 0 ? String(historyCount) : undefined, icon: <History className="w-4 h-4" />, onSelect: onOpenHistory },
            { label: 'Keyboard shortcuts', icon: <Keyboard className="w-4 h-4" />, onSelect: onOpenShortcuts },
            { label: theme === 'dark' ? 'Light mode' : 'Dark mode', icon: theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />, onSelect: onToggleTheme },
            onOpenShowcase && { label: 'About Slicemark', icon: <Info className="w-4 h-4" />, onSelect: onOpenShowcase },
          ]}
        />
      </nav>
    </header>
  );
};
