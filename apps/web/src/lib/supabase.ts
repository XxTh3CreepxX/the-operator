import { createClient } from "@supabase/supabase-js";

// Publishable values: designed to be public. Access control lives in Postgres RLS.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://mrtbqrddlcwbelvqqdxs.supabase.co";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_MfmahygiFL3NwmAIyEVxTQ_FuyHs0RN";

export const supabase = createClient(url, key);
