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

-- Two-factor sign-in. The pending key counts only after a code made with it has been entered.
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_pending text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_step bigint NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS recovery_codes (
  user_id integer NOT NULL REFERENCES users ON DELETE CASCADE,
  code_hash text NOT NULL,
  PRIMARY KEY (user_id, code_hash)
);

-- Sign-ins with a right password that still wait for the code.
CREATE TABLE IF NOT EXISTS logins (
  token_hash text PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users ON DELETE CASCADE,
  password_hash text NOT NULL,
  tries integer NOT NULL DEFAULT 0,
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

-- Files that anyone with the link may view. The etag ties the link to that one file.
CREATE TABLE IF NOT EXISTS links (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  sealed_token text NOT NULL,
  bucket text NOT NULL,
  path text NOT NULL,
  etag text NOT NULL,
  width integer,
  height integer,
  poster bytea,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bucket, path)
);
-- Without a time the link works until it is turned off.
ALTER TABLE links ADD COLUMN IF NOT EXISTS expires_at timestamptz;

CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

-- What people do on the site, for the admin. Never holds passwords, codes or link tokens.
-- The name is kept too, so that the entries of a deleted user stay readable.
CREATE TABLE IF NOT EXISTS activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  action text NOT NULL,
  user_id integer REFERENCES users ON DELETE SET NULL,
  username text,
  address text,
  device text,
  target text,
  detail text
);
CREATE INDEX IF NOT EXISTS activity_at ON activity (at);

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
