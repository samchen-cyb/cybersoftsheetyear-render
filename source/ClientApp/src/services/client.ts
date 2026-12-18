import type { IGameClient } from './IGameClient';
import { SignalRGameClient } from './signalrClient';
import { MockGameClient } from './mockGameClient';

/** VITE_USE_MOCK=true swaps in the BroadcastChannel mock so no .NET backend is needed. */
export const USE_MOCK = String(import.meta.env.VITE_USE_MOCK).toLowerCase() === 'true';

let instance: IGameClient | null = null;
export function getClient(): IGameClient {
  instance ??= USE_MOCK ? new MockGameClient() : new SignalRGameClient('/gamehub');
  return instance;
}
