import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/**
 * .env dosyasında Supabase bilgileri yoksa uygulama demo modunda çalışır.
 * Uçtan uca testler EXPO_PUBLIC_FORCE_DEMO=1 ile gerçek veritabanına hiç dokunmadan çalışır.
 */
export const isSupabaseConfigured = Boolean(url && anonKey) && process.env.EXPO_PUBLIC_FORCE_DEMO !== '1';

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!, {
      auth: {
        storage: Platform.OS === 'web' ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web',
      },
    })
  : null;

export const PROOF_BUCKET = 'proofs';
