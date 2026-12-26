import { TbhApiError, type SpecLoader, type ToolDef, type ToolResult, type TbhClientLike } from "./types.js";

export async function runTool(
  tool: ToolDef,
  args: Record<string, unknown>,
  client: TbhClientLike,
  loadTelegramSpec?: SpecLoader,
): Promise<ToolResult> {
  try {
    return await tool.handler(args, client, loadTelegramSpec);
  } catch (err) {
    if (err instanceof TbhApiError) {
      const detail = err.data ? `\n${truncate(JSON.stringify(err.data), 2000)}` : "";
      return {
        content: [{ type: "text", text: `TeleBotHost API error ${err.status}: ${truncate(err.message, 500)}${detail}` }],
        isError: true,
      };
    }
    const message = err instanceof Error ? err.message : "Tool failed";
    return {
      content: [{ type: "text", text: `Error: ${truncate(message, 500)}` }],
      isError: true,
    };
  }
}

function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max)}... (truncated)`;
}
