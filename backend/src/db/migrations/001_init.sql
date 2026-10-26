CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Finished games only. Live state lives in Redis.
CREATE TABLE IF NOT EXISTS games (
  id text PRIMARY KEY,
  started_at timestamptz NOT NULL,
  finished_at timestamptz,
  winner_id text
);
CREATE TABLE IF NOT EXISTS game_players (
  game_id text REFERENCES games(id) ON DELETE CASCADE,
  player_id text NOT NULL, -- user uuid or guest id
  final_cash int,
  PRIMARY KEY (game_id, player_id)
);
