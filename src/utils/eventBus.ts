import { EventEmitter } from "events";

const eventBus = new EventEmitter();

// optional: increase max listeners if banyak client
eventBus.setMaxListeners(1000);

export default eventBus;
export type DashboardEvent =
  | { type: "chartUpdate"; formId?: number }
  | { type: "chartConfigChanged"; chartConfigId?: number }
  | { type: "heartbeat" };
