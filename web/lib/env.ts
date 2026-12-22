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
