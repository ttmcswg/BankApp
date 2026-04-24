import { EventEmitter } from "node:events";

export type LedgerEventType = "TRANSACTION_CREATED" | "TRANSFER_CREATED";

export interface LedgerEvent<T = unknown> {
  type: LedgerEventType;
  payload: T;
  timestamp: Date;
}

type Handler<T = unknown> = (event: LedgerEvent<T>) => void | Promise<void>;

class EventBus {
  private readonly emitter = new EventEmitter();
  private readonly WILDCARD = "*";

  constructor() {
    // Protect the process if any subscriber throws / rejects: log and move on.
    this.emitter.on("error", (error) => {
      // eslint-disable-next-line no-console
      console.error("[EventBus] subscriber error:", error);
    });
  }

  publish<T>(event: LedgerEvent<T>): void {
    this.emitter.emit(event.type, event);
    this.emitter.emit(this.WILDCARD, event);
  }

  subscribe<T>(type: LedgerEventType, handler: Handler<T>): () => void {
    const wrapped = this.wrap(handler);
    this.emitter.on(type, wrapped);
    return () => this.emitter.off(type, wrapped);
  }

  subscribeAll<T>(handler: Handler<T>): () => void {
    const wrapped = this.wrap(handler);
    this.emitter.on(this.WILDCARD, wrapped);
    return () => this.emitter.off(this.WILDCARD, wrapped);
  }

  private wrap<T>(handler: Handler<T>): (event: LedgerEvent<T>) => void {
    return (event: LedgerEvent<T>) => {
      try {
        const outcome = handler(event);
        if (outcome instanceof Promise) {
          outcome.catch((error) => this.emitter.emit("error", error));
        }
      } catch (error) {
        this.emitter.emit("error", error);
      }
    };
  }
}

export const eventBus = new EventBus();

if (process.env.NODE_ENV !== "test") {
  eventBus.subscribeAll((event) => {
    // Default subscriber for audit visibility during development.
    // eslint-disable-next-line no-console
    console.log(
      "[EventBus]",
      event.type,
      event.timestamp.toISOString(),
      event.payload
    );
  });
}
