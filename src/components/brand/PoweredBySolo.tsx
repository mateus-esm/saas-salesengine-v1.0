import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { BRAND } from "@/config/brand";
import soloOnDark from "@/assets/brand/solo-ventures-fundo-escuro.png";
import soloOnLight from "@/assets/brand/solo-ventures-fundo-claro.png";

/** Assinatura institucional da IDV: "powered by Solo Ventures". */
export function PoweredBySolo({ className, tone }: { className?: string; tone?: "dark" | "light" }) {
  const { resolvedTheme } = useTheme();
  const dark = (tone ?? (resolvedTheme === "light" ? "light" : "dark")) === "dark";
  return (
    <span className={cn("inline-flex items-center gap-2 text-xs text-muted-foreground", className)}>
      <span>powered by</span>
      <img src={dark ? soloOnDark : soloOnLight} alt={BRAND.company} className="h-3 w-auto" />
    </span>
  );
}
