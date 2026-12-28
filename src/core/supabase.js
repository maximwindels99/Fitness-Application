// ==========================================================================
// SUPABASE CLIENT
// ==========================================================================

import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';

// Lees de link uit een e-mail vóór Supabase de adresbalk opkuist
const hash = new URLSearchParams(location.hash.slice(1));
export const isPasswordRecovery = hash.get('type') === 'recovery';
export const linkError = hash.get('error_description');

export const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
