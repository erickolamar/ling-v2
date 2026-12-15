import { resetAppReady } from '@/utils/appReady';
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import type { User } from 'firebase/auth';

import { getFirebaseConfigurationErrorMessage, isFirebaseConfigured } from '@/firebaseConfig';
import { subscribeAuthState } from '@/services/authService';
import { logAppError } from '@/utils/logger';

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  configurationError: string | null;
  postLoginSplashVisible: boolean;
  beginPostLoginSplash: () => void;
  endPostLoginSplash: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [configurationError, setConfigurationError] = useState<string | null>(null);
  const [postLoginSplashVisible, setPostLoginSplashVisible] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setConfigurationError(getFirebaseConfigurationErrorMessage());
      setLoading(false);
      return undefined;
    }

    let unsubscribe = () => {};

    try {
      unsubscribe = subscribeAuthState(
        (nextUser) => {
          setUser(nextUser);
          setLoading(false);
        },
        (error) => {
          logAppError('AuthProvider.subscribeAuthState', error);
          setLoading(false);
        }
      );
    } catch (error) {
      logAppError('AuthProvider.subscribeAuthState', error);
      setConfigurationError(error instanceof Error ? error.message : 'Firebase Auth is not configured.');
      setLoading(false);
    }

    return unsubscribe;
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      configurationError,
      postLoginSplashVisible,
      beginPostLoginSplash: () => {
        resetAppReady();
        setPostLoginSplashVisible(true);
      },
      endPostLoginSplash: () => setPostLoginSplashVisible(false),
    }),
    [configurationError, loading, postLoginSplashVisible, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider.');
  }

  return context;
}
