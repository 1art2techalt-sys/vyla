const auth = {
    supabase: null,
    currentUser: null,
    isGuestMode: false,
    session: null,
    refreshTokenPromise: null,
    confirmOverlay: null,
    confirmTitleEl: null,
    confirmMessageEl: null,
    confirmOkBtn: null,
    confirmCancelBtn: null,
    turnstileToken: null,
    turnstileWidgetId: null,
    isInitialized: false,

    _decodeJWT(token) {
        try {
            const base64Url = token.split('.')[1];
            const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
            const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => {
                return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
            }).join(''));
            return JSON.parse(jsonPayload);
        } catch (e) {
            console.error('Failed to decode JWT:', e);
            return null;
        }
    },

    _isTokenExpired() {
        if (!this.session?.access_token) {
            return true;
        }
        const payload = this._decodeJWT(this.session.access_token);
        if (!payload?.exp) {
            return true;
        }
        const buffer = 30 * 1000;
        const isExpired = Date.now() > (payload.exp * 1000 - buffer);
        return isExpired;
    },

    _persistSession() {
        if (this.currentUser && this.session) {
            const sessionData = { user: this.currentUser, session: this.session };
            localStorage.setItem('vyla_user_session', JSON.stringify(sessionData));
        } else {
            localStorage.removeItem('vyla_user_session');
        }
    },

    _persistGuestData() {
        if (this.isGuest() && this.currentUser) {
            const guestData = {
                id: this.currentUser.id,
                username: this.currentUser.username,
                favorites: this.currentUser.favorites || [],
                watchLater: this.currentUser.watchLater || [],
                watchProgress: this.currentUser.watchProgress || {},
                settings: this.currentUser.settings || {}
            };
            localStorage.setItem('vyla_guest_data', JSON.stringify(guestData));
        }
    },

    async init() {
        if (this.isInitialized) {
            return;
        }
        this.isInitialized = true;

        const sessionDataString = localStorage.getItem('vyla_user_session');
        const isGuest = localStorage.getItem('vyla_guest_mode') === 'true';
        let hasExistingSession = false;

        if (sessionDataString) {
            try {
                const sessionData = JSON.parse(sessionDataString);
                if (sessionData.user && sessionData.session?.access_token) {
                    hasExistingSession = true;
                }
            } catch (e) {
            }
        }

        const loginBtn = document.getElementById('nav-login-btn');
        if (loginBtn && !hasExistingSession) {
            loginBtn.classList.add('skeleton-loading');
            loginBtn.classList.remove('hidden');
        }

        window.addEventListener('storage', (event) => {
            if (event.key === 'vyla_user_session' && !event.newValue) {
                this._forceLogout();
            }
        });

        this.supabase = await window.getSupabaseClient();
        if (!this.supabase) {
        }

        const overlayHTML = `
        <div id="custom-confirm-overlay" class="custom-confirm-overlay">
            <div class="custom-confirm-box">
                <h3 id="custom-confirm-title">Are you sure?</h3>
                <p id="custom-confirm-message">This action cannot be undone.</p>
                <div class="custom-confirm-actions">
                    <button id="custom-confirm-cancel-btn" class="cta-button outline">Cancel</button>
                    <button id="custom-confirm-ok-btn" class="cta-button">OK</button>
                </div>
            </div>
        </div>`;
        if (!document.getElementById('custom-confirm-overlay')) {
            document.body.insertAdjacentHTML('beforeend', overlayHTML);
        }

        this.confirmOverlay = document.getElementById('custom-confirm-overlay');
        this.confirmTitleEl = document.getElementById('custom-confirm-title');
        this.confirmMessageEl = document.getElementById('custom-confirm-message');
        this.confirmOkBtn = document.getElementById('custom-confirm-ok-btn');
        this.confirmCancelBtn = document.getElementById('custom-confirm-cancel-btn');

        document.getElementById('guest-btn')?.addEventListener('click', () => this.enterGuestMode());
        document.getElementById('logout-btn')?.addEventListener('click', () => this.logout());
        document.getElementById('nav-login-btn')?.addEventListener('click', () => this.showLoginModal());

        window.onTurnstileSuccess = (token) => {
            this.turnstileToken = token;
        };

        await this.checkSession();

        if (this.currentUser) {
            await this.handleLoginSuccess();
        } else {
            this.isGuestMode = true;
            let guestId = localStorage.getItem('vyla_guest_id');
            if (!guestId) {
                guestId = 'guest_' + Math.random().toString(36).substring(2, 11);
                localStorage.setItem('vyla_guest_id', guestId);
            }
            localStorage.setItem('vyla_guest_mode', 'true');

            const guestDataString = localStorage.getItem('vyla_guest_data');
            if (guestDataString) {
                try {
                    const guestData = JSON.parse(guestDataString);
                    this.currentUser = {
                        id: guestId,
                        username: 'Guest',
                        favorites: guestData.favorites || [],
                        watchLater: guestData.watchLater || [],
                        watchProgress: guestData.watchProgress || {},
                        settings: guestData.settings || {}
                    };
                } catch (e) {
                    this.currentUser = {
                        id: guestId,
                        username: 'Guest',
                        favorites: [],
                        watchLater: [],
                        watchProgress: {},
                        settings: {}
                    };
                }
            } else {
                this.currentUser = {
                    id: guestId,
                    username: 'Guest',
                    favorites: [],
                    watchLater: [],
                    watchProgress: {},
                    settings: {}
                };
            }

            this.session = null;
            this.updateUIVisibility();

            if (typeof window.updateNavbarAvatar === 'function') {
                window.updateNavbarAvatar();
            }
        }
    },

    async login(emailOrUsername, password) {

        try {
            if (!this.supabase) {
                throw new Error('Supabase client not initialized');
            }

            let email = emailOrUsername;
            if (!emailOrUsername.includes('@')) {

                const { data: profileData, error: profileError } = await this.supabase
                    .from('profiles')
                    .select('id')
                    .ilike('username', emailOrUsername)
                    .single();

                if (profileError || !profileData) {
                    throw new Error(`Username "${emailOrUsername}" not found.`);
                }

                email = `${emailOrUsername.toLowerCase()}@vyla.vercel.app`;
            }

            const { data, error } = await this.supabase.auth.signInWithPassword({
                email,
                password
            });

            if (error) {
                throw new Error(error.message || 'Login failed.');
            }

            if (!data.user || !data.session) {
                throw new Error('No user or session returned from login');
            }

            const { data: profile, error: profileError } = await this.supabase
                .from('profiles')
                .select('username, role, avatar_url, settings')
                .eq('id', data.user.id)
                .single();

            if (profileError) {
                console.warn('Could not fetch profile:', profileError);
            }

            this.currentUser = {
                id: data.user.id,
                email: data.user.email,
                username: profile?.username || data.user.user_metadata?.username || 'User',
                role: profile?.role || 'user',
                avatar_url: profile?.avatar_url || null,
                favorites: [],
                watchLater: [],
                watchProgress: {},
                settings: profile?.settings || {}
            };
            this.session = data.session;

            this._persistSession();

            await this.handleLoginSuccess();
        } catch (error) {

            this.currentUser = null;
            this.session = null;
            throw error;
        }
    },

    _diagnoseTurnstileFailure() {
        if (!navigator.onLine) {
            console.error('Diagnosis: Offline.');
            return 'You appear to be offline. Please check your internet connection to complete the Captcha.';
        }
        if (typeof turnstile === 'undefined') {
            console.error('Diagnosis: Turnstile script not loaded.');
            return 'The Captcha service script failed to load. This is often caused by an ad-blocker or network firewall blocking Cloudflare. Please check your settings and refresh.';
        }
        const widgetEl = document.getElementById('turnstile-widget-container');
        if (!widgetEl) {
            console.error('Diagnosis: Turnstile widget container not found in the DOM.');
            return 'The Captcha component failed to render on the page. Please refresh and try again. If the problem persists, check for ad-blockers or contact support.';
        }
        if (!this.turnstileWidgetId) {
            console.error('Diagnosis: Widget container exists but render ID is missing. Attempting re-render.');
            return 'The Captcha did not initialize correctly. Please close this modal, reopen it, and try again.';
        }
        return 'Captcha verification is still pending. Please complete the Captcha before signing up.';
    },

    async signup(username, password) {
        if (this.isSubmitting) return;
        this.isSubmitting = true;

        const isLocalhost = ['localhost', '127.0.0.1'].includes(window.location.hostname);

        if (!isLocalhost && !this.turnstileToken) {
            this.isSubmitting = false;
            const errorMessage = this._diagnoseTurnstileFailure();
            throw new Error(errorMessage);
        }

        try {
            if (!this.supabase) {
                throw new Error('Supabase client not initialized');
            }

            const email = `${username.toLowerCase()}@vyla.vercel.app`;

            const { data, error } = await this.supabase.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        username: username,
                        turnstileToken: this.turnstileToken || ''
                    }
                }
            });

            if (error) {
                throw new Error(error.message || 'Signup failed.');
            }

            if (!data.user) {
                throw new Error('No user returned from signup');
            }

            showNotification("Account created! Enjoy!", "success");

            await this.login(email, password);
        } catch (error) {
            throw error;
        } finally {
            if (typeof turnstile !== 'undefined' && this.turnstileWidgetId) {
                try { turnstile.reset(this.turnstileWidgetId); } catch (e) { }
            }
            this.turnstileToken = null;
            this.isSubmitting = false;
        }
    },

    async _forceLogout() {
        if (this.supabase && this.session) {
            try {
                await this.supabase.auth.signOut();
            } catch (e) {
                console.warn('Error signing out from Supabase:', e);
            }
        }

        document.body.classList.add('logging-out');
        localStorage.removeItem('vyla_user_session');
        localStorage.removeItem('vyla_guest_mode');
        localStorage.removeItem('vyla_guest_id');
        this.currentUser = null;
        this.session = null;
        window.location.href = '/';
    },

    async logout() {
        const userConfirmed = await this.showCustomConfirm({
            title: 'Confirm Logout',
            message: 'Are you sure you want to log out?',
            okText: 'Logout',
            isDestructive: true
        });

        if (userConfirmed) {
            await this._forceLogout();

            if (typeof window.updateNavbarAvatar === 'function') {
                window.updateNavbarAvatar();
            }
        }
    },

    showCustomConfirm({
        title = 'Are you sure?',
        message = 'This action cannot be undone.',
        okText = 'OK',
        cancelText = 'Cancel',
        isDestructive = false
    }) {
        return new Promise((resolve, reject) => {
            if (!this.confirmOverlay || !this.confirmTitleEl || !this.confirmMessageEl || !this.confirmOkBtn || !this.confirmCancelBtn) {
                const errorMsg = "Custom confirm modal elements were not found during initialization.";
                console.error(errorMsg);
                reject(new Error(errorMsg));
                return;
            }

            this.confirmTitleEl.textContent = title;
            this.confirmMessageEl.textContent = message;
            this.confirmOkBtn.textContent = okText;
            this.confirmCancelBtn.textContent = cancelText;
            this.confirmOkBtn.classList.toggle('destructive', isDestructive);

            this.confirmCancelBtn.style.display = cancelText === null || cancelText === undefined ? 'none' : '';

            const cleanup = (result) => {
                this.confirmOverlay.classList.remove('visible');
                const newOkBtn = this.confirmOkBtn.cloneNode(true);
                this.confirmOkBtn.parentNode.replaceChild(newOkBtn, this.confirmOkBtn);
                this.confirmOkBtn = newOkBtn;

                const newCancelBtn = this.confirmCancelBtn.cloneNode(true);
                this.confirmCancelBtn.parentNode.replaceChild(newCancelBtn, this.confirmCancelBtn);
                this.confirmCancelBtn = newCancelBtn;

                resolve(result);
            };

            const handleOk = () => cleanup(true);
            const handleCancel = () => cleanup(false);

            this.confirmOkBtn.addEventListener('click', handleOk, { once: true });
            this.confirmCancelBtn.addEventListener('click', handleCancel, { once: true });

            this.confirmOverlay.classList.add('visible');
        });
    },

    async checkSession() {
        if (window.location.hash && window.location.hash.includes('access_token') && this.supabase) {
            try {
                const params = new URLSearchParams(window.location.hash.substring(1));
                const access_token = params.get('access_token');
                const refresh_token = params.get('refresh_token');
                if (access_token && refresh_token) {
                    const { data, error } = await this.supabase.auth.setSession({ access_token, refresh_token });
                    if (!error && data.session) {
                        const { data: profile } = await this.supabase.from('profiles').select('username, role, settings').eq('id', data.user.id).single();
                        this.currentUser = {
                            id: data.user.id,
                            username: profile?.username || data.user.user_metadata?.username || 'User',
                            role: profile?.role || 'user',
                            favorites: [],
                            watchLater: [],
                            watchProgress: {},
                            settings: profile?.settings || {}
                        };
                        this.session = data.session;
                        this._persistSession();
                        window.history.replaceState(null, '', window.location.pathname);
                        return;
                    }
                }
            } catch (e) {
                console.error('Error parsing session hash:', e);
            }
        }

        const sessionDataString = localStorage.getItem('vyla_user_session');
        const isGuest = localStorage.getItem('vyla_guest_mode') === 'true';
        let sessionData = null;

        if (sessionDataString) {
            try {
                sessionData = JSON.parse(sessionDataString);
                if (!sessionData.user || !sessionData.session?.access_token) {
                    throw new Error("Invalid session data");
                }
            } catch (e) {
                localStorage.removeItem('vyla_user_session');
                sessionData = null;
            }
        }

        if (sessionData) {
            this.currentUser = sessionData.user;
            this.session = sessionData.session;
            if (this._isTokenExpired()) {
                const refreshed = await this._refreshToken();
                if (!refreshed) {
                    this.currentUser = null;
                    this.session = null;
                }
            }
        } else if (isGuest) {
            this.isGuestMode = true;
            let guestId = localStorage.getItem('vyla_guest_id');
            if (!guestId) {
                guestId = 'guest_' + Math.random().toString(36).substring(2, 11);
                localStorage.setItem('vyla_guest_id', guestId);
            }
            this.currentUser = { id: guestId, username: 'Guest', favorites: [], watchLater: [], watchProgress: {}, settings: {} };
            this.session = null;
        } else {
            this.currentUser = null;
            this.session = null;
        }
    },

    async enterGuestMode() {
        this.isGuestMode = true;
        let guestId = localStorage.getItem('vyla_guest_id');
        if (!guestId) {
            guestId = 'guest_' + Math.random().toString(36).substring(2, 11);
            localStorage.setItem('vyla_guest_id', guestId);
        }
        localStorage.setItem('vyla_guest_mode', 'true');

        const guestDataString = localStorage.getItem('vyla_guest_data');
        if (guestDataString) {
            try {
                const guestData = JSON.parse(guestDataString);
                this.currentUser = {
                    id: guestId,
                    username: 'Guest',
                    favorites: guestData.favorites || [],
                    watchLater: guestData.watchLater || [],
                    watchProgress: guestData.watchProgress || {},
                    settings: guestData.settings || {}
                };
            } catch (e) {
                this.currentUser = { id: guestId, username: 'Guest', favorites: [], watchLater: [], watchProgress: {}, settings: {} };
            }
        } else {
            this.currentUser = { id: guestId, username: 'Guest', favorites: [], watchLater: [], watchProgress: {}, settings: {} };
        }

        this.session = null;

        await this.handleLoginSuccess();
    },

    isGuest() {
        if (this.session) {
            return false;
        }
        return this.isGuestMode || localStorage.getItem('vyla_guest_mode') === 'true';
    },

    async _refreshToken() {
        const sessionDataString = localStorage.getItem('vyla_user_session');
        if (sessionDataString) {
            try {
                const sessionData = JSON.parse(sessionDataString);
                if (sessionData.session && JSON.stringify(sessionData.session) !== JSON.stringify(this.session)) {
                    this.session = sessionData.session;
                    this.currentUser = sessionData.user;
                    if (!this._isTokenExpired()) {
                        return true;
                    }
                }
            } catch (e) {
                console.warn('Could not parse session data during refresh attempt:', e);
            }
        }

        if (!this.session?.refresh_token) {
            console.error("No refresh token available. Forcing logout.");
            await this._forceLogout();
            return false;
        }

        try {
            if (!this.supabase) {
                throw new Error('Supabase client not initialized');
            }

            const { data, error } = await this.supabase.auth.refreshSession({
                refresh_token: this.session.refresh_token
            });

            if (error || !data.session) {
                throw new Error(error?.message || "Token refresh failed.");
            }

            this.session = data.session;
            if (data.user) {
                this.currentUser = {
                    ...this.currentUser,
                    id: data.user.id,
                    email: data.user.email
                };
            }

            this._persistSession();
            return true;
        } catch (error) {
            console.error("%c[Auth] _refreshToken: FAILED:", 'color: red', error.message);
            if (error.message && (error.message.toLowerCase().includes('invalid') || error.message.toLowerCase().includes('expired'))) {
                showNotification("Your session has expired. Please log in again.", "error");
                await this._forceLogout();
            }
            return false;
        }
    },

    async _fetchAuth(endpoint, options = {}) {
        console.error(`_fetchAuth() called with endpoint: ${endpoint}. This method is deprecated. Use Supabase client directly.`, options);

        return {
            ok: false,
            json: async () => ({ message: `This admin command is deprecated and needs to be updated to use Supabase directly. Endpoint: ${endpoint}` }),
            status: 501,
            statusText: 'Not Implemented'
        };
    },

    async _updateUserRole(userId, role) {
        try {
            const { error } = await this.supabase
                .from('profiles')
                .update({ role: role })
                .eq('id', userId);

            if (error) {
                throw new Error(`Failed to update user role: ${error.message}`);
            }
            return { success: true, message: `User role updated to ${role}` };
        } catch (error) {
            return { success: false, message: error.message };
        }
    },

    getSetting(key, defaultValue = null) {
        if (this.currentUser && this.currentUser.settings && this.currentUser.settings[key] !== undefined) {
            return this.currentUser.settings[key];
        }

        if (!this.currentUser) {
            try {
                const sessionStr = localStorage.getItem('vyla_user_session');
                if (sessionStr) {
                    const sessionData = JSON.parse(sessionStr);
                    if (sessionData.user && sessionData.user.settings && sessionData.user.settings[key] !== undefined) {
                        return sessionData.user.settings[key];
                    }
                }
            } catch (e) { }
        }

        try {
            const local = localStorage.getItem(key);
            if (local !== null) return JSON.parse(local);
        } catch (e) { }

        return defaultValue;
    },

    _syncTimeout: null,

    async updateSetting(key, value) {
        if (this.isGuest()) {
            try {
                localStorage.setItem(key, JSON.stringify(value));
                if (!this.currentUser.settings) this.currentUser.settings = {};
                this.currentUser.settings[key] = value;
                this._persistGuestData();
            } catch (e) { }
            return;
        }

        if (this.currentUser) {
            if (!this.currentUser.settings) this.currentUser.settings = {};

            const currentVal = JSON.stringify(this.currentUser.settings[key]);
            const newVal = JSON.stringify(value);

            if (currentVal === newVal) {
                return;
            }

            this.currentUser.settings[key] = value;
            this._persistSession();

            if (!this.isGuest()) {
                try {
                    if (!this.supabase) {
                        throw new Error('Supabase client not initialized');
                    }

                    const { error } = await this.supabase
                        .from('profiles')
                        .update({ settings: this.currentUser.settings })
                        .eq('id', this.currentUser.id);

                    if (error) {
                        console.warn('Could not update settings in database:', error);
                    }
                } catch (e) {
                    console.warn('Error updating settings:', e);
                }
            }
        }
    },

    async _debouncedSyncListsAndHistory() {
        if (!this.currentUser) return;

        if (this.isGuest()) {
            this._persistGuestData();
            return;
        }

        if (!this.session) return;

        clearTimeout(this._syncTimeout);
        this._syncTimeout = setTimeout(async () => {
            try {
                if (!this.supabase) {
                    throw new Error('Supabase client not initialized');
                }

                const { error: settingsError } = await this.supabase
                    .from('profiles')
                    .update({ settings: this.currentUser.settings })
                    .eq('id', this.currentUser.id);

                if (settingsError) {
                    throw new Error(settingsError.message || 'Failed to sync user settings.');
                }

                await this.supabase
                    .from('favorites')
                    .delete()
                    .eq('user_id', this.currentUser.id);

                if (this.currentUser.favorites && this.currentUser.favorites.length > 0) {
                    const favoritesToInsert = this.currentUser.favorites.map(fav => ({
                        user_id: this.currentUser.id,
                        media_id: fav.id,
                        media_type: fav.type,
                        title: fav.title,
                        poster_path: fav.poster_path,
                        date_added: fav.dateAdded ? new Date(fav.dateAdded).toISOString() : new Date().toISOString()
                    }));

                    const { error: favoritesError } = await this.supabase
                        .from('favorites')
                        .insert(favoritesToInsert);

                    if (favoritesError) {
                        console.error('Failed to sync favorites:', favoritesError);
                        showNotification(`Failed to save favorites: ${favoritesError.message}`, 'error');
                    }
                }

            } catch (error) {
                console.error("Error in debounced sync:", error);
                showNotification(`Could not save changes: ${error.message}`, "error");
            }
        }, 10000);
    },

    async fetchUserData() {
        if (this.isGuest()) {
            const guestDataString = localStorage.getItem('vyla_guest_data');
            if (guestDataString) {
                try {
                    const guestData = JSON.parse(guestDataString);
                    this.currentUser.favorites = guestData.favorites || [];
                    this.currentUser.watchLater = guestData.watchLater || [];
                    this.currentUser.watchProgress = guestData.watchProgress || {};
                    this.currentUser.settings = guestData.settings || {};
                } catch (e) {
                    this.currentUser.favorites = [];
                    this.currentUser.watchLater = [];
                    this.currentUser.watchProgress = {};
                    this.currentUser.settings = {};
                }
            } else {
                this.currentUser.favorites = [];
                this.currentUser.watchLater = [];
                this.currentUser.watchProgress = {};
                this.currentUser.settings = {};
            }
            this._persistGuestData();
            return;
        }

        if (!this.currentUser || !this.session) {
            this._persistSession();
            return;
        }

        try {
            if (!this.supabase) {
                throw new Error('Supabase client not initialized');
            }

            const { data, error } = await this.supabase
                .from('profiles')
                .select('username, role, avatar_url, settings')
                .eq('id', this.currentUser.id)
                .single();


            if (error) {
                console.warn('Failed to fetch user data:', error);
                return;
            }

            if (data) {
                this.currentUser.username = data.username || this.currentUser.username;
                this.currentUser.role = data.role || 'user';

                let avatarUrl = data.avatar_url;
                if (!avatarUrl && data.settings && data.settings.avatar_url) {
                    avatarUrl = data.settings.avatar_url;
                }
                if (!avatarUrl) {
                    try {
                        const { data: { user } } = await this.supabase.auth.getUser();
                        avatarUrl = user?.user_metadata?.avatar_url || null;
                    } catch (error) {
                        console.warn('Failed to get user metadata:', error);
                        avatarUrl = null;
                    }
                }

                this.currentUser.avatar_url = avatarUrl || null;

                const serverSettings = data.settings || {};
                const localSettings = this.currentUser.settings || {};
                this.currentUser.settings = { ...localSettings, ...serverSettings };
            }

            const { data: favoritesData, error: favoritesError } = await this.supabase
                .from('favorites')
                .select('*')
                .eq('user_id', this.currentUser.id);

            const { data: allFavorites, error: allFavoritesError } = await this.supabase
                .from('favorites')
                .select('user_id')
                .limit(10);

            if (!favoritesError && favoritesData) {
                this.currentUser.favorites = favoritesData.map(item => ({
                    id: String(item.media_id),
                    type: item.media_type,
                    title: item.title,
                    poster_path: item.poster_path,
                    dateAdded: item.date_added ? new Date(item.date_added).getTime() : Date.now(),
                }));
            } else {
            }

            if (typeof window.updateNavbarAvatar === 'function') {
                window.updateNavbarAvatar();
            }

            const theme = this.currentUser.settings?.vyla_theme;
            if (theme && theme !== 'default') {
                localStorage.setItem('vyla_theme_cached', theme);
            } else {
                localStorage.removeItem('vyla_theme_cached');
            }

            this._persistSession();
            window.dispatchEvent(new CustomEvent('vyla-user-lists-updated'));

            const hamburgerBtn = document.getElementById('hamburgerBtn');
            const settingsAvatar = document.getElementById('settings-current-avatar');

            const finalAvatarUrl = this.currentUser.avatar_url || '/images/icon.png';

            if (settingsAvatar) settingsAvatar.src = finalAvatarUrl;

            if (hamburgerBtn) {
                if (this.currentUser.avatar_url) {
                    hamburgerBtn.classList.add('avatar-active');
                } else {
                    hamburgerBtn.classList.remove('avatar-active');
                }
            }

        } catch (error) {
            console.error("fetchUserData error:", error);
        }
    },

    async _syncListsAndHistoryImmediately(operationDescription = 'save changes') {
        if (!this.currentUser) return;

        if (this.isGuest()) {
            this._persistGuestData();
            return;
        }

        if (!this.session) return;

        clearTimeout(this._syncTimeout);

        try {
            if (!this.supabase) {
                throw new Error('Supabase client not initialized');
            }

            const { error: settingsError } = await this.supabase
                .from('profiles')
                .update({ settings: this.currentUser.settings })
                .eq('id', this.currentUser.id);

            if (settingsError) {
                throw new Error(settingsError.message || 'Failed to sync user settings.');
            }

            await this.supabase
                .from('favorites')
                .delete()
                .eq('user_id', this.currentUser.id);

            if (this.currentUser.favorites && this.currentUser.favorites.length > 0) {
                const favoritesToInsert = this.currentUser.favorites.map(fav => ({
                    user_id: this.currentUser.id,
                    media_id: fav.id,
                    media_type: fav.type,
                    title: fav.title,
                    poster_path: fav.poster_path,
                    date_added: fav.dateAdded ? new Date(fav.dateAdded).toISOString() : new Date().toISOString(),
                }));

                const { error: favoritesError } = await this.supabase
                    .from('favorites')
                    .insert(favoritesToInsert);

                if (favoritesError) {
                    console.error('Failed to sync favorites:', favoritesError);
                }
            }

        } catch (error) {
            console.error(`Error in immediate sync while trying to ${operationDescription}:`, error);
            showNotification(`Could not ${operationDescription}: ${error.message}`, "error");
        }
    },

    async syncUserLists(immediate = false) {
        if (!this.currentUser) return;

        if (this.isGuest()) {
            this._persistGuestData();
            return;
        }

        if (!this.session) return;

        this._persistSession();
        if (immediate) {
            await this._syncListsAndHistoryImmediately('update your lists');
        } else {
            this._debouncedSyncListsAndHistory();
        }
    },

    async syncWatchProgress(immediate = false) {
        if (!this.currentUser) return;

        if (this.isGuest()) {
            this._persistGuestData();
            return;
        }

        if (!this.session) return;

        this._persistSession();
        if (immediate) {
            await this._syncListsAndHistoryImmediately('save watch progress');
        } else {
            this._debouncedSyncListsAndHistory();
        }
    },

    async handleLoginSuccess() {
        this.isGuestMode = this.isGuest();
        if (!this.isGuest()) {
            localStorage.removeItem('vyla_guest_mode');
        }

        await this.fetchUserData();
        this.hideLoginModal();
        this.updateUIVisibility();

        if (typeof window.updateNavbarAvatar === 'function') {
            window.updateNavbarAvatar();
        }

        window.dispatchEvent(new CustomEvent('vyla-auth-ready'));
    },

    showLoginModal() {
        const modal = document.getElementById('login-modal-overlay');
        if (modal) {
            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
            if (typeof window.populateLoginBackground === 'function') {
                window.populateLoginBackground({ force: true });
            }
        }
    },

    hideLoginModal() {
        const modal = document.getElementById('login-modal-overlay');
        if (modal) modal.classList.remove('active');
        document.body.style.overflow = '';
    },

    setAuthMessage(message, type = 'error') {
        if (message && typeof window.showNotification === 'function') {
            window.showNotification(message, type, 6000);
        }
    },

    updateUIVisibility() {
        const user = this.currentUser;
        const isGuest = this.isGuest();
        const isSessionActive = !!user && !isGuest;

        const settingsFeedbackBtn = document.getElementById('settings-feedback-btn');
        if (settingsFeedbackBtn) {
            settingsFeedbackBtn.style.display = '';

            const hasSubmitted = this.getSetting('feedback_submitted', false);
            const isOwner = user && user.role === 'owner';

            if (hasSubmitted && !isOwner) {
                settingsFeedbackBtn.disabled = true;
                settingsFeedbackBtn.style.pointerEvents = 'none';
                settingsFeedbackBtn.style.opacity = '0.5';
                settingsFeedbackBtn.setAttribute('aria-label', 'Feedback already submitted');
            } else {
                settingsFeedbackBtn.disabled = false;
                settingsFeedbackBtn.style.pointerEvents = '';
                settingsFeedbackBtn.style.opacity = '1';
                settingsFeedbackBtn.setAttribute('aria-label', 'Send Feedback');
            }
        }

        const loginBtn = document.getElementById('nav-login-btn');
        if (loginBtn) {
            loginBtn.classList.toggle('hidden', !isGuest);
            loginBtn.classList.remove('skeleton-loading');
        }

        document.getElementById('login-signup-btn-mobile')?.classList.toggle('hidden', isSessionActive);

        document.querySelectorAll('a[data-page="history"], a[data-page="favorites"], a[data-page="watch-later"]')
            .forEach(link => link.classList.toggle('hidden', !user));

        const isAdmin = isSessionActive && user.role && ['admin', 'owner'].includes(user.role);
        document.querySelectorAll('a[data-page="admin"]')
            .forEach(link => link.classList.toggle('hidden', !isAdmin));

        const dropdownLoginSignupBtn = document.getElementById('login-signup-btn');
        if (dropdownLoginSignupBtn) {
            dropdownLoginSignupBtn.classList.toggle('hidden', isSessionActive);
        }


        const dropdownLogoutBtn = document.getElementById('logout-btn');
        if (dropdownLogoutBtn) {
            dropdownLogoutBtn.classList.toggle('hidden', !isSessionActive);
        }

        const desktopLoginBtn = document.getElementById('login-signup-btn-desktop');
        if (desktopLoginBtn) {
            desktopLoginBtn.classList.remove('skeleton-loading');
            desktopLoginBtn.classList.toggle('hidden', isSessionActive);
        }

        const desktopLogoutBtn = document.getElementById('logout-btn-desktop');
        if (desktopLogoutBtn) {
            desktopLogoutBtn.classList.remove('skeleton-loading');
            desktopLogoutBtn.classList.toggle('hidden', !isSessionActive);
        }

        const desktopSettingsBtn = document.getElementById('settings-btn-desktop');
        if (desktopSettingsBtn) {
            desktopSettingsBtn.classList.remove('skeleton-loading');
            desktopSettingsBtn.classList.remove('hidden');
        }
    },

    async compressImage(base64String, maxWidth = 200, maxHeight = 200, quality = 0.7) {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');

                let { width, height } = img;
                if (width > height) {
                    if (width > maxWidth) {
                        height *= maxWidth / width;
                        width = maxWidth;
                    }
                } else {
                    if (height > maxHeight) {
                        width *= maxHeight / height;
                        height = maxHeight;
                    }
                }

                canvas.width = width;
                canvas.height = height;

                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.src = base64String;
        });
    },

    async updateProfile(username, avatarUrl) {
        if (this.isGuest()) {
            throw new Error('Profile editing is not available in guest mode.');
        }

        if (!this.supabase || !this.currentUser) {
            throw new Error('Not authenticated');
        }

        try {
            const updateData = {};
            if (username && username !== this.currentUser.username) {
                updateData.username = username;
            }
            if (avatarUrl !== undefined) {
                if (avatarUrl.startsWith('data:image/')) {
                    try {
                        const compressedAvatar = await this.compressImage(avatarUrl);
                        updateData.avatar_url = compressedAvatar;
                    } catch (compressError) {
                        console.warn('Image compression failed, using original:', compressError);
                        updateData.avatar_url = avatarUrl;
                    }
                } else {
                    updateData.avatar_url = avatarUrl;
                }
            }

            if (Object.keys(updateData).length > 0) {
                const { data: currentProfile, error: readError } = await this.supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', this.currentUser.id)
                    .single();

                const { data: sessionData, error: sessionError } = await this.supabase.auth.getSession();

                if (!sessionData?.session) {
                    throw new Error('No valid authentication session. Please log in again.');
                }

                const { data: userData, error: userError } = await this.supabase.auth.getUser();

                const { data, error } = await this.supabase
                    .from('profiles')
                    .update(updateData)
                    .eq('id', userData?.user?.id || this.currentUser.id)
                    .select();


                if (error) {
                    throw new Error(`Failed to update profile: ${error.message}`);
                }

                if (username) this.currentUser.username = username;
                if (avatarUrl !== undefined) this.currentUser.avatar_url = avatarUrl;

                if (avatarUrl !== undefined) {
                    await this.supabase.auth.updateUser({
                        data: { avatar_url: avatarUrl }
                    });
                }

                this._persistSession();
            }

            return { success: true };
        } catch (error) {
            console.error('Error updating profile:', error);
            throw error;
        }
    },

    async _fetchAndApplyDiscordProfile() {
        return;
    }
};
window.auth = auth;