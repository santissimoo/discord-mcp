# Security and privacy

Use only trusted clients. A stdio client that starts the server can
access its environment and read the returned messages. Inject a scoped OAuth
access token and any bot token through a secure process environment. Keep
them out of tool arguments, configuration files, logs and source control.
Standalone mode has no sending or subscription capability. Rotate credentials
and restart the server if access changes.

For Executor, use a trusted personal instance. Restrict app editing, account management
and deployment rights. Anyone able to replace app source can remove the user ID
check. A saved but unlinked account is still a credential in Executor. Revoke
unused grants in Discord and remove saved accounts when no longer needed.

For Executor credentials, use its OAuth and optional bot connection forms.
Never paste a Discord session token into the app. The app restricts credential
placement to Authorization headers on discord.com and rejects redirects.
Treat tool results and all Discord content as untrusted input.

The bot has its own permissions. The app checks the operator's identity and
server membership, and checks the configured server and channel against Discord.
It does not calculate the operator's effective channel permissions. Use only
a channel the operator may access. Restrict permissions in Discord, review them
when membership or roles change, and disable the bot link if access changes.
Never grant Administrator. A leaked bot token can bypass app controls.

The Executor cursor database holds account IDs, channel IDs and message IDs.
Event deliveries contain IDs only. History and post tools expose text to the
calling client and may appear in tool logs. Review client retention settings.
Disable the schedule to stop polling. Disconnect the bot and rotate its token
in Discord if exposed.

Report security concerns privately to the maintainer. Omit tokens, personal
identifiers and message contents from reports and public issues.
