import { RevLogo } from "@/components/brand/RevLogo";

interface LogoProps {
  className?: string;
  /** Mantido por compatibilidade; o nome acessível é sempre "Rev". */
  alt?: string;
}

/**
 * Sprint 19 · Rev 2 — o logo do produto em telas públicas (proposta, relatório,
 * discovery). O nome segue a cor do texto, então vale para claro e escuro sem
 * trocar de arquivo.
 */
export const Logo = ({ className = "h-8" }: LogoProps) => <RevLogo className={className} />;
