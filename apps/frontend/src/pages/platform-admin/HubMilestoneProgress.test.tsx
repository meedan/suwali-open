import { IntlProvider } from 'react-intl';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import type { AdminHubMilestones } from '@services/AdminService';

import HubMilestoneProgress from './HubMilestoneProgress';
import { deriveMilestones } from './hubMilestones';

const renderWithProviders = (node: React.ReactElement) =>
  render(
    <IntlProvider locale="en" messages={{}}>
      {node}
    </IntlProvider>
  );

const hubWith = (milestones: Partial<AdminHubMilestones> = {}) => ({
  created_at: '2026-06-01T00:00:00Z',
  milestones: {
    source_added_at: null,
    second_editor_joined_at: null,
    messaging_connected_at: null,
    converted_to_paid_at: null,
    ...milestones,
  },
});

describe('deriveMilestones', () => {
  it('always puts hub_created first, followed by reached milestones in real chronological order', () => {
    const milestones = deriveMilestones(hubWith({
      messaging_connected_at: '2026-06-05T00:00:00Z',
      source_added_at: '2026-06-10T00:00:00Z',
    }));

    expect(milestones.map((m) => m.key)).toEqual([
      'hub_created', 'messaging_connected', 'source_added', 'second_editor_joined', 'converted_to_paid',
    ]);
  });

  it('leaves unreached milestones with a null timestamp, grouped after the reached ones', () => {
    const milestones = deriveMilestones(hubWith());

    expect(milestones.map((m) => m.key)).toEqual([
      'hub_created', 'source_added', 'second_editor_joined', 'messaging_connected', 'converted_to_paid',
    ]);
    expect(milestones.slice(1).every((m) => m.at === null)).toBe(true);
  });
});

describe('HubMilestoneProgress', () => {
  it('renders both the day-count phrase and the exact timestamp for a reached milestone', () => {
    renderWithProviders(<HubMilestoneProgress hub={hubWith({ source_added_at: '2026-06-04T15:30:00Z' })} />);

    expect(screen.getByText('Data source added')).toBeInTheDocument();
    expect(screen.getByText('3 days after creation')).toBeInTheDocument();
    expect(screen.getByText(/Jun 4, 2026/)).toBeInTheDocument();
  });

  it('renders "Same day" for a milestone reached the same day as creation, alongside its timestamp', () => {
    renderWithProviders(<HubMilestoneProgress hub={hubWith({ source_added_at: '2026-06-01T12:00:00Z' })} />);

    expect(screen.getByText('Same day')).toBeInTheDocument();
    // Both hub_created and the same-day source_added render a "Jun 1, 2026" timestamp.
    expect(screen.getAllByText(/Jun 1, 2026/).length).toBe(2);
  });

  it('renders the hub_created milestone with its own timestamp, including the time', () => {
    renderWithProviders(<HubMilestoneProgress hub={hubWith()} />);

    expect(screen.getByText('Hub created')).toBeInTheDocument();
    expect(screen.getByText(/Jun 1, 2026/)).toBeInTheDocument();
  });

  it('renders "Not yet" for a milestone that has not been reached', () => {
    renderWithProviders(<HubMilestoneProgress hub={hubWith()} />);

    expect(screen.getAllByText('Not yet').length).toBe(4);
  });

  it('renders the converted_to_paid milestone as reached when the hub has moved off a free plan', () => {
    renderWithProviders(<HubMilestoneProgress hub={hubWith({ converted_to_paid_at: '2026-06-10T00:00:00Z' })} />);

    expect(screen.getByText('Converted to paid')).toBeInTheDocument();
    expect(screen.getByText('9 days after creation')).toBeInTheDocument();
  });

  it('uses the check icon for reached milestones and the “worth checking” icon for unreached ones', () => {
    renderWithProviders(<HubMilestoneProgress hub={hubWith({ source_added_at: '2026-06-04T00:00:00Z' })} />);

    const iconHref = (label: string) =>
      screen.getByText(label).closest('li')?.querySelector('use')?.getAttribute('href');

    expect(iconHref('Hub created')).toContain('check_filled');
    expect(iconHref('Data source added')).toContain('check_filled');
    expect(iconHref('Second editor joined')).toContain('countdown_filled');
    expect(iconHref('Messaging connected')).toContain('countdown_filled');
  });
});
