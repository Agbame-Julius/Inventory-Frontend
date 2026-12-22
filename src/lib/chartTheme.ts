import { useTheme } from './theme';

/**
 * Chart colours for the current theme. Revenue and profit are slots 1 and 2
 * of the validated categorical palette (checked for colour-blind readers on
 * both surfaces); orange is under 3:1 on white, so charts also offer a table.
 */
export function useChartColors() {
  const { theme } = useTheme();
  const dark = theme === 'dark';
  return {
    revenue: dark ? '#4f9cf0' : '#257de0',
    profit: '#f47230',
    bar: dark ? '#818cf8' : '#4f46e5',
    grid: dark ? '#1f2a3c' : '#e2e8f0',
    axis: dark ? '#334155' : '#cbd5e1',
    tick: dark ? '#94a3b8' : '#5f6e84',
    cursor: dark ? '#1e293b' : '#f1f5f9',
    surface: dark ? '#111827' : '#ffffff',
    text: dark ? '#f1f5f9' : '#0f172a',
    border: dark ? '#1f2a3c' : '#e2e8f0',
  };
}
