import type { IconName } from './icon';

export type MenuItem = { title: string; icon: IconName; onPress: () => void; danger?: boolean };
export type MenuProps = { title: string; items: MenuItem[]; onClose: () => void };
