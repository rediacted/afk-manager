// Public browser configuration for AFK Manager.
// These values are safe to ship to the browser. Never put a Supabase service_role
// key, runner secret, or Microsoft credential in this file.

export const SUPABASE_URL = "https://luckkaurfnawrqukvvtz.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_ji2NRUqcga__Z79GzrkynQ_wj6e-VNR";

// URL of your always-on cloud runner. This repository points at the Railway runner
// https://afk-manager-runner-production.up.railway.app. Change it for your own runner,
// or leave it empty to use the same origin that serves this page. Users can also
// override it in Settings.
export const RUNNER_URL = "https://afk-manager-runner-production.up.railway.app";
