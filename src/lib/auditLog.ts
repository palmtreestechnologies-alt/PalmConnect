import { supabase } from "@/integrations/supabase/client";

/** Records an action in the business audit log. Never throws and never blocks the caller. Never pass secrets. */
export function recordAudit(
  businessId: string | null | undefined,
  userId: string | null | undefined,
  action: string,
  entity?: string,
  entityId?: string,
  metadata?: Record<string, string | number | boolean | null>,
) {
  if (!businessId || !userId) return;
  void supabase
    .from("audit_logs")
    .insert({ business_id: businessId, user_id: userId, action, entity: entity ?? null, entity_id: entityId ?? null, metadata: metadata ?? {} })
    .then(() => undefined, () => undefined);
}
