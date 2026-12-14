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
    return !!profile && (!profile.nrc || !profile.postal_code);
  },

  signOut: async () => {
    await supabase.auth.signOut();
    set({ session: null, user: null, role: null, profile: null });
  },

  initialize: async () => {
    set({ isLoading: true });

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

    supabase.auth.onAuthStateChange(async (event, session) => {
      if (get().isVerifying) {
        console.log('Auth Event Ignored (Silent Mode):', event);
        return;
      }

      console.log('Auth Event:', event);

      if (event === 'SIGNED_OUT') {
        set({ session: null, user: null, role: null, profile: null });
        return;
      }

      set({ session, user: session?.user ?? null });

      if (session?.user) {
        const currentProfile = get().profile;
        if (!currentProfile || currentProfile.id !== session.user.id) {
          setTimeout(async () => {
            const { data: profile, error } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', session.user.id)
              .single();

            if (error) {
              console.log('Failed to fetch profile during auth change:', error.message);
            }
            set({ role: profile?.role || null, profile: profile || {} });
          }, 0);
        }
      }
    });
  },
}));
