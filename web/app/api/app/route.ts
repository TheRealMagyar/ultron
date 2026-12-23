import { API_VERSION, reply } from '@/lib/app-api';

/** The app asks this first, to see whether there is an Ultron at the typed address. */
export const GET = () => reply({ name: 'ultron', version: API_VERSION });
export const dynamic = 'force-dynamic';
