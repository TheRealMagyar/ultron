function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Hiányzik a(z) ${name} környezeti változó.`);
  return value;
}

export const env = {
  get databaseUrl() { return required('DATABASE_URL'); },
  // Ezzel titkosítjuk az adatbázisban a levelezés jelszavát.
  get secret() { return required('SECRET'); },
  // Ezzel regisztrál az első admin. Amint van admin, nem érvényes többé.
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
  // Torrent kliens nélkül is működik az oldal.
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
