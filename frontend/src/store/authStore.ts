import { create } from 'zustand';

const TOKEN_KEY = 'aitrend.session';

export type AuthUser = {
  id: string;
  email: string | null;
  name: string | null;
  picture: string | null;
  isAdmin: boolean;
  isPro: boolean;
  proUntil?: string | null;
};

type AuthState = {
  user: AuthUser | null;
  token: string | null;
  ready: boolean;
  setSession: (token: string, user: AuthUser) => void;
  clear: () => void;
  setReady: (v: boolean) => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null,
  ready: false,
  setSession: (token, user) => {
    localStorage.setItem(TOKEN_KEY, token);
    set({ token, user });
  },
  clear: () => {
    localStorage.removeItem(TOKEN_KEY);
    set({ token: null, user: null });
  },
  setReady: (v) => set({ ready: v }),
}));

export function getAuthHeader(): Record<string, string> {
  const t = useAuthStore.getState().token;
  return t ? { Authorization: `Bearer ${t}` } : {};
}
