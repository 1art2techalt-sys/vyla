(function () {
    let supabaseUrl = window.__SUPABASE_URL__;
    let supabaseAnonKey = window.__SUPABASE_ANON_KEY__;

    if (!supabaseUrl) {
        supabaseUrl = typeof process !== 'undefined' && process.env?.VITE_SUPABASE_URL;
    }
    if (!supabaseAnonKey) {
        supabaseAnonKey = typeof process !== 'undefined' && process.env?.VITE_SUPABASE_ANON_KEY;
    }

    if (!supabaseUrl) {
        supabaseUrl = 'https://mtvnfbvutrcjjwfbxsck.supabase.co/';
    }
    if (!supabaseAnonKey) {
        supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im10dm5mYnZ1dHJjamp3ZmJ4c2NrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTQ3ODAwNTAsImV4cCI6MjA3MDM1NjA1MH0.aRnDfjcfYLdbODxwzdPLwOTrG2-YNjCgDVyhl1U3qiw';
    }

    window.__SUPABASE_URL__ = supabaseUrl || '';
    window.__SUPABASE_ANON_KEY__ = supabaseAnonKey || '';
})();
