var hayyizStorage = (typeof window !== 'undefined' && window.hayyizStorage) || (typeof localStorage !== 'undefined' ? localStorage : undefined);
/**
 * spaces.js — نظام المساحات والمهام المتزامنة التعاونية في منصة حيز (Hayyiz)
 * يتضمن المزامنة الفورية عبر Supabase Realtime، والتحكم بالمهام المستقلة والتعاونية وإحصائيات التركيز.
 */

(function (global) {
    'use strict';

    let currentUser = null;
    let activeWorkspaceId = 'all'; // 'all' or workspace UUID
    let currentTaskFilter = 'active'; // 'active' | 'completed'

    let workspacesCache = [];
    let workspaceMembersCache = {}; // workspace_id -> Array of members/profiles
    let tasksCache = [];
    let taskMembersCache = {}; // task_id -> Array of task_members/profiles
    let taskProgressCache = {}; // task_id -> Array of progress items
    let focusSessionsCache = [];
    let pendingWorkspaceInvitationsCache = [];

    let realtimeSubscription = null;
    let authListenerRegistered = false;
    let workspaceEpoch = 0;
    let workspaceSnapshotReady = false;
    let uiEventsBound = false;

    // Helper: Safe DOM query selector
    function $(id) {
        return document.getElementById(id);
    }

    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    /**
     * Central API Methods
     */
    async function getSupabase() {
        if (typeof ensureSupabaseLoaded === 'function') {
            return await ensureSupabaseLoaded();
        }
        return window.supabaseClient || null;
    }

    async function createWorkspace(name, description) {
        if (!currentUser) throw new Error('يرجى تسجيل الدخول أولاً');
        const client = await getSupabase();
        const { data, error } = await client.rpc('create_workspace', {
            p_name: name,
            p_description: description || null
        });

        if (error) {
            console.error('Failed to create workspace via RPC create_workspace:', error);
            throw new Error(error.message || 'فشل إنشاء المساحة');
        }

        if (!data || !data.success) {
            throw new Error((data && data.message) || 'تعذر إنشاء المساحة');
        }

        return data.workspace;
    }

    async function deleteWorkspace(workspaceId) {
        if (!currentUser) throw new Error('يرجى تسجيل الدخول أولاً');
        const client = await getSupabase();
        const { error } = await client.from('workspaces').delete().eq('id', workspaceId);
        if (error) throw error;
    }

    async function addWorkspaceMemberByEmail(workspaceId, email) {
        if (!currentUser) throw new Error('يرجى تسجيل الدخول أولاً');
        const client = await getSupabase();
        const { data, error } = await client.rpc('add_workspace_member_by_email', {
            p_workspace_id: workspaceId,
            p_email: email
        });

        if (error) throw error;
        return data;
    }

    async function removeWorkspaceMember(workspaceId, userId) {
        if (!currentUser) throw new Error('يرجى تسجيل الدخول أولاً');
        const client = await getSupabase();
        const { error } = await client.from('workspace_members')
            .delete()
            .eq('workspace_id', workspaceId)
            .eq('user_id', userId);

        if (error) throw error;
    }

    async function createWorkspaceTask({ title, description, scope, completion_mode, workspace_id, due_date, recipientUserIds = [] }) {
        if (!currentUser) throw new Error('يرجى تسجيل الدخول أولاً');
        if (scope === 'specific_users' && (!recipientUserIds || recipientUserIds.length === 0)) {
            throw new Error('يرجى اختيار مستلم واحد على الأقل للمهمة الموجهة');
        }

        const client = await getSupabase();
        const wsIdToPass = (scope === 'workspace' || (scope === 'specific_users' && workspace_id)) ? workspace_id : null;

        // Call atomic PostgreSQL RPC function create_synchronized_task
        const { data, error } = await client.rpc('create_synchronized_task', {
            p_title: title,
            p_description: description || null,
            p_scope: scope,
            p_completion_mode: completion_mode,
            p_workspace_id: wsIdToPass,
            p_due_date: due_date ? new Date(due_date).toISOString() : null,
            p_recipient_user_ids: recipientUserIds || []
        });

        if (error) {
            console.error('Failed to create task via RPC create_synchronized_task:', error);
            throw new Error(error.message || 'فشل إنشاء المهمة المتزامنة');
        }

        if (!data || !data.success) {
            throw new Error((data && data.message) || 'تعذر إنشاء المهمة');
        }

        return data.task;
    }

    async function deleteTask(taskId) {
        if (!currentUser) throw new Error('يرجى تسجيل الدخول أولاً');
        const client = await getSupabase();
        const { error } = await client.from('tasks').delete().eq('id', taskId);
        if (error) throw error;
    }

    async function updateTaskProgress(taskId, completed) {
        if (!currentUser) throw new Error('يرجى تسجيل الدخول أولاً');
        const userId = currentUser.id, epoch = workspaceEpoch;
        const client = await getSupabase();

        // Call atomic PostgreSQL RPC function set_task_progress_and_recalculate (fail-closed)
        const { data, error } = await client.rpc('set_task_progress_and_recalculate', {
            p_task_id: taskId,
            p_completed: completed
        });

        if (error) {
            console.error('Failed to update task progress via RPC set_task_progress_and_recalculate:', error);
            throw new Error(error.message || 'فشل تحديث حالة المهمة');
        }

        if (!data || !data.success) {
            throw new Error((data && data.message) || 'تعذر تحديث حالة المهمة');
        }
        if (epoch !== workspaceEpoch || currentUser?.id !== userId || (hayyizStorage.isCurrentUser && !hayyizStorage.isCurrentUser(userId))) {
            throw new Error('تغير الحساب؛ أعد فتح المهمة.');
        }

        // Update local memory cache strictly AFTER RPC success
        const allProgress = taskProgressCache[taskId] || [];
        let callerProg = allProgress.find(p => p.user_id === currentUser.id);
        if (callerProg) {
            callerProg.completed = completed;
        } else {
            allProgress.push({ task_id: taskId, user_id: currentUser.id, completed });
            taskProgressCache[taskId] = allProgress;
        }

        const task = tasksCache.find(t => t.id === taskId);
        if (task) {
            if (task.completion_mode === 'collaborative') {
                task.completed = Boolean(data.is_fully_completed);
            } else {
                task.completed = completed;
            }
        }
    }

    /**
     * Calculates Group Completion Progress for Collaborative Tasks
     */
    function calculateCollaborativeTaskProgress(task, progressList = []) {
        if (!task) return { totalRequired: 0, completedCount: 0, percentage: 0, isFullyCompleted: false };

        let requiredMemberIds = [];
        if (task.scope === 'specific_users' || task.scope === 'me') {
            requiredMemberIds = (taskMembersCache[task.id] || []).map(m => m.user_id);
            if (!requiredMemberIds.includes(task.creator_id)) requiredMemberIds.push(task.creator_id);
            if (task.workspace_id) {
                const activeMembers = new Set((workspaceMembersCache[task.workspace_id] || []).map(member => member.user_id));
                requiredMemberIds = requiredMemberIds.filter(id => activeMembers.has(id));
            }
        } else if (task.scope === 'workspace' && task.workspace_id) {
            requiredMemberIds = (workspaceMembersCache[task.workspace_id] || []).map(m => m.user_id);
        } else {
            requiredMemberIds = [task.creator_id];
        }

        requiredMemberIds = [...new Set(requiredMemberIds)];
        const totalRequired = Math.max(1, requiredMemberIds.length);
        const completedCount = new Set(progressList.filter(p => p.completed && requiredMemberIds.includes(p.user_id)).map(p => p.user_id)).size;
        const percentage = Math.min(100, Math.round((completedCount / totalRequired) * 100));
        const isFullyCompleted = (completedCount >= totalRequired);

        return { totalRequired, completedCount, percentage, isFullyCompleted };
    }

    /**
     * Clears all in-memory caches upon logout or user switch
     */
    function clearWorkspacesMemoryCache() {
        workspaceSnapshotReady = false;
        workspacesCache = [];
        workspaceMembersCache = {};
        tasksCache = [];
        taskMembersCache = {};
        taskProgressCache = {};
        focusSessionsCache = [];
        pendingWorkspaceInvitationsCache = [];
        renderPendingWorkspaceInvitations();

        if (realtimeSubscription) {
            const previousChannel = realtimeSubscription;
            getSupabase().then(client => {
                if (client) client.removeChannel(previousChannel);
            }).catch(() => {});
            realtimeSubscription = null;
        }
    }

    /**
     * Initializer for Workspaces Module
     */
    async function initWorkspacesModule() {
        if (!uiEventsBound) { setupUIEvents(); uiEventsBound = true; }

        const guestLoginButton = $('workspace-login-button');
        if (guestLoginButton && !guestLoginButton.dataset.hayyizAuthActionBound) {
            guestLoginButton.dataset.hayyizAuthActionBound = 'true';
            guestLoginButton.addEventListener('click', () => {
                if (typeof global.hayyizOpenAuthModal === 'function') {
                    global.hayyizOpenAuthModal('login');
                }
            });
        }

        if (typeof hayyizGetUser === 'function') {
            currentUser = await hayyizGetUser();
        } else if (typeof window !== 'undefined' && window.supabaseClient && window.supabaseClient.auth) {
            const { data } = await window.supabaseClient.auth.getUser();
            currentUser = data ? data.user : null;
        }

        const guestBanner = $('workspace-guest-banner');
        const client = await getSupabase();
        if (!authListenerRegistered && client && client.auth) {
            authListenerRegistered = true;
            client.auth.onAuthStateChange((event, session) => {
                const newUser = session ? session.user : null;
                if ((newUser?.id || null) === (currentUser?.id || null)) return;
                workspaceEpoch++;
                clearWorkspacesMemoryCache();
                currentUser = newUser;
                if (hayyizStorage.transitionTo && hayyizStorage.transitionTo(newUser?.id || null)) return;
                if (guestBanner) guestBanner.classList.toggle('hidden', Boolean(newUser));
                if (newUser) {
                    loadAllWorkspaceData();
                    setupRealtimeSubscriptions();
                } else {
                    renderWorkspaceTabs();
                    renderActiveWorkspaceHeader();
                    renderTasksList();
                }
            });
        }
        if (!currentUser) {
            clearWorkspacesMemoryCache();
            if (guestBanner) guestBanner.classList.remove('hidden');
            renderTasksList();
            return;
        }
        if (hayyizStorage.isCurrentUser && !hayyizStorage.isCurrentUser(currentUser.id)) {
            hayyizStorage.transitionTo(currentUser.id);
            return;
        }
        if (guestBanner) guestBanner.classList.add('hidden');

        await loadAllWorkspaceData();
        setupRealtimeSubscriptions();
    }

    // Supabase may cap a response at 1,000 rows. Fetch in bounded pages and
    // reject the whole snapshot if any page fails; partial data must never drive cleanup.
    async function fetchAllWorkspaceRows(createQuery, label) {
        const pageSize = 500;
        const rows = [];
        for (let offset = 0; ; offset += pageSize) {
            const { data, error } = await createQuery().range(offset, offset + pageSize - 1);
            if (error) throw new Error('تعذر تحميل ' + label + ': ' + (error.message || 'خطأ في الاتصال'));
            if (!Array.isArray(data)) throw new Error('استجابة غير صالحة أثناء تحميل ' + label + '.');
            rows.push(...data);
            if (data.length < pageSize) return rows;
        }
    }

    async function fetchWorkspaceRowsByIds(client, table, columns, idColumn, ids, label) {
        const rows = [];
        const batchSize = 200;
        for (let offset = 0; offset < ids.length; offset += batchSize) {
            const batch = ids.slice(offset, offset + batchSize);
            const page = await fetchAllWorkspaceRows(
                () => client.from(table).select(columns).in(idColumn, batch).order(idColumn, { ascending: true }).order('user_id', { ascending: true }),
                label
            );
            rows.push(...page);
        }
        return rows;
    }

    /**
     * Loads a complete, internally consistent workspace snapshot before touching local todos.
     * A failed or stale request leaves existing caches and local data untouched.
     */
    async function loadAllWorkspaceData() {
        workspaceSnapshotReady = false;
        const epoch = workspaceEpoch;
        const userId = currentUser?.id;
        const stillCurrent = () => epoch === workspaceEpoch && userId === currentUser?.id &&
            (!hayyizStorage.isCurrentUser || hayyizStorage.isCurrentUser(userId));
        try {
            const client = await getSupabase();
            if (!client || !currentUser || !stillCurrent()) return false;

            let invitations = [];
            if (typeof client.rpc === 'function') {
                const { data, error } = await client.rpc('get_my_workspace_invitations');
                if (!stillCurrent()) return false;
                if (error) {
                    console.warn('Could not load workspace invitations:', error);
                } else {
                    invitations = Array.isArray(data) ? data : [];
                }
            }

            // Build the complete snapshot in temporary variables. Do not reuse old
            // caches when a request fails or when a valid result is an empty array.
            const wsData = await fetchAllWorkspaceRows(
                () => client.from('workspaces')
                    .select('id, name, description, created_by, created_at')
                    .order('created_at', { ascending: false }).order('id', { ascending: true }),
                'المساحات'
            );
            if (!stillCurrent()) return false;

            const wsIds = wsData.map(workspace => workspace.id);
            const wm = wsIds.length
                ? await fetchWorkspaceRowsByIds(client, 'workspace_members',
                    'workspace_id, user_id, role, created_at, profiles(id, display_name)',
                    'workspace_id', wsIds, 'أعضاء المساحات')
                : [];
            if (!stillCurrent()) return false;

            const taskData = await fetchAllWorkspaceRows(
                () => client.from('tasks')
                    .select('id, creator_id, workspace_id, title, description, scope, completion_mode, due_date, completed, completed_at, created_at')
                    .order('created_at', { ascending: false }).order('id', { ascending: true }),
                'المهام المتزامنة'
            );
            if (!stillCurrent()) return false;

            const taskIds = taskData.map(task => task.id);
            const tm = taskIds.length
                ? await fetchWorkspaceRowsByIds(client, 'task_members',
                    'task_id, user_id, role, profiles(id, display_name)',
                    'task_id', taskIds, 'أعضاء المهام')
                : [];
            if (!stillCurrent()) return false;

            const tp = taskIds.length
                ? await fetchWorkspaceRowsByIds(client, 'task_progress',
                    'task_id, user_id, completed, completed_at, updated_at',
                    'task_id', taskIds, 'تقدم المهام')
                : [];
            if (!stillCurrent()) return false;

            const startOfWeekIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
            const fsData = await fetchAllWorkspaceRows(
                () => client.from('focus_sessions')
                    .select('id, user_id, task_id, workspace_id, duration_seconds, started_at, created_at')
                    .gte('created_at', startOfWeekIso)
                    .order('created_at', { ascending: false }).order('id', { ascending: true }),
                'جلسات التركيز'
            );
            if (!stillCurrent()) return false;

            // Commit all caches together only after every required query succeeded.
            const nextWorkspaceMembers = {};
            wm.forEach(member => {
                if (!nextWorkspaceMembers[member.workspace_id]) nextWorkspaceMembers[member.workspace_id] = [];
                nextWorkspaceMembers[member.workspace_id].push({
                    user_id: member.user_id,
                    role: member.role,
                    display_name: member.profiles ? (member.profiles.display_name || 'عضو') : 'عضو'
                });
            });

            const nextTaskMembers = {};
            tm.forEach(member => {
                if (!nextTaskMembers[member.task_id]) nextTaskMembers[member.task_id] = [];
                nextTaskMembers[member.task_id].push({
                    user_id: member.user_id,
                    role: member.role,
                    display_name: member.profiles ? (member.profiles.display_name || 'عضو') : 'عضو'
                });
            });

            const nextTaskProgress = {};
            tp.forEach(progress => {
                if (!nextTaskProgress[progress.task_id]) nextTaskProgress[progress.task_id] = [];
                nextTaskProgress[progress.task_id].push(progress);
            });

            if (!stillCurrent()) return false;
            workspacesCache = wsData;
            workspaceMembersCache = nextWorkspaceMembers;
            tasksCache = taskData;
            taskMembersCache = nextTaskMembers;
            taskProgressCache = nextTaskProgress;
            focusSessionsCache = fsData;
            pendingWorkspaceInvitationsCache = invitations;
            workspaceSnapshotReady = true;

            renderPendingWorkspaceInvitations();
            syncWorkspaceTasksToLocalTodos();
            renderWorkspaceTabs();
            renderActiveWorkspaceHeader();
            renderTasksList();
            renderFocusStats();
            return true;
        } catch (e) {
            console.error('Error loading workspace data; keeping existing local tasks:', e);
            return false;
        }
    }

    /**
     * Realtime Subscriptions with Granular Incremental Updates
     */
    function setupRealtimeSubscriptions() {
        if (!currentUser) return;
        const userId = currentUser.id, epoch = workspaceEpoch;
        const stillCurrent = () => epoch === workspaceEpoch && currentUser?.id === userId && (!hayyizStorage.isCurrentUser || hayyizStorage.isCurrentUser(userId));

        getSupabase().then(client => {
            if (!client || realtimeSubscription || !stillCurrent()) return;

            realtimeSubscription = client
                .channel('hayyiz-workspaces-realtime')
                .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, (payload) => {
                    if (stillCurrent()) handleRealtimeTaskChange(payload);
                })
                .on('postgres_changes', { event: '*', schema: 'public', table: 'task_progress' }, (payload) => {
                    if (stillCurrent()) handleRealtimeProgressChange(payload);
                })
                .on('postgres_changes', { event: '*', schema: 'public', table: 'workspace_members' }, (payload) => {
                    if (stillCurrent()) handleRealtimeMemberChange(payload);
                })
                .on('postgres_changes', { event: '*', schema: 'public', table: 'focus_sessions' }, (payload) => {
                    if (stillCurrent()) handleRealtimeFocusSessionChange(payload);
                })
                .subscribe();
        }).catch(() => {});
    }

    function handleRealtimeTaskChange(payload) {
        if (payload.eventType === 'INSERT' && payload.new) {
            if (!tasksCache.some(t => t.id === payload.new.id)) {
                tasksCache.unshift(payload.new);
            }
        } else if (payload.eventType === 'UPDATE' && payload.new) {
            const idx = tasksCache.findIndex(t => t.id === payload.new.id);
            if (idx >= 0) tasksCache[idx] = payload.new;
            else tasksCache.unshift(payload.new);
        } else if (payload.eventType === 'DELETE' && payload.old) {
            const deletedId = payload.old.id;
            tasksCache = tasksCache.filter(t => t.id !== deletedId);
            delete taskMembersCache[deletedId];
            delete taskProgressCache[deletedId];
        }
        syncWorkspaceTasksToLocalTodos();
        renderTasksList();
        renderActiveWorkspaceHeader();
    }

    function handleRealtimeProgressChange(payload) {
        if (payload.eventType === 'DELETE' && payload.old) {
            const taskId = payload.old.task_id;
            if (taskProgressCache[taskId]) {
                taskProgressCache[taskId] = taskProgressCache[taskId].filter(p => p.user_id !== payload.old.user_id);
            }
        } else if (payload.new) {
            const taskId = payload.new.task_id;
            if (!taskProgressCache[taskId]) taskProgressCache[taskId] = [];
            const idx = taskProgressCache[taskId].findIndex(p => p.user_id === payload.new.user_id);
            if (idx >= 0) taskProgressCache[taskId][idx] = payload.new;
            else taskProgressCache[taskId].push(payload.new);
        }

        // Recalculate task collaborative completion state if applicable
        if (payload.new || payload.old) {
            const tId = payload.new ? payload.new.task_id : payload.old.task_id;
            const task = tasksCache.find(t => t.id === tId);
            if (task && task.completion_mode === 'collaborative') {
                const { isFullyCompleted } = calculateCollaborativeTaskProgress(task, taskProgressCache[tId] || []);
                task.completed = isFullyCompleted;
            }
        }

        renderTasksList();
        renderActiveWorkspaceHeader();
    }

    function handleRealtimeMemberChange(payload) {
        const wsId = payload.new ? payload.new.workspace_id : (payload.old ? payload.old.workspace_id : null);
        if (!wsId) return;

        if (payload.eventType === 'DELETE' && payload.old) {
            if (workspaceMembersCache[wsId]) {
                workspaceMembersCache[wsId] = workspaceMembersCache[wsId].filter(m => m.user_id !== payload.old.user_id);
            }
        } else if (payload.eventType === 'INSERT' && payload.new) {
            const epoch = workspaceEpoch, userId = currentUser?.id;
            // Fetch profile info for new member without full re-fetch of all workspace data
            getSupabase().then(async (client) => {
                if (!client) return;
                const { data: prof } = await client.from('profiles').select('id, display_name').eq('id', payload.new.user_id).single();
                if (epoch !== workspaceEpoch || currentUser?.id !== userId || (hayyizStorage.isCurrentUser && !hayyizStorage.isCurrentUser(userId))) return;
                if (!workspaceMembersCache[wsId]) workspaceMembersCache[wsId] = [];
                if (!workspaceMembersCache[wsId].some(m => m.user_id === payload.new.user_id)) {
                    workspaceMembersCache[wsId].push({
                        user_id: payload.new.user_id,
                        role: payload.new.role || 'member',
                        display_name: prof?.display_name || 'عضو'
                    });
                }
                renderActiveWorkspaceHeader();
                renderTasksList();
            }).catch(() => {});
            return;
        }

        renderActiveWorkspaceHeader();
        renderTasksList();
    }

    function handleRealtimeFocusSessionChange(payload) {
        if (payload.eventType === 'DELETE' && payload.old) {
            focusSessionsCache = focusSessionsCache.filter(s => s.id !== payload.old.id);
        } else if (payload.eventType === 'INSERT' && payload.new) {
            if (!focusSessionsCache.some(s => s.id === payload.new.id)) {
                focusSessionsCache.unshift(payload.new);
            }
        } else if (payload.eventType === 'UPDATE' && payload.new) {
            const idx = focusSessionsCache.findIndex(s => s.id === payload.new.id);
            if (idx >= 0) focusSessionsCache[idx] = payload.new;
            else focusSessionsCache.unshift(payload.new);
        }
        renderFocusStats();
        renderActiveWorkspaceHeader();
    }


    /**
     * Render invitations addressed to the signed-in user.
     * Invitation details are returned only by a recipient-scoped RPC.
     */
    function renderPendingWorkspaceInvitations() {
        const panel = $('workspace-invitations-panel');
        const list = $('workspace-invitations-list');
        if (!panel || !list) return;

        list.replaceChildren();
        if (!currentUser || pendingWorkspaceInvitationsCache.length === 0) {
            panel.classList.add('hidden');
            return;
        }

        panel.classList.remove('hidden');
        pendingWorkspaceInvitationsCache.forEach(invitation => {
            const item = document.createElement('div');
            item.style.cssText = 'display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; padding: 0.85rem 0; border-bottom: 1px solid var(--border);';

            const details = document.createElement('div');
            details.style.cssText = 'min-width: 0; flex: 1;';
            const title = document.createElement('strong');
            title.textContent = invitation.workspace_name || 'مساحة دراسية';
            const description = document.createElement('p');
            description.style.cssText = 'margin: 0.25rem 0; color: var(--text-muted); font-size: 0.9rem;';
            description.textContent = invitation.workspace_description || 'تمت دعوتك للانضمام إلى هذه المساحة.';
            const inviter = document.createElement('p');
            inviter.style.cssText = 'margin: 0; color: var(--text-muted); font-size: 0.82rem;';
            inviter.textContent = 'الدعوة من: ' + (invitation.inviter_name || 'عضو');
            details.append(title, description, inviter);

            const actions = document.createElement('div');
            actions.style.cssText = 'display: flex; gap: 0.5rem; flex-wrap: wrap;';
            const accept = document.createElement('button');
            accept.type = 'button';
            accept.className = 'btn btn-primary btn-sm';
            accept.textContent = 'قبول الدعوة';
            const decline = document.createElement('button');
            decline.type = 'button';
            decline.className = 'btn btn-outline btn-sm';
            decline.textContent = 'رفض';

            const respond = async accepted => {
                accept.disabled = true;
                decline.disabled = true;
                try {
                    const client = await getSupabase();
                    const { data, error } = await client.rpc('respond_to_workspace_invitation', {
                        p_invitation_id: invitation.invitation_id,
                        p_accept: accepted
                    });
                    if (error) throw error;
                    if (!data || !data.success) {
                        throw new Error((data && data.message) || 'تعذر معالجة الدعوة.');
                    }
                    if (accepted) activeWorkspaceId = invitation.workspace_id;
                    alert(data.message || (accepted ? 'تم قبول الدعوة.' : 'تم رفض الدعوة.'));
                    await loadAllWorkspaceData();
                } catch (error) {
                    accept.disabled = false;
                    decline.disabled = false;
                    alert('تعذر معالجة الدعوة: ' + (error.message || ''));
                }
            };

            accept.addEventListener('click', () => respond(true));
            decline.addEventListener('click', () => respond(false));
            actions.append(accept, decline);
            item.append(details, actions);
            list.appendChild(item);
        });
    }

    /**
     * Render Workspace Tabs Navigation
     */
    function renderWorkspaceTabs() {
        const container = $('workspace-tabs-container');
        if (!container) return;

        container.innerHTML = `
            <button type="button" class="btn btn-outline ${activeWorkspaceId === 'all' ? 'active' : ''}" data-workspace-id="all">
                <i class="fa-solid fa-layer-group"></i> كل المهام المتزامنة
            </button>
        `;

        workspacesCache.forEach(ws => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `btn btn-outline ${activeWorkspaceId === ws.id ? 'active' : ''}`;
            btn.dataset.workspaceId = ws.id;
            btn.innerHTML = `<i class="fa-solid fa-folder-closed"></i> ${escapeHtml(ws.name)}`;
            container.appendChild(btn);
        });

        container.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', () => {
                container.querySelectorAll('button').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                activeWorkspaceId = btn.dataset.workspaceId;

                renderActiveWorkspaceHeader();
                renderTasksList();
            });
        });
    }

    /**
     * Render Active Workspace Detail Header
     */
    function renderActiveWorkspaceHeader() {
        const headerCard = $('active-workspace-header-card');
        if (!headerCard) return;

        if (activeWorkspaceId === 'all') {
            headerCard.classList.add('hidden');
            return;
        }

        const ws = workspacesCache.find(w => w.id === activeWorkspaceId);
        if (!ws) {
            headerCard.classList.add('hidden');
            return;
        }

        headerCard.classList.remove('hidden');
        $('active-ws-title').textContent = ws.name;
        $('active-ws-desc').textContent = ws.description || 'لا يوجد وصف للمساحة';

        const members = workspaceMembersCache[ws.id] || [];
        $('active-ws-members-count').textContent = members.length;

        // Member list rendering & Leave/Remove actions
        const membersListEl = $('active-ws-members-list');
        if (membersListEl) {
            membersListEl.innerHTML = '';
            const isOwner = currentUser && ws.created_by === currentUser.id;

            members.forEach(m => {
                const badge = document.createElement('div');
                badge.style.cssText = 'display: inline-flex; align-items: center; gap: 0.4rem; background: var(--surface); padding: 0.3rem 0.6rem; border-radius: 6px; border: 1px solid var(--border); font-size: 0.85rem;';
                badge.innerHTML = `<span><i class="fa-solid fa-user"></i> ${escapeHtml(m.display_name)} ${m.user_id === ws.created_by ? '(مالك)' : ''}</span>`;

                if (currentUser && (isOwner || m.user_id === currentUser.id) && m.user_id !== ws.created_by) {
                    const removeBtn = document.createElement('button');
                    removeBtn.type = 'button';
                    removeBtn.style.cssText = 'background: none; border: none; color: var(--danger); cursor: pointer; padding: 0 0.2rem; margin-right: 0.2rem;';
                    removeBtn.innerHTML = '<i class="fa-solid fa-xmark"></i>';
                    removeBtn.title = m.user_id === currentUser.id ? 'مغادرة المساحة' : 'إزالة العضو';
                    removeBtn.addEventListener('click', async () => {
                        if (confirm(m.user_id === currentUser.id ? 'هل أنت متأكد من مغادرة هذه المساحة؟' : `هل أنت متأكد من إزالة ${m.display_name}؟`)) {
                            try {
                                await removeWorkspaceMember(ws.id, m.user_id);
                                if (m.user_id === currentUser.id) activeWorkspaceId = 'all';
                                await loadAllWorkspaceData();
                            } catch (err) {
                                alert('حدث خطأ أثناء تنفيذ الطلب: ' + (err.message || ''));
                            }
                        }
                    });
                    badge.appendChild(removeBtn);
                }
                membersListEl.appendChild(badge);
            });
        }

        // Group Focus Time in Workspace
        const wsSessions = focusSessionsCache.filter(s => s.workspace_id === ws.id);
        const totalSecs = wsSessions.reduce((acc, s) => acc + (s.duration_seconds || 0), 0);
        const totalMins = Math.round(totalSecs / 60);
        const hours = Math.floor(totalMins / 60);
        const mins = totalMins % 60;
        $('active-ws-total-focus').textContent = hours > 0 ? `${hours}س ${mins}د` : `${mins}د`;

        // Calculate progress across tasks in workspace
        const wsTasks = tasksCache.filter(t => t.workspace_id === ws.id);
        const completedCount = wsTasks.filter(t => isTaskCompletedForDisplay(t)).length;
        const pct = wsTasks.length > 0 ? Math.round((completedCount / wsTasks.length) * 100) : 0;

        $('active-ws-progress-text').textContent = `${pct}% (${completedCount}/${wsTasks.length} مهام)`;
        $('active-ws-progress-bar').style.width = `${pct}%`;
    }

    /**
     * Helper: Determines task completion status for user / group display
     */
    function isTaskCompletedForDisplay(task) {
        if (!task) return false;
        if (task.completion_mode === 'collaborative') {
            return calculateCollaborativeTaskProgress(task, taskProgressCache[task.id] || []).isFullyCompleted;
        } else {
            // Independent completion mode: Check caller's progress only
            const userProg = (taskProgressCache[task.id] || []).find(p => p.user_id === (currentUser ? currentUser.id : ''));
            return userProg ? Boolean(userProg.completed) : false;
        }
    }

    /**
     * Helper to get or create a subject ID matching the workspace name
     */
    function getOrCreateSubjectForWorkspace(workspaceId, optWorkspaces) {
        if (!workspaceId) return null;
        const workspacesList = optWorkspaces || workspacesCache;
        const ws = workspacesList.find(w => w.id === workspaceId);
        if (!ws || !ws.name) return null;
        const wsName = ws.name.trim();
        if (!wsName) return null;

        if (typeof hayyizAddSubject === 'function') {
            const sub = hayyizAddSubject(wsName);
            return sub ? sub.id : null;
        } else if (typeof hayyizGetSubjects === 'function' && typeof hayyizSaveSubjects === 'function') {
            const subjects = hayyizGetSubjects();
            const existing = subjects.find(s => s && s.name === wsName);
            if (existing) return existing.id;
            const newSub = {
                id: typeof hayyizGenerateId === 'function' ? hayyizGenerateId() : ('sub_' + Date.now()),
                name: wsName,
                created: Date.now(),
                updated: Date.now(),
                focusMinutes: 0,
                sessions: 0
            };
            subjects.push(newSub);
            hayyizSaveSubjects(subjects);
            return newSub.id;
        }
        return null;
    }

    /**
     * Synchronizes tasks in workspacesCache to local hayyiz-todos for the current user.
     * Prevents duplicate todos, updates existing ones, and removes orphan workspace todos if deleted.
     */
    function syncWorkspaceTasksToLocalTodos(optTasks, optWorkspaces, optUser, optTaskProgress) {
        // Realtime or UI callbacks may run while a refresh is incomplete. Never
        // reconcile local todos until a full snapshot for this account is ready.
        if (!workspaceSnapshotReady && !Array.isArray(optTasks)) return;
        const user = optUser || currentUser;
        if (!user) return;
        if (typeof hayyizGetTodos !== 'function' || typeof hayyizSaveTodos !== 'function') return;

        const rawTasksList = optTasks || tasksCache;
        const workspacesList = optWorkspaces || workspacesCache;
        const progressCache = optTaskProgress || taskProgressCache;

        // Filter strictly for workspace tasks (workspace_id != null)
        const wsTasksList = (rawTasksList || []).filter(t => t && t.workspace_id !== null && t.workspace_id !== undefined);

        let todos = hayyizGetTodos();
        let changed = false;

        const validWsTaskIds = new Set(wsTasksList.map(t => t.id));

        // 1. Remove local todos that reference a workspaceTaskId which no longer exists in wsTasksList
        // Perform orphan cleanup ONLY when we have a workspace tasks list
        const initialLength = todos.length;
        todos = todos.filter(t => {
            const wsTaskId = t.workspaceTaskId || t.workspace_task_id;
            if (!wsTaskId) return true; // Keep personal tasks untouched
            return validWsTaskIds.has(wsTaskId);
        });

        if (todos.length !== initialLength) {
            changed = true;
        }

        // 2. Add or Update local todo for each permitted workspace task
        wsTasksList.forEach(wsTask => {
            const userProg = (progressCache[wsTask.id] || []).find(p => p.user_id === user.id);
            const userDone = Boolean(userProg && userProg.completed);
            const subjectId = getOrCreateSubjectForWorkspace(wsTask.workspace_id, workspacesList);

            const existingIdx = todos.findIndex(t => (t.workspaceTaskId || t.workspace_task_id) === wsTask.id);

            if (existingIdx >= 0) {
                // Update existing representation without changing personal task attributes
                const existing = todos[existingIdx];
                let itemChanged = false;

                if (existing.text !== wsTask.title) { existing.text = wsTask.title; itemChanged = true; }
                if (existing.completed !== userDone) {
                    existing.completed = userDone;
                    existing.status = userDone ? 'completed' : ((parseInt(existing.focusDone, 10) || 0) > 0 ? 'in-progress' : 'todo');
                    itemChanged = true;
                }
                if (wsTask.due_date && existing.date !== wsTask.due_date) { existing.date = wsTask.due_date; itemChanged = true; }
                if (subjectId && existing.subjectId !== subjectId) { existing.subjectId = subjectId; itemChanged = true; }
                if (!existing.workspaceTaskId) { existing.workspaceTaskId = wsTask.id; itemChanged = true; }
                if (!existing.workspaceId && wsTask.workspace_id) { existing.workspaceId = wsTask.workspace_id; itemChanged = true; }

                if (itemChanged) {
                    existing.updated = Date.now();
                    changed = true;
                }
            } else {
                // Create new local representation linked to workspaceTaskId
                const newTodo = {
                    id: typeof hayyizGenerateId === 'function' ? hayyizGenerateId() : ('h_ws_' + wsTask.id),
                    text: wsTask.title,
                    taskType: 'assignment',
                    priority: 'medium',
                    date: wsTask.due_date || null,
                    minutes: null,
                    subjectId: subjectId,
                    completed: userDone,
                    status: userDone ? 'completed' : 'todo',
                    created: new Date(wsTask.created_at || Date.now()).getTime() || Date.now(),
                    updated: Date.now(),
                    focusDone: 0,
                    sessionsDone: 0,
                    workspaceTaskId: wsTask.id,
                    workspaceId: wsTask.workspace_id
                };
                todos.unshift(newTodo);
                changed = true;
            }
        });

        if (changed) {
            hayyizSaveTodos(todos);
        }
    }

    /**
     * Render Synchronized Tasks List
     */
    function renderTasksList() {
        const container = $('tasks-list-container');
        const emptyState = $('tasks-empty-state');
        if (!container) return;

        container.innerHTML = '';

        let filtered = tasksCache;
        if (activeWorkspaceId !== 'all') {
            filtered = filtered.filter(t => t.workspace_id === activeWorkspaceId);
        }

        if (currentTaskFilter === 'active') {
            filtered = filtered.filter(t => !isTaskCompletedForDisplay(t));
        } else {
            filtered = filtered.filter(t => isTaskCompletedForDisplay(t));
        }

        if (filtered.length === 0) {
            if (emptyState) emptyState.classList.remove('hidden');
            return;
        }

        if (emptyState) emptyState.classList.add('hidden');

        filtered.forEach(task => {
            const card = createTaskCardNode(task);
            container.appendChild(card);
        });
    }

    /**
     * Constructs Task Card DOM Node
     */
    function createTaskCardNode(task) {
        const card = document.createElement('div');
        card.className = 'card';
        card.style.cssText = 'padding: 1rem; border: 1px solid var(--border); background: var(--bg); display: flex; flex-direction: column; gap: 0.75rem;';

        const isCompleted = isTaskCompletedForDisplay(task);

        // Header (Scope / Mode / Actions)
        const header = document.createElement('div');
        header.style.cssText = 'display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;';

        const scopeLabels = { me: 'شخصية', specific_users: 'مستخدمون محددون', workspace: 'مساحة كاملة' };
        const scopeBadge = `<span class="badge badge-personal">${scopeLabels[task.scope] || 'متزامنة'}</span>`;
        const modeBadge = `<span class="badge ${task.completion_mode === 'collaborative' ? 'badge-exam' : 'badge-completed'}">${task.completion_mode === 'collaborative' ? 'تعاونية (جماعية)' : 'مستقلة'}</span>`;

        header.innerHTML = `<div style="display: flex; gap: 0.4rem; align-items: center; flex-wrap: wrap;">${scopeBadge} ${modeBadge}</div>`;

        // Action Buttons
        const actionsDiv = document.createElement('div');
        actionsDiv.style.cssText = 'display: flex; gap: 0.4rem;';

        // Check current user completion state
        const userProg = (taskProgressCache[task.id] || []).find(p => p.user_id === (currentUser ? currentUser.id : ''));
        const userDone = userProg ? Boolean(userProg.completed) : false;

        const toggleCompleteBtn = document.createElement('button');
        toggleCompleteBtn.className = userDone ? 'btn btn-outline btn-sm' : 'btn btn-secondary btn-sm';
        toggleCompleteBtn.type = 'button';
        toggleCompleteBtn.innerHTML = userDone ? '<i class="fa-solid fa-rotate-left"></i> إلغاء الإكمال' : '<i class="fa-solid fa-check"></i> إكمال المهمة';
        toggleCompleteBtn.title = userDone ? 'إلغاء إكمال المهمة' : 'إكمال المهمة';
        toggleCompleteBtn.addEventListener('click', async () => {
            try {
                await updateTaskProgress(task.id, !userDone);
                syncWorkspaceTasksToLocalTodos();
                renderTasksList();
            } catch (err) {
                alert('حدث خطأ أثناء تحديث حالة المهمة: ' + (err.message || ''));
            }
        });
        actionsDiv.appendChild(toggleCompleteBtn);

        const pomoBtn = document.createElement('button');
        pomoBtn.className = 'btn btn-primary btn-sm';
        pomoBtn.type = 'button';
        pomoBtn.innerHTML = '<i class="fa-solid fa-play"></i> ابدأ Pomodoro';
        pomoBtn.addEventListener('click', () => {
            const taskObj = {
                text: task.title,
                workspaceTaskId: task.id,
                workspace_task_id: task.id,
                workspaceId: task.workspace_id,
                workspace_id: task.workspace_id
            };
            if (typeof hayyizLaunchPomodoro === 'function') {
                hayyizLaunchPomodoro(taskObj);
            } else {
                const url = `pomodoro.html?workspace_task_id=${encodeURIComponent(task.id)}${task.workspace_id ? '&workspace_id=' + encodeURIComponent(task.workspace_id) : ''}&task=${encodeURIComponent(task.title)}`;
                window.location.href = url;
            }
        });
        actionsDiv.appendChild(pomoBtn);

        if (currentUser && task.creator_id === currentUser.id) {
            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'btn btn-outline btn-sm';
            deleteBtn.type = 'button';
            deleteBtn.style.color = 'var(--danger)';
            deleteBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
            deleteBtn.title = 'حذف المهمة';
            deleteBtn.addEventListener('click', async () => {
                if (confirm(`هل أنت متأكد من حذف المهمة "${task.title}"؟`)) {
                    try {
                        await deleteTask(task.id);
                        tasksCache = tasksCache.filter(t => t.id !== task.id);
                                syncWorkspaceTasksToLocalTodos();
                        renderTasksList();
                    } catch (err) {
                        alert('حدث خطأ أثناء حذف المهمة: ' + (err.message || 'خطأ غير معروف'));
                    }
                }
            });
            actionsDiv.appendChild(deleteBtn);
        }

        header.appendChild(actionsDiv);
        card.appendChild(header);

        // Task Title & Description
        const body = document.createElement('div');
        const titleEl = document.createElement('h3');
        titleEl.style.cssText = 'margin: 0 0 0.3rem; font-size: 1.1rem; text-decoration: ' + (isCompleted ? 'line-through' : 'none');
        titleEl.textContent = task.title;
        body.appendChild(titleEl);

        if (task.description) {
            const descEl = document.createElement('p');
            descEl.style.cssText = 'margin: 0; color: var(--text-muted); font-size: 0.88rem;';
            descEl.textContent = task.description;
            body.appendChild(descEl);
        }
        card.appendChild(body);

        // Completion & Member Progress Breakdown Row
        const progressRow = document.createElement('div');
        progressRow.style.cssText = 'border-top: 1px dashed var(--border); padding-top: 0.6rem; display: flex; flex-direction: column; gap: 0.5rem;';

        const allProgress = taskProgressCache[task.id] || [];

        if (task.completion_mode === 'collaborative') {
            const { completedCount, totalRequired, percentage } = calculateCollaborativeTaskProgress(task, allProgress);

            progressRow.innerHTML = `
                <div style="display: flex; justify-content: space-between; font-size: 0.85rem;">
                    <span><i class="fa-solid fa-users-gear"></i> التقدم الجماعي المشترك</span>
                    <strong>${completedCount} / ${totalRequired} أُنجزت</strong>
                </div>
                <div style="background: var(--surface); border-radius: 6px; height: 8px; overflow: hidden;">
                    <div style="background: var(--success); width: ${percentage}%; height: 100%;"></div>
                </div>
            `;
        }

        // Individual Statuses Breakdown (Combine workspace members if scope === 'workspace')
        let membersList = taskMembersCache[task.id] || [];
        if (task.scope === 'workspace' && task.workspace_id) {
            const wsMembers = workspaceMembersCache[task.workspace_id] || [];
            const memberMap = new Map();
            wsMembers.forEach(m => memberMap.set(m.user_id, m));
            membersList.forEach(m => memberMap.set(m.user_id, m));
            membersList = Array.from(memberMap.values());
        }

        const statusListEl = document.createElement('div');
        statusListEl.style.cssText = 'display: flex; gap: 0.8rem; flex-wrap: wrap; align-items: center; font-size: 0.85rem; margin-top: 0.2rem;';

        membersList.forEach(m => {
            const isMe = currentUser && m.user_id === currentUser.id;
            const userProg = allProgress.find(p => p.user_id === m.user_id);
            const userDone = userProg ? Boolean(userProg.completed) : false;

            const item = document.createElement('div');
            item.style.cssText = 'display: flex; align-items: center; gap: 0.3rem; background: var(--surface); padding: 0.25rem 0.6rem; border-radius: 6px; border: 1px solid var(--border);';

            if (isMe) {
                const chk = document.createElement('input');
                chk.type = 'checkbox';
                chk.checked = userDone;
                chk.addEventListener('change', async () => {
                    try {
                        await updateTaskProgress(task.id, chk.checked);
                        renderTasksList();
                    } catch (err) {
                        chk.checked = !chk.checked;
                        alert('حدث خطأ أثناء تحديث حالة المهمة: ' + (err.message || ''));
                    }
                });
                item.appendChild(chk);
                const label = document.createElement('span');
                label.style.fontWeight = 'bold';
                label.textContent = 'أنت (' + (userDone ? '✅' : '⬜') + ')';
                item.appendChild(label);
            } else {
                item.innerHTML = `<span>${userDone ? '✅' : '⬜'}</span> <span>${escapeHtml(m.display_name)}</span>`;
            }

            statusListEl.appendChild(item);
        });

        progressRow.appendChild(statusListEl);
        card.appendChild(progressRow);

        // Focus Time per Task
        const taskSessions = focusSessionsCache.filter(s => s.task_id === task.id);
        const taskSecs = taskSessions.reduce((acc, s) => acc + (s.duration_seconds || 0), 0);
        if (taskSecs > 0) {
            const taskMins = Math.round(taskSecs / 60);
            const focusBadge = document.createElement('div');
            focusBadge.style.cssText = 'font-size: 0.82rem; color: var(--primary); font-weight: 600; display: flex; align-items: center; gap: 0.3rem;';
            focusBadge.innerHTML = `<i class="fa-solid fa-clock"></i> تم التركيز على المهمة: ${taskMins} دقيقة`;
            card.appendChild(focusBadge);
        }

        return card;
    }

    /**
     * Render Focus Statistics Dashboard
     */
    function renderFocusStats() {
        if (!currentUser) return;

        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()).getTime();

        let todaySecs = 0;
        let weekSecs = 0;
        let workspaceSecs = 0;
        const taskFocusMap = {};

        focusSessionsCache.forEach(s => {
            if (s.user_id !== currentUser.id) return;
            const duration = s.duration_seconds || 0;
            const sessionTime = new Date(s.created_at || s.started_at).getTime();

            if (sessionTime >= startOfToday) todaySecs += duration;
            if (sessionTime >= startOfWeek) weekSecs += duration;
            if (s.workspace_id) workspaceSecs += duration;

            if (s.task_id) {
                taskFocusMap[s.task_id] = (taskFocusMap[s.task_id] || 0) + duration;
            }
        });

        $('stat-today-focus').textContent = `${Math.round(todaySecs / 60)}د`;
        $('stat-week-focus').textContent = `${Math.round(weekSecs / 60)}د`;
        $('stat-workspace-focus').textContent = `${Math.round(workspaceSecs / 60)}د`;

        let topTaskId = null;
        let maxSecs = 0;
        Object.entries(taskFocusMap).forEach(([tId, secs]) => {
            if (secs > maxSecs) {
                maxSecs = secs;
                topTaskId = tId;
            }
        });

        if (topTaskId) {
            const topTask = tasksCache.find(t => t.id === topTaskId);
            $('stat-top-task').textContent = topTask ? `${topTask.title} (${Math.round(maxSecs / 60)}د)` : '-';
        } else {
            $('stat-top-task').textContent = '-';
        }
    }

    /**
     * UI Event Handlers & Modals Wiring
     */
    function setupUIEvents() {
        const closeBtns = document.querySelectorAll('.close-modal');
        closeBtns.forEach(btn => btn.addEventListener('click', () => {
            document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
        }));

        const btnCreateWs = $('btn-create-workspace');
        if (btnCreateWs) btnCreateWs.addEventListener('click', () => {
            if (!currentUser) {
                if (typeof hayyizOpenAuthModal === 'function') hayyizOpenAuthModal('login');
                return;
            }
            $('modal-create-workspace').classList.remove('hidden');
        });

        const btnCreateTask = $('btn-create-task');
        if (btnCreateTask) btnCreateTask.addEventListener('click', () => {
            if (!currentUser) {
                if (typeof hayyizOpenAuthModal === 'function') hayyizOpenAuthModal('login');
                return;
            }
            populateWorkspaceSelectorInModal();
            populateSpecificUsersList();
            $('modal-create-task').classList.remove('hidden');
        });

        // Add Member Button
        const btnAddMember = $('btn-add-member');
        if (btnAddMember) btnAddMember.addEventListener('click', () => {
            if (!currentUser) return;
            $('modal-add-member').classList.remove('hidden');
        });

        // Delete Workspace Button
        const btnDeleteWs = $('btn-delete-workspace');
        if (btnDeleteWs) btnDeleteWs.addEventListener('click', async () => {
            if (activeWorkspaceId === 'all') return;
            const ws = workspacesCache.find(w => w.id === activeWorkspaceId);
            if (!ws) return;

            if (confirm(`هل أنت متأكد من حذف المساحة "${ws.name}" بجميع مهامها؟`)) {
                try {
                    await deleteWorkspace(ws.id);
                    activeWorkspaceId = 'all';
                    await loadAllWorkspaceData();
                } catch (err) {
                    alert('حدث خطأ أثناء حذف المساحة: ' + (err.message || ''));
                }
            }
        });

        // Form Submit: Add Member by Email
        const formAddMember = $('form-add-member');
        if (formAddMember) {
            formAddMember.addEventListener('submit', async (e) => {
                e.preventDefault();
                const email = $('member-email-input').value.trim();
                if (!email || activeWorkspaceId === 'all') return;

                try {
                    const res = await addWorkspaceMemberByEmail(activeWorkspaceId, email);
                    if (res && res.success) {
                        alert(res.message || 'تمت معالجة طلب الدعوة.');
                        formAddMember.reset();
                        $('modal-add-member').classList.add('hidden');
                        await loadAllWorkspaceData();
                    } else {
                        alert(res.message || 'تعذر إرسال الدعوة.');
                    }
                } catch (err) {
                    alert('حدث خطأ أثناء دعوة العضو: ' + (err.message || ''));
                }
            });
        }

        // Form Submit: Create Workspace
        const formCreateWs = $('form-create-workspace');
        if (formCreateWs) {
            formCreateWs.addEventListener('submit', async (e) => {
                e.preventDefault();
                const name = $('ws-name-input').value.trim();
                const desc = $('ws-desc-input').value.trim();
                if (!name) return;

                try {
                    await createWorkspace(name, desc);
                    formCreateWs.reset();
                    $('modal-create-workspace').classList.add('hidden');
                    await loadAllWorkspaceData();
                } catch (err) {
                    alert('حدث خطأ أثناء إنشاء المساحة: ' + (err.message || ''));
                }
            });
        }

        // Form Submit: Create Synchronized Task
        const formCreateTask = $('form-create-task');
        if (formCreateTask) {
            formCreateTask.addEventListener('submit', async (e) => {
                e.preventDefault();
                const title = $('task-title-input').value.trim();
                const description = $('task-desc-input').value.trim();
                const scope = $('task-scope-select').value;
                const workspace_id = $('task-workspace-select').value || null;
                const completion_mode = $('task-completion-mode-select').value;
                const due_date = $('task-due-date-input').value || null;

                // Extract recipient user IDs from checkboxes
                const recipientUserIds = [];
                const listEl = $('members-checkboxes-list');
                if (listEl) {
                    listEl.querySelectorAll('input[type="checkbox"]:checked').forEach(chk => {
                        recipientUserIds.push(chk.value);
                    });
                }

                if (!title) return;

                try {
                    const createdTask = await createWorkspaceTask({
                        title,
                        description,
                        scope,
                        completion_mode,
                        workspace_id,
                        due_date,
                        recipientUserIds
                    });

                    formCreateTask.reset();
                    $('modal-create-task').classList.add('hidden');
                    // Incremental local update without full workspace reload
                    if (createdTask && !tasksCache.some(t => t.id === createdTask.id)) {
                        tasksCache.unshift(createdTask);
                        syncWorkspaceTasksToLocalTodos();
                        renderTasksList();
                        renderActiveWorkspaceHeader();
                    } else {
                        await loadAllWorkspaceData();
                    }
                } catch (err) {
                    alert('حدث خطأ أثناء إضافة المهمة: ' + (err.message || ''));
                }
            });
        }

        // Scope Selector Change Logic
        const scopeSelect = $('task-scope-select');
        const wsSelect = $('task-workspace-select');

        if (scopeSelect) {
            scopeSelect.addEventListener('change', () => {
                const val = scopeSelect.value;
                const wsGroup = $('workspace-select-group');
                const usersGroup = $('specific-users-group');

                if (val === 'workspace' || val === 'specific_users') {
                    if (wsGroup) wsGroup.style.display = 'block';
                    if (val === 'specific_users') {
                        if (usersGroup) usersGroup.classList.remove('hidden');
                        populateSpecificUsersList();
                    } else {
                        if (usersGroup) usersGroup.classList.add('hidden');
                    }
                } else {
                    if (wsGroup) wsGroup.style.display = 'none';
                    if (usersGroup) usersGroup.classList.add('hidden');
                }
            });
        }

        if (wsSelect) {
            wsSelect.addEventListener('change', () => {
                if (scopeSelect && scopeSelect.value === 'specific_users') {
                    populateSpecificUsersList();
                }
            });
        }

        // Task Filter Buttons
        const filterBtns = document.querySelectorAll('#task-filter-buttons .filter-btn');
        filterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                filterBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentTaskFilter = btn.dataset.taskFilter;
                renderTasksList();
            });
        });
    }

    /**
     * Populates Specific Users Checkbox List for Task Creation
     */
    function populateSpecificUsersList() {
        const listEl = $('members-checkboxes-list');
        const wsSelect = $('task-workspace-select');
        if (!listEl) return;

        listEl.innerHTML = '';

        const selectedWsId = wsSelect ? wsSelect.value : (activeWorkspaceId !== 'all' ? activeWorkspaceId : null);

        if (!selectedWsId) {
            listEl.innerHTML = '<span style="font-size:0.85rem; color: var(--text-muted);">يرجى اختيار مساحة أولاً لاختيار المستلمين منها.</span>';
            return;
        }

        const membersToDisplay = workspaceMembersCache[selectedWsId] || [];
        const otherMembers = membersToDisplay.filter(m => currentUser && m.user_id !== currentUser.id);

        if (otherMembers.length === 0) {
            listEl.innerHTML = '<span style="font-size:0.85rem; color: var(--text-muted);">لا يوجد أعضاء آخرون في هذه المساحة. قم بدعوة أعضاء للمساحة أولاً.</span>';
            return;
        }

        otherMembers.forEach(m => {
            const label = document.createElement('label');
            label.style.cssText = 'display: flex; align-items: center; gap: 0.5rem; font-size: 0.88rem; cursor: pointer;';

            const chk = document.createElement('input');
            chk.type = 'checkbox';
            chk.value = m.user_id;

            label.appendChild(chk);
            label.appendChild(document.createTextNode(m.display_name));
            listEl.appendChild(label);
        });
    }

    /**
     * Fills Workspace Dropdown Selector in Task Creation Modal
     */
    function populateWorkspaceSelectorInModal() {
        const select = $('task-workspace-select');
        if (!select) return;

        select.innerHTML = '';
        workspacesCache.forEach(ws => {
            const opt = document.createElement('option');
            opt.value = ws.id;
            opt.textContent = ws.name;
            if (ws.id === activeWorkspaceId) opt.selected = true;
            select.appendChild(opt);
        });
    }

    // Auto Init on DOM Load
    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initWorkspacesModule);
        } else {
            initWorkspacesModule();
        }
    }

    if (global.__HAYYIZ_TEST__ === true) {
        global.__hayyizWorkspaceTestHooks = {
            fetchAllWorkspaceRows,
            loadAllWorkspaceData,
            setCurrentUser(user) { currentUser = user; },
            getCaches() {
                return { workspacesCache, tasksCache, workspaceMembersCache, taskMembersCache, taskProgressCache, focusSessionsCache, workspaceSnapshotReady };
            }
        };
    }

    // Export public interfaces
    global.initWorkspacesModule = initWorkspacesModule;
    global.calculateCollaborativeTaskProgress = calculateCollaborativeTaskProgress;
    global.syncWorkspaceTasksToLocalTodos = syncWorkspaceTasksToLocalTodos;
    global.getOrCreateSubjectForWorkspace = getOrCreateSubjectForWorkspace;

})(typeof window !== 'undefined' ? window : global);
