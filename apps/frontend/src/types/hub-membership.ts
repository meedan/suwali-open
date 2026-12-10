import type { User } from './user';

export type HubMembership = {
  id: number;
  hub_id: number;
  user_id: number;
  role: 'admin' | 'editor';
  approved: boolean;
  user: User;
};
