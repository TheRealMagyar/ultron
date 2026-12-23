function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The environment variable ${name} is missing.`);
  return value;
}

export const env = {
  get databaseUrl() { return required('DATABASE_URL'); },
  // Encrypts the mail password, the two-factor keys and the public links in the database.
  get secret() { return required('SECRET'); },
  // The first admin registers with this. Once there is an admin, it is no longer valid.
  get adminKey() { return process.env.ADMIN_KEY || null; },
  get siteUrl() { return process.env.SITE_URL || 'http://localhost:3000'; },
  get minio() {
    return {
      endPoint: process.env.MINIO_HOST || '127.0.0.1',
      port: Number(process.env.MINIO_PORT) || 9010,
      accessKey: required('MINIO_USER'),
      secretKey: required('MINIO_PASSWORD'),
    };
  },
  // The two below are only for an admin with two-factor sign-in, in the phone app. Without the settings they stay closed.
  get databases() {
    if (!process.env.POSTGRES_USER) return null;
    return {
      host: required('POSTGRES_HOST'),
      port: Number(process.env.POSTGRES_PORT) || 5432,
      main: { user: process.env.POSTGRES_USER, password: required('POSTGRES_PASSWORD') },
      // For the queries typed by hand. This user can only read, and has no other rights on the server.
      reader: { user: required('POSTGRES_READER'), password: required('POSTGRES_READER_PASSWORD') },
    };
  },
  get projects() {
    if (!process.env.PROJECTS_URL) return null;
    return { url: process.env.PROJECTS_URL, password: required('PROJECTS_PASSWORD') };
  },
  // The site also works without a torrent client.
  get torrent() {
    if (!process.env.TORRENT_URL) return null;
    return {
      url: process.env.TORRENT_URL,
      user: required('TORRENT_USER'),
      password: required('TORRENT_PASSWORD'),
      folder: required('TORRENT_FOLDER'),
    };
  },
};
