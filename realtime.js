const realtime = {
    supabase: null,
    presenceChannel: null,
    broadcastChannel: null,
    userId: null,
    username: null,
    isGuest: false,
    role: 'user',
    currentPresenceData: {},

    async init(supabaseClient, user) {
        if (!supabaseClient || !user) {
            return;
        }

        this.supabase = supabaseClient;
        this.userId = user.id;
        this.username = user.username;
        this.isGuest = window.auth.isGuest();
        this.role = user.role || 'user';

        const pathSegments = window.location.pathname.split('/').filter(Boolean);
        let currentPage = pathSegments[0] || 'home';
        if (currentPage === 'index.html') currentPage = 'home';

        this.currentPresenceData = {
            id: this.userId,
            username: this.username,
            is_guest: this.isGuest,
            role: this.role,
            joined_at: new Date().toISOString(),
            page: currentPage
        };

        this.setupBroadcast();
        await this.setupPresence();
    },

    setupPresence() {
        return new Promise(resolve => {
            if (this.presenceChannel) {
                this.supabase.removeChannel(this.presenceChannel);
            }

            this.presenceChannel = this.supabase.channel('vyla-presence', {
                config: {
                    presence: {
                        key: this.userId,
                    },
                },
            });

            const isAuthorized = !this.isGuest && ['admin', 'owner'].includes(this.role);

            this.presenceChannel.on('presence', { event: 'sync' }, () => {
                const presenceState = this.presenceChannel.presenceState();

                if (isAuthorized) {
                    if (window.adminHooks && typeof window.adminHooks.renderUserList === 'function') {
                        window.adminHooks.renderUserList(presenceState);
                    }
                }

                window.dispatchEvent(new CustomEvent('vyla-presence-sync', {
                    detail: {
                        onlineUsers: Object.keys(presenceState).length,
                        presenceState: presenceState
                    }
                }));
            });

            this.presenceChannel.on('presence', { event: 'join' }, ({ key, newPresences }) => {
                const presenceState = this.presenceChannel.presenceState();

                if (isAuthorized) {
                    if (window.adminHooks && typeof window.adminHooks.userJoined === 'function') {
                        newPresences.forEach(p => window.adminHooks.userJoined(p));
                    }
                }

                window.dispatchEvent(new CustomEvent('vyla-presence-sync', {
                    detail: {
                        onlineUsers: Object.keys(presenceState).length,
                        presenceState: presenceState,
                        event: 'join',
                        newPresences: newPresences
                    }
                }));

                window.dispatchEvent(new CustomEvent('vyla-status-pill-update', {
                    detail: { onlineUsers: Object.keys(presenceState).length }
                }));
            });

            this.presenceChannel.on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
                const presenceState = this.presenceChannel.presenceState();

                if (isAuthorized) {
                    if (window.adminHooks && typeof window.adminHooks.userLeft === 'function') {
                        leftPresences.forEach(p => window.adminHooks.userLeft(p));
                    }
                }

                window.dispatchEvent(new CustomEvent('vyla-presence-sync', {
                    detail: {
                        onlineUsers: Object.keys(presenceState).length,
                        presenceState: presenceState,
                        event: 'leave',
                        leftPresences: leftPresences
                    }
                }));

                window.dispatchEvent(new CustomEvent('vyla-status-pill-update', {
                    detail: { onlineUsers: Object.keys(presenceState).length }
                }));
            });

            this.presenceChannel.subscribe(async (status, err) => {
                if (err) {
                }
                if (status === 'SUBSCRIBED') {
                    await this.presenceChannel.track(this.currentPresenceData);

                    const presenceState = this.presenceChannel.presenceState();

                    if (isAuthorized) {
                        if (window.adminHooks && typeof window.adminHooks.renderUserList === 'function') {
                            window.adminHooks.renderUserList(presenceState);
                        }
                    }

                    window.dispatchEvent(new CustomEvent('vyla-presence-sync', {
                        detail: {
                            onlineUsers: Object.keys(presenceState).length,
                            presenceState: presenceState
                        }
                    }));

                    resolve();
                }
            });
        });
    },

    async updatePresenceState(newData) {
        if (!this.presenceChannel || this.presenceChannel.state !== 'joined') {
            return;
        }
        this.currentPresenceData = { ...this.currentPresenceData, ...newData };
        try {
            await this.presenceChannel.track(this.currentPresenceData);
        } catch { }

    },

    setupBroadcast() {
        if (this.broadcastChannel) {
            this.supabase.removeChannel(this.broadcastChannel);
        }

        this.broadcastChannel = this.supabase.channel('vyla-global');

        this.broadcastChannel
            .on('broadcast', { event: 'redirect' }, ({ payload }) => {
                const currentUser = window.auth.currentUser;
                if (currentUser && !['admin', 'owner'].includes(currentUser.role)) {
                    if (payload.targetUserIds && payload.targetUserIds.includes(currentUser.id)) {
                        window.location.href = payload.link;
                    }
                }
            })
            .on('broadcast', { event: 'announcement' }, ({ payload }) => {
                if (typeof window.showNotification === 'function') {
                    const currentUser = window.auth.currentUser;
                    if (currentUser && payload.targetUserIds && payload.targetUserIds.includes(currentUser.id)) {
                        window.showNotification(payload.message, 'action', 10000);
                    }
                }
            })
            .on('broadcast', { event: 'kick' }, ({ payload }) => {
                if (payload.userId === window.auth.currentUser?.id) {
                    if (typeof window.showNotification === 'function') {
                        showNotification("You have been disconnected by an administrator.", "error", 10000);
                    }
                    setTimeout(() => window.auth._forceLogout(), 2000);
                }
            })
            .on('broadcast', { event: 'role_update' }, ({ payload }) => {
                if (payload.targetUserId === window.auth.currentUser?.id) {
                    window.auth.currentUser.role = payload.newRole;
                    window.auth._persistSession();
                    window.auth.updateUIVisibility();
                    const message = payload.newRole === 'admin'
                        ? 'You have been granted Administrator privileges.'
                        : 'Your Administrator privileges have been revoked.';
                    showNotification(message, 'action', 10000);
                }
            })
            .on('broadcast', { event: 'reload' }, ({ payload }) => {
                const currentUser = window.auth.currentUser;
                if (currentUser) {
                    if (payload.targetUserIds && payload.targetUserIds.includes(currentUser.id)) {
                        if (typeof window.showNotification === 'function') {
                            showNotification("Reloading page by administrator request...", "action", 3000);
                        }
                        setTimeout(() => window.location.reload(), 1500);
                    }
                }
            })
            .on('broadcast', { event: 'maintenance_mode' }, ({ payload }) => {
                if (typeof window.updateMaintenanceBanner === 'function') {
                    window.updateMaintenanceBanner(
                        payload.active,
                        payload.message,
                        payload.type,
                        payload.mediaType || null,
                        payload.mediaUrl || null
                    );
                }
            })
            .on('broadcast', { event: 'hero_background_update' }, ({ payload }) => {
                const bg = document.querySelector('.hero-banner-background');
                if (bg && payload && payload.url) {
                    bg.style.backgroundImage = `url('${payload.url}')`;
                }
            })
            .on('broadcast', { event: 'support_background_update' }, ({ payload }) => {
                const supportImage = document.getElementById('support-image');
                if (supportImage && payload && payload.url) {
                    supportImage.src = payload.url;
                }
            })
            .subscribe();
    },

    async leave() {
        if (!this.supabase) return;

        if (this.presenceChannel) {
            await this.supabase.removeChannel(this.presenceChannel);
            this.presenceChannel = null;
        }

        if (this.broadcastChannel) {
            await this.supabase.removeChannel(this.broadcastChannel);
            this.broadcastChannel = null;
        }
    }
};

window.realtime = realtime;