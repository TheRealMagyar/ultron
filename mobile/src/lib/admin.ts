import { useCallback } from 'react';
import { Alert } from 'react-native';
import { call, messageOf } from './api';
import { t } from './i18n';

// What the admin pages of the website can do. The server checks for every request that an admin sent it.
export type Status = {
  cpu: number | null; memory: { total: number; used: number } | null; storage: { total: number; used: number; free: number } | null;
  temperature: number | null; lowVoltage: boolean | null; uptime: number;
};
export type Rank = {
  id: number; name: string; admin: boolean; download: boolean; upload: boolean; delete: boolean; torrents: boolean; users: number; invites: number;
};
export type Person = {
  id: number; username: string; email: string | null; rankId: number; disabled: boolean; twoFactor: boolean; lastLogin: string | null;
};
export type Invite = { id: number; note: string; rank: string; uses: number; maxUses: number; expiresAt: string; expired: boolean };
export type People = { users: Person[]; ranks: Rank[]; invites: Invite[] };
export type PublicLink = { id: number; bucket: string; path: string; expiresAt: string | null };
type Rights = { download: boolean; upload: boolean; delete: boolean };
export type SharedItem = Rights & { id: number; kind: 'file' | 'torrent'; bucket: string; path: string; subject: string; subjectKind: 'rank' | 'user' };
export type Activity = {
  id: string; at: string; text: string; isWarning: boolean; username: string | null; address: string | null; device: string | null;
  target: string | null; detail: string | null;
};
export type Group = 'logins' | 'files' | 'admin';

type Access = Rights & { see: boolean };
export type Subject = Access & { kind: 'rank' | 'user'; id: number; name: string; allowed: Access; inherited: Access };
export type Place = { kind: 'file'; bucket: string; path: string } | { kind: 'torrent'; hash: string };
/** The texts come from the website, in the language of the app. */
type Result<Data = undefined> = { ok?: string; error?: string; data?: Data };

const see = <Data>(view: string, values = {}) => call<Data>('GET', '/api/app/admin', { view, ...values });
export const readStatus = () => see<Status>('status');
export const readPeople = () => see<People>('people');
export const readLinks = () => see<{ links: PublicLink[]; shares: SharedItem[] }>('links');
export const readActivity = (group: Group | undefined, q: string, before?: string) => (
  see<{ rows: Activity[]; older: string | null }>('activity', { group, q, before })
);
export const readShares = (place: Place) => call<Result<Subject[]>>('GET', '/api/app/shares', place);
export const saveShares = (target: Place, rows: Subject[]) => (
  call<Result>('POST', '/api/app/shares', {}, { target, rows: rows.map(({ kind, id, see: isSeen, download, upload, delete: remove }) => ({ kind, id, see: isSeen, download, upload, delete: remove })) })
);

type Change = 'createInvite' | 'deleteRank' | 'deleteUser' | 'endUserTwoFactor' | 'makeResetLink' | 'removePublicLink' | 'removeShare'
  | 'revokeInvite' | 'saveRank' | 'setUserDisabled' | 'setUserEmail' | 'setUserRank';

export const change = <Data = undefined>(name: Change, values: Record<string, string | number | boolean>) => (
  call<Result<Data>>('POST', '/api/app/admin', {}, { change: name, values })
);

/** Does something on the server, and shows what went wrong. True if it worked. */
export async function attempt(work: () => Promise<{ error?: string } | unknown>): Promise<boolean> {
  try {
    const error = (await work() as { error?: string } | null)?.error;
    if (error) Alert.alert(error);
    return !error;
  } catch (problem) {
    Alert.alert(t(messageOf(problem)));
    return false;
  }
}

/** Asks first when "question" is given, then does the work and loads the screen again. */
export function useAttempt(reload: () => Promise<void>) {
  return useCallback((work: () => Promise<unknown>, question?: { title: string; note?: string; button: string }) => {
    const run = async () => {
      if (await attempt(work)) await reload();
    };
    if (!question) return void run();
    Alert.alert(question.title, question.note, [
      { text: t('Cancel'), style: 'cancel' },
      { text: question.button, style: 'destructive', onPress: () => void run() },
    ]);
  }, [reload]);
}
