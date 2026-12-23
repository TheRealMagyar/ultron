import 'server-only';
import { Explained } from './explained';
import { env } from './env';

// The program on the Pi that runs the uploaded Node.js projects.
export type Project = {
  id: string; name: string; phase: string; reason: string | null; seconds: number | null; restarts: number; memory: number; updated: string | null;
};
export type LogLine = { n: number; time: number; kind: string; text: string };

const ERRORS: Record<string, string> = {
  busy: 'The Pi is working on this project right now. Try again a little later.',
  missing: 'This project is no longer on the server.',
};

export const CHANGES = ['start', 'stop', 'restart'] as const;
export const isProjectId = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{1,100}$/.test(id);

async function ask<Result>(method: string, path: string): Promise<Result> {
  if (!env.projects) throw new Explained('The project runner is not set up for the website.');
  let reply: Response;
  let content: Result & { error?: string };
  try {
    reply = await fetch(`${env.projects.url}${path}`, {
      // Stopping a project gives it time to finish its work.
      method, cache: 'no-store', signal: AbortSignal.timeout(18_000), headers: { Authorization: `Bearer ${env.projects.password}` },
    });
    content = await reply.json();
  } catch {
    throw new Explained('The project runner cannot be reached right now.');
  }
  if (!reply.ok) throw new Explained(ERRORS[content.error ?? ''] ?? 'The project runner cannot be reached right now.');
  return content;
}

export const listProjects = async () => (await ask<{ projects: Project[] }>('GET', '/projects')).projects;
export const projectLog = (id: string, after: number) => ask<{ lines: LogLine[]; reset: boolean }>('GET', `/projects/${id}/log?after=${after}`);
export const changeProject = (id: string, change: typeof CHANGES[number]) => ask('POST', `/projects/${id}/${change}`);
