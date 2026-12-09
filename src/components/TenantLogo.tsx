import { useTenant } from '@/contexts/TenantContext';
import { cn } from '@/lib/utils';
import { RevLogo } from '@/components/brand/RevLogo';

interface TenantLogoProps {
  className?: string;
  /** Mostra o nome do ambiente (nicho) ao lado do logo do Rev. */
  showName?: boolean;
}

/**
 * Sprint 19 · Rev 2 — todo ambiente é um ambiente do Rev: o logo é sempre o
 * do Rev e, num nicho, o nome do nicho aparece discreto ao lado.
 */
export function TenantLogo({ className, showName = false }: TenantLogoProps) {
  const { tenant } = useTenant();
  const niche = tenant.id !== 'default' ? tenant.name : null;

  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <RevLogo className="h-full max-h-8 w-auto" />
      {showName && niche && (
        <span className="truncate border-l border-border pl-2.5 text-xs font-medium text-muted-foreground">
          {niche}
        </span>
      )}
    </div>
  );
}
