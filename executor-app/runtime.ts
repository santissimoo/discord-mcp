import { create } from "./core.generated.js";

export class DiscordError extends Error {}

export const api = "https://discord.com/api/v10";

export async function read(response: Response): Promise<unknown> {
  if (response.status === 429) {
    const delay = response.headers.get("retry-after");
    const seconds = delay && /^\d+(?:\.\d+)?$/.test(delay) ? delay : "a few";
    throw new DiscordError("Discord rate limited this request. Retry after " + seconds + " seconds.");
  }
  if (!response.ok) throw new DiscordError("Discord request failed (HTTP " + response.status + ").");
  return response.json();
}

type Identity = { externalId: string; username: string; displayName: string };
type Poll = { emitted: number; initialized: boolean; morePossible: boolean };
type Results = {
  health: Identity;
  botHealth: Identity;
  whoAmI: Identity;
  servers: { id: string; name: string; owner: boolean }[];
  membership: { nickname: string | null; joinedAt: string | null; roles: string[] };
  history: { id: string; author: string; authorId: string; text: string; timestamp: string }[];
  post: { posted: false; channelId: string; text: string } | { posted: true; channelId: string; messageId: string };
  poll: Poll;
};
export type Operation = keyof Results;
export type Scope = { userId: string; guildId: string; channelId: string };
type Column = { key: string; path: string[]; kind: "string" | "boolean" };
type Request = {
  kind: "request";
  auth: "oauth" | "bot";
  path: string;
  next: string;
  body?: object;
  columns?: Column[];
};
type Commit = {
  kind: "commit";
  last: string;
  events: { messageId: string; timestamp: string }[];
  value: Poll;
};
type Step<T> = Request | Commit | { kind: "cursor" } | { kind: "result"; value: T } | { kind: "error"; message: string };

function projectPage(data: unknown, columns: Column[]) {
  if (!Array.isArray(data)) throw new Error("Unexpected Discord response.");
  return data.map((source: unknown) => {
    const row: Record<string, unknown> = {};
    for (const { key, path, kind } of columns) {
      let value = source;
      for (const name of path) {
        if (!value || typeof value !== "object" || !Object.hasOwn(value, name))
          throw new Error("Unexpected Discord response.");
        value = (value as Record<string, unknown>)[name];
      }
      if (typeof value !== kind) throw new Error("Unexpected Discord response.");
      row[key] = value;
    }
    return row;
  });
}

function session() {
  const core = create();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  function allocate(size: number) {
    const ptr = core.blood_alloc(size, 16);
    if (!ptr) throw new Error("Discord allocation failed.");
    return ptr;
  }
  return function advance<T>(frame: object): Step<T> {
    const bytes = encoder.encode(JSON.stringify(frame));
    const ptr = allocate(bytes.length);
    new Uint8Array(core.memory.buffer, ptr, bytes.length).set(bytes);
    let capacity = Math.max(1024, bytes.length);
    let output = allocate(capacity);
    let size = core.dispatch(ptr, bytes.length, output, capacity);
    if (size > capacity) {
      core.blood_free(output, capacity);
      capacity = size;
      output = allocate(capacity);
      size = core.dispatch(ptr, bytes.length, output, capacity);
    }
    if (!size || size > capacity) throw new Error("Invalid Discord result.");
    // The allocator and dispatch may both replace the underlying buffer.
    const text = decoder.decode(new Uint8Array(core.memory.buffer, output, size));
    core.blood_free(output, capacity);
    core.blood_free(ptr, bytes.length);
    return JSON.parse(text);
  };
}

export async function execute<K extends Operation>(
  operation: K,
  input: object,
  scope: Scope | null,
  host: {
    request(step: Request): Promise<unknown>;
    isPrimary?(id: unknown): boolean;
    cursor?(): string | undefined;
    commit?(step: Commit, before?: string): Poll;
  },
): Promise<Results[K]> {
  const advance = session();
  let stage = "start";
  let data: unknown = null;
  let before: string | undefined;
  for (;;) {
    const primary = stage === "identity" && host.isPrimary?.((data as { id?: unknown } | null)?.id);
    const step = advance<Results[K]>({ operation, stage, input, scope, primary, before, data });
    switch (step.kind) {
      case "error":
        throw new DiscordError(step.message);
      case "request":
        data = await host.request(step);
        if (step.columns) return projectPage(data, step.columns) as Results[K];
        stage = step.next;
        break;
      case "cursor":
        if (!host.cursor) throw new Error("Missing Discord cursor.");
        before = host.cursor();
        stage = "cursor";
        data = null;
        break;
      case "commit":
        if (!host.commit) throw new Error("Missing Discord transaction.");
        return host.commit(step, before) as Results[K];
      case "result":
        return step.value;
      default:
        throw new Error("Invalid Discord step.");
    }
  }
}
