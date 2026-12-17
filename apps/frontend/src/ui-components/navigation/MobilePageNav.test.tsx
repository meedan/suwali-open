import { IntlProvider } from 'react-intl';
import { MemoryRouter, useNavigate } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import MobilePageNav from './MobilePageNav';

vi.mock('@ui-components/navigation/MainPagesNav', () => ({
  default: () => <div data-testid="main-pages-nav" />
}));

vi.mock('@components/Hub', () => ({
  default: ({ onToggleHubList }: { onToggleHubList: () => void }) => (
    <button type="button" onClick={onToggleHubList}>Switch organization</button>
  ),
  HubList: function HubList() {
    const navigate = useNavigate();
    return <button type="button" onClick={() => navigate('/hub/2/dashboard')}>Other hub</button>;
  },
}));

vi.mock('@components/Me', () => ({
  default: () => <div data-testid="me" />
}));

const renderNav = () => render(
  <MemoryRouter initialEntries={['/hub/1/dashboard']}>
    <IntlProvider locale="en" messages={{}}>
      <MobilePageNav />
    </IntlProvider>
  </MemoryRouter>
);

describe('MobilePageNav', () => {
  it('opens the main menu as a dialog named for screen readers', () => {
    renderNav();

    fireEvent.click(screen.getByRole('button', { name: 'Main menu' }));

    expect(screen.getByRole('dialog', { name: 'Main menu' })).toContainElement(screen.getByTestId('main-pages-nav'));
  });

  it('swaps the page links for the person’s hubs and back', () => {
    renderNav();

    fireEvent.click(screen.getByRole('button', { name: 'Main menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch organization' }));

    expect(screen.getByRole('button', { name: 'Other hub' })).toBeInTheDocument();
    expect(screen.queryByTestId('main-pages-nav')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Switch organization' }));

    expect(screen.getByTestId('main-pages-nav')).toBeInTheDocument();
  });

  it('closes the main menu once it has switched hubs, and shows the page links when reopened', () => {
    renderNav();

    fireEvent.click(screen.getByRole('button', { name: 'Main menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch organization' }));
    fireEvent.click(screen.getByRole('button', { name: 'Other hub' }));

    expect(screen.queryByRole('dialog', { name: 'Main menu' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Main menu' }));

    expect(screen.getByTestId('main-pages-nav')).toBeInTheDocument();
  });
});
