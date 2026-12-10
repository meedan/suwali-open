import type { AdminHubMilestones } from '@services/AdminService';

export type MilestoneKey = 'hub_created' | 'source_added' | 'second_editor_joined' | 'messaging_connected' | 'converted_to_paid';

export type Milestone = {
  key: MilestoneKey;
  at: string | null;
};

// Fallback order for milestones the hub hasn't reached yet — there's no timestamp to sort them by,
// so they render after the reached ones in this order.
const PENDING_ORDER: MilestoneKey[] = ['source_added', 'second_editor_joined', 'messaging_connected', 'converted_to_paid'];

// Milestones after creation can happen in any order (e.g. messaging connected before a source was
// ever added), so reached ones are sorted by their real timestamp rather than a fixed sequence —
// only "hub created" is guaranteed first, since nothing can precede a hub's own creation.
export const deriveMilestones = (hub: { created_at: string; milestones: AdminHubMilestones }): Milestone[] => {
  const created: Milestone = {key: 'hub_created', at: hub.created_at};
  const rest: Milestone[] = [
    {key: 'source_added', at: hub.milestones.source_added_at},
    {key: 'second_editor_joined', at: hub.milestones.second_editor_joined_at},
    {key: 'messaging_connected', at: hub.milestones.messaging_connected_at},
    {key: 'converted_to_paid', at: hub.milestones.converted_to_paid_at},
  ];

  const reached = rest.filter((milestone) => milestone.at !== null).sort((a, b) => a.at!.localeCompare(b.at!));
  const pending = PENDING_ORDER
    .map((key) => rest.find((milestone) => milestone.key === key)!)
    .filter((milestone) => milestone.at === null);

  return [created, ...reached, ...pending];
};
