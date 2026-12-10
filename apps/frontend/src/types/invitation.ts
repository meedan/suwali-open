import type { Hub } from './hub';
import type { HubMembership } from './hub-membership';
import type { User } from './user';

// A pending invitation as hub admins see it in Team settings
export type HubInvitation = {
  id: number;
  email: string;
  role: HubMembership['role'];
  invited_by: Pick<User, 'id' | 'name' | 'email'> | null;
  expires_at: string;
  expired: boolean;
  created_at: string;
};

// What the person invited sees before they accept
export type InvitationDetails = {
  email: string;
  role: HubMembership['role'];
  expires_at: string;
  hub: Pick<Hub, 'id' | 'name' | 'profile_picture_url'>;
  // Both null once the inviter's account is gone; the name is also null when they never set one
  invited_by_name: string | null;
  invited_by_email: string | null;
  account_exists: boolean;
};
