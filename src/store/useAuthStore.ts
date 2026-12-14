import { supabase } from '@/lib/supabase';
import { Session, User } from '@supabase/supabase-js';
import { create } from 'zustand';

interface AuthState {
  session: Session | null;
  user: User | null;
  role: string | null;
  profile: any | null;
  isLoading: boolean;
  isVerifying: boolean;
  setIsVerifying: (value: boolean) => void;
  getIsProfileIncomplete: () => boolean;
  initialize: () => Promise<void>;
  signOut: () => Promise<void>;
}

let authSubscription: ReturnType<typeof supabase.auth.onAuthStateChange>['data']['subscription'] | null = null;

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: null,
  role: null,
  profile: null,
  isLoading: true,
  isVerifying: false,
  setIsVerifying: (value: boolean) => set({ isVerifying: value }),

  getIsProfileIncomplete: () => {
    const { profile } = get();
    return !!profile && (!profile.nrc || !profile.postal_code || !profile.gender);
  },

  signOut: async () => {
    await supabase.auth.signOut();
    set({ session: null, user: null, role: null, profile: null });
  },

  initialize: async () => {
    const { data: { session } } = await supabase.auth.getSession();

    let initialProfile = null;
    let initialRole = null;
    if (session?.user) {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();
      initialProfile = data;
      initialRole = initialProfile?.role || null;
    }

    set({
      session,
      user: session?.user ?? null,
      profile: initialProfile,
      role: initialRole,
      isLoading: false,
    });

    if (authSubscription) return;
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (get().isVerifying && event !== 'SIGNED_OUT') return;
      if (event === 'SIGNED_OUT' || !nextSession?.user) {
        set({ session: null, user: null, role: null, profile: null });
        return;
      }

      set({ session: nextSession, user: nextSession.user });
      if (get().profile?.id === nextSession.user.id) return;

      void Promise.resolve().then(async () => {
        const { data: profile } = await supabase.from('profiles').select('*')
          .eq('id', nextSession.user.id).maybeSingle();
        set({ role: profile?.role ?? null, profile: profile ?? null });
      });
    });
    authSubscription = data.subscription;
  },
}));
