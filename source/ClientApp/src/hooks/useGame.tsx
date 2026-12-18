import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getClient } from '../services/client';
import type {
  AdminState, ConnectionStatus, IGameClient, LivePatch, PlayerSelf, RegisterResult, Role, Snapshot,
} from '../services/IGameClient';
import { adminPin, identity } from '../lib/storage';

interface GameCtx {
  client: IGameClient;
  role: Role;
  status: ConnectionStatus;
  snapshot: Snapshot | null;
  live: LivePatch | null;
  self: PlayerSelf | null;
  admin: AdminState | null;
  /** player: needs the join form */
  needsJoin: boolean;
  /** admin: authenticated */
  authed: boolean;
  register: (empNo: string, nickname: string) => Promise<RegisterResult>;
  login: (pin: string) => Promise<string | null>;
}

const Ctx = createContext<GameCtx | null>(null);

export function GameProvider({ role, children }: { role: Role; children: ReactNode }) {
  const client = getClient();
  const [status, setStatus] = useState<ConnectionStatus>(client.status);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [live, setLive] = useState<LivePatch | null>(null);
  const [self, setSelf] = useState<PlayerSelf | null>(null);
  const [admin, setAdmin] = useState<AdminState | null>(null);
  const [needsJoin, setNeedsJoin] = useState(false);
  const [authed, setAuthed] = useState(false);
  const seqRef = useRef(-1);

  const applySnapshot = useCallback((s: Snapshot) => {
    // drop stale packets (reconnect races)
    if (s.seq < seqRef.current) return;
    seqRef.current = s.seq;
    setSnapshot(s);
    setLive(null);
  }, []);

  // After every (re)connect: restore identity / fetch state.
  const onOnline = useCallback(async () => {
    seqRef.current = -1;
    try {
      if (role === 'player') {
        const id = identity.get();
        if (!id) { setNeedsJoin(true); return; }
        const r = await client.resume(id.token);
        if (!r.ok) { identity.clear(); setNeedsJoin(true); setSelf(null); return; }
        setNeedsJoin(false);
        applySnapshot(r.snapshot);
        setSelf(r.self);
      } else {
        applySnapshot(await client.hello());
        if (role === 'admin') {
          const pin = adminPin.get();
          if (pin) {
            const r = await client.adminLogin(pin);
            setAuthed(r.ok);
            if (!r.ok) adminPin.clear();
          }
        }
      }
    } catch { /* will retry on next reconnect */ }
  }, [client, role, applySnapshot]);

  useEffect(() => {
    const offs = [
      client.onStatus(s => { setStatus(s); if (s === 'online') void onOnline(); }),
      client.on('Snapshot', applySnapshot),
      client.on('Live', setLive),
      client.on('Self', setSelf),
      client.on('AdminState', setAdmin),
      client.on('Kicked', () => { identity.clear(); setSelf(null); setNeedsJoin(true); }),
    ];
    client.connect(role).then(() => { if (client.status === 'online') void onOnline(); }).catch(() => {});
    return () => offs.forEach(f => f());
  }, [client, role, onOnline, applySnapshot]);

  const register = useCallback(async (empNo: string, nickname: string) => {
    const r = await client.register(empNo, nickname);
    if (r.ok) {
      identity.set(r.playerId, r.token);
      await onOnline();
    }
    return r;
  }, [client, onOnline]);

  const login = useCallback(async (pin: string) => {
    const r = await client.adminLogin(pin);
    if (r.ok) { adminPin.set(pin); setAuthed(true); return null; }
    return r.error;
  }, [client]);

  const value = useMemo<GameCtx>(() => ({ client, role, status, snapshot, live, self, admin, needsJoin, authed, register, login }),
    [client, role, status, snapshot, live, self, admin, needsJoin, authed, register, login]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGame() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useGame must be inside GameProvider');
  return v;
}

/** Remaining milliseconds until a server timestamp, re-rendering every `step` ms. */
export function useRemaining(endsAt: number | undefined, step = 100) {
  const { client } = useGame();
  const calc = () => (endsAt ? Math.max(0, endsAt - (Date.now() + client.clockOffset)) : 0);
  const [ms, setMs] = useState(calc);
  useEffect(() => {
    setMs(calc());
    if (!endsAt) return;
    const t = setInterval(() => setMs(calc()), step);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt, step]);
  return ms;
}

/** Server-synchronised clock for animation loops. */
export function useServerNow() {
  const { client } = useGame();
  return useCallback(() => Date.now() + client.clockOffset, [client]);
}
