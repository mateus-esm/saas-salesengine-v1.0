import { useEffect } from 'react';
import { useTenant } from '@/contexts/TenantContext';
import { foregroundFor, resolvePrimary } from '@/lib/brandColor';

/**
 * Pinta a cor primária do nicho por cima dos tokens.
 *
 * Sprint 19 · Rev 2 — o laranja Solo legado (ainda no banco) vira o Laranja
 * Rev, e o hover/acento deixa de ser laranja: na IDV o laranja é o ponto de
 * ignição (~4% da tela), não a cor das superfícies. `--accent` volta a ser o
 * neutro de index.css.
 */
export function useTenantTheme() {
  const { tenant } = useTenant();

  useEffect(() => {
    const root = document.documentElement;
    const primary = resolvePrimary(tenant.primaryColor);

    root.style.setProperty('--primary', primary);
    root.style.setProperty('--primary-foreground', foregroundFor(primary));
    root.style.setProperty('--ring', primary);

    return () => {
      root.style.removeProperty('--primary');
      root.style.removeProperty('--primary-foreground');
      root.style.removeProperty('--ring');
    };
  }, [tenant]);

  return tenant;
}
