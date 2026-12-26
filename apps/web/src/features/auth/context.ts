import { createContext, useContext } from 'react';
import type { AuthSession } from '@el-flaco/contracts';
export type SessionView =
  AuthSession | { status: 'loading' } | { status: 'error'; message: string };
export const AuthContext = createContext<
  | {
      state: SessionView;
      refresh: () => Promise<AuthSession | null>;
      changed: () => Promise<AuthSession | null>;
    }
  | undefined
>(undefined);
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('El proveedor de sesión no está disponible.');
  return context;
}
