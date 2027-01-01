# Discord MCP for Executor

An MIT-licensed Executor app for one Discord user and an optional channel bot.
Agents use Executor's existing MCP connection. No extra MCP server, public
webhook or gateway process is needed.

| Tool | Access |
| --- | --- |
| `whoAmI` | Check the linked profile against the configured user ID |
| `servers` | List the user's servers, with cursor pagination |
| `membership` | Get the user's own nickname, role IDs and join date |
| `channels.history` | Read up to 100 recent messages in the configured bot channel |
| `channels.post` | Preview or send as the bot, with Executor approval |
| `channels.poll` | Check for new messages and emit ID-only events |

Discord user OAuth grants `identify`, `guilds` and `guilds.members.read`.
It does not provide personal DM history or permission to speak as a user.

## Build

Blood 0.0.30 implements the Discord requests, account and channel checks,
response mapping, post policy and polling in `core/`. Executor owns the tool
schemas, approvals, credentials, HTTP, SQL transactions and event delivery.
Each invocation gets its own copy of the compiled module's memory.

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

## Install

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

## Optional channel and events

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
