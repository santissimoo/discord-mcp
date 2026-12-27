CREATE TABLE cursors (
  account TEXT NOT NULL,
  bot TEXT NOT NULL,
  channel TEXT NOT NULL,
  last_id TEXT NOT NULL,
  PRIMARY KEY(account, bot, channel)
);
