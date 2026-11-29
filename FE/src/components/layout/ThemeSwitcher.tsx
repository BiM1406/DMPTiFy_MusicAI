'use client';

import { Check, Monitor, Moon, Sparkles, Sun } from 'lucide-react';
import { type ThemeMode, useThemeStore } from '../../store/useThemeStore';
import { Popover } from '../common/Popover';

const themes = [
  { id: 'light', label: 'Sáng', Icon: Sun },
  { id: 'dark', label: 'Tối', Icon: Moon },
  { id: 'liquid-glass', label: 'Thủy tinh', Icon: Sparkles },
  { id: 'system', label: 'Hệ thống', Icon: Monitor },
] as const;

export function ThemeChoices({ close }: { close: () => void }) {
  const selected = useThemeStore(s => s.theme);
  const setTheme = useThemeStore(s => s.setTheme);
  return <div className="header-menu-group" role="group" aria-label="Giao diện">
    {themes.map(({ id, label, Icon }) => <button type="button" key={id} aria-pressed={id === selected}
      onClick={() => { setTheme(id); close(); }}>
      <Icon size={16} />{label}{id === selected && <Check size={16} className="selection-check" />}
    </button>)}
  </div>;
}

export function ThemeSwitcher() {
  const selected: ThemeMode = useThemeStore(s => s.theme);
  const Icon = themes.find(theme => theme.id === selected)?.Icon ?? Monitor;
  return <Popover label="Chọn giao diện" className="header-action" trigger={<Icon size={18} />}>
    {close => <ThemeChoices close={close} />}
  </Popover>;
}
