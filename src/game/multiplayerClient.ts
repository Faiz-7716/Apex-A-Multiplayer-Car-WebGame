import type {
  CarClass,
  InputState,
  LobbyRoomSnapshot,
  MultiplayerStateMessage,
  MultiplayerWireRacer,
} from './types';

export type SocketConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export interface MultiplayerClientCallbacks {
  onConnectionChange: (status: SocketConnectionStatus, clientId: string | null) => void;
  onLobbyUpdate: (room: LobbyRoomSnapshot | null) => void;
  onRaceStarted: (payload: {
    room: LobbyRoomSnapshot;
    localRacerId: string;
    racers: MultiplayerWireRacer[];
    totalLaps: number;
  }) => void;
  onRaceState: (msg: MultiplayerStateMessage) => void;
  onReturnedToLobby: (room: LobbyRoomSnapshot) => void;
  onError: (message: string) => void;
}

export class MultiplayerClient {
  private callbacks: MultiplayerClientCallbacks;
  private ws: WebSocket | null = null;
  private clientId: string | null = null;
  private pendingQueue: string[] = [];
  private disposed = false;
  private lastInputKey = '';
  private lastInputSentAt = 0;

  constructor(callbacks: MultiplayerClientCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(): void {
    if (this.disposed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    this.callbacks.onConnectionChange('connecting', this.clientId);

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      if (this.disposed) {
        ws.close();
        return;
      }
      this.callbacks.onConnectionChange('connected', this.clientId);
      while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const next = this.pendingQueue.shift();
        if (next) ws.send(next);
      }
    };

    ws.onmessage = (event) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(String(event.data));
      } catch {
        return;
      }
      const type = data.type;

      if (type === 'session:welcome' && typeof data.clientId === 'string') {
        this.clientId = data.clientId;
        this.callbacks.onConnectionChange('connected', this.clientId);
      } else if (type === 'room:joined') {
        if (typeof data.clientId === 'string') {
          this.clientId = data.clientId;
        }
        this.callbacks.onLobbyUpdate((data.room as LobbyRoomSnapshot) ?? null);
      } else if (type === 'room:state') {
        this.callbacks.onLobbyUpdate((data.room as LobbyRoomSnapshot) ?? null);
      } else if (type === 'room:left') {
        this.callbacks.onLobbyUpdate(null);
      } else if (type === 'room:error' && typeof data.message === 'string') {
        this.callbacks.onError(data.message);
      } else if (type === 'race:started') {
        this.lastInputKey = '';
        this.callbacks.onRaceStarted({
          room: data.room as LobbyRoomSnapshot,
          localRacerId: String(data.localRacerId),
          racers: (data.racers as MultiplayerWireRacer[]) ?? [],
          totalLaps: Number(data.totalLaps) || 3,
        });
      } else if (type === 'race:state') {
        this.callbacks.onRaceState(data as unknown as MultiplayerStateMessage);
      } else if (type === 'room:returned_lobby') {
        this.callbacks.onReturnedToLobby(data.room as LobbyRoomSnapshot);
      }
    };

    ws.onclose = () => {
      if (this.ws === ws) {
        this.ws = null;
      }
      this.callbacks.onConnectionChange('disconnected', null);
    };

    ws.onerror = () => {
      this.callbacks.onError('Unable to reach multiplayer race server.');
    };
  }

  private send(payload: unknown): void {
    const encoded = JSON.stringify(payload);
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.pendingQueue.push(encoded);
      this.connect();
      return;
    }
    this.ws.send(encoded);
  }

  public createRoom(name: string, liveryId: string, fillWithAi: boolean, carClass: CarClass = 'f1'): void {
    this.send({ type: 'room:create', name, liveryId, fillWithAi, carClass });
  }

  public joinRoom(code: string, name: string, liveryId: string, carClass: CarClass = 'f1'): void {
    this.send({ type: 'room:join', code, name, liveryId, carClass });
  }

  public leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:leave' }));
    } else {
      this.pendingQueue = [];
      this.callbacks.onLobbyUpdate(null);
    }
  }

  public updateProfile(profile: { name?: string; liveryId?: string; carClass?: CarClass; ready?: boolean }): void {
    this.send({ type: 'room:profile', ...profile });
  }

  public setFillWithAi(fillWithAi: boolean): void {
    this.send({ type: 'room:config', fillWithAi });
  }

  public startMatch(): void {
    this.send({ type: 'room:start' });
  }

  public returnToLobby(): void {
    this.send({ type: 'room:return_lobby' });
  }

  public sendInput(input: InputState): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const key = `${Number(input.throttle)}${Number(input.brake)}${Number(input.steerLeft)}${Number(input.steerRight)}${Number(input.drift)}${Number(input.nitro)}`;
    const now = performance.now();
    if (key !== this.lastInputKey || now - this.lastInputSentAt >= 100) {
      this.lastInputKey = key;
      this.lastInputSentAt = now;
      this.ws.send(JSON.stringify({ type: 'race:input', input }));
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.pendingQueue = [];
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
