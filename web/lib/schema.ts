// Runs on every start, so it only creates what is missing.
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS ranks (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE,
  admin boolean NOT NULL DEFAULT false,
  download boolean NOT NULL DEFAULT false,
  upload boolean NOT NULL DEFAULT false,
  delete boolean NOT NULL DEFAULT false,
  torrents boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS users (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username text NOT NULL,
  password_hash text NOT NULL,
  email text,
  rank_id integer NOT NULL REFERENCES ranks,
  disabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username ON users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users (lower(email));

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS invites (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code_hash text NOT NULL UNIQUE,
  note text NOT NULL DEFAULT '',
  rank_id integer NOT NULL REFERENCES ranks,
  max_uses integer NOT NULL,
  uses integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS resets (
  token_hash text PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

-- For a file, bucket and path give the place. For a torrent, bucket is empty and path is the torrent's id.
CREATE TABLE IF NOT EXISTS shares (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('file', 'torrent')),
  bucket text NOT NULL,
  path text NOT NULL,
  rank_id integer REFERENCES ranks ON DELETE CASCADE,
  user_id integer REFERENCES users ON DELETE CASCADE,
  download boolean NOT NULL,
  upload boolean NOT NULL,
  delete boolean NOT NULL,
  CHECK ((rank_id IS NULL) <> (user_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS shares_rank ON shares (kind, bucket, path, rank_id) WHERE user_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS shares_user ON shares (kind, bucket, path, user_id) WHERE rank_id IS NULL;

CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

INSERT INTO ranks (name, admin, download, upload, delete, torrents)
SELECT * FROM (VALUES
  ('Admin', true, true, true, true, true),
  ('Uploader', false, true, true, false, true),
  ('Downloader', false, true, false, false, true)
) AS initial WHERE NOT EXISTS (SELECT FROM ranks);

-- The Hungarian rank names of the first version are renamed to English once. After that the admin can rename them freely.
DO $$ BEGIN
  INSERT INTO settings VALUES ('english-ranks', 'true') ON CONFLICT DO NOTHING;
  IF FOUND THEN
    UPDATE ranks SET name = 'Uploader'
      WHERE name = 'Feltöltő' AND NOT EXISTS (SELECT FROM ranks WHERE name = 'Uploader');
    UPDATE ranks SET name = 'Downloader'
      WHERE name = 'Letöltő' AND NOT EXISTS (SELECT FROM ranks WHERE name = 'Downloader');
  END IF;
END $$;
`;
