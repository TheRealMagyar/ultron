import { openLink, posterOf } from '@/lib/public-links';
import { notFound } from '@/lib/serve';

type Props = { params: Promise<{ token: string }> };

export async function GET(_request: Request, { params }: Props) {
  const file = await openLink((await params).token);
  const poster = file && await posterOf(file.id);
  if (!poster) return notFound();
  return new Response(new Uint8Array(poster), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' },
  });
}
