// What the log can hold. The desktop app has its own texts for the same names, see src/activity.js.
export const ACTIONS = {
  'login.ok': 'Signed in',
  'login.failed': 'Wrong password',
  'login.wrong-code': 'Right password, wrong two-factor code',
  'login.blocked': 'Too many sign-in attempts, blocked',
  logout: 'Signed out',
  'user.registered': 'Registered',
  'password.changed': 'Changed their password',
  'password.reset': 'Set a new password with a link',
  'email.changed': 'Changed their email address',
  'two-factor.on': 'Turned two-factor sign-in on',
  'two-factor.off': 'Turned two-factor sign-in off',
  'file.viewed': 'Opened a file',
  'file.downloaded': 'Downloaded a file',
  'file.uploaded': 'Uploaded a file',
  'file.deleted': 'Deleted a file',
  'torrent.viewed': 'Opened a torrent file',
  'torrent.downloaded': 'Downloaded a torrent file',
  'database.inserted': 'Added a row to a table',
  'database.updated': 'Changed a row of a table',
  'database.deleted': 'Deleted a row of a table',
  'project.start': 'Started a project',
  'project.stop': 'Stopped a project',
  'project.restart': 'Restarted a project',
  'bucket.created': 'Created a bucket',
  'bucket.deleted': 'Deleted a bucket',
  'torrent.added': 'Added a torrent',
  'torrent.started': 'Started a torrent',
  'torrent.stopped': 'Stopped a torrent',
  'torrent.deleted': 'Deleted a torrent with its files',
  'link.viewed': 'Opened a public link',
  'link.downloaded': 'Downloaded with a public link',
  'link.created': 'Created a public link',
  'link.changed': 'Changed when a public link expires',
  'link.removed': 'Turned off a public link',
  'share.changed': 'Changed sharing',
  'share.removed': 'Revoked a share',
  'invite.created': 'Created an invite',
  'invite.revoked': 'Removed an invite',
  'user.rank': 'Changed a user’s rank',
  'user.disabled': 'Disabled a user',
  'user.enabled': 'Enabled a user',
  'user.deleted': 'Deleted a user',
  'user.email': 'Changed a user’s email address',
  'user.two-factor-off': 'Turned off a user’s two-factor sign-in',
  'user.password-link': 'Created a password link',
  'rank.saved': 'Saved a rank',
  'rank.deleted': 'Deleted a rank',
  'settings.changed': 'Changed the site settings',
} as const;

/** Changes made in the desktop app have this instead of a user. Usernames cannot hold a space. */
export const DESKTOP_APP = 'Desktop app';

export type Action = keyof typeof ACTIONS;

export const WARNINGS: readonly string[] = ['login.failed', 'login.wrong-code', 'login.blocked'] satisfies Action[];

export const GROUPS = {
  logins: { label: 'Sign-ins and accounts', actions: ['login.', 'logout', 'user.registered', 'password.', 'email.', 'two-factor.'] },
  files: { label: 'Files', actions: ['file.', 'torrent.', 'link.viewed', 'link.downloaded'] },
  admin: { label: 'Admin changes', actions: ['bucket.', 'database.', 'project.', 'link.created', 'link.changed', 'link.removed', 'share.', 'invite.', 'user.', 'rank.', 'settings.'] },
} as const;

export type Group = keyof typeof GROUPS;

export const isGroup = (value: unknown): value is Group => typeof value === 'string' && Object.hasOwn(GROUPS, value);

export function actionsOf(group: Group): Action[] {
  const names = Object.keys(ACTIONS) as Action[];
  return names.filter((name) => GROUPS[group].actions.some((start) => name.startsWith(start))
    && !(group === 'admin' && name === 'user.registered'));
}
