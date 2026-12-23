import { call } from './api';
import type { Text, Translate } from './i18n';

// The Node.js projects that run on the server. They are uploaded in the desktop app.
export type Project = { id: string; name: string; phase: string; reason: string | null; seconds: number | null; restarts: number; memory: number };
export type LogLine = { n: number; time: number; kind: string; text: string };

export const PHASES: Record<string, Text> = {
  running: 'Running', installing: 'Installing packages', waiting: 'Waiting to restart', stopped: 'Stopped', finished: 'Finished', failed: 'Stopped with an error',
};

const EVENTS: Record<string, Text> = {
  install: 'Installing packages', build: 'Running the build', start: 'Started.', stopped: 'Stopped.', memory: 'It used too much memory, so it was stopped.',
  exit: 'Exited, code: {value}', retry: 'Restarting in {value} seconds.', failed: 'Stopped with an error',
};

/** The lines of the server itself are short codes, those of the project are shown as they are. */
export function textOf({ kind, text }: LogLine, t: Translate): string {
  const [name = '', value = ''] = text.split(':');
  return kind === 'info' && EVENTS[name] ? t(EVENTS[name], { value }) : text;
}

const PATH = '/api/app/projects';
export const listProjects = () => call<{ projects: Project[] }>('GET', PATH);
export const readLog = (id: string, after: number) => call<{ lines: LogLine[]; reset: boolean }>('GET', PATH, { id, after });
export const changeProject = (id: string, change: 'start' | 'stop' | 'restart') => call('POST', PATH, {}, { id, change });
