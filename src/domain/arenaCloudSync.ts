import { isSupabaseConfigured, supabase } from '../lib/supabase';

export type ArenaKind = 'roleplay' | 'debate';

export interface ArenaParticipant {
  id: string;
  name: string;
}

export interface ArenaCloudRoomBase {
  code: string;
  kind: ArenaKind;
  mode: 'code' | 'random';
  status: 'waiting' | 'active' | 'finished';
  host: ArenaParticipant;
  guest?: ArenaParticipant;
  updatedAt: number;
}

const STALE_ARENA_QUEUE_MS = 90 * 1000;
const STALE_ARENA_ROOM_MS = 20 * 60 * 1000;

function normalizeId(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

function prefixForKind(kind: ArenaKind): string {
  return kind === 'roleplay' ? 'RP-' : 'DB-';
}

export function saveArenaCloudRoom<T extends ArenaCloudRoomBase>(
  room: T,
  options?: { isCreate?: boolean },
): void {
  if (!isSupabaseConfigured || !supabase) return;
  const nowIso = new Date().toISOString();
  const client = supabase;
  const writePromise = options?.isCreate
    ? client.from('live_battle_rooms').upsert(
        {
          code: room.code,
          mode: room.mode,
          // Keep SQL skill value compatible with any existing check constraint; distinguish via code prefix & room_json.kind.
          skill: 'vocabulary',
          status: room.status,
          host_access_id: room.host.id,
          room_json: room,
          updated_at: nowIso,
        },
        { onConflict: 'code' },
      )
    : client
        .from('live_battle_rooms')
        .update({
          status: room.status,
          room_json: room,
          updated_at: nowIso,
        })
        .eq('code', room.code);

  void writePromise.then(
    ({ error }) => {
      if (error) {
        console.warn(`[Arena:${room.kind}] Cloud room sync error:`, error.message);
      }
    },
    (err: unknown) => {
      console.warn(`[Arena:${room.kind}] Cloud room sync failed:`, err);
    },
  );
}

export async function fetchArenaCloudRoom<T extends ArenaCloudRoomBase>(
  code: string,
  expectedKind: ArenaKind,
): Promise<T | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleanCode) return null;
  try {
    const { data, error } = await supabase
      .from('live_battle_rooms')
      .select('room_json')
      .eq('code', cleanCode)
      .maybeSingle();
    if (error || !data?.room_json) return null;
    const remote = data.room_json as Partial<T> | null;
    if (!remote || remote.kind !== expectedKind || typeof remote.code !== 'string') {
      return null;
    }
    if (typeof remote.updatedAt === 'number' && Date.now() - remote.updatedAt > STALE_ARENA_ROOM_MS) {
      return null;
    }
    return remote as T;
  } catch {
    return null;
  }
}

export async function findRandomArenaRoomInCloud<T extends ArenaCloudRoomBase>(
  kind: ArenaKind,
  excludePlayerId: string,
): Promise<T | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const selfNorm = normalizeId(excludePlayerId);
  const prefix = prefixForKind(kind);
  try {
    const cutoffIso = new Date(Date.now() - STALE_ARENA_QUEUE_MS).toISOString();
    const { data, error } = await supabase
      .from('live_battle_rooms')
      .select('room_json, host_access_id, code')
      .eq('mode', 'random')
      .eq('status', 'waiting')
      .like('code', `${prefix}%`)
      .neq('host_access_id', selfNorm)
      .gte('updated_at', cutoffIso)
      .order('updated_at', { ascending: false })
      .limit(8);
    if (error || !Array.isArray(data)) return null;
    for (const row of data) {
      const candidate = row.room_json as Partial<T> | null;
      if (!candidate || candidate.kind !== kind) continue;
      if (candidate.status !== 'waiting' || candidate.guest) continue;
      if (!candidate.host?.id || normalizeId(candidate.host.id) === selfNorm) continue;
      return candidate as T;
    }
    return null;
  } catch {
    return null;
  }
}

export function deleteArenaCloudRoom(code: string): void {
  if (!isSupabaseConfigured || !supabase) return;
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleanCode) return;
  void supabase
    .from('live_battle_rooms')
    .delete()
    .eq('code', cleanCode)
    .then(() => undefined, () => undefined);
}

export function subscribeArenaCloudRooms<T extends ArenaCloudRoomBase>(
  kind: ArenaKind,
  onRoom: (room: T) => void,
): () => void {
  if (!isSupabaseConfigured || !supabase) return () => undefined;
  try {
    const client = supabase;
    const channel = client
      .channel(`langualab-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'live_battle_rooms' },
        (payload) => {
          if (payload.eventType === 'DELETE') return;
          const row = payload.new as { room_json?: Partial<T> } | null;
          const incoming = row?.room_json;
          if (incoming && incoming.kind === kind && typeof incoming.code === 'string') {
            onRoom(incoming as T);
          }
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  } catch {
    return () => undefined;
  }
}
