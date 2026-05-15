function setupAdminPage() {
    if (window.adminPageInitialized) return;
    window.adminPageInitialized = true;

    const terminalOutput = document.getElementById('terminal-output');
    const terminalInput = document.getElementById('terminal-input');
    const inputTextEl = document.getElementById('input-text');
    const terminalInputLine = document.querySelector('.terminal-input-line');
    const commandHistory = [];
    let historyIndex = -1;
    let presenceState = {};
    const announcedUsers = new Set();
    const disconnectTimeouts = new Map();
    let verbosePresenceLogging = false;
    let isAwaitingConfirmation = false;
    let confirmationCallback = null;
    let isAwaitingSelection = false;
    let selectionCallback = null;
    if (!terminalOutput || !terminalInput) return;

    async function sendAdminBroadcast(event, payload) {
        const currentUser = window.auth.currentUser;
        if (!currentUser || !['admin', 'owner'].includes(currentUser.role)) {
            printToTerminal(`CLIENT-SIDE ERROR: Your user role ('${currentUser?.role || 'guest'}') is not authorized to perform this action.`, 'error');
            return false;
        }
        try {
            const broadcastChannel = window.realtime?.broadcastChannel;
            if (!broadcastChannel) {
                throw new Error('Broadcast channel not available');
            }

            await broadcastChannel.send({
                type: 'broadcast',
                event: event,
                payload: payload
            });

            return true;
        } catch (error) {
            printToTerminal(`ERROR: ${error.message}`, 'error');
            return false;
        }
    }

    function printToTerminal(message, type = 'response') {
        const line = document.createElement('div');
        line.className = `terminal-line ${type}`;
        line.innerHTML = message;
        terminalOutput.appendChild(line);
        terminalOutput.scrollTop = terminalOutput.scrollHeight;
    }

    function printCommand(command) {
        const line = document.createElement('div');
        line.className = 'terminal-line command';
        line.innerHTML = `<span class="prompt">VylaAdmin:~$&nbsp;</span>${command.replace(/</g, "&lt;").replace(/>/g, "&gt;")}`;
        terminalOutput.appendChild(line);
    }

    function getUniqueUsers(excludeAdmins = false, excludeGuests = false) {
        const allConnections = Object.values(presenceState).flat();
        const uniqueUsersMap = new Map();
        const oneMinuteAgo = new Date(Date.now() - 1 * 60 * 1000);

        allConnections.forEach(user => {
            const joinedAt = new Date(user.joined_at || user.created_at);
            if (joinedAt > oneMinuteAgo) {
                if (!uniqueUsersMap.has(user.id)) uniqueUsersMap.set(user.id, user);
            }
        });

        let users = Array.from(uniqueUsersMap.values());
        const adminUser = window.auth.currentUser;
        if (excludeAdmins && adminUser) {
            users = users.filter(u => u.id !== adminUser.id);
        }
        if (excludeGuests) {
            users = users.filter(u => !u.is_guest);
        }
        return users;
    }

    function findUserIdsByArgs(args) {
        const allUsers = getUniqueUsers();
        const cleanedArgs = args.map(arg => arg.replace(/^"|"$/g, '').toLowerCase());

        if (cleanedArgs.length === 0 || (cleanedArgs.length === 1 && cleanedArgs[0] === 'all')) {
            const adminId = window.auth.currentUser?.id;
            const userIds = allUsers.map(u => u.id).filter(id => id !== adminId);
            return {
                foundIds: userIds,
                ambiguous: new Map(),
                notFound: [],
            };
        }

        const foundIds = new Set();
        const ambiguous = new Map();
        const notFound = new Set(cleanedArgs);

        cleanedArgs.forEach(arg => {
            const matches = allUsers.filter(user =>
                (user.username || '').toLowerCase().includes(arg) || user.id.startsWith(arg)
            );

            if (matches.length > 0) {
                notFound.delete(arg);
            }

            if (matches.length === 1) {
                foundIds.add(matches[0].id);
            } else if (matches.length > 1) {
                ambiguous.set(arg, matches);
            }
        });

        return {
            foundIds: Array.from(foundIds),
            ambiguous,
            notFound: Array.from(notFound),
        };
    }

    async function findUserInDatabase(username) {
        try {
            const { data: profile, error } = await window.auth.supabase
                .from('profiles')
                .select('*')
                .eq('username', username)
                .single();

            if (error) {
                if (error.code === 'PGRST116') return null;
                throw new Error(error.message);
            }

            return profile;
        } catch (error) {
            printToTerminal(`ERROR checking database: ${error.message}`, 'error');
            return null;
        }
    }

    async function findUsersInDatabase(usernameQuery) {
        try {
            const { data: users, error } = await window.auth.supabase
                .from('profiles')
                .select('*')
                .ilike('username', `%${usernameQuery}%`)
                .limit(10);

            if (error) {
                throw new Error(`Failed to search users: ${error.message}`);
            }

            return users || [];
        } catch (error) {
            printToTerminal(`ERROR checking database: ${error.message}`, 'error');
            return [];
        }
    }

    async function findDatabaseUserAndExecute(args, commandName, singleTargetCallback) {
        if (args.length === 0) {
            printToTerminal(`Please specify a username.`, 'error');
            return printUsage(commandName);
        }
        const query = args.join(' ');
        const dbUsers = await findUsersInDatabase(query);

        if (dbUsers.length === 0) {
            printToTerminal(`User matching "${query}" not found in the database.`, 'error');
            return;
        }

        if (dbUsers.length === 1) {
            await singleTargetCallback(dbUsers[0]);
            return;
        }

        let choiceText = 'Ambiguous user found. Please select from the following:<br>';
        dbUsers.forEach((user, index) => {
            const isOnline = getUniqueUsers().some(u => u.id === user.id);
            choiceText += `${(index + 1).toString().padEnd(3).replace(/ /g, '&nbsp;')} ${user.username.padEnd(20).replace(/ /g, '&nbsp;')} (${user.id.substring(0, 8)}...) ${isOnline ? '(Online)' : '(Offline)'}<br>`;
        });
        printToTerminal(choiceText);
        printToTerminal('Enter a number to select, or "cancel" to abort.', 'info');

        isAwaitingSelection = true;
        selectionCallback = async (input) => {
            isAwaitingSelection = false;
            selectionCallback = null;
            const trimmedInput = input.toLowerCase().trim();
            if (!trimmedInput || trimmedInput === 'cancel') {
                printToTerminal('Operation cancelled.', 'info');
                return;
            }
            const selectedIndex = parseInt(trimmedInput, 10);
            if (isNaN(selectedIndex) || selectedIndex <= 0 || selectedIndex > dbUsers.length) {
                printToTerminal('Invalid selection. Operation cancelled.', 'error');
                return;
            }
            await singleTargetCallback(dbUsers[selectedIndex - 1]);
        };
    }

    function handleAmbiguousUsers(ambiguous, foundIds, commandCallback) {
        const selectionPool = new Map();
        ambiguous.forEach(users => {
            users.forEach(user => selectionPool.set(user.id, user));
        });
        const choices = Array.from(selectionPool.values());

        let choiceText = 'Ambiguous target(s) found. Please select from the following:<br>';
        choices.forEach((user, index) => {
            choiceText += `${(index + 1).toString().padEnd(3).replace(/ /g, '&nbsp;')} ${user.username.padEnd(20).replace(/ /g, '&nbsp;')} (${user.id})<br>`;
        });
        printToTerminal(choiceText);
        printToTerminal('Enter number(s) to target (e.g., 1 or 1,2), or "all" for all listed.', 'info');

        isAwaitingSelection = true;
        selectionCallback = (input) => {
            isAwaitingSelection = false;
            selectionCallback = null;

            const inputLower = input.toLowerCase().trim();
            let selectedIndices;

            if (inputLower === 'all') {
                selectedIndices = choices.map((_, i) => i + 1);
            } else {
                selectedIndices = input.split(/[, ]+/).map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
            }

            const validSelections = selectedIndices.filter(n => n > 0 && n <= choices.length);

            if (validSelections.length === 0 && inputLower !== 'all') {
                printToTerminal('Invalid selection. Operation cancelled.', 'error');
                return;
            }

            const selectedIds = validSelections.map(n => choices[n - 1].id);
            const finalIds = [...new Set([...foundIds, ...selectedIds])];

            commandCallback(finalIds);
        };
    }

    function promptForConfirmation(message, onConfirm) {
        const promptText = message ? `${message} (y/n)` : '(y/n)';
        printToTerminal(promptText.replace(/ /g, '&nbsp;'), 'info');
        isAwaitingConfirmation = true;
        confirmationCallback = (response) => {
            if (response.toLowerCase() === 'y' || response.toLowerCase() === 'yes') {
                onConfirm();
            } else {
                printToTerminal('Operation cancelled.', 'info');
            }
            isAwaitingConfirmation = false;
            confirmationCallback = null;
        };
    }

    function printUsage(commandName) {
        const cmd = commands[commandName] || Object.values(commands).find(c => c.aliases?.includes(commandName));
        if (cmd && cmd.usage && cmd.description) {
            printToTerminal(`Usage: ${cmd.usage}<br>> ${cmd.description}`.replace(/ /g, '&nbsp;'), 'error');
        } else {
            printToTerminal(`Invalid command or missing usage info: ${commandName}`, 'error');
        }
    }

    const commands = {
        help: {
            description: 'Shows this list of commands.',
            usage: 'help',
            aliases: ['commands'],
            execute: () => {
                let helpText = 'Available commands:<br>';
                const commandList = Object.keys(commands).sort();
                const maxCmdLength = Math.max(...commandList.map(cmd => cmd.length));

                commandList.forEach(cmd => {
                    if (commands[cmd].description) {
                        const commandName = cmd.padEnd(maxCmdLength + 4).replace(/ /g, '&nbsp;');
                        helpText += `<span class="help-command">${commandName}</span> ${commands[cmd].description}<br>`;
                    }
                });
                printToTerminal(helpText);
            }
        },
        clear: { description: 'Clears the terminal screen.', usage: 'clear', aliases: ['cls'], execute: () => { terminalOutput.innerHTML = ''; } },
        motd: { description: 'Displays the message of the day.', usage: 'motd', execute: () => { terminalOutput.innerHTML = ''; showBootSequence(true); } },
        whoami: { description: 'Displays your admin user info.', usage: 'whoami', execute: () => { const u = window.auth.currentUser; printToTerminal(u ? `${u.username} (role: ${u.role})` : 'Unknown', 'info'); } },
        verbose: {
            description: 'Toggles verbose logging for user connect/disconnect messages.', usage: 'verbose [on|off]',
            execute: (args) => {
                if (args.length === 0) {
                    verbosePresenceLogging = !verbosePresenceLogging;
                } else {
                    const arg = args[0].toLowerCase();
                    if (arg === 'on' || arg === 'true' || arg === '1') {
                        verbosePresenceLogging = true;
                    } else if (arg === 'off' || arg === 'false' || arg === '0') {
                        verbosePresenceLogging = false;
                    } else {
                        return printToTerminal('Usage: verbose [on|off]', 'error');
                    }
                }
                printToTerminal(`Verbose presence logging: ${verbosePresenceLogging ? 'ON' : 'OFF'}`, 'info');
            }
        },
        users: {
            description: 'Lists all currently active users.', usage: 'users',
            execute: () => {
                function formatDuration(isoString) {
                    if (!isoString) return 'N/A';
                    const joinedDate = new Date(isoString);
                    const now = new Date();
                    const diffMs = now - joinedDate;

                    const diffSecs = Math.floor(diffMs / 1000);
                    const diffMins = Math.floor(diffSecs / 60);
                    const diffHours = Math.floor(diffMins / 60);

                    if (diffSecs < 60) return `${diffSecs}s`;
                    if (diffMins < 60) return `${diffMins}m`;
                    if (diffHours < 24) return `${diffHours}h`;
                    return `${Math.floor(diffHours / 24)}d`;
                }

                const users = getUniqueUsers();
                if (users.length === 0) return printToTerminal('No users currently active.', 'info');
                printToTerminal(`Active users: ${users.length}`, 'info');
                users.sort((a, b) => new Date(a.joined_at) - new Date(b.joined_at));
                let userTable = 'Username'.padEnd(20) + 'Location'.padEnd(45) + 'Status'.padEnd(10) + 'Duration'.padEnd(10) + 'Joined At<br>' + '-'.repeat(120) + '<br>';
                users.forEach(u => {
                    let location = 'Unknown';
                    if (u.watching) {
                        if (u.page === 'player') {
                            const tmdbInfo = u.tmdbId ? ` (TMDB: ${u.tmdbId})` : '';
                            location = `Player: Watching "${u.watching}"${tmdbInfo}`;
                        } else if (u.page === 'details') {
                            location = `Details: Viewing "${u.watching}"`;
                        } else {
                            location = `Page: ${u.page} - "${u.watching}"`;
                        }
                    } else if (u.page) {
                        location = `Page: ${u.page}`;
                    }
                    const status = u.is_guest ? 'Guest' : (u.role || 'User');
                    const duration = formatDuration(u.joined_at);
                    const joinedAt = u.joined_at ? new Date(u.joined_at).toLocaleString() : 'N/A';
                    userTable += `${(u.username || 'Guest').padEnd(20)}${location.padEnd(45)}${status.padEnd(10)}${duration.padEnd(10)}${joinedAt}<br>`;
                });
                printToTerminal(userTable.replace(/ /g, '&nbsp;'));
            }
        },
        'hard-refresh': {
            description: 'Forces a hard reload for all users except those watching content.',
            usage: 'hard-refresh [message]',
            execute: (args) => {
                const message = args.join(' ') || 'Site is Updating';
                promptForConfirmation(`Force refresh all non-player users with message "${message}"?`, async () => {
                    if (await sendAdminBroadcast('hard_refresh', { message })) {
                        printToTerminal('Hard refresh command sent.', 'info');
                    }
                });
            }
        },
        impersonate: {
            description: 'Log in as a specific user (Owner only).',
            usage: 'impersonate <username>',
            execute: (args) => {
                findDatabaseUserAndExecute(args, 'impersonate', (user) => {
                    promptForConfirmation(`Log in as "${user.username}"? This will end your current session.`, async () => {
                        printToTerminal(`Requesting access to "${user.username}"...`, 'info');
                        try {
                            const { data: profile, error: profileError } = await window.auth.supabase
                                .from('profiles')
                                .select('*')
                                .eq('id', user.id)
                                .single();

                            if (profileError || !profile) {
                                throw new Error('Failed to fetch user profile');
                            }

                            printToTerminal('Creating impersonation session...', 'info');

                            printToTerminal('Access granted. Setting up impersonation...', 'info');

                            localStorage.setItem('vyla_original_user', JSON.stringify({
                                id: window.auth.currentUser.id,
                                username: window.auth.currentUser.username,
                                email: window.auth.currentUser.email,
                                role: window.auth.currentUser.role
                            }));

                            localStorage.setItem('vyla_impersonation', JSON.stringify({
                                impersonated_user_id: user.id,
                                impersonated_username: profile.username,
                                impersonated_role: profile.role,
                                impersonated_by: window.auth.currentUser.username,
                                timestamp: new Date().toISOString()
                            }));

                            window.auth.currentUser = {
                                id: user.id,
                                username: profile.username,
                                email: window.auth.currentUser.email,
                                role: profile.role,
                                impersonated_by: window.auth.currentUser.username,
                                impersonated_at: new Date().toISOString()
                            };

                            printToTerminal(`Successfully impersonating as "${profile.username}"`, 'info');
                            printToTerminal('Note: This is a client-side impersonation. Some features may be limited.', 'info');

                            window.location.reload();

                        } catch (e) {
                            printToTerminal(`ERROR: ${e.message}`, 'error');
                        }
                    });
                });
            }
        },
        accounts: {
            description: 'Lists registered accounts from the database.',
            usage: 'accounts [page_number]',
            aliases: ['allusers'],
            execute: async (args) => {
                const page = parseInt(args[0], 10) || 1;
                printToTerminal(`Fetching registered accounts (page ${page})...`, 'info');
                try {
                    const limit = 50;
                    const offset = (page - 1) * limit;

                    const { data: users, error, count } = await window.auth.supabase
                        .from('profiles')
                        .select('*', { count: 'exact' })
                        .range(offset, offset + limit - 1)
                        .order('created_at', { ascending: false });

                    if (error) {
                        throw new Error(`Failed to fetch users: ${error.message}`);
                    }

                    if (!users || users.length === 0) {
                        return printToTerminal('No accounts found.', 'info');
                    }

                    const totalPages = Math.ceil((count || 0) / limit);

                    let table = `--- Showing page ${page} of ${totalPages} (${count || 0} total accounts) ---<br>`;
                    table += 'ID'.padEnd(38) + 'Username'.padEnd(20) + 'Role'.padEnd(10) + 'Created At<br>';
                    table += '-'.repeat(85) + '<br>';
                    users.forEach(u => {
                        table += `${u.id.padEnd(38)}${(u.username || 'N/A').padEnd(20)}${(u.role || 'user').padEnd(10)}${new Date(u.created_at).toLocaleString()}<br>`;
                    });
                    printToTerminal(table.replace(/ /g, '&nbsp;'));

                } catch (error) {
                    printToTerminal(`ERROR: ${error.message}`, 'error');
                }
            }
        },
        find: {
            description: 'Searches for an active user by username or ID.',
            usage: 'find <query>',
            execute: (args) => {
                if (args.length === 0) {
                    printToTerminal('Please specify a username or ID to search for.', 'error');
                    return printUsage('find');
                }
                const query = args.join(' ').toLowerCase();
                const users = getUniqueUsers().filter(u => (u.username || '').toLowerCase().includes(query) || u.id.includes(query));
                if (users.length === 0) return printToTerminal('No matching users found.', 'info');
                let userTable = 'ID'.padEnd(38) + 'Username'.padEnd(20) + 'Status<br>' + '-'.repeat(70) + '<br>';
                users.forEach(u => { userTable += `${u.id.padEnd(38)}${(u.username || 'N/A').padEnd(20)}${(u.is_guest ? 'Guest' : 'User')}<br>`; });
                printToTerminal(userTable.replace(/ /g, '&nbsp;'));
            }
        },
        createuser: {
            description: 'Creates a new user account with a specified role.',
            usage: 'createuser <role> <username> <password>',
            execute: async (args) => {
                if (args.length < 3) {
                    if (args.length === 0) printToTerminal('Please specify a role (user/admin), username, and password.', 'error');
                    else if (args.length === 1) printToTerminal('Please specify a username and password.', 'error');
                    else if (args.length === 2) printToTerminal('Please specify a password.', 'error');
                    return printUsage('createuser');
                }

                const [role, username, password] = args;

                if (!['user', 'admin'].includes(role.toLowerCase())) {
                    printToTerminal('Invalid role specified. Must be "user" or "admin".', 'error');
                    return;
                }

                printToTerminal(`Attempting to create user '${username}' with role '${role}'...`, 'info');
                try {
                    const { data: authData, error: authError } = await window.auth.supabase.auth.signUp({
                        email: `${username}@vyla.vercel.app`,
                        password: password,
                        options: {
                            data: {
                                username: username
                            }
                        }
                    });

                    if (authError) {
                        throw new Error(`Auth creation failed: ${authError.message}`);
                    }

                    if (!authData.user) {
                        throw new Error('User creation failed - no user returned');
                    }

                    const { error: profileError } = await window.auth.supabase
                        .from('profiles')
                        .insert({
                            id: authData.user.id,
                            username: username,
                            role: role.toLowerCase(),
                            created_at: new Date().toISOString()
                        });

                    if (profileError) {
                        throw new Error(`Profile creation failed: ${profileError.message}`);
                    }

                    printToTerminal(`User "${username}" created successfully with role "${role}"`, 'info');
                    printToTerminal(`User ID: ${authData.user.id}`, 'info');
                } catch (e) {
                    printToTerminal(`ERROR: ${e.message}`, 'error');
                }
            }
        },
        goto: {
            description: 'Navigates to a path within the app.',
            usage: 'goto <path>',
            aliases: ['nav'],
            execute: (args) => {
                if (args.length !== 1) {
                    printToTerminal('Please specify a path to navigate to (e.g., /).', 'error');
                    return printUsage('goto');
                }
                const path = args[0].startsWith('/') ? args[0] : `/${args[0]}`;
                printToTerminal(`Navigating to ${path}...`, 'info');
                window.location.href = path;
            }
        },
        kick: {
            description: 'Disconnects one or more online users.',
            usage: 'kick <target... | all>',
            execute: (args) => {
                if (args.length === 0) {
                    printToTerminal('Please specify one or more targets (username, ID) or "all".', 'error');
                    return printUsage('kick');
                }

                const executeAction = async (finalUserIds) => {
                    if (finalUserIds.length === 0) {
                        const { notFound } = findUserIdsByArgs(args);
                        for (const query of notFound) {
                            const dbUser = await findUserInDatabase(query);
                            if (dbUser) printToTerminal(`User "${query}" exists but is offline. Cannot kick.`, 'error');
                            else printToTerminal(`User "${query}" not found.`, 'error');
                        }
                        return;
                    }
                    promptForConfirmation(`Kick ${finalUserIds.length} user(s)?`, async () => {
                        const results = await Promise.all(finalUserIds.map(id => sendAdminBroadcast('kick', { userId: id })));
                        printToTerminal(`Kick command sent to ${results.filter(Boolean).length} user(s).`, 'info');
                    });
                };

                const { foundIds, ambiguous } = findUserIdsByArgs(args);
                if (ambiguous.size > 0) {
                    handleAmbiguousUsers(ambiguous, foundIds, executeAction);
                } else {
                    executeAction(foundIds);
                }
            }
        },
        lockdown: {
            description: 'Disconnects all active guest users.',
            usage: 'lockdown',
            execute: () => {
                const guests = getUniqueUsers().filter(u => u.is_guest);
                if (guests.length === 0) return printToTerminal('No guests are currently online.', 'info');
                promptForConfirmation(`Disconnect all ${guests.length} guests?`, async () => {
                    const results = await Promise.all(guests.map(g => sendAdminBroadcast('kick', { userId: g.id })));
                    printToTerminal(`Lockdown initiated. ${results.filter(Boolean).length} guests disconnected.`, 'info');
                });
            }
        },
        shutdown: {
            description: 'Disconnects all non-admin users.',
            usage: 'shutdown',
            execute: () => {
                const users = getUniqueUsers(true);
                if (users.length === 0) return printToTerminal('No non-admin users to disconnect.', 'info');
                promptForConfirmation(`Disconnect all ${users.length} non-admin users?`, async () => {
                    const results = await Promise.all(users.map(u => sendAdminBroadcast('kick', { userId: u.id })));
                    printToTerminal(`Shutdown command sent to ${results.filter(Boolean).length} users.`, 'info');
                });
            }
        },
        reload: {
            description: 'Forces a client browser reload for users.',
            usage: 'reload <target... | all>',
            execute: (args) => {
                if (args.length === 0) {
                    printToTerminal('Please specify one or more targets (username, ID) or "all".', 'error');
                    return printUsage('reload');
                }
                const executeAction = async (finalUserIds) => {
                    if (finalUserIds.length === 0) {
                        const { notFound } = findUserIdsByArgs(args);
                        for (const query of notFound) {
                            const dbUser = await findUserInDatabase(query);
                            if (dbUser) printToTerminal(`User "${query}" exists but is offline. Cannot reload.`, 'error');
                            else printToTerminal(`User "${query}" not found.`, 'error');
                        }
                        return;
                    }
                    promptForConfirmation(`Force reload for ${finalUserIds.length} user(s)?`, async () => {
                        if (await sendAdminBroadcast('reload', { targetUserIds: finalUserIds })) {
                            printToTerminal(`Reload command sent to ${finalUserIds.length} user(s).`, 'info');
                        }
                    });
                };
                const { foundIds, ambiguous } = findUserIdsByArgs(args);
                if (ambiguous.size > 0) {
                    handleAmbiguousUsers(ambiguous, foundIds, executeAction);
                } else {
                    executeAction(foundIds);
                }
            }
        },
        redirect: {
            description: 'Redirects users to a URL.',
            usage: 'redirect <target... | all> <url>',
            aliases: ['re'],
            execute: (args) => {
                if (args.length < 2) {
                    if (args.length === 0) printToTerminal('Please specify a target and a URL.', 'error');
                    else printToTerminal('Please specify a URL to redirect to.', 'error');
                    return printUsage('redirect');
                }
                let link = args.pop();
                if (!/^(https?:)?\/\//i.test(link)) link = 'https://' + link;

                const executeAction = async (finalUserIds) => {
                    if (finalUserIds.length === 0) {
                        const { notFound } = findUserIdsByArgs(args);
                        for (const query of notFound) {
                            const dbUser = await findUserInDatabase(query);
                            if (dbUser) printToTerminal(`User "${query}" is offline. Cannot redirect.`, 'error');
                            else printToTerminal(`User "${query}" not found.`, 'error');
                        }
                        return;
                    }
                    promptForConfirmation(`Redirect ${finalUserIds.length} user(s) to "${link}"?`, async () => {
                        if (await sendAdminBroadcast('redirect', { link, targetUserIds: finalUserIds })) {
                            printToTerminal(`Redirect command sent to ${finalUserIds.length} user(s).`, 'info');
                        }
                    });
                };

                const { foundIds, ambiguous } = findUserIdsByArgs(args);
                if (ambiguous.size > 0) {
                    handleAmbiguousUsers(ambiguous, foundIds, executeAction);
                } else {
                    executeAction(foundIds);
                }
            }
        },
        announce: {
            description: 'Sends a notification to users.',
            usage: 'announce <target... | all> <message>',
            aliases: ['ann'],
            execute: (args) => {
                if (args.length < 2) {
                    if (args.length === 0) printToTerminal('Please specify a target and a message.', 'error');
                    else printToTerminal('Please specify a message to announce.', 'error');
                    return printUsage('announce');
                }

                const targetArg = args.shift();
                const message = args.join(' ');
                const targets = [targetArg];

                const executeAction = async (finalUserIds) => {
                    if (finalUserIds.length === 0 && targetArg.toLowerCase() !== 'all') {
                        printToTerminal(`Target "${targetArg}" not found.`, 'error');
                        return;
                    }
                    if (await sendAdminBroadcast('announcement', { message, targetUserIds: finalUserIds })) {
                        const targetDesc = targetArg.toLowerCase() === 'all'
                            ? `all online users (${finalUserIds.length})`
                            : `${finalUserIds.length} user(s) matching "${targetArg}"`;
                        printToTerminal(`Announcement sent to ${targetDesc}.`, 'info');
                    }
                };

                const { foundIds, ambiguous } = findUserIdsByArgs(targets);
                if (ambiguous.size > 0) {
                    handleAmbiguousUsers(ambiguous, foundIds, executeAction);
                } else {
                    executeAction(foundIds);
                }
            }
        },
        msg: {
            description: 'Sends a private notification to a user.',
            usage: 'msg <target> <message>',
            execute: (args) => {
                if (args.length < 2) {
                    if (args.length === 0) printToTerminal('Please specify a target and a message.', 'error');
                    else printToTerminal('Please specify a message to send.', 'error');
                    return printUsage('msg');
                }

                const targetArg = args.shift();
                if (targetArg.toLowerCase() === 'all') {
                    printToTerminal('The "msg" command cannot target "all". Use "announce" instead.', 'error');
                    return;
                }
                const message = args.join(' ');
                const targets = [targetArg];

                const executeAction = async (finalUserIds) => {
                    if (finalUserIds.length === 0) {
                        printToTerminal(`Target "${targetArg}" not found.`, 'error');
                        return;
                    }
                    if (await sendAdminBroadcast('announcement', { message, targetUserIds: finalUserIds })) {
                        printToTerminal(`Message sent to ${finalUserIds.length} user(s).`, 'info');
                    }
                };

                const { foundIds, ambiguous } = findUserIdsByArgs(targets);
                if (ambiguous.size > 0) {
                    handleAmbiguousUsers(ambiguous, foundIds, executeAction);
                } else {
                    executeAction(foundIds);
                }
            },
        },

        maintenance: {
            description: 'Toggles a site-wide maintenance banner for users.',
            usage: 'maintenance <on|off> [info|warning|error] [media:URL] [message]',
            execute: async (args) => {
                if (args.length === 0) return printToTerminal('Please specify "on" or "off".', 'error');

                const mode = args[0]?.toLowerCase();
                if (!['on', 'off'].includes(mode)) return printToTerminal('Invalid mode.', 'error');

                const active = mode === 'on';
                let messageArgs = args.slice(1);
                let type = 'warning';
                const validTypes = ['info', 'warning', 'error'];

                if (active && messageArgs.length > 0 && validTypes.includes(messageArgs[0].toLowerCase())) {
                    type = messageArgs.shift().toLowerCase();
                }

                let mediaType = null;
                let mediaUrl = null;

                for (let i = 0; i < messageArgs.length; i++) {
                    const arg = messageArgs[i];
                    if (arg.startsWith('media:')) {
                        mediaUrl = arg.slice('media:'.length);
                        if (mediaUrl.includes('.mp4') || mediaUrl.includes('.webm') || mediaUrl.includes('.mov')) {
                            mediaType = 'video';
                        } else if (mediaUrl.includes('.jpg') || mediaUrl.includes('.jpeg') || mediaUrl.includes('.png') || mediaUrl.includes('.gif') || mediaUrl.includes('.webp')) {
                            mediaType = 'image';
                        } else {
                            mediaType = 'video';
                        }
                        messageArgs.splice(i, 1);
                        break;
                    }
                    else if (arg.startsWith('media_type:')) {
                        mediaType = arg.split(':')[1];
                        messageArgs.splice(i, 1);
                        i--;
                    } else if (arg.startsWith('media_url:')) {
                        mediaUrl = arg.slice('media_url:'.length);
                        if (i + 1 < messageArgs.length) {
                            mediaUrl += ' ' + messageArgs.slice(i + 1).join(' ');
                        }
                        messageArgs.splice(i);
                        break;
                    }
                }

                messageArgs = messageArgs.filter(arg => {
                    if (arg.startsWith('media_type:')) {
                        mediaType = arg.split(':')[1];
                        return false;
                    }
                    if (arg.startsWith('media_url:')) {
                        mediaUrl = arg.split(':')[1];
                        return false;
                    }
                    return true;
                });

                const message = messageArgs.join(' ');
                const finalMessage = active ? (message || 'The site is currently undergoing maintenance.') : '';

                const maintenanceConfig = { active, message: finalMessage, type, mediaType, mediaUrl };

                const currentUser = window.auth.currentUser;
                if (!currentUser || currentUser.role !== 'owner') {
                    printToTerminal(`ERROR: Only users with 'owner' role can update maintenance configuration.`, 'error');
                    return;
                }

                try {
                    const supabase = window.auth.supabase;
                    if (!supabase) {
                        throw new Error('Supabase client not available');
                    }

                    const { data, error } = await supabase.rpc('admin_update_site_config', {
                        config_key: 'maintenance_mode',
                        config_value: maintenanceConfig
                    });

                    if (error) {

                        const { data: directData, error: directError } = await supabase
                            .from('site_config')
                            .upsert({
                                key: 'maintenance_mode',
                                value: maintenanceConfig
                            })
                            .select();

                        if (directError) {
                            throw new Error(`Both RPC and direct access failed. RPC Error: ${error.message}. Direct Error: ${directError.message}. Please create the admin_update_site_config RPC function in Supabase.`);
                        }

                        printToTerminal(`Maintenance config saved to database (direct access).`, 'info');
                    } else {
                        printToTerminal(`Maintenance config saved to database.`, 'info');

                        if (typeof window.updateMaintenanceBanner === 'function') {
                            window.updateMaintenanceBanner(
                                maintenanceConfig.active,
                                maintenanceConfig.message,
                                maintenanceConfig.type,
                                maintenanceConfig.mediaType,
                                maintenanceConfig.mediaUrl
                            );
                        }
                    }
                } catch (error) {

                    localStorage.setItem('maintenance_config', JSON.stringify(maintenanceConfig));

                    if (typeof window.updateMaintenanceBanner === 'function') {
                        window.updateMaintenanceBanner(
                            maintenanceConfig.active,
                            maintenanceConfig.message,
                            maintenanceConfig.type,
                            maintenanceConfig.mediaType,
                            maintenanceConfig.mediaUrl
                        );
                    }

                    printToTerminal(`Database unavailable - using client-side fallback.`, 'warning');
                    printToTerminal(`Maintenance banner updated locally.`, 'info');
                    printToTerminal(`Note: Changes won't persist across sessions until database is fixed.`, 'info');
                    return;
                }

                if (await sendAdminBroadcast('maintenance_mode', maintenanceConfig)) {
                    const mediaInfo = mediaUrl ? ` with ${mediaType} background` : '';
                    printToTerminal(`Maintenance mode turned ${mode.toUpperCase()}${active ? ` (type: ${type})${mediaInfo}` : ''}.`, 'info');
                }
            }
        },

        setbg: {
            description: 'Sets the hero banner and support section background image.',
            usage: 'setbg <url>',
            execute: async (args) => {
                if (args.length === 0) {
                    printToTerminal('Please specify an image URL.', 'error');
                    return;
                }
                const url = args[0];

                try {
                    const { error: heroError } = await window.auth.supabase
                        .from('site_config')
                        .upsert({ key: 'hero_background_url', value: url }, { onConflict: 'key' });

                    if (heroError) {
                        throw new Error(`Failed to save hero config: ${heroError.message}`);
                    }

                    const { error: supportError } = await window.auth.supabase
                        .from('site_config')
                        .upsert({ key: 'support_background_url', value: url }, { onConflict: 'key' });

                    if (supportError) {
                        throw new Error(`Failed to save support config: ${supportError.message}`);
                    }

                    const heroBroadcast = await sendAdminBroadcast('hero_background_update', { url });
                    const supportBroadcast = await sendAdminBroadcast('support_background_update', { url });

                    if (heroBroadcast && supportBroadcast) {
                        printToTerminal(`Background saved and updated for both hero and support sections: ${url}`, 'info');
                    }
                } catch (e) {
                    printToTerminal(`Save Failed: ${e.message}`, 'error');
                }
            }
        },

        grant: {
            description: 'Grants admin privileges to a user.',
            usage: 'grant <username>',
            aliases: ['promote'],
            execute: (args) => {
                findDatabaseUserAndExecute(args, 'grant', (user) => {
                    promptForConfirmation(`Grant admin to "${user.username}"?`, async () => {
                        const { success, message } = await window.auth._updateUserRole(user.id, 'admin');
                        printToTerminal(message, success ? 'info' : 'error');
                    });
                });
            }
        },

        revoke: {
            description: 'Revokes admin privileges from a user.',
            usage: 'revoke <username>',
            aliases: ['demote'],
            execute: (args) => {
                findDatabaseUserAndExecute(args, 'revoke', (user) => {
                    promptForConfirmation(`Revoke admin from "${user.username}"?`, async () => {
                        const { success, message } = await window.auth._updateUserRole(user.id, 'user');
                        printToTerminal(message, success ? 'info' : 'error');
                    });
                });
            }
        },

        inspect: {
            description: 'Shows detailed info for a specific user.',
            usage: 'inspect <username>',
            execute: async (args) => {
                if (args.length === 0) {
                    printToTerminal('Please specify a username to inspect.', 'error');
                    return printUsage('inspect');
                }
                const query = args.join(' ');

                const executeInspect = async (userId) => {
                    const onlineUser = getUniqueUsers().find(u => u.id === userId);
                    const usernameForDisplay = onlineUser ? onlineUser.username : `(Offline User)`;

                    printToTerminal(`Inspecting ${usernameForDisplay} [${userId.substring(0, 8)}] (${onlineUser ? 'Online' : 'Offline'})...`, 'info');
                    try {
                        const { data: profile, error: profileError } = await window.auth.supabase
                            .from('profiles')
                            .select('*')
                            .eq('id', userId)
                            .single();

                        if (profileError) {
                            throw new Error(`Failed to fetch profile: ${profileError.message}`);
                        }

                        const { data: activityData, error: activityError } = await window.auth.supabase
                            .rpc('get_user_activity', { target_user_id: userId });

                        if (activityError) {
                            throw new Error(`Failed to fetch activity data: ${activityError.message}`);
                        }

                        const activity = activityData?.[0] || {
                            favorites_count: 0,
                            history_count: 0,
                            watch_later_count: 0
                        };

                        let favorites = [];
                        try {
                            const { data: favData, error: favError } = await window.auth.supabase
                                .rpc('get_user_favorites_simple', {
                                    uid_param: userId,
                                    limit_param: 20
                                });
                            if (favError) {
                                throw favError;
                            }
                            favorites = favData || [];
                        } catch (e) {
                            try {
                                const { data: favData } = await window.auth.supabase
                                    .from('favorites')
                                    .select('*')
                                    .eq('user_id', userId)
                                    .limit(20);
                                favorites = favData || [];
                            } catch (fallbackError) {
                                favorites = [];
                            }
                        }

                        let watchLater = [];
                        try {
                            const { data: wl, error: wlError } = await window.auth.supabase
                                .rpc('get_user_watch_later_simple', {
                                    uid_param: userId,
                                    limit_param: 20
                                });
                            if (wlError) {
                                throw wlError;
                            }
                            watchLater = wl || [];
                        } catch (e) {
                            try {
                                const { data: wlData } = await window.auth.supabase
                                    .from('watch_later')
                                    .select('*')
                                    .eq('user_id', userId)
                                    .limit(20);
                                watchLater = wlData || [];
                            } catch (fallbackError) {
                                watchLater = [];
                            }
                        }

                        let o = `--- User Report: ${profile.username} ---<br>`;
                        o += `ID:         ${profile.id}<br>Role:       ${profile.role}<br>Created:    ${new Date(profile.created_at).toLocaleString()}<br><br>`;
                        o += `--- Activity Summary ---<br>`;
                        o += `Favorites:  ${activity.favorites_count}<br>`;
                        o += `History:    ${activity.history_count}<br>`;
                        o += `Watch Later: ${activity.watch_later_count}<br><br>`;
                        o += `--- Recent Favorites (${favorites.length}) ---<br>${favorites.length > 0 ? favorites.slice(0, 15).map(f => `  - ${f.title || 'Unknown'} (${f.media_type || 'unknown'})`).join('<br>') : '  No favorites.'}${favorites.length > 15 ? `<br>  ... and ${favorites.length - 15} more.` : ''}<br><br>`;
                        o += `--- Watch Later (${watchLater.length}) ---<br>${watchLater.length > 0 ? watchLater.slice(0, 15).map(w => `  - ${w.title || 'Unknown'} (${w.media_type || 'unknown'})`).join('<br>') : '  Watch later list is empty.'}${watchLater.length > 15 ? `<br>  ... and ${watchLater.length - 15} more.` : ''}<br><br>`;
                        o += `--- Settings ---<br>${JSON.stringify(profile.settings || {}, null, 2).replace(/\n/g, '<br>')}`;
                        printToTerminal(o.replace(/ /g, '&nbsp;'));
                    } catch (e) {
                        printToTerminal(`ERROR inspecting ${usernameForDisplay}: ${e.message}`, 'error');
                    }
                };

                const dbUsers = await findUsersInDatabase(query);

                if (dbUsers.length === 0) {
                    printToTerminal(`User matching "${query}" not found in the database.`, 'error');
                    return;
                }

                if (dbUsers.length === 1) {
                    await executeInspect(dbUsers[0].id);
                    return;
                }

                if (dbUsers.length > 1) {
                    let choiceText = 'Ambiguous user found. Please select from the following:<br>';
                    dbUsers.forEach((user, index) => {
                        const isOnline = getUniqueUsers().some(u => u.id === user.id);
                        choiceText += `${(index + 1).toString().padEnd(3).replace(/ /g, '&nbsp;')} ${user.username.padEnd(20).replace(/ /g, '&nbsp;')} (${user.id.substring(0, 8)}...) ${isOnline ? '(Online)' : '(Offline)'}<br>`;
                    });
                    printToTerminal(choiceText);
                    printToTerminal('Enter a number to inspect, "all" for all listed, or "cancel" to abort.', 'info');

                    isAwaitingSelection = true;
                    selectionCallback = async (input) => {
                        isAwaitingSelection = false;
                        selectionCallback = null;

                        const trimmedInput = input.toLowerCase().trim();
                        if (!trimmedInput || trimmedInput === 'cancel') {
                            printToTerminal('Operation cancelled.', 'info');
                            return;
                        }

                        let selectedIndices;

                        if (trimmedInput === 'all') {
                            selectedIndices = dbUsers.map((_, i) => i + 1);
                        } else {
                            selectedIndices = input.split(/[, ]+/).map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
                        }

                        const validSelections = selectedIndices.filter(n => n > 0 && n <= dbUsers.length);
                        if (validSelections.length === 0) {
                            printToTerminal('Invalid selection. Operation cancelled.', 'error');
                            return;
                        }

                        const selectedIds = validSelections.map(n => dbUsers[n - 1].id);
                        for (const userId of selectedIds) {
                            await executeInspect(userId);
                        }
                    };
                }
            }
        },

        deleteuser: {
            description: 'Permanently deletes a user account.',
            usage: 'deleteuser <username>',
            execute: (args) => {
                findDatabaseUserAndExecute(args, 'deleteuser', (user) => {
                    promptForConfirmation(`This will PERMANENTLY delete user "${user.username}" and all their data. This cannot be undone. Are you sure?`, async () => {
                        try {
                            const { error: profileError } = await window.auth.supabase
                                .from('profiles')
                                .delete()
                                .eq('id', user.id);

                            if (profileError) {
                                throw new Error(`Failed to delete profile: ${profileError.message}`);
                            }

                            const { error: favoritesError } = await window.auth.supabase
                                .from('favorites')
                                .delete()
                                .eq('user_id', user.id);

                            try {
                                await window.auth.supabase
                                    .from('watch_history')
                                    .delete()
                                    .eq('user_id', user.id);
                            } catch (e) { }

                            try {
                                await window.auth.supabase
                                    .from('watch_later')
                                    .delete()
                                    .eq('user_id', user.id);
                            } catch (e) {
                            }

                            printToTerminal(`User "${user.username}" deleted successfully from database`, 'info');
                            printToTerminal(`Note: Auth user still exists in Supabase. Use Supabase dashboard to fully remove.`, 'warning');
                        } catch (error) {
                            printToTerminal(`ERROR: ${error.message}`, 'error');
                        }
                    });
                });
            }
        },

        ban: {
            description: 'Bans a user from logging in.',
            usage: 'ban <username> [duration]',
            execute: (args) => {
                if (args.length < 1) return printUsage('ban');
                const username = args.shift();
                const duration = args.join(' ');
                findDatabaseUserAndExecute([username], 'ban', (user) => {
                    const durationText = duration ? `for ${duration}` : 'permanently';
                    promptForConfirmation(`Are you sure you want to ban "${user.username}" ${durationText}?`, async () => {
                        try {
                            const { error: banError } = await window.auth.supabase
                                .from('profiles')
                                .update({
                                    settings: {
                                        ...(user.settings || {}),
                                        banned: true,
                                        banned_at: new Date().toISOString(),
                                        banned_duration: duration || 'permanent',
                                        banned_by: window.auth.currentUser.username
                                    }
                                })
                                .eq('id', user.id);

                            if (banError) {
                                throw new Error(`Failed to ban user: ${banError.message}`);
                            }

                            printToTerminal(`User "${user.username}" banned ${durationText}`, 'info');
                        } catch (error) {
                            printToTerminal(`ERROR: ${error.message}`, 'error');
                        }
                    });
                });
            }
        },

        unban: {
            description: 'Unbans a user.',
            usage: 'unban <username>',
            execute: (args) => {
                findDatabaseUserAndExecute(args, 'unban', (user) => {
                    promptForConfirmation(`Are you sure you want to unban "${user.username}"?`, async () => {
                        try {
                            const { error: unbanError } = await window.auth.supabase
                                .from('profiles')
                                .update({
                                    settings: {
                                        ...(user.settings || {}),
                                        banned: false,
                                        banned_at: null,
                                        banned_duration: null,
                                        banned_by: null
                                    }
                                })
                                .eq('id', user.id);

                            if (unbanError) {
                                throw new Error(`Failed to unban user: ${unbanError.message}`);
                            }

                            printToTerminal(`User "${user.username}" unbanned successfully`, 'info');
                        } catch (error) {
                            printToTerminal(`ERROR: ${error.message}`, 'error');
                        }
                    });
                });
            }
        },

        resetpass: {
            description: 'Generates a password reset link for a user.',
            usage: 'resetpass <username>',
            execute: (args) => {
                findDatabaseUserAndExecute(args, 'resetpass', async (user) => {
                    printToTerminal(`Generating password reset link for "${user.username}"...`, 'info');
                    try {
                        const { data: { users }, error: authError } = await window.auth.supabase.auth.admin.listUsers();

                        if (authError) {
                            throw new Error(`Failed to get users: ${authError.message}`);
                        }

                        const targetUser = users?.find(u => u.id === user.id);
                        if (!targetUser?.email) {
                            throw new Error('User email not found');
                        }

                        const { data, error } = await window.auth.supabase.auth.resetPasswordForEmail(targetUser.email, {
                            redirectTo: window.location.origin + '/reset-password'
                        });

                        if (error) {
                            throw new Error(`Failed to generate reset link: ${error.message}`);
                        }

                        printToTerminal(`Password reset email sent to ${targetUser.email}`, 'info');
                        printToTerminal(`Note: Reset link sent via email due to Supabase security.`, 'info');
                    } catch (e) { printToTerminal(`ERROR: ${e.message}`, 'error'); }
                });
            }
        },

        activeusers: {
            description: 'Lists the most active users based on list counts.',
            usage: 'activeusers [limit]',
            aliases: ['topusers'],
            execute: async (args) => {
                const limit = parseInt(args[0], 10) || 10;
                printToTerminal(`Fetching top ${limit} active users...`, 'info');
                try {
                    printToTerminal(`DEBUG: Using comprehensive RPC function for all activity data...`, 'info');

                    const { data: rpcResult, error: rpcError } = await window.auth.supabase
                        .rpc('get_all_user_activity');

                    if (rpcError) {
                        throw new Error(`Failed to fetch activity data via RPC: ${rpcError.message} (Details: ${JSON.stringify(rpcError.details || 'N/A')})`);
                    }

                    printToTerminal(`DEBUG: RPC returned ${rpcResult?.length || 0} users with activity`, 'info');

                    const userActivity = {};
                    rpcResult.forEach(item => {
                        const favCount = parseInt(item.favorites_count || 0);
                        const historyCount = parseInt(item.history_count || 0);
                        const watchLaterCount = parseInt(item.watch_later_count || 0);

                        const score = (favCount * 3) + (historyCount * 2) + watchLaterCount;

                        userActivity[item.user_id] = {
                            favorites: favCount,
                            history: historyCount,
                            watch_later: watchLaterCount,
                            score: score
                        };
                    });

                    const sortedUserIds = Object.entries(userActivity)
                        .sort((a, b) => b[1].score - a[1].score)
                        .slice(0, limit)
                        .map(([id]) => id);

                    if (sortedUserIds.length === 0) {
                        return printToTerminal('No users with activity found.', 'info');
                    }

                    printToTerminal(`DEBUG: Fetching profiles for ${sortedUserIds.length} users`, 'info');

                    const { data: users, error: usersError } = await window.auth.supabase
                        .from('profiles')
                        .select('id, username')
                        .in('id', sortedUserIds);

                    if (usersError) {
                        throw new Error(`Failed to fetch users: ${usersError.message}`);
                    }

                    printToTerminal(`DEBUG: Found ${users.length} user profiles`, 'info');

                    const activeUsers = users.map(user => ({
                        ...user,
                        ...userActivity[user.id]
                    })).sort((a, b) => b.score - a.score);

                    let table = `--- Top ${activeUsers.length} Most Active Users ---<br>`;
                    table += 'Rank'.padEnd(6) + 'Username'.padEnd(20) + 'Fav'.padEnd(6) + 'Hist'.padEnd(6) + 'WL'.padEnd(6) + 'Score<br>';
                    table += '-'.repeat(60) + '<br>';
                    activeUsers.forEach((u, index) => {
                        table += `${(index + 1).toString().padEnd(6)}`;
                        table += `${u.username.padEnd(20)}`;
                        table += `${u.favorites.toString().padEnd(6)}`;
                        table += `${u.history.toString().padEnd(6)}`;
                        table += `${u.watch_later.toString().padEnd(6)}`;
                        table += `${u.score}<br>`;
                    });
                    printToTerminal(table.replace(/ /g, '&nbsp;'));

                } catch (error) {
                    printToTerminal(`ERROR: ${error.message}`, 'error');
                }
            }
        },

        purgehistory: {
            description: "Clears a user's watch history.",
            usage: 'purgehistory <username>',
            execute: (args) => {
                findDatabaseUserAndExecute(args, 'purgehistory', (user) => {
                    promptForConfirmation(`Clear ALL watch history for "${user.username}"?`, async () => {
                        try {
                            try {
                                const { error: historyError } = await window.auth.supabase
                                    .from('watch_history')
                                    .delete()
                                    .eq('user_id', user.id);

                                if (historyError) {
                                    throw new Error(`Failed to purge history: ${historyError.message}`);
                                }

                                printToTerminal(`Watch history cleared for "${user.username}"`, 'info');
                            } catch (e) {
                                printToTerminal(`Watch history table not found or no history to clear for "${user.username}"`, 'warning');
                            }
                        } catch (error) {
                            printToTerminal(`ERROR: ${error.message}`, 'error');
                        }
                    });
                });
            }
        },

        purgefavs: {
            description: "Clears a user's favorites list.",
            usage: 'purgefavs <username>',
            execute: (args) => {
                findDatabaseUserAndExecute(args, 'purgefavs', (user) => {
                    promptForConfirmation(`Clear ALL favorites for "${user.username}"?`, async () => {
                        try {
                            const { error: favsError } = await window.auth.supabase
                                .from('favorites')
                                .delete()
                                .eq('user_id', user.id);

                            if (favsError) {
                                throw new Error(`Failed to purge favorites: ${favsError.message}`);
                            }

                            printToTerminal(`Favorites cleared for "${user.username}"`, 'info');
                        } catch (error) {
                            printToTerminal(`ERROR: ${error.message}`, 'error');
                        }
                    });
                });
            }
        },

        purgewl: {
            description: "Clears a user's watch later list.",
            usage: 'purgewl <username>',
            execute: (args) => {
                findDatabaseUserAndExecute(args, 'purgewl', (user) => {
                    promptForConfirmation(`Clear ALL watch later items for "${user.username}"?`, async () => {
                        try {
                            try {
                                const { error: wlError } = await window.auth.supabase
                                    .from('watch_later')
                                    .delete()
                                    .eq('user_id', user.id);

                                if (wlError) {
                                    throw new Error(`Failed to purge watch later: ${wlError.message}`);
                                }

                                printToTerminal(`Watch later cleared for "${user.username}"`, 'info');
                            } catch (e) {
                                printToTerminal(`Watch later table not found or no items to clear for "${user.username}"`, 'warning');
                            }
                        } catch (error) {
                            printToTerminal(`ERROR: ${error.message}`, 'error');
                        }
                    });
                });
            }
        },

        op: {
            description: 'Opens a Vyla page for a given TMDB ID.',
            usage: 'op <movie|tv> <id>',
            execute: (args) => {
                if (args.length === 0) {
                    printUsage('op');
                    printToTerminal('Available types: movie, tv', 'info');
                    return;
                }
                if (!['movie', 'tv'].includes(args[0])) {
                    printToTerminal(`Invalid type: "${args[0]}". Available types are "movie" or "tv".`, 'error');
                    return printUsage('op');
                }
                if (args.length === 1) {
                    printToTerminal(`Please provide a TMDB ID for the ${args[0]}.`, 'error');
                    printToTerminal(`Usage: op ${args[0]} <id>`, 'info');
                    return;
                }
                const url = `/?type=${args[0]}&id=${args[1]}`;
                window.open(url, '_blank');
                printToTerminal(`Opening ${url} in new tab...`, 'info');
            }
        },
        lookup: {
            description: 'Lookup movie or TV show details from TMDB by ID.',
            usage: 'lookup <movie|tv> <id>',
            execute: async (args) => {
                if (args.length < 2) {
                    printToTerminal('Usage: lookup <movie|tv> <id>', 'error');
                    return;
                }

                const [type, id] = args;
                if (!['movie', 'tv'].includes(type)) {
                    printToTerminal('Type must be either "movie" or "tv"', 'error');
                    return;
                }

                if (!/^\d+$/.test(id)) {
                    printToTerminal('ID must be a numeric TMDB ID', 'error');
                    return;
                }

                printToTerminal(`Looking up ${type} ID ${id}...`, 'info');

                try {
                    const data = await window.fetchFromTMDB(`/${type}/${id}`, {
                        append_to_response: 'credits,recommendations,images,videos'
                    });

                    if (!data) {
                        printToTerminal(`No ${type} found with ID ${id}`, 'error');
                        return;
                    }

                    let output = `--- ${type.toUpperCase()} DETAILS ---<br>`;
                    output += `Title: ${data.title || data.name}<br>`;
                    output += `Original Title: ${data.original_title || data.original_name}<br>`;
                    output += `Release Date: ${data.release_date || data.first_air_date}<br>`;
                    output += `Rating: ${data.vote_average}/10 (${data.vote_count} votes)<br>`;
                    output += `Overview: ${data.overview || 'No overview available'}<br>`;

                    if (data.genres && data.genres.length > 0) {
                        output += `Genres: ${data.genres.map(g => g.name).join(', ')}<br>`;
                    }

                    if (data.runtime) {
                        output += `Runtime: ${data.runtime} minutes<br>`;
                    }

                    if (data.seasons) {
                        output += `Seasons: ${data.seasons.length}<br>`;
                    }

                    output += `TMDB URL: https://www.themoviedb.org/${type}/${id}<br>`;

                    printToTerminal(output.replace(/ /g, '&nbsp;'));

                } catch (error) {
                    printToTerminal(`ERROR: Failed to lookup ${type} ID ${id}: ${error.message}`, 'error');
                }
            }
        },
        ping: {
            description: 'Checks Supabase latency.',
            usage: 'ping',
            execute: async () => {
                try {
                    const start = Date.now();
                    await window.auth.supabase.from('profiles').select('id').limit(1);
                    printToTerminal(`Supabase DB Latency: ${Date.now() - start}ms`, 'info');
                } catch (e) {
                    printToTerminal(`ERROR: Could not reach Supabase.`, 'error');
                }
            }
        },
        'tmdb-status': {
            description: 'TMDB status check removed - backend API endpoints have been eliminated.',
            usage: 'tmdb-status',
            execute: async () => {
                printToTerminal(`ERROR: The TMDB status API endpoint has been removed. Backend API functionality is no longer available.`, 'error');
                printToTerminal(`All backend functionality has been migrated to frontend-only Supabase operations.`, 'info');
            }
        },
        clearcache: {
            description: 'Clears sessionStorage browser caches.',
            usage: 'clearcache [key|all]',
            execute: (args) => {
                const key = args[0] || 'all';
                let clearedCount = 0;
                if (key === 'all') {
                    Object.keys(sessionStorage).filter(k => k.startsWith('vyla_cache_')).forEach(k => {
                        sessionStorage.removeItem(k);
                        clearedCount++;
                    });
                    printToTerminal(`Cleared ${clearedCount} cache entries.`, 'info');
                } else {
                    const fullKey = `vyla_cache_${key}`;
                    if (sessionStorage.getItem(fullKey)) {
                        sessionStorage.removeItem(fullKey);
                        printToTerminal(`Cleared cache for key "${key}".`, 'info');
                    } else {
                        printToTerminal(`Cache key "${key}" not found.`, 'error');
                    }
                }
            }
        },
        history: {
            description: 'Displays your command history.',
            usage: 'history',
            execute: () => {
                if (commandHistory.length === 0) return printToTerminal('No command history.', 'info');
                printToTerminal(commandHistory.slice(0, 20).reverse().join('<br>').replace(/ /g, '&nbsp;'));
            }
        },
        env: {
            description: 'Displays client environment details.',
            usage: 'env',
            execute: () => {
                const info = `User Agent: ${navigator.userAgent}<br>Screen: ${window.innerWidth}x${window.innerHeight}<br>Platform: ${navigator.platform}`;
                printToTerminal(info.replace(/ /g, '&nbsp;'));
            }
        },
        exportdb: {
            description: 'Downloads a JSON backup of the entire database. (Owner only)',
            usage: 'exportdb',
            execute: async () => {
                promptForConfirmation('This will download a full backup of the database. This action is restricted to the owner. Continue?', async () => {
                    printToTerminal('Requesting database export... This may take a moment.', 'info');
                    try {
                        const tables = ['profiles', 'favorites'];
                        const exportData = {};

                        for (const table of tables) {
                            const { data, error } = await window.auth.supabase
                                .from(table)
                                .select('*');

                            if (error) {
                                printToTerminal(`Warning: Failed to export ${table}: ${error.message}`, 'warning');
                            } else {
                                exportData[table] = data;
                            }
                        }

                        const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
                        a.href = url;
                        a.download = `vyla-db-backup-${timestamp}.json`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                        printToTerminal('Database export successful. Download started.', 'info');
                    } catch (error) {
                        printToTerminal(`ERROR: ${error.message}`, 'error');
                    }
                });
            }
        },
        sysinfo: {
            description: 'Displays a summary of system/user stats.',
            usage: 'sysinfo',
            execute: () => {
                const users = getUniqueUsers();
                const guests = users.filter(u => u.is_guest).length;
                const registered = users.length - guests;
                printToTerminal(`-- System Info --<br>Total Online: ${users.length}<br>Registered: ${registered}<br>Guests: ${guests}`.replace(/ /g, '&nbsp;'));
            }
        },
        theme: {
            description: 'Changes the terminal color scheme.',
            usage: 'theme <default|matrix|ice>',
            execute: (args) => {
                const themeId = 'terminal-theme-styles';
                const availableThemes = ['default', 'matrix', 'ice'];
                let styleEl = document.getElementById(themeId);
                if (!styleEl) {
                    styleEl = document.createElement('style');
                    styleEl.id = themeId;
                    document.head.appendChild(styleEl);
                }
                const themeCss = `
                    main#terminal.theme-matrix { background-color: #000; color: #0F0; font-family: 'Fira Code', monospace; }
                    main#terminal.theme-matrix .prompt, main#terminal.theme-matrix .terminal-line.info { color: #0FF; }
                    main#terminal.theme-matrix .terminal-line.error { color: #F00; }
                    main#terminal.theme-matrix .help-command { color: #5F5; }
                    main#terminal.theme-matrix .terminal-line.system-boot { font-family: 'Fira Code', monospace; }
                    main#terminal.theme-matrix #cursor { background-color: #0F0; }
                    main#terminal.theme-ice { background-color: #f0f8ff; color: #00008b; font-family: 'Space Grotesk', sans-serif; }
                    main#terminal.theme-ice .prompt, main#terminal.theme-ice .terminal-line.info { color: #4169e1; }
                    main#terminal.theme-ice .terminal-line.error { color: #dc143c; }
                    main#terminal.theme-ice .help-command { color: #ff4500; }
                    main#terminal.theme-ice .terminal-line.system-boot { font-family: 'Fira Code', monospace; }
                    main#terminal.theme-ice #cursor { background-color: #00008b; }
                `;
                styleEl.textContent = themeCss;

                const themeName = args[0];
                if (!themeName) {
                    printToTerminal(`Available themes: ${availableThemes.join(', ')}<br>Usage: theme <theme_name>`.replace(/ /g, '&nbsp;'), 'info');
                    return;
                }

                if (!availableThemes.includes(themeName)) {
                    printToTerminal(`Theme "${themeName}" not found. Available: ${availableThemes.join(', ')}`, 'error');
                    return;
                }

                const terminal = document.getElementById('terminal');
                if (!terminal) return printToTerminal('ERROR: Terminal element not found.', 'error');

                terminal.classList.remove('theme-matrix', 'theme-ice');
                if (themeName === 'matrix') {
                    terminal.classList.add('theme-matrix');
                } else if (themeName === 'ice') {
                    terminal.classList.add('theme-ice');
                }

                printToTerminal(`Theme set to ${themeName}.`, 'info');
            }
        },

        debug: {
            description: 'Runs a full system diagnostic sequence.',
            usage: 'debug',
            execute: async () => {
                if (window.supabaseConnectionError && !window.auth.supabase) {
                    printToTerminal("Initial Supabase connection failed. This may be due to a network issue or invalid configuration.", "error");
                    return;
                }
                terminalInput.disabled = true;
                printToTerminal("--- Vyla Full System Diagnostic ---", 'system-boot');
                let passed = 0, failed = 0;

                const check = async (name, promiseFn, category) => {
                    const categoryId = `diag-category-${category.replace(/\s/g, '-')}`;
                    if (!document.getElementById(categoryId)) {
                        printToTerminal(`--- ${category} ---`, 'system-boot');
                        const el = document.createElement('div');
                        el.id = categoryId;
                        terminalOutput.appendChild(el);
                    }
                    await new Promise(r => setTimeout(r, 80));
                    const line = document.createElement('div');
                    line.innerHTML = `&nbsp;&nbsp;-> Running: ${name}...`.replace(/ /g, '&nbsp;');
                    terminalOutput.appendChild(line);
                    terminalOutput.scrollTop = terminalOutput.scrollHeight;
                    try {
                        const result = await promiseFn();
                        line.innerHTML = `&nbsp;&nbsp;<span style="color:#0F0;">[PASS]</span> ${name} - ${(result || 'OK').toString().replace(/</g, '&lt;').replace(/>/g, '&gt;')}`.replace(/ /g, '&nbsp;');
                        passed++;
                    } catch (error) {
                        const msg = (error.message || JSON.stringify(error)).replace(/</g, '&lt;').replace(/>/g, '&gt;');
                        line.innerHTML = `&nbsp;&nbsp;<span style="color:#F00;">[FAIL]</span> ${name} - ${msg}`.replace(/ /g, '&nbsp;');
                        failed++;
                    }
                    terminalOutput.scrollTop = terminalOutput.scrollHeight;
                };

                await check('Auth Object', async () => {
                    if (!window.auth) throw new Error('window.auth is not defined.');
                    return 'window.auth present.';
                }, 'Core Services');
                await check('Supabase Client', async () => {
                    if (!window.auth.supabase) throw new Error('Supabase client not initialized on window.auth.supabase.');
                    return 'Client object found.';
                }, 'Core Services');
                await check('Supabase Connection', async () => {
                    const t = Date.now();
                    const { error } = await window.auth.supabase.from('profiles').select('id').limit(1);
                    if (error) throw new Error(`${error.message} (code: ${error.code})`);
                    return `Database reachable in ${Date.now() - t}ms.`;
                }, 'Core Services');
                await check('Supabase URL Validity', async () => {
                    const url = window.auth.supabase?.supabaseUrl || window.auth.supabase?.rest?.url || '';
                    if (!url) throw new Error('Could not read Supabase URL from client.');
                    if (url.includes('pages.dev') || url.includes('vercel.app')) throw new Error(`Supabase URL points to wrong domain: ${url}`);
                    return `URL: ${url}`;
                }, 'Core Services');
                await check('Authentication Status', async () => {
                    if (!window.auth.currentUser) throw new Error('No user is currently authenticated.');
                    const u = window.auth.currentUser;
                    return `Logged in as ${u.username} (role: ${u.role}, id: ${u.id.substring(0, 8)}...).`;
                }, 'Core Services');
                await check('Session Token Present', async () => {
                    const { data: { session } } = await window.auth.supabase.auth.getSession();
                    if (!session?.access_token) throw new Error('No active session found. User may be using cookie-only auth.');
                    const exp = session.expires_at ? new Date(session.expires_at * 1000).toLocaleString() : 'unknown';
                    return `Token present. Expires: ${exp}`;
                }, 'Core Services');
                await check('DOM Integrity', async () => {
                    const required = ['terminal-output', 'terminal-input', 'input-text'];
                    const missing = required.filter(id => !document.getElementById(id));
                    if (missing.length > 0) throw new Error(`Missing elements: ${missing.join(', ')}`);
                    return 'All required DOM elements present.';
                }, 'Core Services');

                await check('GET /api/config [DEPRECATED]', async () => {
                    return 'SKIPPED: Backend /api/config endpoint removed. Environment variables now loaded directly.';
                }, 'API Endpoints');
                await check('POST /api/auth (login flow) [DEPRECATED]', async () => {
                    return 'SKIPPED: Backend /api/auth endpoint removed. Authentication now handled by Supabase client-side.';
                }, 'API Endpoints');
                await check('GET profiles (admin_user_management)', async () => {
                    const supabase = await window.getSupabaseClient();
                    if (!supabase) throw new Error('Supabase client not available');

                    const { data, error } = await supabase
                        .from('profiles')
                        .select('id, username, role, created_at')
                        .order('created_at', { ascending: false });

                    if (error) throw new Error(error.message);
                    if (!data || !Array.isArray(data)) throw new Error('Failed to fetch users');

                    return `OK. ${data.length} total users in database.`;
                }, 'API Endpoints');
                await check('POST /api/admin/broadcast', async () => {
                    const success = await sendAdminBroadcast('debug-ping', { timestamp: Date.now() });
                    if (!success) throw new Error('Server rejected broadcast or function returned false.');
                    return 'Broadcast mechanism is operational.';
                }, 'API Endpoints');
                await check('UPDATE profiles settings (admin_update_site_config)', async () => {
                    const supabase = await window.getSupabaseClient();
                    if (!supabase) throw new Error('Supabase client not available');

                    const testValue = { active: false, message: '', type: 'warning' };
                    const { error } = await supabase
                        .from('profiles')
                        .update({ settings: { maintenance_mode: testValue } })
                        .eq('id', window.auth.currentUser.id);

                    if (error) throw new Error(error.message);
                    return 'Site config update test passed.';
                }, 'API Endpoints');

                await check('Realtime Presence Channel', async () => {
                    const ch = window.realtime?.presenceChannel;
                    if (!ch) throw new Error('presenceChannel is null or undefined.');
                    if (ch.state !== 'joined') throw new Error(`Channel not joined. State: "${ch.state}".`);
                    return `State: ${ch.state}.`;
                }, 'Realtime');
                await check('Realtime Broadcast Channel', async () => {
                    const ch = window.realtime?.broadcastChannel;
                    if (!ch) throw new Error('broadcastChannel is null or undefined.');
                    if (ch.state !== 'joined') throw new Error(`Channel not joined. State: "${ch.state}".`);
                    return `State: ${ch.state}.`;
                }, 'Realtime');
                await check('Presence State Has Users', async () => {
                    const users = getUniqueUsers();
                    if (users.length === 0) throw new Error('No users in presence state. Realtime may not be syncing.');
                    return `${users.length} user(s) currently tracked.`;
                }, 'Realtime');

                await check('Command Structure', async () => {
                    const commandNames = new Set(Object.keys(commands));
                    for (const [name, cmd] of Object.entries(commands)) {
                        if (typeof cmd.description !== 'string' || !cmd.description) throw new Error(`Command "${name}" missing description.`);
                        if (typeof cmd.usage !== 'string' || !cmd.usage) throw new Error(`Command "${name}" missing usage.`);
                        if (typeof cmd.execute !== 'function') throw new Error(`Command "${name}" missing execute function.`);
                        if (cmd.aliases) {
                            for (const alias of cmd.aliases) {
                                if (commandNames.has(alias)) throw new Error(`Alias "${alias}" for "${name}" conflicts with existing command.`);
                            }
                        }
                    }
                    return `${Object.keys(commands).length} commands structured correctly.`;
                }, 'Command System');
                await check('Helper: getUniqueUsers deduplication', async () => {
                    const orig = presenceState;
                    const now = new Date().toISOString();
                    presenceState = {
                        'c1': [{ id: 'u1', username: 'A', joined_at: now }, { id: 'u2', username: 'B', joined_at: now }],
                        'c2': [{ id: 'u1', username: 'A', joined_at: now }, { id: 'u3', username: 'C', joined_at: now }]
                    };
                    const result = getUniqueUsers();
                    presenceState = orig;
                    if (result.length !== 3) throw new Error(`Expected 3 unique users, got ${result.length}.`);
                    return 'Correctly deduplicates across connections.';
                }, 'Command System');
                await check('Helper: findUserIdsByArgs all/exact/ambiguous/notfound', async () => {
                    const orig = presenceState;
                    const adminId = window.auth.currentUser?.id || 'admin-id';
                    const now = new Date().toISOString();
                    presenceState = { 'c1': [{ id: adminId, username: 'Admin', joined_at: now }, { id: 'u-exact', username: 'JohnDoe', joined_at: now }, { id: 'u-amb-1', username: 'tester', joined_at: now }, { id: 'u-amb-2', username: 'AnotherTester', joined_at: now }] };
                    const t1 = findUserIdsByArgs(['all']);
                    if (t1.foundIds.length !== 3) throw new Error(`"all" failed. Expected 3, got ${t1.foundIds.length}.`);
                    const t2 = findUserIdsByArgs(['JohnDoe']);
                    if (t2.foundIds.length !== 1 || t2.foundIds[0] !== 'u-exact') throw new Error('Exact match failed.');
                    const t3 = findUserIdsByArgs(['tester']);
                    if (t3.ambiguous.size !== 1) throw new Error('Ambiguous match failed.');
                    const t4 = findUserIdsByArgs(['nonexistent']);
                    if (t4.notFound.length !== 1) throw new Error('Not found test failed.');
                    presenceState = orig;
                    return 'All 4 cases handled correctly.';
                }, 'Command System');

                await check('API Latency: /api/config [DEPRECATED]', async () => {
                    return 'SKIPPED: Backend API endpoint removed.';
                }, 'Performance');
                await check('TMDB API Latency', async () => {
                    const t = Date.now();
                    await window.fetchFromTMDB('/configuration');
                    const ms = Date.now() - t;
                    if (ms > 8000) throw new Error(`Too slow: ${ms}ms`);
                    return `${ms}ms`;
                }, 'Performance');
                await check('Supabase DB Latency', async () => {
                    const t = Date.now();
                    await window.auth.supabase.from('profiles').select('id').limit(1);
                    const ms = Date.now() - t;
                    if (ms > 5000) throw new Error(`Too slow: ${ms}ms`);
                    return `${ms}ms`;
                }, 'Performance');

                await check('Custom Confirm Box Hidden', async () => {
                    const overlay = document.getElementById('custom-confirm-overlay');
                    if (!overlay) return 'Custom confirm overlay not found (good)';
                    const styles = window.getComputedStyle(overlay);
                    if (styles.display !== 'none' && styles.visibility !== 'hidden') {
                        throw new Error(`Custom confirm box visible: display=${styles.display}, visibility=${styles.visibility}`);
                    }
                    return 'Custom confirm box properly hidden';
                }, 'UI Integrity');

                await check('Admin Page Context', async () => {
                    const body = document.body;
                    const context = body.getAttribute('data-page-context');
                    if (context !== 'admin') throw new Error(`Wrong page context: ${context}`);
                    return 'Admin page context correct';
                }, 'UI Integrity');

                await check('Admin CSS Loaded', async () => {
                    const stylesheets = Array.from(document.styleSheets);
                    const adminCSS = stylesheets.find(sheet => sheet.href?.includes('admin.css'));
                    if (!adminCSS) throw new Error('admin.css not loaded');
                    return 'admin.css loaded successfully';
                }, 'UI Integrity');

                await check('Deprecated _fetchAuth Usage', async () => {
                    const originalFetchAuth = window.auth._fetchAuth;
                    let callCount = 0;
                    window.auth._fetchAuth = function (...args) {
                        callCount++;
                        return originalFetchAuth.apply(this, args);
                    };

                    try {
                        await findUsersInDatabase('test');
                    } catch (e) {
                    }

                    window.auth._fetchAuth = originalFetchAuth;
                    if (callCount > 0) {
                        throw new Error(`_fetchAuth called ${callCount} time(s) - needs migration`);
                    }
                    return 'No deprecated _fetchAuth calls detected';
                }, 'Code Quality');

                await check('Profiles Table Schema', async () => {
                    const { data, error } = await window.auth.supabase
                        .from('profiles')
                        .select('id, username, role, created_at, settings')
                        .limit(1);

                    if (error) throw new Error(`Schema check failed: ${error.message}`);
                    if (!data || data.length === 0) return 'Table exists but empty';

                    const sample = data[0];
                    const required = ['id', 'username', 'role', 'created_at'];
                    const missing = required.filter(field => !(field in sample));
                    if (missing.length > 0) throw new Error(`Missing fields: ${missing.join(', ')}`);

                    return `Schema OK. Sample user: ${sample.username || 'unnamed'}`;
                }, 'Database Schema');

                await check('Environment Variables', async () => {
                    if (!window.auth.supabase) throw new Error('Supabase client not initialized');

                    const supabaseUrl = window.auth.supabase.supabaseUrl;
                    const supabaseKey = window.auth.supabase.supabaseKey;

                    if (!supabaseUrl) throw new Error('Supabase URL not configured');
                    if (!supabaseKey) throw new Error('Supabase anon key not configured');

                    if (!supabaseUrl.includes('supabase.co')) throw new Error('Invalid Supabase URL format');

                    const maskedUrl = supabaseUrl.replace(/https:\/\//, '').split('.')[0] + '.***.supabase.co';
                    return `Environment configured: ${maskedUrl}`;
                }, 'Configuration');

                await check('Browser Compatibility', async () => {
                    const features = {
                        'Fetch API': typeof fetch !== 'undefined',
                        'LocalStorage': typeof localStorage !== 'undefined',
                        'SessionStorage': typeof sessionStorage !== 'undefined',
                        'WebSocket': typeof WebSocket !== 'undefined',
                        'IntersectionObserver': typeof IntersectionObserver !== 'undefined',
                        'MutationObserver': typeof MutationObserver !== 'undefined'
                    };

                    const missing = Object.entries(features)
                        .filter(([name, supported]) => !supported)
                        .map(([name]) => name);

                    if (missing.length > 0) throw new Error(`Missing browser features: ${missing.join(', ')}`);
                    return 'All required browser features available';
                }, 'Browser Environment');

                await check('Memory Usage', async () => {
                    if (performance.memory) {
                        const used = Math.round(performance.memory.usedJSHeapSize / 1024 / 1024);
                        const total = Math.round(performance.memory.totalJSHeapSize / 1024 / 1024);
                        const limit = Math.round(performance.memory.jsHeapSizeLimit / 1024 / 1024);

                        if (used > 100) throw new Error(`High memory usage: ${used}MB used`);
                        return `Memory: ${used}MB used / ${total}MB total / ${limit}MB limit`;
                    } else {
                        return 'Memory monitoring not available in this browser';
                    }
                }, 'Performance');

                await check('Network Connectivity', async () => {
                    try {
                        const response = await fetch('https://httpbin.org/get', {
                            method: 'HEAD',
                            mode: 'no-cors',
                            cache: 'no-cache'
                        });
                        return 'Network connectivity OK';
                    } catch (error) {
                        throw new Error(`Network issue: ${error.message}`);
                    }
                }, 'Network');

                printToTerminal("--- Diagnostic Complete ---", 'system-boot');
                printToTerminal(`Summary: ${passed} checks passed, ${failed} checks failed.`.replace(/ /g, '&nbsp;'), failed > 0 ? 'error' : 'info');
                terminalInput.disabled = false;
                terminalInput.focus();
            }
        },

        clearpresence: {
            description: 'Clears stale presence data from the admin display (does not affect Supabase).',
            usage: 'clearpresence',
            execute: () => {
                presenceState = {};
                announcedUsers.clear();
                for (const timeout of disconnectTimeouts.values()) {
                    clearTimeout(timeout);
                }
                disconnectTimeouts.clear();
                printToTerminal('Presence data cleared from admin display.', 'info');
            }
        },

        logout: {
            description: 'Logs out of the admin panel.',
            usage: 'logout',
            aliases: ['log'],
            execute: () => {
                promptForConfirmation('Are you sure you want to log out?', () => {
                    printToTerminal('Logging out...', 'info');
                    if (window.auth?.logout) setTimeout(() => window.auth._forceLogout(), 500);
                });
            }
        },
    };

    function executeCommand(input) {
        const parts = input.trim().split(/\s+/).filter(p => p);
        if (parts.length === 0) return;
        const commandName = parts[0].toLowerCase();
        const args = parts.slice(1);
        const command = commands[commandName] || Object.values(commands).find(cmd => cmd.aliases?.includes(commandName));
        if (command) {
            command.execute(args);
        } else {
            printToTerminal(`Command not found: ${commandName}. Type 'help' for a list of commands.`, 'error');
        }
    }

    function handleEnterKey() {
        const input = terminalInput.value.trim();
        printCommand(input);
        if (input) {
            commandHistory.unshift(input);
            if (commandHistory.length > 50) commandHistory.pop();
        }
        historyIndex = -1;
        if (isAwaitingConfirmation) {
            confirmationCallback(input);
        } else if (isAwaitingSelection) {
            selectionCallback(input);
        }
        else {
            executeCommand(input);
        }
        terminalInput.value = '';
        inputTextEl.textContent = '';
        terminalOutput.scrollTop = terminalOutput.scrollHeight;
    }

    terminalInput.addEventListener('input', () => {
        inputTextEl.textContent = terminalInput.value;
        terminalInputLine.scrollLeft = terminalInputLine.scrollWidth;
    });
    terminalInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleEnterKey();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (historyIndex < commandHistory.length - 1) {
                historyIndex++;
                terminalInput.value = commandHistory[historyIndex];
                inputTextEl.textContent = terminalInput.value;
            }
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (historyIndex > 0) {
                historyIndex--;
                terminalInput.value = commandHistory[historyIndex];
                inputTextEl.textContent = terminalInput.value;
            } else {
                historyIndex = -1;
                terminalInput.value = '';
                inputTextEl.textContent = '';
            }
        }
    });

    document.body.addEventListener('click', (e) => {
        if (e.target.tagName !== 'A') {
            terminalInput.focus();
        }
    });

    function showBootSequence(skipAnimation = false) {
        const bootMessages = [
            'Booting Vyla Admin Services...', 'Connecting to presence channel... OK', 'Initializing command interface... OK', 'Auth token verified... OK', '<br>',
            '██╗   ██╗██╗   ██╗██╗      █████╗ ', '██║   ██║╚██╗ ██╔╝██║     ██╔══██╗', '██║   ██║ ╚████╔╝ ██║     ███████║', '╚██╗ ██╔╝  ╚██╔╝  ██║     ██╔══██║', ' ╚████╔╝    ██║   ███████╗██║  ██║', '  ╚═══╝     ╚═╝   ╚══════╝╚═╝  ╚═╝', '<br>',
            'Vyla Admin Terminal [Version 2.1.0]', '(c) Vyla. All rights reserved.', "Type 'help' to see available commands.", '<br>',
        ].map(line => line.replace(/ /g, '&nbsp;'));

        if (skipAnimation) {
            printToTerminal(bootMessages.join('<br>'), 'system-boot');
            terminalInputLine.style.visibility = 'visible';
            terminalInput.focus();
            return;
        }

        let i = 0;

        function nextLine() {
            if (i < bootMessages.length) {
                printToTerminal(bootMessages[i], 'system-boot');
                i++;
                setTimeout(nextLine, 20);
            } else {
                terminalInputLine.style.visibility = 'visible';
                terminalInput.focus();
            }
        }
        nextLine();
    }

    window.adminHooks = {
        renderUserList: (newState) => {
            presenceState = newState;
        },
        userJoined: (user) => {
            if (disconnectTimeouts.has(user.id)) {
                clearTimeout(disconnectTimeouts.get(user.id));
                disconnectTimeouts.delete(user.id);
            } else if (!announcedUsers.has(user.id)) {
                announcedUsers.add(user.id);
                if (verbosePresenceLogging) {
                    printToTerminal(`[+] CONNECT: ${(user.username || 'guest')} (${user.id})`.replace(/ /g, '&nbsp;'), 'system-join');
                }
            }
        },
        userLeft: (user) => {
            if (disconnectTimeouts.has(user.id)) {
                clearTimeout(disconnectTimeouts.get(user.id));
            }
            const timeout = setTimeout(() => {
                if (verbosePresenceLogging) {
                    printToTerminal(`[-] DISCONNECT: ${(user.username || 'guest')} (${user.id})`.replace(/ /g, '&nbsp;'), 'system-leave');
                }
                disconnectTimeouts.delete(user.id);
                announcedUsers.delete(user.id);
            }, 2000);
            disconnectTimeouts.set(user.id, timeout);
        }
    };

    showBootSequence();
}

document.addEventListener("DOMContentLoaded", async () => {
    const pageContext = document.body.dataset.pageContext;
    if (pageContext === 'admin') {
        try {
            await window.getSupabaseClient();
            await window.auth.init();
            if (window.realtime && typeof window.realtime.updatePresenceState === 'function') {
                window.realtime.updatePresenceState({ page: 'admin', watching: 'Monitoring System' });
            }
        } catch (error) { }
        setupAdminPage();
    }
});

window.setupAdminPage = setupAdminPage;