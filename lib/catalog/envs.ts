import type { ToolDef } from "../types.js";
import { catalog, json, id, pick } from "./kit.js";

export const envsTools = catalog({ group: "Env Vars", auth: "key" }, [
  {
    name: "list_env_vars",
    description: "List all environment variables configured for a bot. Values are shown; use placeholders to hint required config without exposing real values.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.get(`/bot/${id(a, "botid")}/envs`)).data),
  },
  {
    name: "create_env_var",
    description: "Create a new environment variable for a bot. Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        name: { type: "string", description: "Variable name, e.g. API_KEY." },
        value: { type: "string", description: "Variable value." },
        placeholder: { type: "string", description: "Optional placeholder shown when this var has no value (useful for templates)." },
      },
      required: ["botid", "name", "value"],
    },
    handler: async (a, c) =>
      json((await c.post(`/bot/${id(a, "botid")}/envs`, pick(a, ["name", "value", "placeholder"]))).data),
  },
  {
    name: "get_env_var",
    description: "Get a single environment variable by its ID.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        envid: { type: "string", description: "The env var ID." },
      },
      required: ["botid", "envid"],
    },
    handler: async (a, c) =>
      json((await c.get(`/bot/${id(a, "botid")}/envs/${id(a, "envid")}`)).data),
  },
  {
    name: "update_env_var",
    description: "Update an environment variable's name, value, or placeholder. Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        envid: { type: "string", description: "The env var ID." },
        name: { type: "string", description: "New environment variable name." },
        value: { type: "string", description: "Replacement value. Omit to preserve the current value." },
        placeholder: { type: "string", description: "Hint shown when the variable has no value." },
      },
      required: ["botid", "envid"],
    },
    handler: async (a, c) =>
      json(
        (await c.patch(
          `/bot/${id(a, "botid")}/envs/${id(a, "envid")}`,
          pick(a, ["name", "value", "placeholder"]),
        )).data,
      ),
  },
  {
    name: "delete_env_var",
    description: "Delete an environment variable from a bot. Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        envid: { type: "string", description: "The env var ID." },
      },
      required: ["botid", "envid"],
    },
    handler: async (a, c) =>
      json((await c.delete(`/bot/${id(a, "botid")}/envs/${id(a, "envid")}`)).data),
  },
]);
