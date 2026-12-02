import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://tovonkgzgzmhbdbgneae.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRvdm9ua2d6Z3ptaGJkYmduZWFlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyMTQyODgsImV4cCI6MjExMTc5MDI4OH0.lLA7BJv840FVpnpg7yJyQr2VwYjwHoFd08MroaP5WgE';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});