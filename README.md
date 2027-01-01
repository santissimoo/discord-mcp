# Discord MCP

Use one connection per client. Choose **standalone stdio** for local reads
and previews with a Discord OAuth access token, or **Executor** for managed
OAuth, approved sends and subscriptions. Both use the same Blood core for
one user and an optional bot scoped to one server text channel. Neither
requires a public webhook or Discord gateway process.

| Tool | Standalone stdio | Executor |
| --- | --- | --- |
| `whoAmI` | Verify the configured profile | Same |
| `servers` | List up to 200 servers, paginate with `after` | Same |
| `membership` | Read your nickname, role IDs and nullable join date | Same |
| `channels.history` | Read up to 100 recent messages as the bot | Same |
| `channels.post` | Preview only | Preview or send with Executor approval |
| `channels.poll` | Unavailable | Update the cursor and emit ID-only events |

Discord user OAuth grants `identify`, `guilds` and `guilds.members.read`.
It does not provide personal DM history or permission to speak as a user.

## Build

Blood 0.0.30 implements the Discord requests, account and channel checks,
response mapping, post policy and polling in `core/`. Both transports run
`executor-app/runtime.ts` with fresh module memory per invocation. Only the
Executor entry point imports the `apps` framework.

Use Bun, Blood 0.0.30 and LLVM's `wasm-ld` on the build machine. The build
uses `~/.blood/toolchains/v0.0.30/blood` and prepends its directory to the
subprocess search path. Set `BLOOD_030_DIR` to an absolute directory for a
different installation of this release. Set `BLOOD_WASM_LD` if the linker
is outside `PATH`.

```sh
bun install --frozen-lockfile --ignore-scripts
bun run check
```

The check runs Blood check and lint, builds a freestanding wasm32 library,
converts it with Binaryen's `wasm2js` and checks the host bindings with
`tsrs`. The intermediate Wasm stays on the build machine. The generated
`executor-app/core.generated.js` is a static module with no runtime imports.
It is ignored by Git. Rebuild before copying the app and include that file.

## Standalone stdio

Run the build above first. This mode uses the official MCP SDK over stdin
and stdout, needs no Executor service, and opens no listening port.

For a separate runtime directory, copy `stdio.ts`, `package.json`,
`bun.lock`, `executor-app/runtime.ts` and `executor-app/core.generated.js`
with those relative paths. Run `bun install --production --frozen-lockfile
--ignore-scripts` there. This installs only the runtime dependencies and
requires neither the Executor package nor a private `primary.ts`.

For an offline check, run this from the repository root. It works without
credentials and makes no Discord requests.

```sh
bun --no-env-file --no-install ./stdio.ts <<'EOF'
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"offline","version":"1"}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":2,"method":"tools/list"}
EOF
```

Expect a response for ID 1 identifying `discord-mcp` and a response for ID 2
listing five tools. For normal use, have a trusted stdio client launch
`bun --no-env-file --no-install /absolute/path/to/discord-mcp/stdio.ts`.
The client must supply the following environment variables from a secure
source. Keep credentials out of command arguments, source and client logs.

| Variable | Value |
| --- | --- |
| `DISCORD_PRIMARY_USER_ID` | Discord user ID authorized to use this connection |
| `DISCORD_OAUTH_TOKEN` | Current OAuth2 access token for that user with the three scopes above, without the Bearer prefix |
| `DISCORD_BOT_TOKEN` | Optional dedicated bot token, without the Bot prefix |
| `DISCORD_BOT_USER_ID` | Authorized operator ID for that bot, matching the primary user |
| `DISCORD_GUILD_ID` | Bot's allowed server ID |
| `DISCORD_CHANNEL_ID` | Bot's allowed server text channel ID |

Obtain the access token through a Discord OAuth2 authorization code flow
for your application. The stdio host does not issue or refresh tokens.
Replace an expired token in the secure environment and restart the process.
Never supply a Discord session token. Use decimal strings for IDs.

Call `whoAmI` with `{}` first. The returned `externalId` must match the
configured user. Each tool checks the login again. Configure all four bot
variables for channel access and grant only View Channel and Read Message
History. Pass `channelId` to `channels.history`, optionally with `before`
and `limit` (default 20). For a preview, pass `channelId`, `text` and a
numeric string `nonce` to `channels.post`. The only accepted `dryRun`
value is `true`. The host issues GET requests only. Successful calls include
JSON text and the same value in `structuredContent.result`.

## Executor installation

Use an Executor CLI signed in to your intended instance. Enable Developer
Mode in Discord and copy your own user ID. Keep IDs as strings.

```sh
mkdir -p .local
test ! -e .local/discord && cp -R executor-app .local/discord
```

In the private copy, set `primary` in `.local/discord/primary.ts` to that
numeric ID in quotes. The source template denies access with an empty ID.

```sh
executor apps create --name Discord --files .local/discord
executor apps deploy --app <app-id> --files .local/discord --message "Install Discord"
```

For upgrades, rebuild and refresh the private copy while preserving its
`primary.ts`. Then run only the deploy command. Never commit the private copy.

```sh
rsync -a --exclude=primary.ts executor-app/ .local/discord/
```

1. In the app's Accounts tab, connect the Discord user and copy the redirect URI.
2. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications).
   Under OAuth2, register the exact redirect URI and enable Public Client for token refresh.
3. Enter the application ID as the client ID in Executor. Complete OAuth with PKCE.
   Check the profile on the consent screen and call `whoAmI` after connecting.

To save a second login, connect that account first, then link the intended
primary account. Verify that only the primary is linked. The tools reject
any other user ID even if someone changes the link. Account health can still
verify a saved login independently of tool access.

## Executor channel and events

Use a dedicated bot authorized for one server text channel. Give it View
Channel and Read Message History. Grant Send Messages only if needed. Discord
can withhold text unless the bot has the Message Content intent. In Executor,
connect one bot with its token, the operator's user ID, server ID and channel ID.
Check that the operator is allowed to see the channel. See [Security](SECURITY.md).

Use `channels.history` with `channelId`. For posts supply `channelId`, `text`
and a unique numeric string `nonce` of up to 20 digits. Preview is the default.
Check the destination and text before setting `dryRun` to false. Mentions and
link embeds are suppressed. After a timeout check history before retrying.
Discord deduplicates a repeated nonce for only a short time.

Subscribe through Executor to `discord.message.created`, optionally filtering by
`channelId`. Run `channels.poll` once to establish the baseline, then enable
the per-user `channelIntake` schedule for one-minute polling. The first call
skips existing history. Each subsequent call reads up to 100 messages after
the saved cursor and skips bot authors. Consumers should deduplicate by
`messageId`. Events include server, channel and message IDs. Polling can miss
messages deleted between reads. It does not report edits or deletions.
