import type { InvitationDetails } from '@customTypes/invitation';
import type { User } from '@customTypes/user';

import { NetworkLayer } from '@root/NetworkLayer';

// The token goes in the request body, never the API URL, so it stays out of request logs

export const lookupInvitation = async (token: string): Promise<InvitationDetails> => {
  const response = await NetworkLayer.post<InvitationDetails>('/invitations/lookup', { token });
  return response.data;
};

type AcceptInvitationResponse = {
  hub_membership: { hub_id: number };
  user: User;
};

export const acceptInvitation = async (token: string): Promise<AcceptInvitationResponse> => {
  const response = await NetworkLayer.post<AcceptInvitationResponse>('/invitations/accept', { token });
  return response.data;
};
