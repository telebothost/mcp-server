import type { ToolDef } from "../types.js";
import { healthTools } from "./health.js";
import { publicTools } from "./public.js";
import { botsTools } from "./bots.js";
import { storageTools } from "./storage.js";
import { broadcastsTools } from "./broadcasts.js";
import { commandsTools } from "./commands.js";
import { envsTools } from "./envs.js";
import { logsTools } from "./logs.js";
import { storeTools } from "./store.js";
import { quotaTools } from "./quota.js";
import { docsSearchTools } from "./docs-search.js";

export const allTools: ToolDef[] = [
  ...healthTools,
  ...publicTools,
  ...botsTools,
  ...storageTools,
  ...broadcastsTools,
  ...commandsTools,
  ...envsTools,
  ...logsTools,
  ...storeTools,
  ...quotaTools,
  ...docsSearchTools,
];
