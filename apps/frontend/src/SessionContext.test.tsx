import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { User } from '@customTypes/user';

import * as HubService from '@services/HubService';
import * as ProfileService from '@services/ProfileService';

import { HttpError, NetworkError } from '@root/NetworkLayer';
import { buildHub } from '@root/test/fixtures/hub';

import SessionProvider, { useSession } from './SessionContext';

vi.mock('@services/HubService');
vi.mock('@services/ProfileService');

const USER = { id: 1, hubs: [{ id: 5 }] } as User;
const STORAGE_KEY = 'currentHubId:v1:user_1';
const notFound = () => new HttpError(404, {}, new Headers());

let restoreResult: Promise<User | null>;

const Probe = () => {
  const session = useSession();
  return (
    <>
      <button onClick={() => session.setUser(USER)}>Log in</button>
      <button onClick={() => session.setUser({ id: 1, hubs: [{ id: 9 }, { id: 5 }] } as User)}>Log in with hub 9 first</button>
      <button onClick={() => { restoreResult = session.restore(); }}>Restore</button>
      <button onClick={() => { void session.forgetHub(9); }}>Forget hub 9</button>
      <span>{`unavailable:${session.hubUnavailable()}`}</span>
      <span>{`hub:${session.currentHubId()}`}</span>
    </>
  );
};

const renderAt = (url: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[url]}>
        <SessionProvider>
          <Probe />
        </SessionProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

const logIn = () => fireEvent.click(screen.getByText('Log in'));

// Hub 9 has been deleted; every other hub loads
const mockHubsWithDeletedHub9 = () => {
  vi.mocked(HubService.fetchHub).mockImplementation(async (hubId) => {
    if (hubId === 9) throw notFound();
    return buildHub({ id: Number(hubId) });
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe('SessionProvider hubUnavailable', () => {
  it.each(['/hub/0/dashboard', '/hub/abc/dashboard'])('is true for %s as soon as the user is logged in', (url) => {
    vi.mocked(HubService.fetchHub).mockReturnValue(new Promise(() => {}));
    renderAt(url);

    logIn();

    expect(screen.getByText('unavailable:true')).toBeInTheDocument();
    // The hub query must not run for a URL that names no hub
    expect(HubService.fetchHub).not.toHaveBeenCalledWith(0);
  });

  it('is false when logged out', () => {
    renderAt('/hub/abc/dashboard');

    expect(screen.getByText('unavailable:false')).toBeInTheDocument();
  });

  it('is true once the hub in the URL fails with a 404, and keeps the remembered hub', async () => {
    localStorage.setItem(STORAGE_KEY, '7');
    vi.mocked(HubService.fetchHub).mockRejectedValue(notFound());
    renderAt('/hub/409999/dashboard');

    logIn();

    await waitFor(() => expect(screen.getByText('unavailable:true')).toBeInTheDocument());
    expect(localStorage.getItem(STORAGE_KEY)).toBe('7');
  });

  it('is false for a hub that loads, and for static hub routes', async () => {
    vi.mocked(HubService.fetchHub).mockResolvedValue({ id: 5 } as Awaited<ReturnType<typeof HubService.fetchHub>>);
    renderAt('/hub/5/dashboard');
    logIn();
    await waitFor(() => expect(HubService.fetchHub).toHaveBeenCalledWith(5));
    expect(screen.getByText('unavailable:false')).toBeInTheDocument();
  });

  it.each(['/hub/join', '/hub/setup'])('is false for %s', (url) => {
    vi.mocked(HubService.fetchHub).mockReturnValue(new Promise(() => {}));
    renderAt(url);

    logIn();

    expect(screen.getByText('unavailable:false')).toBeInTheDocument();
  });
});

describe('SessionProvider remembering the hub in the URL', () => {
  beforeEach(() => {
    localStorage.setItem(STORAGE_KEY, '7');
    vi.mocked(HubService.fetchHub).mockImplementation(async (hubId) => buildHub({ id: Number(hubId) }));
  });

  it('remembers a hub of the user’s own once it loads', async () => {
    renderAt('/hub/5/dashboard');

    logIn();

    await waitFor(() => expect(localStorage.getItem(STORAGE_KEY)).toBe('5'));
  });

  it('keeps the remembered hub when a super-admin visits a hub they don’t belong to', async () => {
    renderAt('/hub/8/dashboard');

    logIn();

    await waitFor(() => expect(HubService.fetchHub).toHaveBeenCalledWith(8));
    await screen.findByText('hub:8');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('7');
  });
});

describe('SessionProvider with a remembered hub that was deleted', () => {
  it('forgets it and falls back to the first hub', async () => {
    localStorage.setItem(STORAGE_KEY, '9');
    vi.mocked(ProfileService.fetchMe).mockResolvedValue(USER);
    mockHubsWithDeletedHub9();
    renderAt('/dashboard');

    logIn();

    await waitFor(() => expect(screen.getByText('hub:5')).toBeInTheDocument());
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(screen.getByText('unavailable:false')).toBeInTheDocument();
  });

  it('moves on to the next hub when an out-of-date hub list still names it first', async () => {
    vi.mocked(ProfileService.fetchMe).mockResolvedValue(USER);
    mockHubsWithDeletedHub9();
    renderAt('/dashboard');

    fireEvent.click(screen.getByText('Log in with hub 9 first'));

    await waitFor(() => expect(screen.getByText('hub:5')).toBeInTheDocument());
    expect(ProfileService.fetchMe).toHaveBeenCalled();
    expect(screen.getByText('unavailable:false')).toBeInTheDocument();
  });

  it('restores the session with the first hub', async () => {
    localStorage.setItem('authToken', 'token');
    localStorage.setItem(STORAGE_KEY, '9');
    vi.mocked(ProfileService.fetchMe).mockResolvedValue(USER);
    mockHubsWithDeletedHub9();
    renderAt('/dashboard');

    fireEvent.click(screen.getByText('Restore'));

    await expect(restoreResult).resolves.toEqual(USER);
    expect(HubService.fetchHub).toHaveBeenCalledWith(5);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('still fails the restore when the API is unreachable', async () => {
    localStorage.setItem('authToken', 'token');
    localStorage.setItem(STORAGE_KEY, '9');
    vi.mocked(ProfileService.fetchMe).mockResolvedValue(USER);
    vi.mocked(HubService.fetchHub).mockRejectedValue(new NetworkError());
    renderAt('/dashboard');

    fireEvent.click(screen.getByText('Restore'));

    await expect(restoreResult).rejects.toBeInstanceOf(NetworkError);
    expect(localStorage.getItem(STORAGE_KEY)).toBe('9');
  });
});

describe('SessionProvider forgetHub', () => {
  it.each([
    ['9', null],
    ['7', '7'],
  ])('with hub %s remembered, leaves %s remembered', async (stored, expected) => {
    localStorage.setItem(STORAGE_KEY, stored);
    vi.mocked(HubService.fetchHub).mockImplementation(async (hubId) => buildHub({ id: Number(hubId) }));
    vi.mocked(ProfileService.fetchMe).mockResolvedValue(USER);
    renderAt('/platform-admin');
    logIn();

    fireEvent.click(screen.getByText('Forget hub 9'));

    await waitFor(() => expect(ProfileService.fetchMe).toHaveBeenCalled());
    expect(localStorage.getItem(STORAGE_KEY)).toBe(expected);
  });
});
