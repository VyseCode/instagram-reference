export type DomainEvent = {
  type: string;
  entity: string;
  entityId: string;
  actorId?: string;
  occurredAt: string;
  clientMutationId?: string;
};

/**
 * Realtime seam: currently a logged no-op. A future SSE/WebSocket gateway
 * subscribes here without touching services or routes.
 */
export function publish(event: Omit<DomainEvent, "occurredAt"> & { occurredAt?: string }): void {
  const full: DomainEvent = { occurredAt: new Date().toISOString(), ...event };
  if (process.env.NODE_ENV !== "production") {
    console.debug("[event]", full.type, full.entity, full.entityId);
  }
}
