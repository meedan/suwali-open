import { useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { useQuery } from "@tanstack/react-query";

import { fetchHubEditors, fetchHubInvitations } from "@services/HubService";

import { useSession } from "@root/SessionContext";

import { useCan } from "@hooks/useCapabilities";

import { ToggleGroup, ToggleGroupItem } from '@ui-components/input/ToggleGroup';
import EmptyState from '@ui-components/layout/EmptyState';

import { Can } from "@components/Can";

import InvitationList from './InvitationList';
import InvitePeopleForm from './InvitePeopleForm';
import MembershipList from './MembershipList';
import styles from './Team.module.css';

const messages = defineMessages({
  groupsLabel: {
    id: 'team.groupsLabel',
    defaultMessage: 'Show people',
    description: 'Accessible label of the choice between the Team lists: members, requests to join, and invitations',
  },
});

type Group = 'members' | 'requests' | 'invitations';

const Team = () => {
  const intl = useIntl();
  const hubId = useSession().currentHubId();
  const canInvite = useCan('INVITE_MEMBERS').allowed;
  const [chosenGroup, setChosenGroup] = useState<Group | null>(null);

  const teamQuery = useQuery({
    queryKey: [`/hubs/${hubId}/memberships`],
    queryFn: () => fetchHubEditors(hubId!),
    enabled: Boolean(hubId),
  });
  // Only admins can see invitations; the server refuses everyone else
  const { data: invitations = [] } = useQuery({
    queryKey: [`/hubs/${hubId}/invitations`],
    queryFn: () => fetchHubInvitations(hubId!),
    enabled: Boolean(hubId) && canInvite,
  });

  const memberships = teamQuery.data ?? [];
  const members = memberships.filter(membership => membership.approved);
  const requests = memberships.filter(membership => !membership.approved);

  // Opens on requests when someone is waiting to be let in, as the settings dialog announces, and on members
  // otherwise. Chosen once, when the team loads, so the list never changes under an admin while they work;
  // a group emptied while it is shown says so instead.
  if (chosenGroup === null && teamQuery.isSuccess) {
    setChosenGroup(requests.length > 0 ? 'requests' : 'members');
  }
  const group: Group = chosenGroup ?? 'members';

  return (
    <>
      <Can action="INVITE_MEMBERS">
        <InvitePeopleForm />
      </Can>
      <section className={styles.people}>
        <div className={styles.peopleHeader}>
          <FormattedMessage
            id="team.peopleTitle"
            defaultMessage="People"
            description="Heading of the Team settings lists of members, requests to join, and invitations"
            tagName="h3"
          />
          <ToggleGroup
            type="single"
            size="small"
            aria-label={intl.formatMessage(messages.groupsLabel)}
            value={group}
            // Radix clears the value when the chosen item is clicked again; a group always stays chosen
            onValueChange={value => value && setChosenGroup(value as Group)}
          >
            <ToggleGroupItem value="members">
              <FormattedMessage
                id="team.groupMembers"
                defaultMessage="Members ({count})"
                description="Choice in Team settings that lists the hub’s members, with how many there are"
                values={{ count: members.length }}
              />
            </ToggleGroupItem>
            <ToggleGroupItem value="requests">
              <FormattedMessage
                id="team.groupRequests"
                defaultMessage="Requests ({count})"
                description="Choice in Team settings that lists people who asked to join the hub and wait for an admin’s approval, with how many there are"
                values={{ count: requests.length }}
              />
            </ToggleGroupItem>
            {canInvite && (
              <ToggleGroupItem value="invitations">
                <FormattedMessage
                  id="team.groupInvitations"
                  defaultMessage="Invitations ({count})"
                  description="Choice in Team settings that lists invitations to join the hub not yet accepted, with how many there are"
                  values={{ count: invitations.length }}
                />
              </ToggleGroupItem>
            )}
          </ToggleGroup>
        </div>
        {group === 'members' && <MembershipList memberships={members} />}
        {group === 'requests' && (requests.length > 0 ? <MembershipList memberships={requests} /> : (
          <EmptyState
            icon="countdown"
            layout="list"
            size="small"
            message={
              <FormattedMessage
                id="team.requestsEmpty"
                defaultMessage="No one is waiting for approval"
                description="Shown in Team settings when nobody has asked to join the hub and is waiting for an admin’s approval"
              />
            }
          />
        ))}
        {group === 'invitations' && (invitations.length > 0 ? <InvitationList invitations={invitations} /> : (
          <EmptyState
            icon="envelope"
            layout="list"
            size="small"
            message={
              <FormattedMessage
                id="team.invitationsEmpty"
                defaultMessage="No pending invitations"
                description="Shown in Team settings when every invitation to join the hub has been accepted or none has been sent"
              />
            }
          />
        ))}
      </section>
    </>
  );
};

export default Team;
