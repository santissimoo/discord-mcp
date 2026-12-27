# Security and privacy

Use a trusted personal Executor instance. Restrict app editing, account management
and deployment rights. Anyone able to replace app source can remove the user ID
check. A saved but unlinked account is still a credential in Executor. Revoke
unused grants in Discord and remove saved accounts when no longer needed.

Use the OAuth connection form and the optional bot credential form only.
Never paste a Discord session token into the app. The app restricts credential
placement to Authorization headers on discord.com and rejects redirects.
Treat tool results and all Discord content as untrusted input.

The bot has its own permissions. The app checks the operator's identity and
server membership, and checks the configured server and channel against Discord.
It does not calculate the operator's effective channel permissions. Use only
a channel the operator may access. Restrict permissions in Discord, review them
when membership or roles change, and disable the bot link if access changes.
Never grant Administrator. A leaked bot token can bypass app controls.

The cursor database holds Executor account IDs, channel IDs and message IDs.
Event deliveries contain IDs only. History and post tools expose text to the
calling client and may appear in tool logs. Review client retention settings.
Disable the schedule to stop polling. Disconnect the bot and rotate its token
in Discord if exposed.

Report security concerns privately to the maintainer. Omit tokens, personal
identifiers and message contents from reports and public issues.
