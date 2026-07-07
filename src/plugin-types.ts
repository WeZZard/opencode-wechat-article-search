import { z } from 'zod';

export type ToolContext = {
  sessionID: string;
  messageID: string;
  agent: string;
  directory: string;
  worktree: string;
  abort: AbortSignal;
  metadata(input: { title?: string; metadata?: Record<string, unknown> }): void;
  ask(input: unknown): Promise<void>;
};

export type ToolResult =
  | string
  | {
      title?: string;
      output: string;
      metadata?: Record<string, unknown>;
      attachments?: unknown[];
    };

export type ToolDefinition = {
  description: string;
  args: z.ZodRawShape;
  execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolResult>;
};

export function tool<Args extends z.ZodRawShape>(input: {
  description: string;
  args: Args;
  execute(args: z.infer<z.ZodObject<Args>>, context: ToolContext): Promise<ToolResult>;
}): ToolDefinition {
  return input as unknown as ToolDefinition;
}
tool.schema = z;

export type Hooks = {
  tool?: { [key: string]: ToolDefinition };
};

export type PluginInput = {
  directory: string;
  worktree: string;
};

export type Plugin = (input: PluginInput, options?: Record<string, unknown>) => Promise<Hooks>;