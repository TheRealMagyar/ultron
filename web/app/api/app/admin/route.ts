import {
  createInvite, deleteRank, deleteUser, endUserTwoFactor, makeResetLink, removePublicLink, removeShare, revokeInvite, saveRank,
  setUserDisabled, setUserEmail, setUserRank,
} from '@/app/(app)/admin/actions';
import { listActivity } from '@/lib/activity';
import { ACTIONS, isGroup, WARNINGS } from '@/lib/activity-names';
import { listInvites, listRanks, listShares, listUsers } from '@/lib/admin';
import { forAdmin, readBody, refuse, reply } from '@/lib/app-api';
import { piStatus } from '@/lib/pi-status';
import { getT } from '@/lib/look';
import { listLinks } from '@/lib/public-links';
import type { FormAction } from '@/lib/result';

// The admin pages of the website for the phone app. The changes run the same code as the forms of the website.
const CHANGES = {
  createInvite, deleteRank, deleteUser, endUserTwoFactor, makeResetLink, removePublicLink, removeShare, revokeInvite, saveRank,
  setUserDisabled, setUserEmail, setUserRank,
};

async function activity(values: URLSearchParams) {
  const t = await getT();
  const group = values.get('group');
  const before = values.get('before') ?? '';
  const { rows, older } = await listActivity({
    group: isGroup(group) ? group : null,
    search: (values.get('q') ?? '').slice(0, 100),
    before: /^\d{1,18}$/.test(before) ? before : null,
  });
  return {
    older,
    rows: rows.map(({ action, ...row }) => ({
      ...row, text: t((ACTIONS as Record<string, string>)[action] ?? action), isWarning: WARNINGS.includes(action),
    })),
  };
}

export const GET = (request: Request) => forAdmin(async () => {
  const values = new URL(request.url).searchParams;
  switch (values.get('view')) {
    case 'status': return reply(await piStatus());
    case 'people': {
      const [users, ranks, invites] = await Promise.all([listUsers(), listRanks(), listInvites()]);
      return reply({ users, ranks, invites });
    }
    case 'links': {
      const [links, shares] = await Promise.all([listLinks(), listShares()]);
      return reply({ links, shares });
    }
    case 'activity': return reply(await activity(values));
    default: return refuse(404, 'missing');
  }
});

/** { change: the name of the change, values: the fields of its form }. The answer has the text for the person. */
export const POST = (request: Request) => forAdmin(async () => {
  const { change, values } = await readBody(request);
  if (typeof change !== 'string' || !Object.hasOwn(CHANGES, change)) return refuse(404, 'missing');
  const form = new FormData();
  for (const [name, value] of Object.entries(values ?? {})) form.set(name, String(value));
  return reply(await (CHANGES[change as keyof typeof CHANGES] as FormAction)({}, form));
});
