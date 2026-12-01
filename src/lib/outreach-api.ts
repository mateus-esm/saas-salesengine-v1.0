import { supabase } from "@/integrations/supabase/client";

/**
 * Chama uma edge function e devolve a mensagem útil do corpo quando a resposta
 * não é 2xx (o supabase-js só diz "non-2xx status code").
 */
export async function invokeFunction<T = any>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const context = (error as { context?: { json?: () => Promise<Record<string, unknown>> } }).context;
    const payload = typeof context?.json === "function" ? await context.json().catch(() => null) : null;
    const message = payload?.error ?? payload?.message;
    throw new Error(typeof message === "string" && message ? message : error.message);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const invokeOutreach = <T = any>(body: Record<string, unknown>) => invokeFunction<T>("outreach", body);

export type ResendTemplate = { id: string; name: string; alias?: string | null; status?: string };
