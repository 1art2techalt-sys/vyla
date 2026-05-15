let supabaseClientPromise = null;

function getSupabaseClient() {
    if (!supabaseClientPromise) {
        supabaseClientPromise = (async () => {
            try {
                const supabaseUrl = window.__SUPABASE_URL__ || (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_URL) || '';
                const supabaseAnonKey = window.__SUPABASE_ANON_KEY__ || (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_ANON_KEY) || '';

                if (!supabaseUrl || !supabaseAnonKey) {
                    console.error('Supabase configuration missing. Please set SUPABASE_URL and SUPABASE_ANON_KEY environment variables.');
                    window.supabaseConnectionError = true;
                    return null;
                }

                if (typeof supabaseUrl !== 'string' || !supabaseUrl.startsWith('http')) {
                    throw new Error(`Invalid Supabase URL: "${supabaseUrl}". Make sure SUPABASE_URL environment variable is set correctly.`);
                }
                if (typeof supabaseAnonKey !== 'string' || supabaseAnonKey.length < 50) {
                    throw new Error('Invalid Supabase Anon Key. Make sure SUPABASE_ANON_KEY environment variable is set correctly.');
                }

                if (!window.supabase || typeof window.supabase.createClient !== 'function') {
                    throw new Error("Supabase library (supabase-js) not found. Ensure its script tag loads before this script.");
                }

                const correctedSupabaseUrl = supabaseUrl.replace(/^http:/, 'https:');

                const client = window.supabase.createClient(correctedSupabaseUrl, supabaseAnonKey, {
                    auth: {
                        autoRefreshToken: true,
                        persistSession: true,
                        detectSessionInUrl: true
                    }
                });

                client.auth.onAuthStateChange((event, session) => {
                    if (event === "PASSWORD_RECOVERY") {
                        window.dispatchEvent(new CustomEvent('vyla-password-recovery'));
                        history.replaceState(null, '', window.location.pathname);
                    }
                });

                return client;

            } catch (error) {
                console.error('Failed to initialize Supabase client:', error);
                window.supabaseConnectionError = true;
                return null;
            }
        })();
    }

    return supabaseClientPromise;
}

window.getSupabaseClient = getSupabaseClient;