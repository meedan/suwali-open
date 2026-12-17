/* eslint-disable react-refresh/only-export-components */
// Context provider + hook pattern: keeping these together is standard for React context patterns and won't break Fast Refresh
import { createContext, useContext, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { Hub } from "@customTypes/hub";
import type { User } from "@customTypes/user";

import { isUnavailableError } from "@helpers/http";
import { extractHubIdFromPath, hasInvalidHubPrefix } from "@helpers/hubPath";

import { fetchHub } from "@services/HubService";
import { fetchMe } from "@services/ProfileService";

import { useHubPath } from '@hooks/useHubPath';


const STORAGE_VERSION = 1;
const HUB_STALE_TIME = 5 * 60 * 1000;

const hubQueryOptions = (hubId: number) => ({
  queryKey: [`/hubs/${hubId}`],
  queryFn: () => fetchHub(hubId),
  staleTime: HUB_STALE_TIME,
});

const buildStorageKey = (userId: number): string => {
  return `currentHubId:v${STORAGE_VERSION}:user_${userId}`;
};

const getStoredHubId = (userId: number): number | null => {
  const stored = localStorage.getItem(buildStorageKey(userId));
  return stored ? Number(stored) : null;
};

const storeHubId = (userId: number, hubId: number | null) => {
  const storageKey = buildStorageKey(userId);
  if (hubId) {
    localStorage.setItem(storageKey, String(hubId));
  } else {
    localStorage.removeItem(storageKey);
  }
};

const SessionContext = createContext<{
  user: User | null;
  setUser: (user: User) => void;
  isLoggedIn: () => boolean;
  isSuperAdminGuest: () => boolean;
  currentHub: () => Hub | null | undefined;
  currentHubId: () => number | null;
  hubUnavailable: () => boolean;
  setCurrentHubId: (hubId: number | null) => Promise<void>;
  forgetHub: (hubId: number) => Promise<void>;
  restore: () => Promise<User | null>;
  refreshUser: () => Promise<void>;
}>({
  user: null,
  setUser: () => null,
  isLoggedIn: () => false,
  isSuperAdminGuest: () => false,
  currentHub: () => undefined,
  currentHubId: () => null,
  hubUnavailable: () => false,
  setCurrentHubId: async () => {},
  forgetHub: async () => {},
  restore: async () => null,
  refreshUser: async () => {},
});

type SessionProviderProps = {
  children: React.ReactNode;
};

const SessionProvider = ({ children }: SessionProviderProps) => {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const hubPath = useHubPath();

  const [user, setUser] = useState<User | null>(null);
  const [discardedHubIds, setDiscardedHubIds] = useState<number[]>([]);

  const isLoggedIn = () => Boolean(user?.id);

  const urlHubId = extractHubIdFromPath(location.pathname);
  const isUsableHubId = (hubId: number | null | undefined): hubId is number => !!hubId && !discardedHubIds.includes(hubId);
  const storedHubId = user ? getStoredHubId(user.id) : null;
  const defaultHubId = user?.hubs?.map(h => h.id).find(isUsableHubId) ?? null;
  const resolvedHubId = user ? (urlHubId ?? (isUsableHubId(storedHubId) ? storedHubId : defaultHubId)) : null;

  const { data: fetchedHub, error: hubError } = useQuery({
    ...hubQueryOptions(resolvedHubId!),
    enabled: Boolean(resolvedHubId),
    initialData: () => resolvedHubId ? queryClient.getQueryData<Hub>([`/hubs/${resolvedHubId}`]) : undefined,
  });

  // A hub the URL didn't name that has since been deleted moves on to the next hub instead of a 404 or an endless
  // spinner; the user is refetched because their in-memory hub list may still name it
  useEffect(() => {
    if (!user || urlHubId !== null || resolvedHubId === null || !isUnavailableError(hubError)) return;
    if (getStoredHubId(user.id) === resolvedHubId) storeHubId(user.id, null);
    setDiscardedHubIds(ids => [...ids, resolvedHubId]);
    fetchMe().then(setUser).catch(() => {});
  }, [user, urlHubId, resolvedHubId, hubError]);

  // A hub of the user's own that loads from the URL becomes the one they return to; a super-admin guest's visit doesn't
  useEffect(() => {
    if (!user || urlHubId === null || fetchedHub?.id !== urlHubId) return;
    if (user.hubs?.some(h => h.id === urlHubId)) storeHubId(user.id, urlHubId);
  }, [user, urlHubId, fetchedHub]);

  // undefined = still loading, null = user has no hub
  const currentHub = (): Hub | null | undefined => {
    if (!resolvedHubId) return null;
    return fetchedHub ?? undefined;
  };

  const currentHubId = () => resolvedHubId;

  // Only a hub named in the URL counts: a bad stored/default hub is not something the user typed,
  // and the "not available" page sends them back to that default. A URL that names no valid hub
  // (/hub/abc, /hub/0) is unavailable too, so nothing hub-scoped runs against the default hub for it.
  const hubUnavailable = () => isLoggedIn()
    && (hasInvalidHubPrefix(location.pathname) || (urlHubId !== null && isUnavailableError(hubError)));

  const isSuperAdminGuest = () => Boolean(user?.is_admin && resolvedHubId && !user?.hubs?.some(h => h.id === resolvedHubId));

  const setCurrentHubId = async (hubId: number | null) => {
    if (!user) return;
    if (hubId) {
      storeHubId(user.id, hubId);
      setDiscardedHubIds(ids => ids.filter(id => id !== hubId));
      navigate(hubPath('/dashboard'));
    }
  };

  // Falls back to the first hub when the stored one is gone, so a deleted hub doesn't fail the whole restore
  const preloadHub = async (restoredUser: User) => {
    const storedId = getStoredHubId(restoredUser.id);
    if (storedId) {
      try {
        await queryClient.fetchQuery(hubQueryOptions(storedId));
        return;
      } catch (error) {
        if (!isUnavailableError(error)) throw error;
        storeHubId(restoredUser.id, null);
      }
    }

    const firstHubId = restoredUser.hubs?.[0]?.id;
    if (!firstHubId || firstHubId === storedId) return;
    try {
      await queryClient.fetchQuery(hubQueryOptions(firstHubId));
    } catch (error) {
      if (!isUnavailableError(error)) throw error;
    }
  };

  const restore = async (): Promise<User | null> => {
    console.log('Restoring session...');

    if (user) {
      return user;
    } else if (localStorage.getItem('authToken')) {
      const restoredUser = await fetchMe();
      await preloadHub(restoredUser);
      setUser(restoredUser);
      return restoredUser;
    } else {
      return null;
    }
  };

  const refreshUser = async (): Promise<void> => {
    queryClient.invalidateQueries({ queryKey: ['/me'] });

    setUser(await fetchMe());
  };

  const forgetHub = async (hubId: number) => {
    if (!user) return;
    if (getStoredHubId(user.id) === hubId) storeHubId(user.id, null);
    queryClient.removeQueries({ queryKey: [`/hubs/${hubId}`] });
    // Best effort, so a failed refresh doesn't report the deletion as failed; a stale hub list falls back once the hub 404s
    await refreshUser().catch(() => {});
  };

  const value = {
    user,
    currentHub,
    currentHubId,
    hubUnavailable,
    setCurrentHubId,
    forgetHub,
    isLoggedIn,
    isSuperAdminGuest,
    restore,
    setUser,
    refreshUser,
  };

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
};

const useSession = () => useContext(SessionContext);

export default SessionProvider;
export { useSession };
