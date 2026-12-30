import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  isPermissionDeniedError,
  OperationType,
} from '../lib/firebase';
import type { AccessConfig, UserRole } from '../types';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  accessReady: boolean;
  role: UserRole;
  accessConfig: AccessConfig | null;
  isBootstrapAdmin: boolean;
  canEdit: boolean;
  authError: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  saveAccessConfig: (ownerEmail: string, viewerEmail: string) => Promise<void>;
  refreshAccess: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [accessReady, setAccessReady] = useState(false);
  const [accessConfig, setAccessConfig] = useState<AccessConfig | null>(null);
  const [role, setRole] = useState<UserRole>('unauthorized');
  const [authError, setAuthError] = useState<string | null>(null);

  const normalizedEmail = user?.email?.trim().toLowerCase() ?? '';
  const isBootstrapAdmin = Boolean(
    user?.emailVerified && normalizedEmail === BOOTSTRAP_ADMIN_EMAIL
  );

  const evaluateAccess = useCallback(async (currentUser: User | null) => {
    setAccessReady(false);
    if (!currentUser) {
      setAccessConfig(null);
      setRole('unauthorized');
      setAccessReady(true);
      return;
    }

    if (!currentUser.emailVerified || !currentUser.email) {
      setAccessConfig(null);
      setRole('unauthorized');
      setAccessReady(true);
      return;
    }

    const email = currentUser.email.trim().toLowerCase();
    const isAdmin = email === BOOTSTRAP_ADMIN_EMAIL;

    try {
      const snap = await getDoc(doc(db, 'config', 'access'));
      if (!snap.exists()) {
        setAccessConfig(null);
        setRole(isAdmin ? 'setup_needed' : 'unauthorized');
        setAccessReady(true);
        return;
      }

      const data = snap.data() as AccessConfig;
      setAccessConfig({
        ownerEmail: (data.ownerEmail || '').toLowerCase(),
        viewerEmail: (data.viewerEmail || '').toLowerCase(),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      });

      if (email === (data.ownerEmail || '').toLowerCase()) {
        setRole('owner');
      } else if (email === (data.viewerEmail || '').toLowerCase()) {
        setRole('viewer');
      } else {
        setRole('unauthorized');
      }
    } catch (error) {
      if (isPermissionDeniedError(error)) {
        // Unauthorized third account cannot read /config/access — fail closed cleanly without leaking emails
        setAccessConfig(null);
        setRole('unauthorized');
      } else {
        console.error('Access check error:', error);
        setAccessConfig(null);
        setRole('unauthorized');
        setAuthError('Unable to verify private access right now. Please try again.');
      }
    } finally {
      setAccessReady(true);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAuthError(null);
      void evaluateAccess(nextUser);
    });
    return unsubscribe;
  }, [evaluateAccess]);

  const signIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setAuthError('Could not complete Google sign-in. Please allow pop-ups and try again.');
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
  }, []);

  const saveAccessConfig = useCallback(
    async (ownerEmailRaw: string, viewerEmailRaw: string) => {
      if (!user || !isBootstrapAdmin) {
        throw new Error('Only the setup account can update private access.');
      }
      const ownerEmail = ownerEmailRaw.trim().toLowerCase();
      const viewerEmail = viewerEmailRaw.trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(ownerEmail) || !emailRegex.test(viewerEmail)) {
        throw new Error('Please enter valid email addresses for both accounts.');
      }
      if (ownerEmail.length > 254 || viewerEmail.length > 254) {
        throw new Error('Email addresses must be 254 characters or fewer.');
      }

      const ref = doc(db, 'config', 'access');
      try {
        if (!accessConfig) {
          await setDoc(ref, {
            ownerEmail,
            viewerEmail,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            ownerEmail,
            viewerEmail,
            updatedAt: serverTimestamp(),
          });
        }
        await evaluateAccess(user);
      } catch (error) {
        handleFirestoreError(error, accessConfig ? OperationType.UPDATE : OperationType.CREATE, 'config/access');
      }
    },
    [user, isBootstrapAdmin, accessConfig, evaluateAccess]
  );

  const refreshAccess = useCallback(async () => {
    await evaluateAccess(user);
  }, [user, evaluateAccess]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        accessReady,
        role,
        accessConfig,
        isBootstrapAdmin,
        canEdit: role === 'owner',
        authError,
        signIn,
        signOut,
        saveAccessConfig,
        refreshAccess,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
