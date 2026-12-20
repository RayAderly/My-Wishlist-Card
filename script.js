let db = null;
const DB_NAME = 'KpopWishlistDB';
const DB_VERSION = 6;
const DEFAULT_ACCENT_HEX = '#758850';
const DEFAULT_AVATAR = "data:image/svg+xml;utf8,<svg xmlns='http://w3.org' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23eef1ef'/><circle cx='50' cy='38' r='18' fill='%23758850'/><path d='M20 88c0-17 13-28 30-28s30 11 30 28' fill='%23758850'/></svg>";
const CREATOR_EMAIL = 'veronikanarch@gmail.com';
const CREATOR_PASSWORD = 'vlad3282';
const HELPER_EMAIL = 'mywishlist.cards@gmail.com';
const HELPER_PASSWORD = 'wish605rrcards1';
const HELPER_USER_ID = 'user_site_helper';
const MAX_GROUP_MEMBERS = 20;
const MAX_WARNINGS_BEFORE_BAN = 5;
const MAX_SAVED_SESSIONS = 3;
const MAX_ACCOUNTS_PER_EMAIL = 1;
const SUPABASE_URL = 'https://fyblnpcktztbhmaqicvc.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_3Qac49vBTN8MxeLAbdiZQA_t4HuvrlR';

function getSavedSessionIds() {
    try {
        const raw = JSON.parse(localStorage.getItem('wishlist_session_ids') || '[]');
        return Array.isArray(raw) ? raw : [];
    } catch {
        return [];
    }
}

function addSessionUserId(userId) {
    if (!userId) return;
    let ids = getSavedSessionIds().filter(id => id !== userId);
    ids.unshift(userId);
    if (ids.length > MAX_SAVED_SESSIONS) {
        ids = ids.slice(0, MAX_SAVED_SESSIONS);
    }
    localStorage.setItem('wishlist_session_ids', JSON.stringify(ids));
    localStorage.setItem('wishlist_current_user_id', userId);
}

function removeSessionUserId(userId) {
    const ids = getSavedSessionIds().filter(id => id !== userId);
    localStorage.setItem('wishlist_session_ids', JSON.stringify(ids));
    return ids;
}

async function sendOtpToEmail(email) {
    try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/otp`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': SUPABASE_ANON_KEY,
            },
            body: JSON.stringify({
                email: email.trim().toLowerCase(),
                create_user: true
            })
        });
        const data = await res.json();
        if (!res.ok) {
            await showSiteAlert(data.msg || data.error_description || data.message || String(res.status), 'Ошибка отправки кода');
            return false;
        }
        return true;
    } catch (e) {
        await showSiteAlert(e.message, 'Ошибка сети');
        return false;
    }
}

async function verifyOtpFromEmail(email, token) {
    try {
        const res = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': SUPABASE_ANON_KEY,
            },
            body: JSON.stringify({
                email: email.trim().toLowerCase(),
                token: token.trim(),
                type: 'email'
            })
        });
        if (!res.ok) {
            await showSiteAlert('Неверный или просроченный код из письма!', 'Ошибка подтверждения');
            return false;
        }
        return true;
    } catch (e) {
        await showSiteAlert(e.message, 'Ошибка проверки кода');
        return false;
    }
}
const SB_HEADERS = {
    'Content-Type': 'application/json',
    'apikey': SUPABASE_ANON_KEY
};

async function sbSelect(table, query = '') {
    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}${query}`, {
            headers: SB_HEADERS
        });
        if (!res.ok) return null;
        return await res.json();
    } catch (e) {
        console.warn('Supabase select error:', table, e);
        return null;
    }
}

async function sbUpsert(table, row) {
    try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?on_conflict=id`, {
            method: 'POST',
            headers: {
                ...SB_HEADERS,
                'Prefer': 'resolution=merge-duplicates,return=minimal'
            },
            body: JSON.stringify(row)
        });
        if (!res.ok) {
            const errText = await res.text();
            console.error('Supabase upsert failed:', table, res.status, errText);
            return false;
        }
        return true;
    } catch (e) {
        console.warn('Supabase upsert error:', table, e);
        return false;
    }
}

async function sbDeleteById(table, id) {
    try {
        await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: SB_HEADERS
        });
    } catch (e) {
        console.warn('Supabase delete error:', table, e);
    }
}

function userToCloudRow(u) {
    return {
        id: u.id,
        email: (u.email || '').toLowerCase(),
        password_hash: u.passwordHash || '',
        nickname: u.nickname || 'Пользователь',
        avatar: u.avatar || DEFAULT_AVATAR,
        banner: u.banner || '',
        bio: u.bio || '',
        role: u.role || 'user',
        friends: Array.isArray(u.friends) ? u.friends : [],
        last_nick_change: u.lastNickChange || null,
        warnings_count: Number(u.warningsCount || 0),
        is_banned: Boolean(u.isBanned),
        last_seen: Number(u.lastSeen || 0),
        hide_last_seen: Boolean(u.hideLastSeen),
        last_seen_exceptions: Array.isArray(u.lastSeenExceptions) ? u.lastSeenExceptions : [],
        ult_groups: Array.isArray(u.ultGroups) ? u.ultGroups : []
    };
}

function cloudRowToUser(r) {
    return {
        id: r.id,
        email: (r.email || '').toLowerCase(),
        passwordHash: r.password_hash || '',
        nickname: r.nickname || 'Пользователь',
        avatar: r.avatar || DEFAULT_AVATAR,
        banner: r.banner || '',
        bio: r.bio || '',
        role: r.role || 'user',
        friends: Array.isArray(r.friends) ? r.friends : [],
        lastNickChange: r.last_nick_change || null,
        warningsCount: Number(r.warnings_count || 0),
        isBanned: Boolean(r.is_banned),
        lastSeen: Number(r.last_seen || 0),
        hideLastSeen: Boolean(r.hide_last_seen),
        lastSeenExceptions: Array.isArray(r.last_seen_exceptions) ? r.last_seen_exceptions : [],
        ultGroups: Array.isArray(r.ult_groups) ? r.ult_groups : []
    };
}

const ONLINE_THRESHOLD_MS = 65 * 1000;
let presenceTimerId = null;

async function updateCurrentUserPresence(isLeaving = false) {
    if (!state.currentUser || state.currentUser.id === HELPER_USER_ID) return;
    const now = isLeaving ? (Date.now() - ONLINE_THRESHOLD_MS - 5000) : Date.now();
    state.currentUser.lastSeen = now;
    await dbPutLocal('users', state.currentUser);

    const payload = { last_seen: now };
    const url = `${SUPABASE_URL}/rest/v1/app_users?id=eq.${encodeURIComponent(state.currentUser.id)}`;

    try {
        await fetch(url, {
            method: 'PATCH',
            headers: {
                ...SB_HEADERS,
                'Prefer': 'return=minimal'
            },
            body: JSON.stringify(payload),
            keepalive: true
        });
    } catch {}
}

function startPresenceHeartbeat() {
    if (presenceTimerId) clearInterval(presenceTimerId);
    updateCurrentUserPresence(false);
    presenceTimerId = setInterval(() => {
        if (state.currentUser && document.visibilityState === 'visible') {
            updateCurrentUserPresence(false);
        }
    }, 30000);
}

function getUserPresenceInfo(targetUser, viewerUser) {
    if (!targetUser) return { isOnline: false, text: '' };
    if (targetUser.id === HELPER_USER_ID || targetUser.role === 'helper') {
        return { isOnline: true, text: 'в сети' };
    }

    const viewerId = viewerUser ? viewerUser.id : '';
    const isSelf = viewerId === targetUser.id;
    const isException = Array.isArray(targetUser.lastSeenExceptions) && targetUser.lastSeenExceptions.includes(viewerId);
    const hideExact = Boolean(targetUser.hideLastSeen) && !isSelf && !isException;

    const lastSeen = Number(targetUser.lastSeen || 0);
    const isOnline = lastSeen > 0 && (Date.now() - lastSeen <= ONLINE_THRESHOLD_MS);

    if (hideExact) {
        return {
            isOnline: false,
            text: 'был(а) недавно в сети'
        };
    }

    if (isOnline) {
        return {
            isOnline: true,
            text: 'в сети'
        };
    }

    if (!lastSeen) {
        return {
            isOnline: false,
            text: 'был(а) недавно в сети'
        };
    }

    const d = new Date(lastSeen);
    const now = new Date();
    const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const isToday = d.toDateString() === now.toDateString();

    if (isToday) {
        return {
            isOnline: false,
            text: `был(а) в сети в ${timeStr}`
        };
    }

    const dateStr = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
    return {
        isOnline: false,
        text: `был(а) в сети ${dateStr} в ${timeStr}`
    };
}

function chatToCloudRow(c) {
    return {
        id: c.id,
        type: c.type || 'direct',
        name: c.name || '',
        avatar: c.avatar || DEFAULT_AVATAR,
        description: c.description || '',
        owner_id: c.ownerId || '',
        admins: Array.isArray(c.admins) ? c.admins : [],
        members: Array.isArray(c.members) ? c.members : [],
        updated_at: c.updatedAt || Date.now()
    };
}

function cloudRowToChat(r) {
    return {
        id: r.id,
        type: r.type || 'direct',
        name: r.name || '',
        avatar: r.avatar || DEFAULT_AVATAR,
        description: r.description || '',
        ownerId: r.owner_id || '',
        admins: Array.isArray(r.admins) ? r.admins : [],
        members: Array.isArray(r.members) ? r.members : [],
        updatedAt: Number(r.updated_at || Date.now())
    };
}

function messageToCloudRow(m) {
    return {
        id: m.id,
        chat_id: m.chatId,
        sender_id: m.senderId,
        text: m.text,
        created_at: m.createdAt || Date.now()
    };
}

function cloudRowToMessage(r) {
    return {
        id: r.id,
        chatId: r.chat_id,
        senderId: r.sender_id,
        text: r.text,
        createdAt: Number(r.created_at || Date.now())
    };
}

function folderToCloudRow(f) {
    return {
        id: f.id,
        owner_id: f.ownerId,
        name: f.name,
        banner: f.banner || null,
        color: f.color || DEFAULT_ACCENT_HEX,
        is_pinned: Boolean(f.isPinned),
        is_hidden: Boolean(f.isHidden),
        group: f.group || '',
        slots_per_page: f.slotsPerPage || 6
    };
}

function cloudRowToFolder(r) {
    return {
        id: r.id,
        ownerId: r.owner_id,
        name: r.name,
        banner: r.banner || null,
        color: r.color || DEFAULT_ACCENT_HEX,
        isPinned: Boolean(r.is_pinned),
        isHidden: Boolean(r.is_hidden),
        group: r.group || '',
        slotsPerPage: r.slots_per_page || 6
    };
}

function userCardToCloudRow(c) {
    return {
        id: c.id,
        owner_id: c.ownerId,
        global_id: c.globalId || '',
        image: c.image,
        caption: c.caption || '',
        group: c.group || '',
        album: c.album || '',
        card_type: c.cardType || 'album',
        store: c.store || '',
        version: c.version || '',
        is_wish: Boolean(c.isWish),
        binder_ids: Array.isArray(c.binderIds) ? c.binderIds : []
    };
}

function cloudRowToUserCard(r) {
    return {
        id: r.id,
        ownerId: r.owner_id,
        globalId: r.global_id || '',
        image: r.image,
        caption: r.caption || '',
        group: r.group || '',
        album: r.album || '',
        cardType: r.card_type || 'album',
        store: r.store || '',
        version: r.version || '',
        isWish: Boolean(r.is_wish),
        binderIds: Array.isArray(r.binder_ids) ? r.binder_ids : []
    };
}

async function syncAllCloudData() {
    const [
        cloudCards,
        cloudGroups,
        cloudAlbums,
        cloudVersions,
        cloudStores,
        cloudUsers,
        cloudFolders,
        cloudUserCards
    ] = await Promise.all([
        sbSelect('global_cards', '?select=*&order=created_at.desc'),
        sbSelect('groups', '?select=name'),
        sbSelect('albums', '?select=*'),
        sbSelect('versions', '?select=*'),
        sbSelect('stores', '?select=name'),
        sbSelect('app_users', '?select=*&order=created_at.asc'),
        sbSelect('folders', '?select=*'),
        sbSelect('user_cards', '?select=*')
    ]);

    if (Array.isArray(cloudUsers)) {
        const cloudIds = new Set(cloudUsers.map(r => r.id));
        const mergedUsers = [];

        for (const r of cloudUsers) {
            const mapped = cloudRowToUser(r);
            mergedUsers.push(mapped);
            await dbPutLocal('users', mapped);
        }
        for (const u of state.users) {
            if (!cloudIds.has(u.id)) {
                const ok = await sbUpsert('app_users', userToCloudRow(u));
                if (ok) mergedUsers.push(u);
            }
        }
        state.users = mergedUsers;
    }

    if (Array.isArray(cloudFolders)) {
        const cloudIds = new Set(cloudFolders.map(r => r.id));
        const mergedFolders = [];

        for (const r of cloudFolders) {
            const mapped = cloudRowToFolder(r);
            mergedFolders.push(mapped);
            await dbPutLocal('folders', mapped);
        }
        for (const f of state.allFolders) {
            if (!cloudIds.has(f.id)) {
                const ok = await sbUpsert('folders', folderToCloudRow(f));
                if (ok) mergedFolders.push(f);
            }
        }
        state.allFolders = mergedFolders;
    }

    if (Array.isArray(cloudUserCards)) {
        const cloudIds = new Set(cloudUserCards.map(r => r.id));
        const mergedCards = [];

        for (const r of cloudUserCards) {
            const mapped = cloudRowToUserCard(r);
            mergedCards.push(mapped);
            await dbPutLocal('cards', mapped);
        }
        for (const c of state.allUserCards) {
            if (!cloudIds.has(c.id)) {
                const ok = await sbUpsert('user_cards', userCardToCloudRow(c));
                if (ok) mergedCards.push(c);
            }
        }
        state.allUserCards = mergedCards;
    }

    if (Array.isArray(cloudCards)) {
        const globalMap = new Map(state.globalCards.map(c => [c.id, c]));
        for (const r of cloudCards) {
            const mapped = {
                id: r.id,
                image: r.image,
                caption: r.caption || '',
                group: r.group || '',
                album: r.album || '',
                cardType: r.card_type || 'album',
                store: r.store || '',
                version: r.version || '',
                createdBy: r.created_by || ''
            };
            globalMap.set(mapped.id, mapped);
            await dbPutLocal('globalCards', mapped);
        }
        for (const g of state.globalCards) {
            if (!cloudCards.some(r => r.id === g.id)) {
                await sbUpsert('global_cards', {
                    id: g.id,
                    image: g.image,
                    caption: g.caption,
                    group: g.group,
                    album: g.album,
                    card_type: g.cardType,
                    store: g.store,
                    version: g.version,
                    created_by: g.createdBy
                });
            }
        }
        state.globalCards = [...globalMap.values()];
    }

    if (Array.isArray(cloudGroups)) {
        const merged = new Set([...state.groups, ...cloudGroups.map(g => g.name)]);
        state.groups = [...merged].sort((a, b) => a.localeCompare(b));
        for (const name of state.groups) {
            await dbPutLocal('groups', { name });
        }
    }

    if (Array.isArray(cloudAlbums)) {
        const map = new Map(state.albums.map(a => [a.id, a]));
        cloudAlbums.forEach(a => map.set(a.id, { id: a.id, group: a.group, name: a.name }));
        state.albums = [...map.values()];
        for (const a of state.albums) {
            await dbPutLocal('albums', a);
        }
    }

    if (Array.isArray(cloudVersions)) {
        const map = new Map(state.versions.map(v => [v.id, v]));
        cloudVersions.forEach(v => map.set(v.id, { id: v.id, group: v.group, album: v.album, name: v.name }));
        state.versions = [...map.values()];
        for (const v of state.versions) {
            await dbPutLocal('versions', v);
        }
    }

    if (Array.isArray(cloudStores)) {
        const merged = new Set([...state.stores, ...cloudStores.map(s => s.name)]);
        state.stores = [...merged].sort((a, b) => a.localeCompare(b));
        for (const name of state.stores) {
            await dbPutLocal('stores', { name });
        }
    }
	
    const [cloudChats, cloudMessages, cloudPending] = await Promise.all([
        sbSelect('chats', '?select=*&order=updated_at.desc'),
        sbSelect('messages', '?select=*&order=created_at.asc'),
        sbSelect('pending_cards', '?select=*&order=created_at.desc')
    ]);

    if (Array.isArray(cloudChats)) {
        const chatsMap = new Map();
        for (const r of cloudChats) {
            const mapped = cloudRowToChat(r);
            chatsMap.set(mapped.id, mapped);
            await dbPutLocal('chats', mapped);
        }
        for (const c of state.chats) {
            if (!chatsMap.has(c.id)) {
                const ok = await sbUpsert('chats', chatToCloudRow(c));
                if (ok) chatsMap.set(c.id, c);
            }
        }
        state.chats = [...chatsMap.values()];
    }

    if (Array.isArray(cloudMessages)) {
        const msgsMap = new Map();
        for (const r of cloudMessages) {
            const mapped = cloudRowToMessage(r);
            msgsMap.set(mapped.id, mapped);
            await dbPutLocal('messages', mapped);
        }
        for (const m of state.messages) {
            if (!msgsMap.has(m.id)) {
                const ok = await sbUpsert('messages', messageToCloudRow(m));
                if (ok) msgsMap.set(m.id, m);
            }
        }
        state.messages = [...msgsMap.values()].sort((a, b) => a.createdAt - b.createdAt);
    }

    if (Array.isArray(cloudPending)) {
        const pendingMap = new Map();
        for (const r of cloudPending) {
            const mapped = {
                id: r.id,
                image: r.image,
                caption: r.caption || '',
                group: r.group || '',
                album: r.album || '',
                cardType: r.card_type || 'album',
                store: r.store || '',
                version: r.version || '',
                isWish: Boolean(r.is_wish),
                createdBy: r.created_by || '',
                createdAt: Number(r.created_at || Date.now())
            };
            pendingMap.set(mapped.id, mapped);
            await dbPutLocal('pendingCards', mapped);
        }
        state.pendingCards = [...pendingMap.values()].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }

    if (state.currentUser) {
        const refreshed = state.users.find(u => u.id === state.currentUser.id);
        if (refreshed) state.currentUser = refreshed;
    }
    syncCurrentUserCollections();
}

async function ensureHelperAccount() {
    let helper = state.users.find(u => u.id === HELPER_USER_ID || u.email.toLowerCase() === HELPER_EMAIL.toLowerCase());
    const helperHash = await hashPassword(HELPER_PASSWORD);
    if (!helper) {
        helper = {
            id: HELPER_USER_ID,
            email: HELPER_EMAIL.toLowerCase(),
            passwordHash: helperHash,
            nickname: 'Помощник сайта',
            avatar: DEFAULT_AVATAR,
            bio: 'Официальный помощник и система уведомлений о нарушениях My wishlist.',
            role: 'helper',
            friends: [],
            warningsCount: 0,
            isBanned: false
        };
        await dbPut('users', helper);
        state.users.push(helper);
    } else {
        let updated = false;
        if (helper.role !== 'helper') { helper.role = 'helper'; updated = true; }
        if (helper.passwordHash !== helperHash) { helper.passwordHash = helperHash; updated = true; }
        if (helper.email.toLowerCase() !== HELPER_EMAIL.toLowerCase()) { helper.email = HELPER_EMAIL.toLowerCase(); updated = true; }
        if (updated) await dbPut('users', helper);
    }
    return helper;
}

async function ensureHelperChatForUser(userId) {
    if (!userId || userId === HELPER_USER_ID) return null;
    const chatId = `helper_chat_${userId}`;
    let chat = state.chats.find(c => c.id === chatId);
    if (!chat) {
        chat = {
            id: chatId,
            type: 'helper',
            name: 'Помощник сайта',
            avatar: DEFAULT_AVATAR,
            description: 'Системные уведомления от администрации сайта',
            ownerId: HELPER_USER_ID,
            admins: [],
            members: [HELPER_USER_ID, userId],
            updatedAt: Date.now()
        };
        await dbPut('chats', chat);
        state.chats.unshift(chat);
    }
    return chat;
}

async function sendHelperNotificationToUser(targetUserId, text) {
    if (!targetUserId || targetUserId === HELPER_USER_ID) return;
    await ensureHelperAccount();
    const chat = await ensureHelperChatForUser(targetUserId);
    if (!chat) return;

    const msg = {
        id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        chatId: chat.id,
        senderId: HELPER_USER_ID,
        text,
        createdAt: Date.now()
    };
    await dbPut('messages', msg);
    state.messages.push(msg);
    chat.updatedAt = msg.createdAt;
    await dbPut('chats', chat);
}

function containsProfanity(text) {
    if (!text) return false;
    const normalized = normalizeProfanityText(text);
    return BAD_WORDS_PATTERNS.some(rx => rx.test(text) || rx.test(normalized));
}

async function recordUserProfanityViolation(user, contextLabel = '') {
    if (!user || ['creator', 'helper'].includes(user.role)) return;

    await ensureHelperAccount();
    const chat = await ensureHelperChatForUser(user.id);

    user.warningsCount = (Number(user.warningsCount) || 0) + 1;
    const remaining = Math.max(0, MAX_WARNINGS_BEFORE_BAN - user.warningsCount);

    let msgText = '';
    if (user.warningsCount >= MAX_WARNINGS_BEFORE_BAN) {
        user.isBanned = true;
        msgText = `⛔ Нарушение #${user.warningsCount} из ${MAX_WARNINGS_BEFORE_BAN} (использование нецензурной лексики${contextLabel ? ` в разделе «${contextLabel}»` : ''}). Лимит нарушений исчерпан — ваш аккаунт автоматически заблокирован.`;
    } else {
        msgText = `⚠️ Зафиксировано нарушение #${user.warningsCount} из ${MAX_WARNINGS_BEFORE_BAN}: использование нецензурной лексики${contextLabel ? ` (${contextLabel})` : ''}. Осталось предупреждений до блокировки аккаунта: ${remaining}.`;
    }

    await dbPut('users', user);

    if (chat) {
        const msg = {
            id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            chatId: chat.id,
            senderId: HELPER_USER_ID,
            text: msgText,
            createdAt: Date.now()
        };
        await dbPut('messages', msg);
        state.messages.push(msg);
        chat.updatedAt = msg.createdAt;
        await dbPut('chats', chat);
    }

    if (user.isBanned && state.currentUser && state.currentUser.id === user.id) {
        await showSiteAlert(
            'Ваш аккаунт автоматически заблокирован за достижение 5 нарушений (использование нецензурной лексики). Подробности в чате с Помощником сайта.',
            '⛔ Аккаунт заблокирован'
        );
        removeSessionUserId(user.id);
        state.currentUser = null;
        localStorage.removeItem('wishlist_current_user_id');
        syncCurrentUserCollections();
        switchView('home');
    }
}

let state = {
    currentUser: null,
    users: [],
    allFolders: [],
    allUserCards: [],
    pendingCards: [],
    groups: [],
    folders: [],
    myCards: [],
    globalCards: [],
    albums: [],
    versions: [],
    stores: [],
    chats: [],
    messages: [],
    activeChatId: null,
    currentView: 'home',
    viewedProfileId: null,
    profileTab: 'binders',
    binderPage: 0,
    myCardsFilter: { query: '', group: '', album: '', type: '', detail: '' },
    catalogFilter: { query: '', group: '', album: '', type: '', detail: '' }
};

const BINDER_LAYOUTS = {
    2:  { cols: 2, isSpread: true,  spreadDir: 'row' },
    3:  { cols: 3, isSpread: true,  spreadDir: 'row' },
    4:  { cols: 2, isSpread: true,  spreadDir: 'row' },
    6:  { cols: 3, isSpread: false, spreadDir: 'row' },
    9:  { cols: 3, isSpread: false, spreadDir: 'row' },
    12: { cols: 4, isSpread: false, spreadDir: 'row' }
};

async function hashPassword(password) {
    if (window.crypto && window.crypto.subtle) {
        const encoder = new TextEncoder();
        const data = encoder.encode('wishlist_salt_' + password);
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return btoa(unescape(encodeURIComponent('wishlist_salt_' + password)));
}

function isCreator() {
    return state.currentUser && state.currentUser.role === 'creator';
}

function isModeratorOrCreator() {
    return state.currentUser && ['creator', 'moderator', 'admin'].includes(state.currentUser.role);
}

function getFolderSlots(folder) {
    return (folder && BINDER_LAYOUTS[folder.slotsPerPage]) ? folder.slotsPerPage : 6;
}

function hexToRgbString(hex) {
    const clean = (hex || DEFAULT_ACCENT_HEX).replace('#', '');
    const r = parseInt(clean.substring(0, 2), 16) || 117;
    const g = parseInt(clean.substring(2, 4), 16) || 136;
    const b = parseInt(clean.substring(4, 6), 16) || 80;
    return `${r}, ${g}, ${b}`;
}

function createCustomColorPicker({ value = DEFAULT_ACCENT_HEX, onInput, onChange }) {
    let currentHex = (value || DEFAULT_ACCENT_HEX).toUpperCase();

    const presetColors = [
        '#758850', '#8fa368', '#52796f', '#3a7ca5',
        '#6c8ead', '#7b68ee', '#9b5de5', '#c77dff',
        '#e07a5f', '#d9534f', '#e5b800', '#f4a261',
        '#d4a373', '#8d6e63', '#6c757d', '#2c3028'
    ];

    const wrap = document.createElement('div');
    wrap.className = 'custom-color-picker-wrap';

    const swatchBtn = document.createElement('button');
    swatchBtn.type = 'button';
    swatchBtn.className = 'custom-color-swatch-btn';
    swatchBtn.style.backgroundColor = currentHex;
    swatchBtn.title = 'Выбрать цвет';

    const popover = document.createElement('div');
    popover.className = 'custom-color-popover';

    const popTitle = document.createElement('div');
    popTitle.className = 'custom-color-popover-title';
    popTitle.textContent = '🎨 Выбор цвета';

    const presetsGrid = document.createElement('div');
    presetsGrid.className = 'custom-color-presets';

    const customRow = document.createElement('div');
    customRow.className = 'custom-color-hex-row';

    const hexInput = document.createElement('input');
    hexInput.type = 'text';
    hexInput.className = 'custom-color-hex-input';
    hexInput.maxLength = 7;
    hexInput.value = currentHex;
    hexInput.placeholder = '#758850';

    const hueSlider = document.createElement('input');
    hueSlider.type = 'range';
    hueSlider.min = '0';
    hueSlider.max = '360';
    hueSlider.value = '80';
    hueSlider.className = 'custom-color-hue-slider';

    const hslToHex = (h, s, l) => {
        s /= 100;
        l /= 100;
        const a = s * Math.min(l, 1 - l);
        const f = n => {
            const k = (n + h / 30) % 12;
            const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
            return Math.round(255 * color).toString(16).padStart(2, '0');
        };
        return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
    };

    const applyColor = (newHex, isFinal = false) => {
        if (!/^#[0-9A-Fa-f]{6}$/.test(newHex)) return;
        currentHex = newHex.toUpperCase();
        swatchBtn.style.backgroundColor = currentHex;
        hexInput.value = currentHex;

        presetsGrid.querySelectorAll('.color-preset-dot').forEach(dot => {
            dot.classList.toggle('active', dot.dataset.hex === currentHex);
        });

        if (typeof onInput === 'function') onInput(currentHex);
        if (isFinal && typeof onChange === 'function') onChange(currentHex);
    };

    presetColors.forEach(hex => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'color-preset-dot' + (hex.toUpperCase() === currentHex ? ' active' : '');
        dot.dataset.hex = hex.toUpperCase();
        dot.style.backgroundColor = hex;
        dot.onclick = (e) => {
            e.stopPropagation();
            applyColor(hex, true);
        };
        presetsGrid.appendChild(dot);
    });

    hueSlider.oninput = (e) => {
        e.stopPropagation();
        const hex = hslToHex(Number(e.target.value), 42, 52);
        applyColor(hex, false);
    };
    hueSlider.onchange = () => {
        if (typeof onChange === 'function') onChange(currentHex);
    };

    hexInput.oninput = (e) => {
        let val = e.target.value.trim();
        if (!val.startsWith('#')) val = '#' + val;
        if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
            applyColor(val, true);
        }
    };

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'modal-btn-confirm';
    doneBtn.style.cssText = 'padding:6px 12px; font-size:12px;';
    doneBtn.textContent = 'ОК';
    doneBtn.onclick = (e) => {
        e.stopPropagation();
        wrap.classList.remove('open');
        if (typeof onChange === 'function') onChange(currentHex);
    };

    customRow.append(hexInput, doneBtn);
    popover.append(popTitle, presetsGrid, hueSlider, customRow);
    popover.onclick = (e) => e.stopPropagation();

    swatchBtn.onclick = (e) => {
        e.stopPropagation();
        const wasOpen = wrap.classList.contains('open');
        document.querySelectorAll('.custom-color-picker-wrap.open').forEach(el => el.classList.remove('open'));
        if (!wasOpen) wrap.classList.add('open');
    };

    wrap.append(swatchBtn, popover);

    return {
        element: wrap,
        setValue: (val) => applyColor(val, false),
        getValue: () => currentHex
    };
}

function getFolderColor(folder) {
    if (!folder) return DEFAULT_ACCENT_HEX;
    return folder.color || localStorage.getItem('binder_color_' + folder.id) || DEFAULT_ACCENT_HEX;
}

function getUserSiteTheme() {
    return localStorage.getItem('wishlist_site_theme') || 'light';
}

function getUserAccentHex() {
    return localStorage.getItem('wishlist_user_accent') || DEFAULT_ACCENT_HEX;
}

function applySiteThemeAndAccent() {
    const theme = getUserSiteTheme();
    document.documentElement.classList.remove('theme-dark', 'theme-black');
    if (theme === 'dark') document.documentElement.classList.add('theme-dark');
    if (theme === 'black') document.documentElement.classList.add('theme-black');

    const isBinder = Boolean(state.allFolders.find(f => f.id === state.currentView));
    const folder = isBinder ? state.allFolders.find(f => f.id === state.currentView) : null;
    setPageAppearance(isBinder, folder ? getFolderColor(folder) : getUserAccentHex());
}

function setPageAppearance(isBinder, hexColor) {
    const baseHex = getUserAccentHex();
    const activeHex = isBinder ? (hexColor || baseHex) : baseHex;
    const rgbStr = hexToRgbString(activeHex);

    document.documentElement.style.setProperty('--accent-rgb', rgbStr);
    document.documentElement.style.setProperty('--accent', `rgb(${rgbStr})`);
    document.documentElement.style.setProperty('--accent-light', `rgba(${rgbStr}, 0.15)`);

    const theme = getUserSiteTheme();
    const defaultBg = theme === 'black' ? '#000000' : (theme === 'dark' ? '#2B2B2B' : 'rgb(244, 245, 240)');

    if (isBinder) {
        document.documentElement.classList.add('in-binder');
        document.body.classList.add('in-binder');
        const bgTint = `rgba(${rgbStr}, 0.25)`;
        document.documentElement.style.setProperty('background-color', bgTint, 'important');
        document.body.style.setProperty('background-color', bgTint, 'important');
    } else {
        document.documentElement.classList.remove('in-binder');
        document.body.classList.remove('in-binder');
        document.documentElement.style.setProperty('background-color', defaultBg, 'important');
        document.body.style.setProperty('background-color', defaultBg, 'important');
    }
}

function initDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = (e) => {
            db = e.target.result;
            const storesToCreate = [
                { name: 'users', key: 'id' },
                { name: 'folders', key: 'id' },
                { name: 'albums', key: 'id' },
                { name: 'versions', key: 'id' },
                { name: 'stores', key: 'name' },
                { name: 'chats', key: 'id' },
				{ name: 'cards', key: 'id' },
                { name: 'globalCards', key: 'id' },
                { name: 'pendingCards', key: 'id' },
                { name: 'groups', key: 'name' },

                { name: 'messages', key: 'id' }
            ];
            storesToCreate.forEach(s => {
                if (!db.objectStoreNames.contains(s.name)) {
                    db.createObjectStore(s.name, { keyPath: s.key });
                }
            });
        };
        request.onsuccess = (e) => {
            db = e.target.result;
            resolve(db);
        };
        request.onerror = (e) => reject(e);
    });
}

function dbGetAll(storeName) {
    return new Promise((resolve) => {
        if (!db.objectStoreNames.contains(storeName)) return resolve([]);
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
    });
}

function dbPutLocal(storeName, item) {
    return new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readwrite');
        const req = tx.objectStore(storeName).put(item);
        req.onsuccess = () => resolve();
    });
}

async function dbPut(storeName, item) {
    await dbPutLocal(storeName, item);
    if (storeName === 'users') {
        await sbUpsert('app_users', userToCloudRow(item));
    } else if (storeName === 'folders') {
        await sbUpsert('folders', folderToCloudRow(item));
    } else if (storeName === 'cards') {
        await sbUpsert('user_cards', userCardToCloudRow(item));
    } else if (storeName === 'chats') {
        const ok = await sbUpsert('chats', chatToCloudRow(item));
        if (!ok) console.error('Не удалось сохранить чат в Supabase:', item);
    } else if (storeName === 'messages') {
        const ok = await sbUpsert('messages', messageToCloudRow(item));
        if (!ok) {
            await showSiteAlert('Сообщение не сохранилось в облако Supabase. Проверьте таблицы chats и messages.', 'Ошибка облака');
        }
    }
}

async function dbDelete(storeName, id) {
    await new Promise((resolve) => {
        const tx = db.transaction(storeName, 'readwrite');
        const req = tx.objectStore(storeName).delete(id);
        req.onsuccess = () => resolve();
    });
    if (storeName === 'users') {
        await sbDeleteById('app_users', id);
    } else if (storeName === 'folders') {
        await sbDeleteById('folders', id);
    } else if (storeName === 'cards') {
        await sbDeleteById('user_cards', id);
    } else if (storeName === 'chats') {
        await sbDeleteById('chats', id);
    } else if (storeName === 'messages') {
        await sbDeleteById('messages', id);
    }
}

function processImageFile(file, maxWidth = 800) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;
                if (width > maxWidth) {
                    height = Math.round((height * maxWidth) / width);
                    width = maxWidth;
                }
                canvas.width = width;
                canvas.height = height;
                canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', 0.85));
            };
            img.src = event.target.result;
        };
        reader.readAsDataURL(file);
    });
}
async function ensureTaxonomyEntry({ group, album, cardType, store, version }) {
    const cleanGroup = (group || '').trim();
    const cleanAlbum = (album || '').trim();
    const cleanStore = (store || '').trim();
    const cleanVersion = (version || '').trim();

    if (cleanGroup) {
        const exists = state.groups.some(g => g.toLowerCase() === cleanGroup.toLowerCase());
        if (!exists) {
            await dbPutLocal('groups', { name: cleanGroup });
            await sbUpsert('groups', { name: cleanGroup });
            state.groups.push(cleanGroup);
            state.groups.sort((a, b) => a.localeCompare(b));
        }
    }

    if (cleanGroup && cleanAlbum) {
        const albumKey = `${cleanGroup.toLowerCase()}::${cleanAlbum.toLowerCase()}`;
        const exists = state.albums.some(a => `${a.group.toLowerCase()}::${a.name.toLowerCase()}` === albumKey);
        if (!exists) {
            const item = { id: albumKey, group: cleanGroup, name: cleanAlbum };
            await dbPutLocal('albums', item);
            await sbUpsert('albums', item);
            state.albums.push(item);
        }
    }

    if (cardType === 'pob' && cleanStore) {
        const exists = state.stores.some(s => s.toLowerCase() === cleanStore.toLowerCase());
        if (!exists) {
            await dbPutLocal('stores', { name: cleanStore });
            await sbUpsert('stores', { name: cleanStore });
            state.stores.push(cleanStore);
            state.stores.sort((a, b) => a.localeCompare(b));
        }
    }

    if (cardType === 'album' && cleanGroup && cleanAlbum && cleanVersion) {
        const verKey = `${cleanGroup.toLowerCase()}::${cleanAlbum.toLowerCase()}::${cleanVersion.toLowerCase()}`;
        const exists = state.versions.some(v => `${v.group.toLowerCase()}::${v.album.toLowerCase()}::${v.name.toLowerCase()}` === verKey);
        if (!exists) {
            const item = { id: verKey, group: cleanGroup, album: cleanAlbum, name: cleanVersion };
            await dbPutLocal('versions', item);
            await sbUpsert('versions', item);
            state.versions.push(item);
        }
    }
}

function rebuildTaxonomyFromExistingCards() {
    const allCards = [...(state.globalCards || []), ...(state.allUserCards || [])];

    const groupsSet = new Set(state.groups || []);
    const storesSet = new Set(state.stores || []);
    const albumsMap = new Map((state.albums || []).map(a => [`${a.group.toLowerCase()}::${a.name.toLowerCase()}`, a]));
    const versionsMap = new Map((state.versions || []).map(v => [`${v.group.toLowerCase()}::${v.album.toLowerCase()}::${v.name.toLowerCase()}`, v]));

    for (const c of allCards) {
        const g = (c.group || '').trim();
        const a = (c.album || '').trim();
        const s = (c.store || '').trim();
        const v = (c.version || '').trim();

        if (g) groupsSet.add(g);
        if (g && a) {
            const aKey = `${g.toLowerCase()}::${a.toLowerCase()}`;
            if (!albumsMap.has(aKey)) {
                albumsMap.set(aKey, { id: aKey, group: g, name: a });
            }
        }
        if (c.cardType === 'pob' && s) {
            storesSet.add(s);
        }
        if (c.cardType === 'album' && g && a && v) {
            const vKey = `${g.toLowerCase()}::${a.toLowerCase()}::${v.toLowerCase()}`;
            if (!versionsMap.has(vKey)) {
                versionsMap.set(vKey, { id: vKey, group: g, album: a, name: v });
            }
        }
    }

    state.groups = [...groupsSet].sort((a, b) => a.localeCompare(b));
    state.stores = [...storesSet].sort((a, b) => a.localeCompare(b));
    state.albums = [...albumsMap.values()];
    state.versions = [...versionsMap.values()];
}

function syncCurrentUserCollections() {
    rebuildTaxonomyFromExistingCards();
    if (!state.currentUser) {
        state.folders = [];
        state.myCards = [];
        return;
    }
    const uid = state.currentUser.id;
    state.folders = state.allFolders.filter(f => f.ownerId === uid);
    state.myCards = state.allUserCards.filter(c => c.ownerId === uid);
}

function syncCurrentUserCollections() {
    if (!state.currentUser) {
        state.folders = [];
        state.myCards = [];
        return;
    }
    const uid = state.currentUser.id;
    state.folders = state.allFolders.filter(f => f.ownerId === uid);
    state.myCards = state.allUserCards.filter(c => c.ownerId === uid);
}

async function startApp() {
    await initDB();
    state.users = await dbGetAll('users');
    state.allFolders = await dbGetAll('folders');
	state.allUserCards = await dbGetAll('cards');
    state.globalCards = await dbGetAll('globalCards');
    state.pendingCards = await dbGetAll('pendingCards');

    const savedGroups = await dbGetAll('groups');
    state.groups = savedGroups.map(g => g.name).sort((a, b) => a.localeCompare(b));
    state.albums = await dbGetAll('albums');
    state.versions = await dbGetAll('versions');
    const savedStores = await dbGetAll('stores');
    state.stores = savedStores.map(s => s.name).sort((a, b) => a.localeCompare(b));
	state.chats = await dbGetAll('chats');
	state.messages = await dbGetAll('messages');


    await syncAllCloudData();

    let creator = state.users.find(u => u.id === 'user_creator' || u.role === 'creator' || u.email.toLowerCase() === CREATOR_EMAIL.toLowerCase());
    const creatorHash = await hashPassword(CREATOR_PASSWORD);
    if (!creator) {
        creator = {
            id: 'user_creator',
            email: CREATOR_EMAIL.toLowerCase(),
            passwordHash: creatorHash,
            nickname: 'Создатель',
            avatar: DEFAULT_AVATAR,
            bio: 'Создатель и главный администратор My wishlist',
            role: 'creator',
            friends: []
        };
        await dbPut('users', creator);
        state.users.push(creator);
    } else {
        let creatorUpdated = false;
        if (creator.email.toLowerCase() !== CREATOR_EMAIL.toLowerCase()) {
            creator.email = CREATOR_EMAIL.toLowerCase();
            creatorUpdated = true;
        }
        if (creator.passwordHash !== creatorHash) {
            creator.passwordHash = creatorHash;
            creatorUpdated = true;
        }
        if (creator.role !== 'creator') {
            creator.role = 'creator';
            creatorUpdated = true;
        }
        if (creatorUpdated) {
            await dbPut('users', creator);
        }
    }
	
	await ensureHelperAccount();


    for (const f of state.allFolders) {
        let changed = false;
        const saved = localStorage.getItem('binder_color_' + f.id);
        if (!f.color && saved) { f.color = saved; changed = true; }
        if (!f.ownerId) { f.ownerId = creator.id; changed = true; }
        if (f.isHidden === undefined) { f.isHidden = false; changed = true; }
        if (!f.slotsPerPage) { f.slotsPerPage = 6; changed = true; }
        if (changed) await dbPut('folders', f);
    }

    for (const c of state.allUserCards) {
        let changed = false;
        if (!c.ownerId) { c.ownerId = creator.id; changed = true; }
        if (!Array.isArray(c.binderIds)) {
            c.binderIds = c.folderId ? [c.folderId] : [];
            changed = true;
        }
        if (c.group === undefined) { c.group = ''; changed = true; }
        if (c.album === undefined) { c.album = ''; changed = true; }
        if (c.cardType === undefined) { c.cardType = 'album'; changed = true; }
        if (c.store === undefined) { c.store = ''; changed = true; }
        if (c.version === undefined) { c.version = ''; changed = true; }
        if (changed) await dbPut('cards', c);
    }

    const savedUserId = localStorage.getItem('wishlist_current_user_id');
    const sessionIds = getSavedSessionIds();

    if (savedUserId) {
        state.currentUser = state.users.find(u => u.id === savedUserId) || null;
    }
    if (!state.currentUser && sessionIds.length > 0) {
        for (const sid of sessionIds) {
            const found = state.users.find(u => u.id === sid);
            if (found) {
                state.currentUser = found;
                break;
            }
        }
    }

    if (state.currentUser && state.currentUser.isBanned) {
        removeSessionUserId(state.currentUser.id);
        state.currentUser = null;
        localStorage.removeItem('wishlist_current_user_id');
    }
    if (state.currentUser) {
        addSessionUserId(state.currentUser.id);
        await ensureHelperChatForUser(state.currentUser.id);
    }

    syncCurrentUserCollections();
	applySiteThemeAndAccent();
	
	window.addEventListener('beforeunload', () => {
    updateCurrentUserPresence(true);
});

document.addEventListener('visibilitychange', () => {
    if (!state.currentUser) return;
    if (document.visibilityState === 'hidden') {
        updateCurrentUserPresence(true);
    } else {
        updateCurrentUserPresence(false);
    }
});

	syncCurrentUserCollections();
    applySiteThemeAndAccent();
    startPresenceHeartbeat();

    switchView('home');
}

function openSiteSettingsModal() {
    const backdrop = document.getElementById('customModalBackdrop');
    const modalWindow = backdrop.querySelector('.modal-window');
    const titleEl = document.getElementById('modalTitle');
    const msgEl = document.getElementById('modalMessage');
    const inputEl = document.getElementById('modalInput');
    const cancelBtn = document.getElementById('modalCancelBtn');
    const confirmBtn = document.getElementById('modalConfirmBtn');

    titleEl.textContent = '⚙️ Настройки сайта';
    msgEl.style.display = 'none';
    inputEl.style.display = 'none';
    confirmBtn.textContent = 'Готово';
    cancelBtn.style.display = 'none';

    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex; flex-direction:column; gap:16px;';

    /* --- Блок 1: Оформление --- */
    const themeLabel = document.createElement('div');
    themeLabel.style.cssText = 'font-size:14px; font-weight:700;';
    themeLabel.textContent = 'Тема фона сайта:';

    const themeGrid = document.createElement('div');
    themeGrid.className = 'theme-switcher-grid';

    const themes = [
        { id: 'light', title: '☀️ Светлая', bg: '#f4f5f0', color: '#2c3028' },
        { id: 'dark',  title: '🌑 Тёмная',  bg: '#2B2B2B', color: '#ffffff' },
        { id: 'black', title: '🖤 Чёрная',  bg: '#000000', color: '#ffffff' }
    ];

    const currentTheme = getUserSiteTheme();
    themes.forEach(t => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theme-choice-btn' + (currentTheme === t.id ? ' active' : '');
        btn.style.backgroundColor = t.bg;
        btn.style.color = t.color;
        btn.textContent = t.title;
        btn.onclick = () => {
            localStorage.setItem('wishlist_site_theme', t.id);
            themeGrid.querySelectorAll('.theme-choice-btn').forEach(el => el.classList.remove('active'));
            btn.classList.add('active');
            applySiteThemeAndAccent();
            renderMain();
        };
        themeGrid.appendChild(btn);
    });

    const accentRow = document.createElement('label');
    accentRow.className = 'create-color-row';
    accentRow.innerHTML = '<span>🎨 Основной цвет акцента сайта:</span>';

    const accentRight = document.createElement('div');
    accentRight.style.cssText = 'display:flex; align-items:center; gap:8px;';

    const accentPicker = createCustomColorPicker({
        value: getUserAccentHex(),
        onInput: (hex) => {
            localStorage.setItem('wishlist_user_accent', hex);
            applySiteThemeAndAccent();
        }
    });

    const resetAccentBtn = document.createElement('button');
    resetAccentBtn.type = 'button';
    resetAccentBtn.className = 'rename-folder-btn';
    resetAccentBtn.style.height = '28px';
    resetAccentBtn.textContent = 'Сброс';
    resetAccentBtn.onclick = (e) => {
        e.preventDefault();
        accentPicker.setValue(DEFAULT_ACCENT_HEX);
        localStorage.setItem('wishlist_user_accent', DEFAULT_ACCENT_HEX);
        applySiteThemeAndAccent();
    };

    accentRight.append(accentPicker.element, resetAccentBtn);
    accentRow.appendChild(accentRight);
    wrap.append(themeLabel, themeGrid, accentRow);

    /* --- Блок 2: Конфиденциальность (только для авторизованных) --- */
    if (state.currentUser) {
        const privSection = document.createElement('div');
        privSection.className = 'privacy-settings-section';

        const privTitle = document.createElement('div');
        privTitle.style.cssText = 'font-size:14px; font-weight:700;';
        privTitle.textContent = '🔒 Конфиденциальность';

        const toggleRow = document.createElement('div');
        toggleRow.className = 'create-color-row';

        const toggleText = document.createElement('span');
        toggleText.textContent = 'Скрыть время захода';

        let isHidden = Boolean(state.currentUser.hideLastSeen);

        const switchBtn = document.createElement('button');
        switchBtn.type = 'button';
        switchBtn.className = 'pill-toggle-switch' + (isHidden ? ' is-on' : '');
        switchBtn.setAttribute('aria-pressed', String(isHidden));

        const switchThumb = document.createElement('span');
        switchThumb.className = 'pill-toggle-thumb';
        switchBtn.appendChild(switchThumb);

        const exceptionsBox = document.createElement('div');
        exceptionsBox.className = 'privacy-exceptions-box';
        exceptionsBox.style.display = isHidden ? 'flex' : 'none';

        const excTitle = document.createElement('div');
        excTitle.style.cssText = 'font-size:12px; font-weight:700; color:var(--text-dark);';
        excTitle.textContent = 'Исключения (друзья, которые видят точное время выхода):';

        const excSearch = document.createElement('input');
        excSearch.type = 'text';
        excSearch.className = 'create-input';
        excSearch.style.cssText = 'padding:8px 12px; font-size:13px;';
        excSearch.placeholder = 'Поиск по списку ваших друзей...';

        const selectedChips = document.createElement('div');
        selectedChips.className = 'privacy-chips-wrap';

        const friendsListWrap = document.createElement('div');
        friendsListWrap.className = 'privacy-friends-list';

        if (!Array.isArray(state.currentUser.lastSeenExceptions)) {
            state.currentUser.lastSeenExceptions = [];
        }

        const renderExceptionsUI = () => {
            selectedChips.innerHTML = '';
            friendsListWrap.innerHTML = '';

            const myFriendIds = state.currentUser.friends || [];
            const myFriends = state.users.filter(u => myFriendIds.includes(u.id) && u.id !== HELPER_USER_ID);
            const excIds = new Set(state.currentUser.lastSeenExceptions || []);

            if (excIds.size === 0) {
                selectedChips.innerHTML = '<span style="font-size:11px; color:var(--text-muted);">Исключений пока нет (никто не видит точное время).</span>';
            } else {
                excIds.forEach(fId => {
                    const fr = state.users.find(u => u.id === fId);
                    if (!fr) return;
                    const chip = document.createElement('span');
                    chip.className = 'privacy-chip';
                    chip.innerHTML = `<span>${fr.nickname}</span>`;

                    const rm = document.createElement('button');
                    rm.type = 'button';
                    rm.textContent = '✕';
                    rm.onclick = async () => {
                        state.currentUser.lastSeenExceptions = state.currentUser.lastSeenExceptions.filter(id => id !== fId);
                        await dbPut('users', state.currentUser);
                        renderExceptionsUI();
                    };
                    chip.appendChild(rm);
                    selectedChips.appendChild(chip);
                });
            }

            if (myFriends.length === 0) {
                friendsListWrap.innerHTML = '<div style="font-size:12px; color:var(--text-muted); padding:6px;">У вас пока нет добавленных друзей.</div>';
                return;
            }

            const q = excSearch.value.trim().toLowerCase();
            const filteredFriends = myFriends.filter(f => !q || f.nickname.toLowerCase().includes(q));

            if (filteredFriends.length === 0) {
                friendsListWrap.innerHTML = '<div style="font-size:12px; color:var(--text-muted); padding:6px;">Друг с таким никнеймом не найден.</div>';
                return;
            }

            filteredFriends.forEach(fr => {
                const isSelected = excIds.has(fr.id);
                const row = document.createElement('div');
                row.className = 'privacy-friend-row' + (isSelected ? ' selected' : '');
                row.innerHTML = `
                    <div style="display:flex; align-items:center; gap:8px;">
                        <img src="${fr.avatar || DEFAULT_AVATAR}" style="width:26px; height:26px; border-radius:50%; object-fit:cover;">
                        <span style="font-size:13px; font-weight:600;">${fr.nickname}</span>
                    </div>
                    <span style="font-size:12px; font-weight:700;">${isSelected ? '✓ Видит время' : '+ Добавить'}</span>
                `;
                row.onclick = async () => {
                    const cur = new Set(state.currentUser.lastSeenExceptions || []);
                    if (cur.has(fr.id)) {
                        cur.delete(fr.id);
                    } else {
                        cur.add(fr.id);
                    }
                    state.currentUser.lastSeenExceptions = [...cur];
                    await dbPut('users', state.currentUser);
                    renderExceptionsUI();
                };
                friendsListWrap.appendChild(row);
            });
        };

        excSearch.oninput = renderExceptionsUI;

        switchBtn.onclick = async () => {
            isHidden = !isHidden;
            switchBtn.classList.toggle('is-on', isHidden);
            switchBtn.setAttribute('aria-pressed', String(isHidden));
            exceptionsBox.style.display = isHidden ? 'flex' : 'none';

            state.currentUser.hideLastSeen = isHidden;
            await dbPut('users', state.currentUser);
            if (isHidden) renderExceptionsUI();
            renderMain();
        };

        if (isHidden) renderExceptionsUI();

        toggleRow.append(toggleText, switchBtn);
        exceptionsBox.append(excTitle, selectedChips, excSearch, friendsListWrap);
        privSection.append(privTitle, toggleRow, exceptionsBox);
        wrap.appendChild(privSection);
    }

    modalWindow.insertBefore(wrap, modalWindow.querySelector('.modal-actions'));
    backdrop.classList.add('open');

    const cleanup = () => {
        backdrop.classList.remove('open');
        cancelBtn.style.display = '';
        wrap.remove();
        confirmBtn.onclick = null;
        backdrop.onclick = null;
    };

    confirmBtn.onclick = cleanup;
    backdrop.onclick = (e) => { if (e.target === backdrop) cleanup(); };
}

function renderHeaderUser() {
    const area = document.getElementById('headerUserArea');
    if (!area) return;
    area.innerHTML = '';

    const canSync = state.currentUser && ['creator', 'moderator', 'admin'].includes(state.currentUser.role);
    if (canSync) {
        const syncBtn = document.createElement('button');
        syncBtn.type = 'button';
        syncBtn.className = 'btn-secondary';
        syncBtn.style.cssText = 'padding:6px 12px; font-size:12px; cursor:pointer; position:relative; z-index:10;';
        syncBtn.textContent = '☁️ Синхронизировать';
        syncBtn.onclick = async () => {
            const confirmed = await openCustomModal({
                title: '☁️ Синхронизировать?',
                message: 'Данные профилей, биндеров и карт будут обновлены и сохранены в облаке.',
                showInput: false,
                confirmText: 'Да'
            });
            if (!confirmed) return;

            syncBtn.disabled = true;
            syncBtn.textContent = '⏳ Загрузка...';
            try {
                let usersOk = 0;
                for (const u of state.users) {
                    const ok = await sbUpsert('app_users', userToCloudRow(u));
                    if (ok) usersOk++;
                }
                for (const f of state.allFolders) {
                    await sbUpsert('folders', folderToCloudRow(f));
                }
                for (const c of state.allUserCards) {
                    await sbUpsert('user_cards', userCardToCloudRow(c));
                }
                for (const g of state.globalCards) {
                    await sbUpsert('global_cards', {
                        id: g.id,
                        image: g.image,
                        caption: g.caption,
                        group: g.group,
                        album: g.album,
                        card_type: g.cardType,
                        store: g.store,
                        version: g.version,
                        created_by: g.createdBy
                    });
                }
                await syncAllCloudData();
                syncCurrentUserCollections();
                renderHeaderUser();
                renderSidebar();
                renderMain();
                await syncAllCloudData();
                syncCurrentUserCollections();
                renderHeaderUser();
                renderSidebar();
                renderMain();
                await showSiteAlert('Синхронизация завершена! Профилей в облаке: ' + usersOk, '☁️ Синхронизация');
            } catch (err) {
                await showSiteAlert('Ошибка синхронизации: ' + err.message, 'Ошибка');
                syncBtn.disabled = false;
                syncBtn.textContent = '☁️ Синхронизировать';
            }
        };
        area.appendChild(syncBtn);
    }

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'btn-secondary';
    settingsBtn.style.cssText = 'padding:6px 12px; font-size:12px; cursor:pointer;';
    settingsBtn.textContent = '⚙️ Настройки';
    settingsBtn.onclick = () => openSiteSettingsModal();
    area.appendChild(settingsBtn);

    const sessionIds = getSavedSessionIds();
    const savedAccounts = sessionIds
        .map(id => state.users.find(u => u.id === id))
        .filter(Boolean);

    if (!state.currentUser) {
        const loginBtn = document.createElement('button');
        loginBtn.className = 'btn-primary';
        loginBtn.style.padding = '8px 16px';
        loginBtn.textContent = 'Войти / Регистрация';
        loginBtn.onclick = () => switchView('auth');
        area.appendChild(loginBtn);
        return;
    }

    const menuWrap = document.createElement('div');
    menuWrap.className = 'header-account-menu';
    menuWrap.style.position = 'relative';

    const profileBtn = document.createElement('button');
    profileBtn.className = 'header-avatar-btn';
    profileBtn.title = 'Меню аккаунтов';

    const img = document.createElement('img');
    img.src = state.currentUser.avatar || DEFAULT_AVATAR;
    img.onerror = () => { img.src = DEFAULT_AVATAR; };
    img.className = 'header-avatar-img';

    const nick = document.createElement('span');
    nick.className = 'header-nick';
    nick.textContent = state.currentUser.nickname;

    profileBtn.append(img, nick);

    if (state.currentUser.role !== 'user') {
        const badge = document.createElement('span');
        badge.className = 'role-badge ' + state.currentUser.role;
        if (state.currentUser.role === 'creator') {
            badge.textContent = 'Создатель';
        } else if (state.currentUser.role === 'helper') {
            badge.textContent = 'помощник сайта';
        } else {
            badge.textContent = 'Модератор';
        }
        profileBtn.appendChild(badge);
    }

    const arrow = document.createElement('span');
    arrow.style.cssText = 'font-size:11px; color:var(--accent); margin-left:2px;';
    arrow.textContent = '▾';
    profileBtn.appendChild(arrow);

    const dropdown = document.createElement('div');
    dropdown.className = 'header-account-dropdown';
    dropdown.style.cssText = 'position:absolute; top:calc(100% + 8px); right:0; min-width:265px; background:#ffffff; border:1.5px solid var(--accent); border-radius:16px; padding:8px; box-shadow:0 12px 28px rgba(44,48,40,0.18); display:none; flex-direction:column; gap:4px; z-index:10001;';

    profileBtn.onclick = (e) => {
        e.stopPropagation();
        const isOpen = dropdown.style.display === 'flex';
        document.querySelectorAll('.custom-select.open, .group-selector.open').forEach(el => el.classList.remove('open'));
        dropdown.style.display = isOpen ? 'none' : 'flex';
    };

    const goProfileItem = document.createElement('div');
    goProfileItem.className = 'group-option-item';
    goProfileItem.textContent = '👤 Мой профиль';
    goProfileItem.onclick = () => {
        dropdown.style.display = 'none';
        state.viewedProfileId = state.currentUser.id;
        state.viewedProfileUserId = state.currentUser.id;
        state.profileTab = 'binders';
        switchView('profile');
    };
    dropdown.appendChild(goProfileItem);

    const switchHeader = document.createElement('div');
    switchHeader.style.cssText = 'font-size:11px; color:var(--text-muted); padding:6px 10px 2px; border-top:1px solid rgba(44,48,40,0.1); margin-top:2px;';
    switchHeader.textContent = 'Активные аккаунты (' + savedAccounts.length + '/' + MAX_SAVED_SESSIONS + '):';
    dropdown.appendChild(switchHeader);

    savedAccounts.forEach(acc => {
        const isCurrent = acc.id === state.currentUser.id;
        const accItem = document.createElement('div');
        accItem.className = 'group-option-item' + (isCurrent ? ' selected' : '');
        accItem.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:8px;';

        const leftInfo = document.createElement('div');
        leftInfo.style.cssText = 'display:flex; align-items:center; gap:8px; overflow:hidden; flex:1;';

        const miniAva = document.createElement('img');
        miniAva.src = acc.avatar || DEFAULT_AVATAR;
        miniAva.onerror = () => { miniAva.src = DEFAULT_AVATAR; };
        miniAva.style.cssText = 'width:24px; height:24px; border-radius:50%; object-fit:cover; flex-shrink:0;';

        const textWrap = document.createElement('div');
        textWrap.style.cssText = 'display:flex; flex-direction:column; overflow:hidden; flex:1;';

        const nameRow = document.createElement('div');
        nameRow.style.cssText = 'display:flex; align-items:center; gap:5px; overflow:hidden;';

        const accName = document.createElement('span');
        accName.style.cssText = 'font-size:13px; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
        accName.textContent = acc.nickname + (isCurrent ? ' ✓' : '');
        nameRow.appendChild(accName);

        if (acc.role === 'creator' || acc.role === 'moderator') {
            const roleBadge = document.createElement('span');
            roleBadge.className = 'role-badge ' + acc.role;
            roleBadge.style.cssText = 'font-size:9px; padding:1px 6px; flex-shrink:0;';
            roleBadge.textContent = acc.role === 'creator' ? 'Создатель' : 'Модератор';
            nameRow.appendChild(roleBadge);
        }

        const accMail = document.createElement('span');
        accMail.style.cssText = 'font-size:10px; opacity:' + (isCurrent ? '0.85' : '0.65') + '; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
        accMail.textContent = acc.email;

        textWrap.append(nameRow, accMail);
        leftInfo.append(miniAva, textWrap);
        accItem.appendChild(leftInfo);

        accItem.onclick = () => {
            dropdown.style.display = 'none';
            if (isCurrent) return;
            state.currentUser = acc;
            state.viewedProfileId = null;
            state.viewedProfileUserId = null;
            addSessionUserId(acc.id);
            syncCurrentUserCollections();
            switchView('home');
        };
        dropdown.appendChild(accItem);
    });

    const addAccItem = document.createElement('div');
    addAccItem.className = 'group-option-add';
    addAccItem.style.marginTop = '4px';
    addAccItem.textContent = savedAccounts.length < MAX_SAVED_SESSIONS
        ? '+ Добавить аккаунт (' + savedAccounts.length + '/' + MAX_SAVED_SESSIONS + ')'
        : '+ Войти в другой аккаунт';
    addAccItem.onclick = () => {
        dropdown.style.display = 'none';
        switchView('auth');
    };
    dropdown.appendChild(addAccItem);

    const logoutItem = document.createElement('div');
    logoutItem.className = 'group-option-clear';
    logoutItem.textContent = '🚪 Выйти из аккаунта';
    logoutItem.onclick = () => {
        dropdown.style.display = 'none';
        const remainingIds = removeSessionUserId(state.currentUser.id);
        const nextUser = remainingIds
            .map(id => state.users.find(u => u.id === id))
            .find(Boolean) || null;

        state.currentUser = nextUser;
        if (nextUser) {
            localStorage.setItem('wishlist_current_user_id', nextUser.id);
        } else {
            localStorage.removeItem('wishlist_current_user_id');
        }
        syncCurrentUserCollections();
        switchView('home');
    };
    dropdown.appendChild(logoutItem);

    menuWrap.append(profileBtn, dropdown);
    area.appendChild(menuWrap);
}

function switchView(viewId) {
    if (!state.currentUser && viewId !== 'home' && viewId !== 'auth') {
        viewId = 'auth';
    }
    state.currentView = viewId;
    state.binderPage = 0;

            if (['cards', 'add-card', 'home', 'users', 'profile', 'auth', 'messages', 'review-cards'].includes(viewId)) {
        syncAllCloudData().then(() => {
            renderHeaderUser();
            renderSidebar();
            if (state.currentView === viewId) renderMain();
        });
    }

    const folder = state.allFolders.find(f => f.id === viewId);
    if (folder) {
        setPageAppearance(true, getFolderColor(folder));
    } else {
        setPageAppearance(false, DEFAULT_ACCENT_HEX);
    }

    renderHeaderUser();
    renderSidebar();
    renderMain();
}

function renderSidebar() {
    const foldersList = document.getElementById('foldersList');
    const homeNavBtn = document.getElementById('homeNavBtn');
    const myCardsNavBtn = document.getElementById('myCardsNavBtn');
    const dreamNavBtn = document.getElementById('dreamNavBtn');
    const catalogNavBtn = document.getElementById('catalogNavBtn');
    const usersNavBtn = document.getElementById('usersNavBtn');

    const myCardsCount = document.getElementById('myCardsCount');
    const dreamCount = document.getElementById('dreamCount');
    const catalogCount = document.getElementById('catalogCount');

    if (myCardsCount) myCardsCount.textContent = state.myCards.length;
    if (dreamCount) dreamCount.textContent = state.myCards.filter(c => c.isWish).length;
    if (catalogCount) catalogCount.textContent = state.globalCards.length;

    if (homeNavBtn) homeNavBtn.classList.toggle('active', state.currentView === 'home');
    if (myCardsNavBtn) myCardsNavBtn.classList.toggle('active', state.currentView === 'my-cards');
    if (dreamNavBtn) dreamNavBtn.classList.toggle('active', state.currentView === 'dream');
    if (catalogNavBtn) catalogNavBtn.classList.toggle('active', state.currentView === 'cards');
    if (usersNavBtn) usersNavBtn.classList.toggle('active', state.currentView === 'users');
    const messagesNavBtn = document.getElementById('messagesNavBtn');
    if (messagesNavBtn) messagesNavBtn.classList.toggle('active', state.currentView === 'messages');

    if (!foldersList) return;

    foldersList.innerHTML = '';

    if (!state.currentUser) return;

    state.folders.forEach(folder => {
        const btn = document.createElement('div');
        btn.className = 'nav-btn' + (state.currentView === folder.id ? ' active' : '');
        btn.onclick = () => switchView(folder.id);

        const leftWrap = document.createElement('div');
        leftWrap.style.cssText = 'display:flex; align-items:center; overflow:hidden; flex:1;';

        const dot = document.createElement('span');
        dot.className = 'folder-color-dot';
        dot.style.backgroundColor = getFolderColor(folder);

        const titleSpan = document.createElement('span');
        titleSpan.textContent = (folder.isHidden ? '🔒 ' : '') + folder.name;
        titleSpan.style.cssText = 'overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';

        leftWrap.append(dot, titleSpan);
        btn.appendChild(leftWrap);

        const delBtn = document.createElement('button');
        delBtn.className = 'delete-folder-btn';
        delBtn.innerHTML = '✕';
        delBtn.title = 'Удалить папку';
        delBtn.onclick = (e) => {
            e.stopPropagation();
            deleteFolder(folder.id);
        };
        btn.appendChild(delBtn);

        foldersList.appendChild(btn);
    });
	
	    const oldModSection = document.getElementById('modSidebarSection');
    if (oldModSection) oldModSection.remove();

    if (isModeratorOrCreator()) {
        const modWrap = document.createElement('div');
        modWrap.id = 'modSidebarSection';
        modWrap.style.cssText = 'display:flex; flex-direction:column; gap:6px; margin-top:8px;';

        const modTitle = document.createElement('div');
        modTitle.className = 'menu-section-title';
        modTitle.textContent = 'Проверка';

        const reviewBtn = document.createElement('div');
        reviewBtn.className = 'nav-btn' + (state.currentView === 'review-cards' ? ' active' : '');
        reviewBtn.onclick = () => switchView('review-cards');

        const leftLabel = document.createElement('span');
        leftLabel.textContent = '🛡 Проверка карт';

        const countSpan = document.createElement('span');
        countSpan.className = 'count-badge';
        countSpan.textContent = state.pendingCards.length;

        reviewBtn.append(leftLabel, countSpan);
        modWrap.append(modTitle, reviewBtn);

        const asideEl = foldersList.closest('aside') || foldersList.parentElement;
        if (asideEl) {
            asideEl.appendChild(modWrap);
        }
    }
}
function openCustomModal({ title, message = '', showInput = false, defaultValue = '', confirmText = 'Подтвердить' }) {
    return new Promise((resolve) => {
        const backdrop = document.getElementById('customModalBackdrop');
        const titleEl = document.getElementById('modalTitle');
        const msgEl = document.getElementById('modalMessage');
        const inputEl = document.getElementById('modalInput');
        const cancelBtn = document.getElementById('modalCancelBtn');
        const confirmBtn = document.getElementById('modalConfirmBtn');

        titleEl.textContent = title;
        msgEl.textContent = message;
        msgEl.style.display = message ? 'block' : 'none';

        inputEl.style.display = showInput ? 'block' : 'none';
        inputEl.value = defaultValue;
        confirmBtn.textContent = confirmText;

        backdrop.classList.add('open');
        if (showInput) {
            setTimeout(() => {
                inputEl.focus();
                inputEl.select();
            }, 30);
        }

        const close = (result) => {
            backdrop.classList.remove('open');
            cancelBtn.onclick = null;
            confirmBtn.onclick = null;
            backdrop.onclick = null;
            inputEl.onkeydown = null;
            resolve(result);
        };

        cancelBtn.onclick = () => close(null);
        backdrop.onclick = (e) => {
            if (e.target === backdrop) close(null);
        };
        confirmBtn.onclick = () => {
            if (showInput) {
                close(inputEl.value);
            } else {
                close(true);
            }
        };
        inputEl.onkeydown = (e) => {
            if (e.key === 'Enter') confirmBtn.click();
            if (e.key === 'Escape') close(null);
        };
    });
}

function showSiteAlert(message, title = 'Уведомление') {
    const cancelBtn = document.getElementById('modalCancelBtn');
    const prevDisplay = cancelBtn.style.display;
    cancelBtn.style.display = 'none';
    return openCustomModal({
        title,
        message,
        showInput: false,
        confirmText: 'ОК'
    }).finally(() => {
        cancelBtn.style.display = prevDisplay;
    });
}

const BAD_WORDS_PATTERNS = [
    /(?:^|[^а-яёa-z])(ху[йяюеёи]|пизд|еб[ауиоё]|ёб|бля[дт]?|сук[аи]|муд[аио]|гандон|залуп|шлюх|пидор|педик|долбо[её]б)/i,
    /\b(fuck|shit|bitch|asshole|cunt|whore|nigger|faggot)\w*/i
];

function normalizeProfanityText(text) {
    return (text || '')
        .toLowerCase()
        .replace(/a/g, 'а')
        .replace(/e/g, 'е')
        .replace(/o/g, 'о')
        .replace(/p/g, 'р')
        .replace(/c/g, 'с')
        .replace(/y/g, 'у')
        .replace(/x/g, 'х')
        .replace(/k/g, 'к')
        .replace(/[@4]/g, 'а')
        .replace(/[6]/g, 'б')
        .replace(/[3]/g, 'е')
        .replace(/[1!|]/g, 'и')
        .replace(/[0]/g, 'о')
        .replace(/[$5]/g, 'с')
        .replace(/[*_.\-\s]+/g, '');
}

async function checkProfanityAndWarn(fields) {
    for (const [label, value] of Object.entries(fields)) {
        if (!value) continue;
        if (containsProfanity(value)) {
            if (state.currentUser) {
                await recordUserProfanityViolation(state.currentUser, label);
            }
            if (state.currentUser && !state.currentUser.isBanned) {
                const left = Math.max(0, MAX_WARNINGS_BEFORE_BAN - (state.currentUser.warningsCount || 0));
                await showSiteAlert(
                    `В поле «${label}» обнаружена нецензурная лексика. Нарушение записано Помощником сайта. Осталось предупреждений до бана: ${left}.`,
                    '⚠️ Предупреждение модерации'
                );
            }
            return false;
        }
    }
    return true;
}

async function renameFolder(folderId) {
    const folder = state.folders.find(f => f.id === folderId);
    if (!folder) return;

    const newName = await openCustomModal({
        title: 'Переименовать биндер',
        message: 'Введите новое название для этого биндера:',
        showInput: true,
        defaultValue: folder.name,
        confirmText: 'Сохранить'
    });

    if (!newName || !newName.trim()) return;

    folder.name = newName.trim();
    await dbPut('folders', folder);
    renderSidebar();
    renderMain();
}

async function deleteFolder(folderId) {
    const confirmed = await openCustomModal({
        title: 'Удалить биндер?',
        message: 'Папка будет удалена, но сами карты останутся в вашем списке «My cards».',
        showInput: false,
        confirmText: 'Удалить'
    });

    if (!confirmed) return;

    await dbDelete('folders', folderId);
    localStorage.removeItem('binder_color_' + folderId);
    state.allFolders = state.allFolders.filter(f => f.id !== folderId);
    syncCurrentUserCollections();

    for (const card of state.myCards) {
        if (card.binderIds && card.binderIds.includes(folderId)) {
            card.binderIds = card.binderIds.filter(id => id !== folderId);
            await dbPut('cards', card);
        }
    }

    switchView('home');
}

async function deleteUserAccount(userId) {
    const user = state.users.find(u => u.id === userId);
    if (!user) return;

    if (user.role === 'creator') {
        alert('Аккаунт главного создателя нельзя удалить.');
        return;
    }

    const confirmed = await openCustomModal({
        title: 'Удалить аккаунт навсегда?',
        message: 'Ваш профиль, все ваши биндеры и личные карты будут безвозвратно удалены. После этого вы сможете зарегистрировать на эту почту новый аккаунт.',
        showInput: false,
        confirmText: 'Удалить навсегда'
    });

    if (!confirmed) return;

    const userFolders = state.allFolders.filter(f => f.ownerId === userId);
    for (const f of userFolders) {
        await dbDelete('folders', f.id);
        localStorage.removeItem('binder_color_' + f.id);
    }
    state.allFolders = state.allFolders.filter(f => f.ownerId !== userId);

    const userCards = state.allUserCards.filter(c => c.ownerId === userId);
    for (const c of userCards) {
        await dbDelete('cards', c.id);
    }
    state.allUserCards = state.allUserCards.filter(c => c.ownerId !== userId);

    for (const u of state.users) {
        if (Array.isArray(u.friends) && u.friends.includes(userId)) {
            u.friends = u.friends.filter(id => id !== userId);
            await dbPut('users', u);
        }
    }

    await dbDelete('users', userId);
    state.users = state.users.filter(u => u.id !== userId);

    const remainingIds = removeSessionUserId(userId);
    const nextUser = remainingIds
        .map(id => state.users.find(u => u.id === id))
        .find(Boolean) || null;

    state.currentUser = nextUser;
    if (nextUser) {
        localStorage.setItem('wishlist_current_user_id', nextUser.id);
    } else {
        localStorage.removeItem('wishlist_current_user_id');
    }
    syncCurrentUserCollections();
    switchView('home');
}
async function togglePinFolder(folderId) {
    const folder = state.folders.find(f => f.id === folderId);
    if (!folder) return;

    folder.isPinned = !folder.isPinned;
    await dbPut('folders', folder);
    renderSidebar();
    renderMain();
}

async function toggleHideFolder(folderId) {
    const folder = state.folders.find(f => f.id === folderId);
    if (!folder) return;

    folder.isHidden = !folder.isHidden;
    await dbPut('folders', folder);
    renderSidebar();
    renderMain();
}

async function selectOrCreateGroup(folder, groupName) {
    const cleanName = groupName.trim();
    folder.group = cleanName;
    await dbPut('folders', folder);

    if (cleanName) {
        await ensureTaxonomyEntry({ group: cleanName });
    }
    renderMain();
}

function applyCardFilters(cardsList, filterObj) {
    return cardsList.filter(card => {
        if (filterObj.group && (card.group || '').toLowerCase() !== filterObj.group.toLowerCase()) return false;
        if (filterObj.album && (card.album || '').toLowerCase() !== filterObj.album.toLowerCase()) return false;
        if (filterObj.type && card.cardType !== filterObj.type) return false;
        if (filterObj.detail) {
            const detailVal = card.cardType === 'pob' ? (card.store || '') : (card.version || '');
            if (detailVal.toLowerCase() !== filterObj.detail.toLowerCase()) return false;
        }
        if (filterObj.query) {
            const q = filterObj.query.toLowerCase();
            const haystack = [
                card.caption,
                card.group,
                card.album,
                card.store,
                card.version,
                card.cardType === 'pob' ? 'pob предзаказ' : 'альбомная album'
            ].join(' ').toLowerCase();
            if (!haystack.includes(q)) return false;
        }
        return true;
    });
}


function uniqueCaseInsensitive(arr) {
    const map = new Map();
    arr.forEach(val => {
        if (!val) return;
        const clean = val.trim();
        const key = clean.toLowerCase();
        if (!map.has(key)) map.set(key, clean);
    });
    return [...map.values()].sort((a, b) => a.localeCompare(b));
}

function createCustomFilterDropdown({ defaultLabel, options, selectedValue, onSelect }) {
    const wrap = document.createElement('div');
    wrap.className = 'custom-filter-select';

    const trigger = document.createElement('div');
    trigger.className = 'custom-filter-trigger';

    const labelSpan = document.createElement('span');
    const activeOpt = options.find(o => o.value.toLowerCase() === (selectedValue || '').toLowerCase());
    labelSpan.textContent = activeOpt ? activeOpt.label : defaultLabel;

    const arrow = document.createElement('span');
    arrow.className = 'custom-filter-arrow';
    arrow.textContent = '▾';

    trigger.append(labelSpan, arrow);

    const menu = document.createElement('div');
    menu.className = 'custom-filter-menu';

    const allOptions = [{ value: '', label: defaultLabel }, ...options];
    allOptions.forEach(opt => {
        const item = document.createElement('div');
        const isSelected = (selectedValue || '').toLowerCase() === opt.value.toLowerCase();
        item.className = 'custom-filter-option' + (isSelected ? ' selected' : '');
        item.textContent = opt.label;
        item.onclick = (e) => {
            e.stopPropagation();
            wrap.classList.remove('open');
            onSelect(opt.value);
        };
        menu.appendChild(item);
    });

    trigger.onclick = (e) => {
        e.stopPropagation();
        const wasOpen = wrap.classList.contains('open');
        document.querySelectorAll('.custom-filter-select.open, .custom-select.open, .group-selector.open').forEach(el => {
            el.classList.remove('open');
        });
        if (!wasOpen) wrap.classList.add('open');
    };

    wrap.append(trigger, menu);
    return wrap;
}

function buildFilterBar(cardsSource, filterObj, onUpdate) {
    const bar = document.createElement('div');
    bar.className = 'filter-panel';

    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'filter-search-input';
    searchInput.placeholder = 'Поиск по описанию, группе, альбому, магазину...';
    searchInput.value = filterObj.query;
    searchInput.oninput = (e) => {
        filterObj.query = e.target.value;
        onUpdate(true);
    };
	
    const uniqueGroups = uniqueCaseInsensitive(cardsSource.map(c => c.group));
    const groupDropdown = createCustomFilterDropdown({
        defaultLabel: 'Все группы',
        options: uniqueGroups.map(g => ({ value: g, label: g })),
        selectedValue: filterObj.group,
        onSelect: (val) => {
            filterObj.group = val;
            filterObj.album = '';
            filterObj.detail = '';
            onUpdate();
        }
    });

    const albumCards = filterObj.group
        ? cardsSource.filter(c => (c.group || '').toLowerCase() === filterObj.group.toLowerCase())
        : cardsSource;
    const uniqueAlbums = uniqueCaseInsensitive(albumCards.map(c => c.album));
    const albumDropdown = createCustomFilterDropdown({
        defaultLabel: 'Все альбомы',
        options: uniqueAlbums.map(a => ({ value: a, label: a })),
        selectedValue: filterObj.album,
        onSelect: (val) => {
            filterObj.album = val;
            filterObj.detail = '';
            onUpdate();
        }
    });

    const typeDropdown = createCustomFilterDropdown({
        defaultLabel: 'Все типы (POB / Альбом)',
        options: [
            { value: 'pob', label: 'POB (Предзаказ)' },
            { value: 'album', label: 'Альбомная карта' }
        ],
        selectedValue: filterObj.type,
        onSelect: (val) => {
            filterObj.type = val;
            filterObj.detail = '';
            onUpdate();
        }
    });

    let detailDefault = 'Магазин / Версия';
    let detailList = [];
    if (filterObj.type === 'pob') {
        detailDefault = 'Все магазины POB';
        detailList = uniqueCaseInsensitive(albumCards.filter(c => c.cardType === 'pob').map(c => c.store));
    } else if (filterObj.type === 'album') {
        detailDefault = 'Все версии альбома';
        const verCards = filterObj.album
            ? albumCards.filter(c => (c.album || '').toLowerCase() === filterObj.album.toLowerCase())
            : albumCards;
        detailList = uniqueCaseInsensitive(verCards.filter(c => c.cardType === 'album').map(c => c.version));
    } else {
        detailList = uniqueCaseInsensitive(albumCards.map(c => c.cardType === 'pob' ? c.store : c.version));
    }

    const detailDropdown = createCustomFilterDropdown({
        defaultLabel: detailDefault,
        options: detailList.map(d => ({ value: d, label: d })),
        selectedValue: filterObj.detail,
        onSelect: (val) => {
            filterObj.detail = val;
            onUpdate();
        }
    });

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'filter-reset-btn';
    resetBtn.textContent = 'Сбросить';
    resetBtn.onclick = () => {
        filterObj.query = '';
        filterObj.group = '';
        filterObj.album = '';
        filterObj.type = '';
        filterObj.detail = '';
        onUpdate();
    };

    bar.append(searchInput, groupDropdown, albumDropdown, typeDropdown, detailDropdown, resetBtn);
    return bar;
}

function buildSearchableDropdownField({ placeholder, getOptions, onChangeValue, duplicateLabel = 'Такое значение', disabled = false }) {
    const wrap = document.createElement('div');
    wrap.className = 'searchable-box';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'searchable-input';
    input.placeholder = placeholder;
    input.disabled = disabled;

    const dropdown = document.createElement('div');
    dropdown.className = 'searchable-dropdown';

    const findCaseInsensitiveMatch = (val) => {
        const clean = (val || '').trim().toLowerCase();
        if (!clean) return null;
        return getOptions().find(opt => opt.trim().toLowerCase() === clean) || null;
    };

    const renderList = () => {
        dropdown.innerHTML = '';
        const options = getOptions();
        const q = input.value.trim();
        const lowerQ = q.toLowerCase();

        const matched = options.filter(opt => opt.toLowerCase().includes(lowerQ));
        matched.forEach(opt => {
            const item = document.createElement('div');
            item.className = 'group-option-item';
            item.textContent = opt;
            item.onmousedown = (e) => {
                e.preventDefault();
                input.value = opt;
                wrap.classList.remove('open');
                onChangeValue(opt);
            };
            dropdown.appendChild(item);
        });

        const exactMatch = findCaseInsensitiveMatch(q);
        if (q && !exactMatch) {
            const addItem = document.createElement('div');
            addItem.className = 'group-option-add';
            addItem.textContent = `+ Добавить «${q}»`;
            addItem.onmousedown = (e) => {
                e.preventDefault();
                input.value = q;
                wrap.classList.remove('open');
                onChangeValue(q);
            };
            dropdown.appendChild(addItem);
        }

        if (!dropdown.children.length) {
            const empty = document.createElement('div');
            empty.className = 'group-option-empty';
            empty.textContent = 'Начните вводить название...';
            dropdown.appendChild(empty);
        }
    };

    input.onfocus = () => {
        if (input.disabled) return;
        document.querySelectorAll('.searchable-box.open').forEach(el => {
            if (el !== wrap) el.classList.remove('open');
        });
        wrap.classList.add('open');
        renderList();
    };

    input.oninput = () => {
        wrap.classList.add('open');
        renderList();
        onChangeValue(input.value);
    };

    input.onblur = () => {
        setTimeout(() => wrap.classList.remove('open'), 150);
    };

    wrap.append(input, dropdown);

    return {
        element: wrap,
        input,
        findCaseInsensitiveMatch,
        setDisabled: (val) => {
            input.disabled = val;
            if (val) {
                input.value = '';
                wrap.classList.remove('open');
            }
        }
    };
}

function renderAddCardForm(container, onSaved) {
    if (!state.currentUser) {
        switchView('auth');
        return;
    }

    const formCard = document.createElement('div');
    formCard.className = 'add-card-form-card';

    const title = document.createElement('h3');
    title.textContent = 'Добавить новую карту в базу';
    formCard.appendChild(title);

    let imageBase64 = '';
    let selectedGroup = '';
    let selectedAlbum = '';
    let cardType = 'album';
    let selectedStore = '';
    let selectedVersion = '';

    const uploadBox = document.createElement('div');
    uploadBox.className = 'image-upload-box';
    uploadBox.innerHTML = '<div>📷 Нажмите, чтобы выбрать фото карты</div><div style="font-size:12px; color:var(--text-muted);">Форматы JPG, PNG, WEBP</div>';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.style.display = 'none';

    uploadBox.onclick = () => fileInput.click();
    fileInput.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        imageBase64 = await processImageFile(file, 750);
        uploadBox.innerHTML = '';
        const preview = document.createElement('img');
        preview.src = imageBase64;
        preview.className = 'image-upload-preview';
        uploadBox.appendChild(preview);
    };
    formCard.append(uploadBox, fileInput);

    const row1 = document.createElement('div');
    row1.className = 'form-grid-2';

    const groupField = document.createElement('div');
    groupField.className = 'form-field';
    groupField.innerHTML = '<label class="form-label">Группа *</label>';

    const albumField = document.createElement('div');
    albumField.className = 'form-field';
    albumField.innerHTML = '<label class="form-label">Альбом *</label>';

    let albumPicker;
    let versionPicker;

    const groupPicker = buildSearchableDropdownField({
        placeholder: 'Выберите или введите группу (напр. P1Harmony)...',
        getOptions: () => state.groups,
        onChangeValue: (val) => {
            selectedGroup = val.trim();
            selectedAlbum = '';
            selectedVersion = '';
            if (albumPicker) {
                albumPicker.input.value = '';
                albumPicker.setDisabled(!selectedGroup);
            }
            if (versionPicker) {
                versionPicker.input.value = '';
                versionPicker.setDisabled(true);
            }
        }
    });

    albumPicker = buildSearchableDropdownField({
        placeholder: 'Сначала выберите группу...',
        disabled: true,
        getOptions: () => state.albums
            .filter(a => a.group.toLowerCase() === selectedGroup.toLowerCase())
            .map(a => a.name)
            .sort((a, b) => a.localeCompare(b)),
        onChangeValue: (val) => {
            selectedAlbum = val.trim();
            selectedVersion = '';
            if (versionPicker) {
                versionPicker.input.value = '';
                versionPicker.setDisabled(!selectedAlbum);
            }
        }
    });

    groupField.appendChild(groupPicker.element);
    albumField.appendChild(albumPicker.element);
    row1.append(groupField, albumField);
    formCard.appendChild(row1);

    const typeField = document.createElement('div');
    typeField.className = 'form-field';
    typeField.innerHTML = '<label class="form-label">Тип карты *</label>';

    const toggleGroup = document.createElement('div');
    toggleGroup.className = 'type-toggle-group';

    const btnAlbum = document.createElement('button');
    btnAlbum.type = 'button';
    btnAlbum.className = 'type-toggle-btn active';
    btnAlbum.textContent = '💿 Альбомная карта';

    const btnPob = document.createElement('button');
    btnPob.type = 'button';
    btnPob.className = 'type-toggle-btn';
    btnPob.textContent = '🎁 POB (Предзаказная)';

    toggleGroup.append(btnAlbum, btnPob);
    typeField.appendChild(toggleGroup);
    formCard.appendChild(typeField);

    const dynamicField = document.createElement('div');
    dynamicField.className = 'form-field';
    const dynamicLabel = document.createElement('label');
    dynamicLabel.className = 'form-label';
    dynamicLabel.textContent = 'Версия альбома *';
    dynamicField.appendChild(dynamicLabel);

    versionPicker = buildSearchableDropdownField({
        placeholder: 'Выберите или добавьте версию (напр. All In ver.)...',
        disabled: true,
        getOptions: () => state.versions
            .filter(v => v.group.toLowerCase() === selectedGroup.toLowerCase() && v.album.toLowerCase() === selectedAlbum.toLowerCase())
            .map(v => v.name)
            .sort((a, b) => a.localeCompare(b)),
        onChangeValue: (val) => {
            selectedVersion = val.trim();
        }
    });

    const storePicker = buildSearchableDropdownField({
        placeholder: 'Поиск магазина POB или добавьте новый (Soundwave, Makestar...)...',
        getOptions: () => state.stores,
        onChangeValue: (val) => {
            selectedStore = val.trim();
        }
    });

    const detailHolder = document.createElement('div');
    detailHolder.appendChild(versionPicker.element);
    dynamicField.appendChild(detailHolder);
    formCard.appendChild(dynamicField);

    btnAlbum.onclick = () => {
        cardType = 'album';
        btnAlbum.classList.add('active');
        btnPob.classList.remove('active');
        dynamicLabel.textContent = 'Версия альбома *';
        detailHolder.innerHTML = '';
        detailHolder.appendChild(versionPicker.element);
        versionPicker.setDisabled(!selectedAlbum);
    };

    btnPob.onclick = () => {
        cardType = 'pob';
        btnPob.classList.add('active');
        btnAlbum.classList.remove('active');
        dynamicLabel.textContent = 'Магазин предзаказа (POB) *';
detailHolder.innerHTML = '';
detailHolder.appendChild(storePicker.element);
};
    const captionField = document.createElement('div');
    captionField.className = 'form-field';
    captionField.innerHTML = '<label class="form-label">Участник / Описание карты</label>';
    const captionInput = document.createElement('input');
    captionInput.type = 'text';
    captionInput.className = 'create-input';
    captionInput.placeholder = 'Например: Keeho selfie ver.';
    captionField.appendChild(captionInput);
    formCard.appendChild(captionField);

    const statusRow = document.createElement('label');
    statusRow.className = 'create-color-row';
    statusRow.innerHTML = '<span>Добавить в ✨ Dream cards (статус Wish)?</span>';
    const wishCheck = document.createElement('input');
    wishCheck.type = 'checkbox';
    wishCheck.style.cssText = 'width:18px; height:18px; cursor:pointer;';
    statusRow.appendChild(wishCheck);
    formCard.appendChild(statusRow);

    const actions = document.createElement('div');
    actions.className = 'create-actions';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn-primary';
    saveBtn.textContent = 'Отправить на проверку';
    saveBtn.onclick = async () => {
        selectedGroup = groupPicker.input.value.trim();
        selectedAlbum = albumPicker.input.value.trim();
        selectedVersion = versionPicker.input.value.trim();
        selectedStore = storePicker.input.value.trim();
        const cleanCaption = captionInput.value.trim();

        if (!imageBase64) {
            await showSiteAlert('Пожалуйста, загрузите фото карты.', 'Проверьте данные');
            return;
        }
        if (!selectedGroup || !selectedAlbum) {
            await showSiteAlert('Укажите группу и альбом.', 'Проверьте данные');
            return;
        }
        if (cardType === 'pob' && !selectedStore) {
            await showSiteAlert('Укажите магазин для POB-карты.', 'Проверьте данные');
            return;
        }
        if (cardType === 'album' && !selectedVersion) {
            await showSiteAlert('Укажите версию альбома.', 'Проверьте данные');
            return;
        }

        // Проверка: если название введено капсом/строчными, но в базе уже есть такое же (с другим регистром)
        const existingGroup = state.groups.find(g => g.trim().toLowerCase() === selectedGroup.toLowerCase());
        if (existingGroup && existingGroup !== selectedGroup) {
            await showSiteAlert(
                `Группа «${existingGroup}» уже есть в базе данных. Пожалуйста, выберите её из предложенного списка вместо создания дубликата «${selectedGroup}».`,
                '⚠️ Такая группа уже существует'
            );
            return;
        }

        const existingAlbum = state.albums.find(
            a => a.group.trim().toLowerCase() === selectedGroup.toLowerCase() &&
                 a.name.trim().toLowerCase() === selectedAlbum.toLowerCase()
        );
        if (existingAlbum && existingAlbum.name !== selectedAlbum) {
            await showSiteAlert(
                `Альбом «${existingAlbum.name}» для группы «${existingGroup || selectedGroup}» уже есть в базе данных. Выберите его из предложенного списка.`,
                '⚠️ Такой альбом уже существует'
            );
            return;
        }

        if (cardType === 'album') {
            const existingVersion = state.versions.find(
                v => v.group.trim().toLowerCase() === selectedGroup.toLowerCase() &&
                     v.album.trim().toLowerCase() === selectedAlbum.toLowerCase() &&
                     v.name.trim().toLowerCase() === selectedVersion.toLowerCase()
            );
            if (existingVersion && existingVersion.name !== selectedVersion) {
                await showSiteAlert(
                    `Версия альбома «${existingVersion.name}» уже есть в базе данных. Выберите её из предложенного списка.`,
                    '⚠️ Такая версия уже существует'
                );
                return;
            }
        }

        if (cardType === 'pob') {
            const existingStore = state.stores.find(s => s.trim().toLowerCase() === selectedStore.toLowerCase());
            if (existingStore && existingStore !== selectedStore) {
                await showSiteAlert(
                    `Магазин «${existingStore}» уже есть в базе данных. Выберите его из предложенного списка.`,
                    '⚠️ Такой магазин уже существует'
                );
                return;
            }
        }

        if (cleanCaption) {
            const existingCardSameCaption = state.globalCards.find(
                c => (c.group || '').trim().toLowerCase() === selectedGroup.toLowerCase() &&
                     (c.album || '').trim().toLowerCase() === selectedAlbum.toLowerCase() &&
                     (c.caption || '').trim().toLowerCase() === cleanCaption.toLowerCase() &&
                     (c.caption || '').trim() !== cleanCaption
            );
            if (existingCardSameCaption) {
                await showSiteAlert(
                    `Карта с описанием «${existingCardSameCaption.caption}» в этом альбоме уже существует в базе (отличается только регистр букв).`,
                    '⚠️ Дубликат описания карты'
                );
                return;
            }
        }

        const isClean = await checkProfanityAndWarn({
            'Группа': selectedGroup,
            'Альбом': selectedAlbum,
            'Версия / Магазин': cardType === 'pob' ? selectedStore : selectedVersion,
            'Описание карты': captionInput.value
        });
        if (!isClean) return;

        saveBtn.disabled = true;
        saveBtn.textContent = 'Отправка...';

        try {
            const pendingId = 'pcard_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
            const pendingCard = {
                id: pendingId,
                image: imageBase64,
                caption: captionInput.value.trim(),
                group: selectedGroup,
                album: selectedAlbum,
                cardType,
                store: cardType === 'pob' ? selectedStore : '',
                version: cardType === 'album' ? selectedVersion : '',
                isWish: wishCheck.checked,
                createdBy: state.currentUser.id,
                createdAt: Date.now()
            };

            await dbPutLocal('pendingCards', pendingCard);
            const okCloud = await sbUpsert('pending_cards', {
                id: pendingCard.id,
                image: pendingCard.image,
                caption: pendingCard.caption,
                group: pendingCard.group,
                album: pendingCard.album,
                card_type: pendingCard.cardType,
                store: pendingCard.store,
                version: pendingCard.version,
                is_wish: pendingCard.isWish,
                created_by: pendingCard.createdBy,
                created_at: pendingCard.createdAt
            });

            if (!okCloud) {
                console.warn('Не удалось сразу отправить заявку в Supabase, сохранено локально');
            }

            state.pendingCards.unshift(pendingCard);
            renderSidebar();

            await showSiteAlert(
                'Ваша карта отправлена на проверку администрации. После одобрения она появится в общей базе Cards и вашей коллекции!',
                '⏳ Отправлено на проверку'
            );
            onSaved();
        } catch (err) {
            saveBtn.disabled = false;
            saveBtn.textContent = 'Отправить на проверку';
            await showSiteAlert('Ошибка при отправке на проверку: ' + err.message, 'Ошибка');
        }
    };

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn-secondary';
    cancelBtn.textContent = 'Отмена';
    cancelBtn.onclick = onSaved;

    actions.append(saveBtn, cancelBtn);
    formCard.appendChild(actions);
    container.appendChild(formCard);
}
function createCardElement(card, { mode = 'binder', binderId = null } = {}) {
    const col = document.createElement('div');
    col.className = 'card-column';

    const cardBox = document.createElement('div');
    const isWish = Boolean(card.isWish);
	const isReadonlyMode = mode === 'catalog' || mode === 'readonly' || mode === 'review';
    cardBox.className = 'kpop-card ' + ((mode === 'catalog' || mode === 'review') ? 'is-have' : (isWish ? 'is-wish' : 'is-have'));

    const img = document.createElement('img');
    img.src = card.image;
    img.alt = card.caption || 'K-pop photocard';
    cardBox.appendChild(img);

    if (!isReadonlyMode) {
        const delBtn = document.createElement('button');
        delBtn.className = 'delete-card-btn';
        delBtn.innerHTML = '✕';
        delBtn.title = mode === 'binder' ? 'Убрать карту из этого биндера' : 'Удалить карту из My cards';
        delBtn.onclick = () => {
            if (mode === 'binder' && binderId) {
                removeCardFromBinder(card.id, binderId);
            } else {
                deleteMyCard(card.id);
            }
        };
        cardBox.appendChild(delBtn);

        const customSelect = document.createElement('div');
        customSelect.className = 'custom-select';

        const trigger = document.createElement('div');
        trigger.className = 'select-trigger ' + (isWish ? 'wish' : 'have');
        trigger.textContent = isWish ? 'Wish' : 'Have';
        trigger.onclick = (e) => {
            e.stopPropagation();
            document.querySelectorAll('.custom-select.open, .group-selector.open').forEach(el => {
                if (el !== customSelect) el.classList.remove('open');
            });
            customSelect.classList.toggle('open');
        };

        const optionsBox = document.createElement('div');
        optionsBox.className = 'select-options';

        const optHave = document.createElement('div');
        optHave.className = 'select-option opt-have';
        optHave.textContent = 'Have';
        optHave.onclick = (e) => {
            e.stopPropagation();
            toggleCardWishStatus(card.id, false);
        };

        const optWish = document.createElement('div');
        optWish.className = 'select-option opt-wish';
        optWish.textContent = 'Wish';
        optWish.onclick = (e) => {
            e.stopPropagation();
            toggleCardWishStatus(card.id, true);
        };

        optionsBox.append(optHave, optWish);
        customSelect.append(trigger, optionsBox);
        cardBox.appendChild(customSelect);
    }

    col.appendChild(cardBox);

    const badgesWrap = document.createElement('div');
    badgesWrap.className = 'card-meta-badges';

    if (card.group) {
        const gPill = document.createElement('span');
        gPill.className = 'meta-pill';
        gPill.textContent = card.group;
        badgesWrap.appendChild(gPill);
    }
    if (card.album) {
        const aPill = document.createElement('span');
        aPill.className = 'meta-pill';
        aPill.textContent = card.album;
        badgesWrap.appendChild(aPill);
    }
    if (card.cardType === 'pob' && card.store) {
        const pPill = document.createElement('span');
        pPill.className = 'meta-pill pill-pob';
        pPill.textContent = `POB: ${card.store}`;
        badgesWrap.appendChild(pPill);
    } else if (card.cardType === 'album' && card.version) {
        const vPill = document.createElement('span');
        vPill.className = 'meta-pill pill-album';
        vPill.textContent = card.version;
        badgesWrap.appendChild(vPill);
    }

    if (badgesWrap.children.length > 0) {
        col.appendChild(badgesWrap);
    }

    if (isReadonlyMode) {
        const titleDiv = document.createElement('div');
        titleDiv.className = 'card-caption';
        titleDiv.textContent = card.caption || 'Без подписи';
        col.appendChild(titleDiv);

        if (mode === 'catalog') {
            const author = state.users.find(u => u.id === card.createdBy);
            if (author) {
                const authorTag = document.createElement('div');
                authorTag.className = 'folder-tag';
                authorTag.textContent = `Добавил(а): ${author.nickname}`;
                col.appendChild(authorTag);
            }

            const alreadyInMine = state.myCards.some(c => c.globalId === card.id);
            const addBtn = document.createElement('button');
            addBtn.type = 'button';
            addBtn.className = 'card-action-btn' + (alreadyInMine ? ' added' : '');
            addBtn.textContent = alreadyInMine ? '✓ В My cards (добавить ещё)' : '+ В My cards';
            addBtn.onclick = () => addGlobalCardToMyCards(card);
            col.appendChild(addBtn);

            if (isModeratorOrCreator()) {
                const editTagsBtn = document.createElement('button');
                editTagsBtn.type = 'button';
                editTagsBtn.className = 'card-action-btn';
                editTagsBtn.textContent = '✏️ Изменить теги';
                editTagsBtn.onclick = () => openEditGlobalCardTagsModal(card);
                col.appendChild(editTagsBtn);

                const removeGlobalBtn = document.createElement('button');
                removeGlobalBtn.type = 'button';
                removeGlobalBtn.className = 'card-action-btn';
                removeGlobalBtn.style.cssText = 'border-color:#c93b3b; color:#c93b3b;';
                removeGlobalBtn.textContent = '🗑 Удалить из базы';
                removeGlobalBtn.onclick = () => deleteGlobalCard(card.id);
                col.appendChild(removeGlobalBtn);
            }
        }
		
		          if (mode === 'review') {
              cardBox.style.cursor = 'pointer';
              cardBox.onclick = () => openReviewCardDetailModal(card);

              const author = state.users.find(u => u.id === card.createdBy);
              if (author) {
                  const authorTag = document.createElement('div');
                  authorTag.className = 'folder-tag';
                  authorTag.textContent = `Заявка от: ${author.nickname}`;
                  col.appendChild(authorTag);
              }

              const openBtn = document.createElement('button');
              openBtn.type = 'button';
              openBtn.className = 'card-action-btn';
              openBtn.textContent = '🔍 Открыть карту';
              openBtn.onclick = () => openReviewCardDetailModal(card);
              col.appendChild(openBtn);

              const approveBtn = document.createElement('button');
              approveBtn.type = 'button';
              approveBtn.className = 'card-action-btn';
              approveBtn.style.cssText = 'background:var(--accent); color:#ffffff;';
              approveBtn.textContent = '✅ Сохранить карту в базу';
              approveBtn.onclick = () => approvePendingCard(card);
              col.appendChild(approveBtn);

              const rejectBtn = document.createElement('button');
              rejectBtn.type = 'button';
              rejectBtn.className = 'card-action-btn';
              rejectBtn.style.cssText = 'border-color:#c93b3b; color:#c93b3b;';
              rejectBtn.textContent = '❌ Отклонить заявку';
              rejectBtn.onclick = () => rejectPendingCard(card);
              col.appendChild(rejectBtn);
          }

    } else {
        const captionInput = document.createElement('textarea');
        captionInput.className = 'card-caption';
        captionInput.rows = 1;
        captionInput.placeholder = 'Подписать карту...';
        captionInput.value = card.caption || '';
        captionInput.addEventListener('input', async (e) => {
            card.caption = e.target.value;
            await dbPut('cards', card);
        });
        col.appendChild(captionInput);
    }

    return col;
}
async function addGlobalCardToMyCards(globalCard) {
  if (!state.currentUser) {
    switchView('auth');
    return;
  }
  const newMyCard = {
    id: 'card_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    ownerId: state.currentUser.id,
    globalId: globalCard.id,
    image: globalCard.image,
    caption: globalCard.caption || '',
    group: globalCard.group || '',
    album: globalCard.album || '',
    cardType: globalCard.cardType || 'album',
    store: globalCard.store || '',
    version: globalCard.version || '',
    isWish: false,
    binderIds: []
  };
  await dbPut('cards', newMyCard);
  state.allUserCards.unshift(newMyCard);
  syncCurrentUserCollections();
  renderSidebar();
  renderMain();
}

async function pruneUnusedTaxonomyEntries() {
    const allCards = [...(state.globalCards || []), ...(state.allUserCards || [])];

    const usedGroups = new Set(allCards.map(c => (c.group || '').trim().toLowerCase()).filter(Boolean));
    const usedStores = new Set(allCards.filter(c => c.cardType === 'pob').map(c => (c.store || '').trim().toLowerCase()).filter(Boolean));
    const usedAlbums = new Set(allCards.map(c => `${(c.group || '').trim().toLowerCase()}::${(c.album || '').trim().toLowerCase()}`).filter(k => !k.startsWith('::') && !k.endsWith('::')));
    const usedVersions = new Set(
        allCards
            .filter(c => c.cardType === 'album')
            .map(c => `${(c.group || '').trim().toLowerCase()}::${(c.album || '').trim().toLowerCase()}::${(c.version || '').trim().toLowerCase()}`)
            .filter(k => !k.includes('::::') && !k.endsWith('::'))
    );

    for (const g of [...state.groups]) {
        if (!usedGroups.has(g.trim().toLowerCase())) {
            await fetch(`${SUPABASE_URL}/rest/v1/groups?name=eq.${encodeURIComponent(g)}`, { method: 'DELETE', headers: SB_HEADERS }).catch(() => {});
            await new Promise(res => {
                const tx = db.transaction('groups', 'readwrite');
                tx.objectStore('groups').delete(g).onsuccess = () => res();
            });
            state.groups = state.groups.filter(item => item !== g);
        }
    }

    for (const s of [...state.stores]) {
        if (!usedStores.has(s.trim().toLowerCase())) {
            await fetch(`${SUPABASE_URL}/rest/v1/stores?name=eq.${encodeURIComponent(s)}`, { method: 'DELETE', headers: SB_HEADERS }).catch(() => {});
            await new Promise(res => {
                const tx = db.transaction('stores', 'readwrite');
                tx.objectStore('stores').delete(s).onsuccess = () => res();
            });
            state.stores = state.stores.filter(item => item !== s);
        }
    }

    for (const a of [...state.albums]) {
        const key = `${a.group.trim().toLowerCase()}::${a.name.trim().toLowerCase()}`;
        if (!usedAlbums.has(key)) {
            await sbDeleteById('albums', a.id);
            await new Promise(res => {
                const tx = db.transaction('albums', 'readwrite');
                tx.objectStore('albums').delete(a.id).onsuccess = () => res();
            });
            state.albums = state.albums.filter(item => item.id !== a.id);
        }
    }

    for (const v of [...state.versions]) {
        const key = `${v.group.trim().toLowerCase()}::${v.album.trim().toLowerCase()}::${v.name.trim().toLowerCase()}`;
        if (!usedVersions.has(key)) {
            await sbDeleteById('versions', v.id);
            await new Promise(res => {
                const tx = db.transaction('versions', 'readwrite');
                tx.objectStore('versions').delete(v.id).onsuccess = () => res();
            });
            state.versions = state.versions.filter(item => item.id !== v.id);
        }
    }
}

function openEditGlobalCardTagsModal(card) {
    if (!isModeratorOrCreator() || !card) return;

    const backdrop = document.getElementById('customModalBackdrop');
    const modalWindow = backdrop.querySelector('.modal-window');
    const titleEl = document.getElementById('modalTitle');
    const msgEl = document.getElementById('modalMessage');
    const inputEl = document.getElementById('modalInput');
    const cancelBtn = document.getElementById('modalCancelBtn');
    const confirmBtn = document.getElementById('modalConfirmBtn');

    modalWindow.classList.add('modal-wide');
    titleEl.textContent = '🏷 Редактирование тегов карты';
    msgEl.style.display = 'block';
    msgEl.textContent = 'Измените значения тегов или нажмите «✕» рядом с тегом, чтобы удалить его.';
    inputEl.style.display = 'none';
    confirmBtn.textContent = 'Сохранить теги';

    let currentType = card.cardType === 'pob' ? 'pob' : 'album';

    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex; flex-direction:column; gap:12px;';

    const createTagRow = (labelText, pickerOrInput, onClear) => {
        const field = document.createElement('div');
        field.className = 'form-field';

        const lbl = document.createElement('label');
        lbl.className = 'form-label';
        lbl.textContent = labelText;

        const row = document.createElement('div');
        row.style.cssText = 'display:flex; align-items:center; gap:8px;';

        const el = pickerOrInput.element || pickerOrInput;
        el.style.flex = '1';

        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'filter-reset-btn';
        clearBtn.style.cssText = 'width:38px; padding:0; flex-shrink:0; color:#d9534f; border-color:rgba(217,83,79,0.4);';
        clearBtn.title = 'Удалить этот тег';
        clearBtn.textContent = '✕';
        clearBtn.onclick = onClear;

        row.append(el, clearBtn);
        field.append(lbl, row);
        return field;
    };

    let albumPicker;
    let versionPicker;

    const groupPicker = buildSearchableDropdownField({
        placeholder: 'Группа (или оставьте пустым для удаления)...',
        getOptions: () => state.groups,
        onChangeValue: () => {}
    });
    groupPicker.input.value = card.group || '';

    albumPicker = buildSearchableDropdownField({
        placeholder: 'Альбом (или оставьте пустым для удаления)...',
        getOptions: () => {
            const g = groupPicker.input.value.trim().toLowerCase();
            return state.albums
                .filter(a => !g || a.group.toLowerCase() === g)
                .map(a => a.name)
                .sort((a, b) => a.localeCompare(b));
        },
        onChangeValue: () => {}
    });
    albumPicker.input.value = card.album || '';

    const typeField = document.createElement('div');
    typeField.className = 'form-field';
    typeField.innerHTML = '<label class="form-label">Тип карты</label>';

    const toggleGroup = document.createElement('div');
    toggleGroup.className = 'type-toggle-group';

    const btnAlbum = document.createElement('button');
    btnAlbum.type = 'button';
    btnAlbum.className = 'type-toggle-btn' + (currentType === 'album' ? ' active' : '');
    btnAlbum.textContent = '💿 Альбомная карта';

    const btnPob = document.createElement('button');
    btnPob.type = 'button';
    btnPob.className = 'type-toggle-btn' + (currentType === 'pob' ? ' active' : '');
    btnPob.textContent = '🎁 POB (Предзаказная)';

    toggleGroup.append(btnAlbum, btnPob);
    typeField.appendChild(toggleGroup);

    versionPicker = buildSearchableDropdownField({
        placeholder: 'Версия альбома (или оставьте пустым)...',
        getOptions: () => {
            const g = groupPicker.input.value.trim().toLowerCase();
            const a = albumPicker.input.value.trim().toLowerCase();
            return state.versions
                .filter(v => (!g || v.group.toLowerCase() === g) && (!a || v.album.toLowerCase() === a))
                .map(v => v.name)
                .sort((a, b) => a.localeCompare(b));
        },
        onChangeValue: () => {}
    });
    versionPicker.input.value = card.version || '';

    const storePicker = buildSearchableDropdownField({
        placeholder: 'Магазин POB (или оставьте пустым)...',
        getOptions: () => state.stores,
        onChangeValue: () => {}
    });
    storePicker.input.value = card.store || '';

    const versionRow = createTagRow('Версия альбома', versionPicker, () => {
        versionPicker.input.value = '';
    });
    const storeRow = createTagRow('Магазин предзаказа (POB)', storePicker, () => {
        storePicker.input.value = '';
    });

    const dynamicHolder = document.createElement('div');
    dynamicHolder.appendChild(currentType === 'pob' ? storeRow : versionRow);

    btnAlbum.onclick = () => {
        currentType = 'album';
        btnAlbum.classList.add('active');
        btnPob.classList.remove('active');
        dynamicHolder.innerHTML = '';
        dynamicHolder.appendChild(versionRow);
    };

    btnPob.onclick = () => {
        currentType = 'pob';
        btnPob.classList.add('active');
        btnAlbum.classList.remove('active');
        dynamicHolder.innerHTML = '';
        dynamicHolder.appendChild(storeRow);
    };

    const captionInput = document.createElement('input');
    captionInput.type = 'text';
    captionInput.className = 'create-input';
    captionInput.placeholder = 'Участник / Описание карты...';
    captionInput.value = card.caption || '';

    const groupRow = createTagRow('Группа', groupPicker, () => {
        groupPicker.input.value = '';
    });
    const albumRow = createTagRow('Альбом', albumPicker, () => {
        albumPicker.input.value = '';
    });
    const captionRow = createTagRow('Участник / Описание', captionInput, () => {
        captionInput.value = '';
    });

    wrap.append(groupRow, albumRow, typeField, dynamicHolder, captionRow);
    modalWindow.insertBefore(wrap, modalWindow.querySelector('.modal-actions'));
    backdrop.classList.add('open');

    const cleanup = () => {
        backdrop.classList.remove('open');
        modalWindow.classList.remove('modal-wide');
        wrap.remove();
        cancelBtn.onclick = null;
        confirmBtn.onclick = null;
        backdrop.onclick = null;
    };

    cancelBtn.onclick = cleanup;
    backdrop.onclick = (e) => { if (e.target === backdrop) cleanup(); };

    confirmBtn.onclick = async () => {
        const newGroup = groupPicker.input.value.trim();
        const newAlbum = albumPicker.input.value.trim();
        const newVersion = currentType === 'album' ? versionPicker.input.value.trim() : '';
        const newStore = currentType === 'pob' ? storePicker.input.value.trim() : '';
        const newCaption = captionInput.value.trim();

        card.group = newGroup;
        card.album = newAlbum;
        card.cardType = currentType;
        card.version = newVersion;
        card.store = newStore;
        card.caption = newCaption;

        await dbPutLocal('globalCards', card);
        await sbUpsert('global_cards', {
            id: card.id,
            image: card.image,
            caption: card.caption,
            group: card.group,
            album: card.album,
            card_type: card.cardType,
            store: card.store,
            version: card.version,
            created_by: card.createdBy
        });

        // Синхронизируем обновлённые теги во всех копиях этой карты в My cards
        const linkedCards = state.allUserCards.filter(c => c.globalId === card.id);
        for (const uc of linkedCards) {
            uc.group = newGroup;
            uc.album = newAlbum;
            uc.cardType = currentType;
            uc.version = newVersion;
            uc.store = newStore;
            if (!uc.caption) uc.caption = newCaption;
            await dbPut('cards', uc);
        }

        await ensureTaxonomyEntry({
            group: newGroup,
            album: newAlbum,
            cardType: currentType,
            store: newStore,
            version: newVersion
        });

        await pruneUnusedTaxonomyEntries();
        syncCurrentUserCollections();

        cleanup();
        renderSidebar();
        renderMain();
        await showSiteAlert('Теги карты обновлены, а устаревшие теги очищены из базы.', 'Готово');
    };
}

async function deleteGlobalCard(globalId) {
  if (!isModeratorOrCreator()) return;

  const cardToDelete = state.globalCards.find(c => c.id === globalId);
  if (!cardToDelete) return;

  const report = await new Promise((resolve) => {
    const backdrop = document.getElementById('customModalBackdrop');
    const modalWindow = backdrop.querySelector('.modal-window');
    const titleEl = document.getElementById('modalTitle');
    const msgEl = document.getElementById('modalMessage');
    const inputEl = document.getElementById('modalInput');
    const cancelBtn = document.getElementById('modalCancelBtn');
    const confirmBtn = document.getElementById('modalConfirmBtn');

    titleEl.textContent = '🗑 Удаление карты из общей базы';
    msgEl.style.display = 'block';
    msgEl.textContent = 'Заполните отчёт для автора карты (если оставить поле пустым, поставится прочерк «—»):';
    inputEl.style.display = 'none';
    confirmBtn.textContent = 'Удалить и отправить отчёт';

    const formWrap = document.createElement('div');
    formWrap.style.cssText = 'display:flex; flex-direction:column; gap:10px;';

    const reasonLabel = document.createElement('label');
    reasonLabel.style.cssText = 'font-size:13px; font-weight:700; color:var(--text-dark);';
    reasonLabel.textContent = 'Причина удаления карты:';

    const reasonInput = document.createElement('textarea');
    reasonInput.className = 'modal-input';
    reasonInput.rows = 2;
    reasonInput.placeholder = 'Например: дубликат, неверное фото или нецензурное описание...';

    const fixLabel = document.createElement('label');
    fixLabel.style.cssText = 'font-size:13px; font-weight:700; color:var(--text-dark);';
    fixLabel.textContent = 'Как это можно исправить:';

    const fixInput = document.createElement('textarea');
    fixInput.className = 'modal-input';
    fixInput.rows = 2;
    fixInput.placeholder = 'Например: загрузите фото без лишних рамок и укажите верный альбом...';

    formWrap.append(reasonLabel, reasonInput, fixLabel, fixInput);
    modalWindow.insertBefore(formWrap, modalWindow.querySelector('.modal-actions'));
    backdrop.classList.add('open');
    setTimeout(() => reasonInput.focus(), 30);

    const cleanup = (result) => {
      backdrop.classList.remove('open');
      formWrap.remove();
      cancelBtn.onclick = null;
      confirmBtn.onclick = null;
      backdrop.onclick = null;
      resolve(result);
    };

    cancelBtn.onclick = () => cleanup(null);
    backdrop.onclick = (e) => {
      if (e.target === backdrop) cleanup(null);
    };
    confirmBtn.onclick = () => {
      cleanup({
        reason: reasonInput.value.trim() || '—',
        howToFix: fixInput.value.trim() || '—'
      });
    };
  });

  if (!report) return;

  await sbDeleteById('global_cards', globalId);
  await dbDelete('globalCards', globalId);
  state.globalCards = state.globalCards.filter(c => c.id !== globalId);

  const linkedUserCards = state.allUserCards.filter(c => c.globalId === globalId);
  for (const uc of linkedUserCards) {
    await dbDelete('cards', uc.id);
  }
  state.allUserCards = state.allUserCards.filter(c => c.globalId !== globalId);
  syncCurrentUserCollections();

  if (cardToDelete.createdBy) {
    const cardDetails = [cardToDelete.group, cardToDelete.album, cardToDelete.caption]
      .filter(Boolean)
      .join(' • ');
    const cardTitle = cardDetails ? `«${cardDetails}»` : 'без названия';

    const notificationText =
      `🗑 Ваша карта ${cardTitle} была удалена из общей базы Cards администрацией сайта.\n\n` +
      `Причина удаления: ${report.reason}\n\n` +
      `Как можно исправить: ${report.howToFix}`;

    await sendHelperNotificationToUser(cardToDelete.createdBy, notificationText);
  }

  renderSidebar();
  renderMain();
  await showSiteAlert('Карта удалена из общей базы, а отчёт отправлен автору через Помощника сайта.', 'Готово');
}

async function approvePendingCard(pendingCard) {
    if (!isModeratorOrCreator() || !pendingCard) return;

    await ensureTaxonomyEntry({
        group: pendingCard.group,
        album: pendingCard.album,
        cardType: pendingCard.cardType,
        store: pendingCard.store,
        version: pendingCard.version
    });

    const globalId = 'gcard_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const globalCard = {
        id: globalId,
        image: pendingCard.image,
        caption: pendingCard.caption || '',
        group: pendingCard.group || '',
        album: pendingCard.album || '',
        cardType: pendingCard.cardType || 'album',
        store: pendingCard.cardType === 'pob' ? (pendingCard.store || '') : '',
        version: pendingCard.cardType === 'album' ? (pendingCard.version || '') : '',
        createdBy: pendingCard.createdBy
    };

    await dbPutLocal('globalCards', globalCard);
    await sbUpsert('global_cards', {
        id: globalCard.id,
        image: globalCard.image,
        caption: globalCard.caption,
        group: globalCard.group,
        album: globalCard.album,
        card_type: globalCard.cardType,
        store: globalCard.store,
        version: globalCard.version,
        created_by: globalCard.createdBy
    });
    state.globalCards.unshift(globalCard);

    if (pendingCard.createdBy) {
        const authorCard = {
            id: 'card_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            ownerId: pendingCard.createdBy,
            globalId,
            image: pendingCard.image,
            caption: pendingCard.caption || '',
            group: pendingCard.group || '',
            album: pendingCard.album || '',
            cardType: pendingCard.cardType || 'album',
            store: pendingCard.cardType === 'pob' ? (pendingCard.store || '') : '',
            version: pendingCard.cardType === 'album' ? (pendingCard.version || '') : '',
            isWish: Boolean(pendingCard.isWish),
            binderIds: []
        };
        await dbPut('cards', authorCard);
        state.allUserCards.unshift(authorCard);
    }

    await sbDeleteById('pending_cards', pendingCard.id);
    await dbDelete('pendingCards', pendingCard.id);
    state.pendingCards = state.pendingCards.filter(c => c.id !== pendingCard.id);

    syncCurrentUserCollections();
    renderSidebar();
    renderMain();
    await showSiteAlert('Карта одобрена и успешно добавлена в общую базу Cards!', '✅ Сохранено в базу');
}

async function rejectPendingCard(pendingCard) {
    if (!isModeratorOrCreator() || !pendingCard) return;

    const report = await new Promise((resolve) => {
        const backdrop = document.getElementById('customModalBackdrop');
        const modalWindow = backdrop.querySelector('.modal-window');
        const titleEl = document.getElementById('modalTitle');
        const msgEl = document.getElementById('modalMessage');
        const inputEl = document.getElementById('modalInput');
        const cancelBtn = document.getElementById('modalCancelBtn');
        const confirmBtn = document.getElementById('modalConfirmBtn');

        titleEl.textContent = '❌ Отклонение заявки на карту';
        msgEl.style.display = 'block';
        msgEl.textContent = 'Заполните отчёт для автора карты (если оставить поле пустым, поставится прочерк «—»):';
        inputEl.style.display = 'none';
        confirmBtn.textContent = 'Отклонить и отправить отчёт';

        const formWrap = document.createElement('div');
        formWrap.style.cssText = 'display:flex; flex-direction:column; gap:10px;';

        const reasonLabel = document.createElement('label');
        reasonLabel.style.cssText = 'font-size:13px; font-weight:700; color:var(--text-dark);';
        reasonLabel.textContent = 'Причина отклонения карты:';

        const reasonInput = document.createElement('textarea');
        reasonInput.className = 'modal-input';
        reasonInput.rows = 2;
        reasonInput.placeholder = 'Например: дубликат уже существующей карты, низкое качество фото или неверный альбом...';

        const fixLabel = document.createElement('label');
        fixLabel.style.cssText = 'font-size:13px; font-weight:700; color:var(--text-dark);';
        fixLabel.textContent = 'Как это можно исправить:';

        const fixInput = document.createElement('textarea');
        fixInput.className = 'modal-input';
        fixInput.rows = 2;
        fixInput.placeholder = 'Например: обрежьте лишние поля на фото и укажите верную версию альбома...';

        formWrap.append(reasonLabel, reasonInput, fixLabel, fixInput);
        modalWindow.insertBefore(formWrap, modalWindow.querySelector('.modal-actions'));
        backdrop.classList.add('open');
        setTimeout(() => reasonInput.focus(), 30);

        const cleanup = (result) => {
            backdrop.classList.remove('open');
            formWrap.remove();
            cancelBtn.onclick = null;
            confirmBtn.onclick = null;
            backdrop.onclick = null;
            resolve(result);
        };

        cancelBtn.onclick = () => cleanup(null);
        backdrop.onclick = (e) => { if (e.target === backdrop) cleanup(null); };
        confirmBtn.onclick = () => {
            cleanup({
                reason: reasonInput.value.trim() || '—',
                howToFix: fixInput.value.trim() || '—'
            });
        };
    });

    if (!report) return;

    await sbDeleteById('pending_cards', pendingCard.id);
    await dbDelete('pendingCards', pendingCard.id);
    state.pendingCards = state.pendingCards.filter(c => c.id !== pendingCard.id);

    if (pendingCard.createdBy) {
        const cardDetails = [pendingCard.group, pendingCard.album, pendingCard.caption]
            .filter(Boolean)
            .join(' • ');
        const cardTitle = cardDetails ? `«${cardDetails}»` : 'без названия';

        const notificationText =
            `❌ Ваша заявка на добавление карты ${cardTitle} была отклонена администрацией сайта.\n\n` +
            `Причина отклонения: ${report.reason}\n\n` +
            `Как можно исправить: ${report.howToFix}`;

        await sendHelperNotificationToUser(pendingCard.createdBy, notificationText);
    }

    renderSidebar();
    renderMain();
    await showSiteAlert('Заявка отклонена, а отчёт отправлен автору через Помощника сайта.', 'Готово');
}

function openReviewCardDetailModal(pendingCard) {
    if (!isModeratorOrCreator() || !pendingCard) return;

    const backdrop = document.getElementById('customModalBackdrop');
    const modalWindow = backdrop.querySelector('.modal-window');
    const titleEl = document.getElementById('modalTitle');
    const msgEl = document.getElementById('modalMessage');
    const inputEl = document.getElementById('modalInput');
    const cancelBtn = document.getElementById('modalCancelBtn');
    const confirmBtn = document.getElementById('modalConfirmBtn');

    modalWindow.classList.add('modal-wide');
    titleEl.textContent = '🔍 Проверка заявки на карту';
    msgEl.style.display = 'none';
    inputEl.style.display = 'none';
    confirmBtn.style.display = 'none';
    cancelBtn.textContent = 'Закрыть';

    const author = state.users.find(u => u.id === pendingCard.createdBy);
    const wrap = document.createElement('div');
    wrap.className = 'review-modal-body';

    const img = document.createElement('img');
    img.src = pendingCard.image;
    img.className = 'review-modal-img';

    const infoCol = document.createElement('div');
    infoCol.className = 'review-modal-info';
    infoCol.innerHTML = `
        <div><b>Группа:</b> ${pendingCard.group || '—'}</div>
        <div><b>Альбом:</b> ${pendingCard.album || '—'}</div>
        <div><b>Тип:</b> ${pendingCard.cardType === 'pob' ? 'POB (Предзаказ)' : 'Альбомная карта'}</div>
        <div><b>${pendingCard.cardType === 'pob' ? 'Магазин:' : 'Версия:'}</b> ${(pendingCard.cardType === 'pob' ? pendingCard.store : pendingCard.version) || '—'}</div>
        <div><b>Описание:</b> ${pendingCard.caption || 'Без подписи'}</div>
        <div><b>Отправил(а):</b> ${author ? author.nickname : 'Пользователь'}</div>
    `;

    const actionBtns = document.createElement('div');
    actionBtns.style.cssText = 'display:flex; flex-direction:column; gap:10px; margin-top:auto;';

    const approveBtn = document.createElement('button');
    approveBtn.type = 'button';
    approveBtn.className = 'btn-primary';
    approveBtn.textContent = '✅ Сохранить карту в базу';
    approveBtn.onclick = async () => {
        cleanup();
        await approvePendingCard(pendingCard);
    };

    const rejectBtn = document.createElement('button');
    rejectBtn.type = 'button';
    rejectBtn.className = 'btn-secondary';
    rejectBtn.style.cssText = 'border-color:#c93b3b; color:#c93b3b;';
    rejectBtn.textContent = '❌ Отклонить заявку';
    rejectBtn.onclick = async () => {
        cleanup();
        await rejectPendingCard(pendingCard);
    };

    actionBtns.append(approveBtn, rejectBtn);
    infoCol.appendChild(actionBtns);
    wrap.append(img, infoCol);

    modalWindow.insertBefore(wrap, modalWindow.querySelector('.modal-actions'));
    backdrop.classList.add('open');

    const cleanup = () => {
        backdrop.classList.remove('open');
        modalWindow.classList.remove('modal-wide');
        confirmBtn.style.display = '';
        cancelBtn.textContent = 'Отмена';
        wrap.remove();
        cancelBtn.onclick = null;
        backdrop.onclick = null;
    };

    cancelBtn.onclick = cleanup;
    backdrop.onclick = (e) => { if (e.target === backdrop) cleanup(); };
}

async function toggleCardWishStatus(cardId, isWish) {
  const card = state.myCards.find(c => c.id === cardId);
  if (!card) return;
  card.isWish = isWish;
  await dbPut('cards', card);
  renderSidebar();
  renderMain();
}

async function removeCardFromBinder(cardId, binderId) {
  const card = state.myCards.find(c => c.id === cardId);
  if (!card) return;
  card.binderIds = (card.binderIds || []).filter(id => id !== binderId);
  await dbPut('cards', card);
  renderMain();
}

async function deleteMyCard(cardId) {
  const confirmed = await openCustomModal({
    title: 'Удалить карту из My cards?',
    message: 'Карта будет удалена из вашей коллекции и всех биндеров (но останется в общем каталоге Cards).',
    showInput: false,
    confirmText: 'Удалить'
  });
  if (!confirmed) return;
  await dbDelete('cards', cardId);
  state.allUserCards = state.allUserCards.filter(c => c.id !== cardId);
  syncCurrentUserCollections();
  renderSidebar();
  renderMain();
}

function openCardPickerForBinder(folderId) {
  const backdrop = document.getElementById('customModalBackdrop');
  const modalWindow = backdrop.querySelector('.modal-window');
  const titleEl = document.getElementById('modalTitle');
  const msgEl = document.getElementById('modalMessage');
  const inputEl = document.getElementById('modalInput');
  const cancelBtn = document.getElementById('modalCancelBtn');
  const confirmBtn = document.getElementById('modalConfirmBtn');
  modalWindow.classList.add('modal-wide');
  titleEl.textContent = 'Выберите карту из «My cards»';
  msgEl.style.display = 'none';
  inputEl.style.display = 'none';
  confirmBtn.style.display = 'none';

  const pickerContainer = document.createElement('div');
  const availableCards = state.myCards.filter(c => !(c.binderIds || []).includes(folderId));

  if (availableCards.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.style.padding = '30px 15px';
    empty.innerHTML = 'Все ваши карты уже добавлены в этот биндер или список «My cards» пока пуст.';
    pickerContainer.appendChild(empty);

    const goBtn = document.createElement('button');
    goBtn.className = 'btn-primary';
    goBtn.style.marginTop = '14px';
    goBtn.textContent = '+ Перейти в My cards и создать карту';
    goBtn.onclick = () => {
      cleanup();
      switchView('add-card');
    };
    pickerContainer.appendChild(goBtn);
  } else {
    const searchBox = document.createElement('input');
    searchBox.type = 'text';
    searchBox.className = 'modal-input';
    searchBox.placeholder = 'Быстрый поиск по группе, альбому или подписи...';
    searchBox.style.marginBottom = '12px';

    const grid = document.createElement('div');
    grid.className = 'picker-cards-grid';

    const renderPickerItems = (q = '') => {
      grid.innerHTML = '';
      const lower = q.toLowerCase();
      const filtered = availableCards.filter(c =>
        [c.caption, c.group, c.album, c.store, c.version].join(' ').toLowerCase().includes(lower)
      );
      filtered.forEach(card => {
        const item = document.createElement('div');
        item.className = 'picker-card-item';

        const thumb = document.createElement('img');
        thumb.src = card.image;
        thumb.className = 'picker-card-thumb';

        const label = document.createElement('div');
        label.style.cssText = 'font-size:12px; font-weight:700; text-align:center; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
        label.textContent = card.caption || card.group || 'Карта';

        const sub = document.createElement('div');
        sub.style.cssText = 'font-size:11px; color:var(--text-muted); text-align:center; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
        sub.textContent = [card.group, card.album].filter(Boolean).join(' • ');

        item.append(thumb, label, sub);
        item.onclick = async () => {
          if (!Array.isArray(card.binderIds)) card.binderIds = [];
          card.binderIds.push(folderId);
          await dbPut('cards', card);
          const folder = state.folders.find(f => f.id === folderId);
          if (folder) {
            const slots = getFolderSlots(folder);
            const count = state.myCards.filter(c => (c.binderIds || []).includes(folder.id)).length;
            const lastPage = Math.max(0, Math.ceil(count / slots) - 1);
            const pagesPerView = BINDER_LAYOUTS[slots].isSpread ? 2 : 1;
            state.binderPage = Math.floor(lastPage / pagesPerView);
          }
          cleanup();
          renderMain();
        };
        grid.appendChild(item);
      });
    };

    searchBox.oninput = (e) => renderPickerItems(e.target.value);
    renderPickerItems();
    pickerContainer.append(searchBox, grid);
  }

  modalWindow.insertBefore(pickerContainer, modalWindow.querySelector('.modal-actions'));
  backdrop.classList.add('open');

  const cleanup = () => {
    backdrop.classList.remove('open');
    modalWindow.classList.remove('modal-wide');
    confirmBtn.style.display = '';
    pickerContainer.remove();
    cancelBtn.onclick = null;
    backdrop.onclick = null;
  };
  cancelBtn.onclick = cleanup;
  backdrop.onclick = (e) => {
    if (e.target === backdrop) cleanup();
  };
}

async function deleteChatMessageForAll(messageId) {
    if (!state.currentUser) return;
    const msg = state.messages.find(m => m.id === messageId);
    if (!msg) return;

    const chat = state.chats.find(c => c.id === msg.chatId);
    const uid = state.currentUser.id;
    const isMine = msg.senderId === uid;
    const isGroupMod = chat && chat.type === 'group' && (
        chat.ownerId === uid || (chat.admins || []).includes(uid)
    );

    if ((!isMine && !isGroupMod) || msg.senderId === HELPER_USER_ID) return;

    const confirmed = await openCustomModal({
        title: 'Удалить сообщение?',
        message: 'Сообщение будет удалено для всех участников чата.',
        showInput: false,
        confirmText: 'Удалить'
    });
    if (!confirmed) return;

    await dbDelete('messages', messageId);
    state.messages = state.messages.filter(m => m.id !== messageId);

    if (chat) {
        const remaining = state.messages.filter(m => m.chatId === chat.id);
        const last = remaining[remaining.length - 1];
        chat.updatedAt = last ? last.createdAt : (chat.updatedAt || Date.now());
        await dbPut('chats', chat);
    }

    renderMain();
}

async function openDirectChatWithUser(targetUserId) {
    if (!state.currentUser || targetUserId === state.currentUser.id) return;
    if (targetUserId === HELPER_USER_ID) {
        const helperChat = await ensureHelperChatForUser(state.currentUser.id);
        state.activeChatId = helperChat.id;
        switchView('messages');
        return;
    }

    const pair = [state.currentUser.id, targetUserId].sort();
    const directId = `dm_${pair[0]}_${pair[1]}`;
    let chat = state.chats.find(c => c.id === directId);
    if (!chat) {
        chat = {
            id: directId,
            type: 'direct',
            name: '',
            avatar: '',
            description: '',
            ownerId: state.currentUser.id,
            admins: [],
            members: pair,
            updatedAt: Date.now()
        };
        await dbPut('chats', chat);
        state.chats.unshift(chat);
    }
    state.activeChatId = chat.id;
    switchView('messages');
}

function openCreateGroupChatModal() {
    const backdrop = document.getElementById('customModalBackdrop');
    const modalWindow = backdrop.querySelector('.modal-window');
    const titleEl = document.getElementById('modalTitle');
    const msgEl = document.getElementById('modalMessage');
    const inputEl = document.getElementById('modalInput');
    const cancelBtn = document.getElementById('modalCancelBtn');
    const confirmBtn = document.getElementById('modalConfirmBtn');

    modalWindow.classList.add('modal-wide');
    titleEl.textContent = `Создать группу (максимум ${MAX_GROUP_MEMBERS} человек)`;
    msgEl.style.display = 'none';
    inputEl.style.display = 'none';
    confirmBtn.textContent = 'Создать группу';

    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex; flex-direction:column; gap:12px;';

    let groupAvatar = DEFAULT_AVATAR;
    const avRow = document.createElement('div');
    avRow.style.cssText = 'display:flex; align-items:center; gap:12px;';
    const avImg = document.createElement('img');
    avImg.src = groupAvatar;
    avImg.className = 'user-card-avatar';
    const avBtn = document.createElement('button');
    avBtn.type = 'button';
    avBtn.className = 'btn-secondary';
    avBtn.textContent = '📷 Аватар группы';
    const avFile = document.createElement('input');
    avFile.type = 'file';
    avFile.accept = 'image/*';
    avFile.style.display = 'none';
    avBtn.onclick = () => avFile.click();
    avFile.onchange = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        groupAvatar = await processImageFile(f, 300);
        avImg.src = groupAvatar;
    };
    avRow.append(avImg, avBtn, avFile);

    const nameField = document.createElement('input');
    nameField.type = 'text';
    nameField.className = 'modal-input';
    nameField.placeholder = 'Название группы *';

    const descField = document.createElement('textarea');
    descField.className = 'modal-input';
    descField.rows = 2;
    descField.placeholder = 'Описание группы (необязательно)...';

    const counterLabel = document.createElement('div');
    counterLabel.style.cssText = 'font-size:13px; font-weight:700; color:var(--text-dark);';
    counterLabel.textContent = `Участники: 1 / ${MAX_GROUP_MEMBERS} (вы — основатель)`;

    const selectedIds = new Set([state.currentUser.id]);
    const availableUsers = state.users.filter(u =>
        u.id !== state.currentUser.id &&
        u.id !== HELPER_USER_ID &&
        !u.isBanned
    );

    const usersBox = document.createElement('div');
    usersBox.style.cssText = 'max-height:200px; overflow-y:auto; display:flex; flex-direction:column; gap:6px; border:1px solid rgba(44,48,40,0.15); border-radius:12px; padding:8px;';

    availableUsers.forEach(u => {
        const row = document.createElement('label');
        row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; padding:6px 8px; border-radius:8px; cursor:pointer; background:var(--caption-bg);';
        const left = document.createElement('div');
        left.style.cssText = 'display:flex; align-items:center; gap:8px;';
        left.innerHTML = `<img src="${u.avatar || DEFAULT_AVATAR}" style="width:28px; height:28px; border-radius:50%; object-fit:cover;"><span style="font-size:13px; font-weight:600;">${u.nickname}</span>`;

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.onchange = () => {
            if (cb.checked) {
                if (selectedIds.size >= MAX_GROUP_MEMBERS) {
                    cb.checked = false;
                    alert(`В группе может быть максимум ${MAX_GROUP_MEMBERS} человек.`);
                    return;
                }
                selectedIds.add(u.id);
            } else {
                selectedIds.delete(u.id);
            }
            counterLabel.textContent = `Участники: ${selectedIds.size} / ${MAX_GROUP_MEMBERS}`;
        };
        row.append(left, cb);
        usersBox.appendChild(row);
    });

    wrap.append(avRow, nameField, descField, counterLabel, usersBox);
    modalWindow.insertBefore(wrap, modalWindow.querySelector('.modal-actions'));
    backdrop.classList.add('open');

    const cleanup = () => {
        backdrop.classList.remove('open');
        modalWindow.classList.remove('modal-wide');
        wrap.remove();
        cancelBtn.onclick = null;
        confirmBtn.onclick = null;
        backdrop.onclick = null;
    };

    cancelBtn.onclick = cleanup;
    backdrop.onclick = (e) => { if (e.target === backdrop) cleanup(); };
    confirmBtn.onclick = async () => {
        const gName = nameField.value.trim();
        if (!gName) {
            alert('Введите название группы.');
            return;
        }
        const isClean = await checkProfanityAndWarn({
            'Название группы': gName,
            'Описание группы': descField.value
        });
        if (!isClean) {
            cleanup();
            return;
        }

        const newGroup = {
            id: 'group_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            type: 'group',
            name: gName,
            avatar: groupAvatar,
            description: descField.value.trim(),
            ownerId: state.currentUser.id,
            admins: [],
            members: [...selectedIds],
            updatedAt: Date.now()
        };
        await dbPut('chats', newGroup);
        state.chats.unshift(newGroup);
        state.activeChatId = newGroup.id;
        cleanup();
        renderMain();
    };
}

function openGroupSettingsModal(chat) {
    const uid = state.currentUser.id;
    const isOwner = chat.ownerId === uid;
    const isGroupAdmin = isOwner || (chat.admins || []).includes(uid);

    const backdrop = document.getElementById('customModalBackdrop');
    const modalWindow = backdrop.querySelector('.modal-window');
    const titleEl = document.getElementById('modalTitle');
    const msgEl = document.getElementById('modalMessage');
    const inputEl = document.getElementById('modalInput');
    const cancelBtn = document.getElementById('modalCancelBtn');
    const confirmBtn = document.getElementById('modalConfirmBtn');

    modalWindow.classList.add('modal-wide');
    titleEl.textContent = `Информация о группе (${chat.members.length}/${MAX_GROUP_MEMBERS})`;
    msgEl.style.display = 'none';
    inputEl.style.display = 'none';
    confirmBtn.style.display = isGroupAdmin ? '' : 'none';
    confirmBtn.textContent = 'Сохранить изменения';
    cancelBtn.textContent = 'Закрыть';

    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex; flex-direction:column; gap:12px;';

    let editedAvatar = chat.avatar || DEFAULT_AVATAR;
    const avRow = document.createElement('div');
    avRow.style.cssText = 'display:flex; align-items:center; gap:12px;';
    const avImg = document.createElement('img');
    avImg.src = editedAvatar;
    avImg.className = 'user-card-avatar';
    avRow.appendChild(avImg);

    if (isGroupAdmin) {
        const avBtn = document.createElement('button');
        avBtn.type = 'button';
        avBtn.className = 'btn-secondary';
        avBtn.textContent = '📷 Изменить аватар';
        const avFile = document.createElement('input');
        avFile.type = 'file';
        avFile.accept = 'image/*';
        avFile.style.display = 'none';
        avBtn.onclick = () => avFile.click();
        avFile.onchange = async (e) => {
            const f = e.target.files[0];
            if (!f) return;
            editedAvatar = await processImageFile(f, 300);
            avImg.src = editedAvatar;
        };
        avRow.append(avBtn, avFile);
    }

    const nameField = document.createElement('input');
    nameField.type = 'text';
    nameField.className = 'modal-input';
    nameField.value = chat.name || '';
    nameField.disabled = !isGroupAdmin;

    const descField = document.createElement('textarea');
    descField.className = 'modal-input';
    descField.rows = 2;
    descField.value = chat.description || '';
    descField.placeholder = 'Описание группы...';
    descField.disabled = !isGroupAdmin;

    wrap.append(avRow, nameField, descField);

    if (isGroupAdmin && chat.members.length < MAX_GROUP_MEMBERS) {
        const candidates = state.users.filter(u =>
            !chat.members.includes(u.id) &&
            u.id !== HELPER_USER_ID &&
            !u.isBanned
        );
        if (candidates.length > 0) {
            const addRow = document.createElement('div');
            addRow.style.cssText = 'display:flex; gap:8px;';
            const sel = document.createElement('select');
            sel.className = 'filter-select';
            sel.style.flex = '1';
            candidates.forEach(c => {
                const opt = document.createElement('option');
                opt.value = c.id;
                opt.textContent = c.nickname;
                sel.appendChild(opt);
            });
            const addMemberBtn = document.createElement('button');
            addMemberBtn.type = 'button';
            addMemberBtn.className = 'btn-secondary';
            addMemberBtn.textContent = '+ Добавить';
            addMemberBtn.onclick = async () => {
                if (chat.members.length >= MAX_GROUP_MEMBERS) return;
                chat.members.push(sel.value);
                await dbPut('chats', chat);
                cleanup();
                openGroupSettingsModal(chat);
            };
            addRow.append(sel, addMemberBtn);
            wrap.appendChild(addRow);
        }
    }

    const membersTitle = document.createElement('div');
    membersTitle.style.cssText = 'font-size:13px; font-weight:700; margin-top:4px;';
    membersTitle.textContent = 'Участники группы:';
    wrap.appendChild(membersTitle);

    const membersList = document.createElement('div');
    membersList.style.cssText = 'max-height:210px; overflow-y:auto; display:flex; flex-direction:column; gap:6px;';
    chat.members.forEach(mId => {
        const member = state.users.find(u => u.id === mId);
        if (!member) return;
        const mIsOwner = chat.ownerId === mId;
        const mIsAdmin = (chat.admins || []).includes(mId);

        const row = document.createElement('div');
        row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 10px; border-radius:10px; background:var(--caption-bg);';

        const left = document.createElement('div');
        left.style.cssText = 'display:flex; align-items:center; gap:8px; flex-wrap:wrap;';
        left.innerHTML = `<img src="${member.avatar || DEFAULT_AVATAR}" style="width:28px; height:28px; border-radius:50%; object-fit:cover;"><span style="font-size:13px; font-weight:700;">${member.nickname}</span>`;

        if (mIsOwner) {
            left.innerHTML += `<span class="role-badge creator" style="font-size:10px;">Основатель группы</span>`;
        } else if (mIsAdmin) {
            left.innerHTML += `<span class="role-badge" style="font-size:10px;">Администратор</span>`;
        }

        const right = document.createElement('div');
        right.style.cssText = 'display:flex; gap:6px;';

        if (isOwner && !mIsOwner) {
            const adminBtn = document.createElement('button');
            adminBtn.type = 'button';
            adminBtn.className = 'btn-secondary';
            adminBtn.style.cssText = 'padding:4px 8px; font-size:11px;';
            adminBtn.textContent = mIsAdmin ? 'Снять админа' : 'Назначить админом';
            adminBtn.onclick = async () => {
                if (mIsAdmin) {
                    chat.admins = (chat.admins || []).filter(id => id !== mId);
                } else {
                    chat.admins = [...(chat.admins || []), mId];
                }
                await dbPut('chats', chat);
                cleanup();
                openGroupSettingsModal(chat);
            };
            right.appendChild(adminBtn);
        }

        if ((isOwner && !mIsOwner) || (isGroupAdmin && !mIsOwner && !mIsAdmin)) {
            const kickBtn = document.createElement('button');
            kickBtn.type = 'button';
            kickBtn.className = 'btn-secondary';
            kickBtn.style.cssText = 'padding:4px 8px; font-size:11px; color:#c93b3b; border-color:#c93b3b;';
            kickBtn.textContent = 'Исключить';
            kickBtn.onclick = async () => {
                chat.members = chat.members.filter(id => id !== mId);
                chat.admins = (chat.admins || []).filter(id => id !== mId);
                await dbPut('chats', chat);
                cleanup();
                openGroupSettingsModal(chat);
            };
            right.appendChild(kickBtn);
        }

        row.append(left, right);
        membersList.appendChild(row);
    });
    wrap.appendChild(membersList);
    modalWindow.insertBefore(wrap, modalWindow.querySelector('.modal-actions'));
    backdrop.classList.add('open');

    const cleanup = () => {
        backdrop.classList.remove('open');
        modalWindow.classList.remove('modal-wide');
        confirmBtn.style.display = '';
        cancelBtn.textContent = 'Отмена';
        wrap.remove();
        cancelBtn.onclick = null;
        confirmBtn.onclick = null;
        backdrop.onclick = null;
    };

    cancelBtn.onclick = cleanup;
    backdrop.onclick = (e) => { if (e.target === backdrop) cleanup(); };
    confirmBtn.onclick = async () => {
        if (!isGroupAdmin) return;
        const newName = nameField.value.trim();
        if (!newName) {
            alert('Название группы не может быть пустым.');
            return;
        }
        const isClean = await checkProfanityAndWarn({
            'Название группы': newName,
            'Описание группы': descField.value
        });
        if (!isClean) {
            cleanup();
            return;
        }
        chat.name = newName;
        chat.avatar = editedAvatar;
        chat.description = descField.value.trim();
        await dbPut('chats', chat);
        cleanup();
        renderMain();
    };
}

async function renderMain() {
  const main = document.getElementById('mainContent');
  main.innerHTML = '';

  /* 1. Главная страница */
  if (state.currentView === 'home') {
    const titleRow = document.createElement('div');
    titleRow.className = 'page-title-row';
    titleRow.innerHTML = 'Обзор коллекции';
    main.appendChild(titleRow);

    if (!state.currentUser) {
      const guestBanner = document.createElement('div');
      guestBanner.className = 'filter-panel';
      guestBanner.style.justifyContent = 'space-between';
      guestBanner.innerHTML = `<div>
        <div style="font-weight:700; font-size:15px;">Вы просматриваете главную страницу как гость</div>
        <div style="font-size:13px; color:var(--text-muted);">Зарегистрируйтесь по Email, чтобы создавать биндеры, добавлять карты и находить друзей.</div>
      </div>`;

      const regBtn = document.createElement('button');
      regBtn.className = 'btn-primary';
      regBtn.style.flex = 'none';
      regBtn.textContent = 'Зарегистрироваться / Войти';
      regBtn.onclick = () => switchView('auth');
      guestBanner.appendChild(regBtn);
      main.appendChild(guestBanner);
    }

    const homeGrid = document.createElement('div');
    homeGrid.className = 'home-grid';

    const myCardsTile = document.createElement('div');
    myCardsTile.className = 'binder-tile mycards-tile';
    myCardsTile.onclick = () => switchView(state.currentUser ? 'my-cards' : 'auth');
    myCardsTile.innerHTML = `<div><div class="binder-tile-title">🗂 My cards</div></div><div class="binder-tile-info">Всего ваших карт: ${state.myCards.length}</div>`;
    homeGrid.appendChild(myCardsTile);

    const wishCount = state.myCards.filter(c => c.isWish).length;
    const dreamTile = document.createElement('div');
    dreamTile.className = 'binder-tile dream-tile';
    dreamTile.onclick = () => switchView(state.currentUser ? 'dream' : 'auth');
    dreamTile.innerHTML = `<div><div class="binder-tile-title">✨ Dream cards</div></div><div class="binder-tile-info">Желаемых карт: ${wishCount}</div>`;
    homeGrid.appendChild(dreamTile);

    const catalogTile = document.createElement('div');
    catalogTile.className = 'binder-tile';
    catalogTile.onclick = () => switchView(state.currentUser ? 'cards' : 'auth');
    catalogTile.innerHTML = `<div><div class="binder-tile-title">🌐 Cards (Общая база)</div></div><div class="binder-tile-info">Карт от всех пользователей: ${state.globalCards.length}</div>`;
    homeGrid.appendChild(catalogTile);

    if (state.currentUser) {
      const sortedFolders = [...state.folders].sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0));
      sortedFolders.forEach(folder => {
        const count = state.myCards.filter(c => (c.binderIds || []).includes(folder.id)).length;
        const slots = getFolderSlots(folder);
        const tile = document.createElement('div');
        tile.className = 'binder-tile' + (folder.isPinned ? ' is-pinned' : '');
        tile.onclick = () => switchView(folder.id);

        const hex = getFolderColor(folder);
        const fRgb = hexToRgbString(hex);
        tile.style.backgroundColor = 'rgba(' + fRgb + ', 0.16)';
        tile.style.borderColor = 'rgba(' + fRgb + ', 0.55)';

        const top = document.createElement('div');
        top.className = 'binder-tile-top';

        const title = document.createElement('div');
        title.className = 'binder-tile-title';

        const dot = document.createElement('span');
        dot.className = 'folder-color-dot tile-dot';
        dot.style.backgroundColor = hex;

        const nameNode = document.createElement('span');
        nameNode.textContent = (folder.isHidden ? '🔒 ' : '') + folder.name;
        title.append(dot, nameNode);

        const pinBtn = document.createElement('button');
        pinBtn.className = 'pin-binder-btn' + (folder.isPinned ? ' pinned' : '');
        pinBtn.title = folder.isPinned ? 'Открепить биндер' : 'Закрепить биндер вверху';
        pinBtn.textContent = '📌';
        pinBtn.onclick = (e) => {
          e.stopPropagation();
          togglePinFolder(folder.id);
        };
        top.append(title, pinBtn);

        const info = document.createElement('div');
        info.className = 'binder-tile-info';
        info.style.color = 'rgb(' + fRgb + ')';
        info.textContent = `Карт: ${count} • Сетка: ${slots} яч.`;
        tile.append(top, info);
        homeGrid.appendChild(tile);
      });
    }

    const createTile = document.createElement('div');
    createTile.className = 'binder-tile create-tile';
    createTile.onclick = () => switchView(state.currentUser ? 'create-folder' : 'auth');
    createTile.textContent = '+ Создать новый биндер';
    homeGrid.appendChild(createTile);

    main.appendChild(homeGrid);
    return;
  }

  /* 2. Экран регистрации, входа и восстановления пароля */
  if (state.currentView === 'auth') {
    const box = document.createElement('div');
    box.className = 'create-page-box';
    box.style.maxWidth = '480px';

    let authMode = 'login';
    let avatarBase64 = DEFAULT_AVATAR;
    let isCodeSent = false;

    const title = document.createElement('h2');
    title.textContent = 'Вход в аккаунт';

    const sub = document.createElement('p');
	sub.style.cssText = 'font-size:13px; color:var(--text-muted);';
	sub.textContent = 'На одну почту можно создать 1 аккаунт. Все профили сохраняются в облаке.';


    const lastEmail = localStorage.getItem('wishlist_last_email') || '';
    const emailInput = document.createElement('input');
    emailInput.type = 'email';
    emailInput.className = 'create-input';
    emailInput.placeholder = 'Электронная почта (например: user@mail.ru) *';
    emailInput.value = state.currentUser ? state.currentUser.email : lastEmail;

    const passInput = document.createElement('input');
    passInput.type = 'password';
    passInput.className = 'create-input';
    passInput.placeholder = 'Пароль (минимум 4 символа) *';

    const nickInput = document.createElement('input');
    nickInput.type = 'text';
    nickInput.className = 'create-input';
    nickInput.placeholder = 'Никнейм аккаунта *';

    const bioInput = document.createElement('textarea');
    bioInput.className = 'create-input';
    bioInput.rows = 2;
    bioInput.placeholder = 'Описание профиля (необязательно)...';

    const avatarWrap = document.createElement('div');
    avatarWrap.style.cssText = 'display:flex; align-items:center; gap:14px;';
    const avatarPreview = document.createElement('img');
    avatarPreview.src = avatarBase64;
    avatarPreview.className = 'user-card-avatar';

    const avatarBtn = document.createElement('button');
    avatarBtn.type = 'button';
    avatarBtn.className = 'btn-secondary';
    avatarBtn.textContent = '📷 Выбрать аватар из галереи';

    const avatarFile = document.createElement('input');
    avatarFile.type = 'file';
    avatarFile.accept = 'image/*';
    avatarFile.style.display = 'none';
    avatarBtn.onclick = () => avatarFile.click();
    avatarFile.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      avatarBase64 = await processImageFile(file, 300);
      avatarPreview.src = avatarBase64;
    };
    avatarWrap.append(avatarPreview, avatarBtn, avatarFile);

    const codeWrap = document.createElement('div');
    codeWrap.style.cssText = 'display:none; flex-direction:column; gap:8px; background:#fff; padding:14px; border-radius:14px; border:1.5px solid var(--accent);';
    const codeHint = document.createElement('div');
    codeHint.style.cssText = 'font-size:13px; color:var(--text-dark); font-weight:600;';
    codeHint.textContent = 'Мы отправили код на вашу почту. Введите его ниже:';
    const codeInput = document.createElement('input');
    codeInput.type = 'text';
    codeInput.className = 'create-input';
    codeInput.placeholder = 'Код подтверждения из письма *';
    codeWrap.append(codeHint, codeInput);

    const accountPickerBox = document.createElement('div');
    accountPickerBox.style.cssText = 'display:none; flex-direction:column; gap:8px; background:#fff; padding:12px; border-radius:14px; border:1.5px solid var(--accent);';

    const savedAccountsBox = document.createElement('div');
    savedAccountsBox.style.cssText = 'display:none; flex-direction:column; gap:8px; background:#fff; padding:12px; border-radius:14px; border:1.5px solid rgba(var(--accent-rgb), 0.45);';

    const renderSavedAccountsPreview = () => {
      const typedEmail = emailInput.value.trim().toLowerCase();
      if (!typedEmail || authMode !== 'login') {
        savedAccountsBox.style.display = 'none';
        return;
      }
      const found = state.users.filter(u => u.email.toLowerCase() === typedEmail);
      if (found.length === 0) {
        savedAccountsBox.style.display = 'none';
        return;
      }
      savedAccountsBox.innerHTML = `<div style="font-size:12px; font-weight:700; color:var(--text-muted);">Сохранённые аккаунты на ${typedEmail} (${found.length}/${MAX_ACCOUNTS_PER_EMAIL}):</div>`;
      found.forEach(acc => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 10px; border-radius:10px; background:var(--caption-bg);';
        row.innerHTML = `<div style="display:flex; align-items:center; gap:8px;">
          <img src="${acc.avatar || DEFAULT_AVATAR}" style="width:28px; height:28px; border-radius:50%; object-fit:cover;">
          <span style="font-size:13px; font-weight:700;">${acc.nickname}</span>
        </div>
        <span style="font-size:11px; color:var(--accent); font-weight:600;">Нажмите «Войти»</span>`;
        savedAccountsBox.appendChild(row);
      });
      savedAccountsBox.style.display = 'flex';
    };

    emailInput.addEventListener('input', renderSavedAccountsPreview);
    const submitBtn = document.createElement('button');
    submitBtn.className = 'btn-primary';
    submitBtn.textContent = 'Войти по паролю';

    const loginByCodeBtn = document.createElement('button');
    loginByCodeBtn.type = 'button';
    loginByCodeBtn.className = 'btn-secondary';
    loginByCodeBtn.textContent = '✉️ Войти по коду из письма (без пароля)';

    const forgotPassBtn = document.createElement('button');
    forgotPassBtn.type = 'button';
    forgotPassBtn.className = 'btn-secondary';
    forgotPassBtn.textContent = '🔑 Забыли пароль? Сменить по коду';

    const toggleModeBtn = document.createElement('button');
    toggleModeBtn.type = 'button';
    toggleModeBtn.className = 'btn-secondary';
    toggleModeBtn.textContent = 'Нет аккаунта? Зарегистрироваться';
const finishLoginWithAccounts = async (accounts) => {
  if (accounts.length === 1) {
    const acc = accounts[0];
    if (acc.isBanned) {
      await showSiteAlert('Этот аккаунт заблокирован за систематическое нарушение правил сайта (5 предупреждений).', '⛔ Доступ запрещён');
      return;
    }
    state.currentUser = acc;
    localStorage.setItem('wishlist_last_email', acc.email);
    addSessionUserId(acc.id);
    await syncAllCloudData();
    syncCurrentUserCollections();
    renderHeaderUser();
    renderSidebar();
    switchView('home');
    return;
  }

  accountPickerBox.innerHTML = '';
  const pickTitle = document.createElement('div');
  pickTitle.style.cssText = 'font-weight:700; font-size:14px;';
  pickTitle.textContent = 'На эту почту привязано несколько аккаунтов. Выберите нужный:';
  accountPickerBox.appendChild(pickTitle);

  accounts.forEach(acc => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px; border-radius:10px; background:var(--caption-bg); cursor:pointer;';
    row.innerHTML = `<div style="display:flex; align-items:center; gap:10px;"><img src="${acc.avatar || DEFAULT_AVATAR}" style="width:36px; height:36px; border-radius:50%; object-fit:cover;"><div><div style="font-weight:700; font-size:14px;">${acc.nickname}</div><div style="font-size:11px; color:var(--text-muted);">${acc.role === 'creator' ? '👑 Создатель' : 'Пользователь'}</div></div></div><span style="font-weight:700; color:var(--accent);">Войти →</span>`;
    row.onclick = async () => {
      state.currentUser = acc;
      localStorage.setItem('wishlist_last_email', acc.email);
      addSessionUserId(acc.id);
      await syncAllCloudData();
      syncCurrentUserCollections();
      renderHeaderUser();
      renderSidebar();
      switchView('home');
    };
    accountPickerBox.appendChild(row);
  });

  accountPickerBox.style.display = 'flex';
};

const updateAuthUI = () => {
  isCodeSent = false;
  codeWrap.style.display = 'none';
  accountPickerBox.style.display = 'none';
  codeInput.value = '';
  renderSavedAccountsPreview();

  if (authMode === 'login') {
    title.textContent = 'Вход в аккаунт';
    passInput.style.display = '';
    passInput.placeholder = 'Пароль *';
    nickInput.style.display = 'none';
    bioInput.style.display = 'none';
    avatarWrap.style.display = 'none';
    submitBtn.textContent = 'Войти по паролю';
    loginByCodeBtn.style.display = '';
    forgotPassBtn.style.display = '';
    toggleModeBtn.textContent = 'Нет аккаунта? Зарегистрироваться';
  } else if (authMode === 'register') {
    title.textContent = 'Регистрация нового аккаунта';
    passInput.style.display = '';
    passInput.placeholder = 'Придумайте пароль (минимум 4 символа) *';
    nickInput.style.display = '';
    bioInput.style.display = '';
    avatarWrap.style.display = 'flex';
    submitBtn.textContent = 'Отправить код подтверждения на Email';
    loginByCodeBtn.style.display = 'none';
    forgotPassBtn.style.display = 'none';
    toggleModeBtn.textContent = 'Уже есть аккаунт? Войти';
  } else if (authMode === 'login-code') {
    title.textContent = 'Вход по одноразовому коду';
    passInput.style.display = 'none';
    nickInput.style.display = 'none';
    bioInput.style.display = 'none';
    avatarWrap.style.display = 'none';
    submitBtn.textContent = 'Отправить код на почту';
    loginByCodeBtn.style.display = 'none';
    forgotPassBtn.style.display = 'none';
    toggleModeBtn.textContent = '← Вернуться ко входу по паролю';
  } else if (authMode === 'reset') {
    title.textContent = 'Сброс пароля через Email';
    passInput.style.display = '';
    passInput.placeholder = 'Введите новый пароль (минимум 4 символа) *';
    nickInput.style.display = 'none';
    bioInput.style.display = 'none';
    avatarWrap.style.display = 'none';
    submitBtn.textContent = 'Отправить код для смены пароля';
    loginByCodeBtn.style.display = 'none';
    forgotPassBtn.style.display = 'none';
    toggleModeBtn.textContent = '← Вернуться ко входу по паролю';
  }
};

loginByCodeBtn.onclick = () => {
  authMode = 'login-code';
  updateAuthUI();
};

forgotPassBtn.onclick = () => {
  authMode = 'reset';
  updateAuthUI();
};

toggleModeBtn.onclick = () => {
  authMode = authMode === 'login' ? 'register' : 'login';
  updateAuthUI();
};
submitBtn.onclick = async () => {
  const email = emailInput.value.trim().toLowerCase();
  const password = passInput.value;

  if (!email || !email.includes('@')) {
    await showSiteAlert('Введите корректный адрес электронной почты.', 'Проверьте данные');
    return;
  }

  await syncAllCloudData();
  const emailAccounts = state.users.filter(u => u.email.toLowerCase() === email);

  /* Вход по паролю */
  if (authMode === 'login') {
    if (!password) {
      await showSiteAlert('Введите пароль.', 'Проверьте данные');
      return;
    }
    if (emailAccounts.length === 0) {
      await showSiteAlert('На эту почту ещё не зарегистрирован ни один аккаунт.', 'Аккаунт не найден');
      return;
    }
    const passHash = await hashPassword(password);
    const matched = emailAccounts.filter(u => !u.passwordHash || u.passwordHash === passHash);
      if (matched.length === 0) {
      await showSiteAlert('Пароль не подходит. Нажмите «Забыли пароль?» или войдите по коду из письма.', 'Неверный пароль');
      return;
    }
    const activeMatched = matched.filter(u => !u.isBanned);
    if (activeMatched.length === 0) {
      await showSiteAlert('Ваш аккаунт заблокирован за достижение 5 нарушений правил сайта.', '⛔ Аккаунт заблокирован');
      return;
    }
    await finishLoginWithAccounts(activeMatched);
    return;
  }

  /* Вход по одноразовому коду */
  if (authMode === 'login-code') {
    if (emailAccounts.length === 0) {
      await showSiteAlert('На эту почту не зарегистрировано ни одного аккаунта.', 'Аккаунт не найден');
      return;
    }
    if (!isCodeSent) {
      const sent = await sendOtpToEmail(email);
      if (!sent) return;
      isCodeSent = true;
      codeWrap.style.display = 'flex';
      submitBtn.textContent = 'Подтвердить код и войти';
      return;
    }
    const ok = await verifyOtpFromEmail(email, codeInput.value);
    if (!ok) return;
    await finishLoginWithAccounts(emailAccounts);
    return;
  }

  /* Сброс пароля */
  if (authMode === 'reset') {
    if (emailAccounts.length === 0) {
      await showSiteAlert('На эту почту не зарегистрировано ни одного аккаунта.', 'Аккаунт не найден');
      return;
    }
    if (password.length < 4) {
      await showSiteAlert('Новый пароль должен содержать минимум 4 символа.', 'Слишком короткий пароль');
      return;
    }
    if (!isCodeSent) {
      const sent = await sendOtpToEmail(email);
      if (!sent) return;
      isCodeSent = true;
      codeWrap.style.display = 'flex';
      submitBtn.textContent = 'Подтвердить код и сохранить пароль';
      return;
    }
    const ok = await verifyOtpFromEmail(email, codeInput.value);
    if (!ok) return;
    const newHash = await hashPassword(password);
    for (const acc of emailAccounts) {
      acc.passwordHash = newHash;
      await dbPut('users', acc);
    }
    await showSiteAlert('Новый пароль сохранён в облаке для вашего аккаунта.', 'Пароль обновлён');
    await finishLoginWithAccounts(emailAccounts);
    return;
  }

  /* Регистрация нового аккаунта */
  if (authMode === 'register') {
    if (emailAccounts.length >= MAX_ACCOUNTS_PER_EMAIL) {
      await showSiteAlert('На эту почту уже зарегистрирован аккаунт.', 'Регистрация невозможна');
      return;
    }
    const nick = nickInput.value.trim();
    if (!nick) {
      await showSiteAlert('Введите никнейм.', 'Проверьте данные');
      return;
    }
    if (password.length < 4) {
      await showSiteAlert('Пароль должен содержать минимум 4 символа.', 'Слишком короткий пароль');
      return;
    }

    if (!isCodeSent) {
      const sent = await sendOtpToEmail(email);
      if (!sent) return;
      isCodeSent = true;
      codeWrap.style.display = 'flex';
      submitBtn.textContent = 'Подтвердить код и создать аккаунт';
      return;
    }

    const ok = await verifyOtpFromEmail(email, codeInput.value);
    if (!ok) return;

    const passHash = await hashPassword(password);
    const newUser = {
      id: 'user_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      email,
      passwordHash: passHash,
      nickname: nick,
      avatar: avatarBase64,
      bio: bioInput.value.trim(),
      role: 'user',
      friends: []
    };

    await dbPut('users', newUser);
    state.users.push(newUser);
    state.currentUser = newUser;
    localStorage.setItem('wishlist_last_email', email);
    addSessionUserId(newUser.id);

    await syncAllCloudData();
    syncCurrentUserCollections();
    renderHeaderUser();
    renderSidebar();
    switchView('home');
  }
};

box.append(
  title,
  sub,
  emailInput,
  savedAccountsBox,
  passInput,
  nickInput,
  bioInput,
  avatarWrap,
  codeWrap,
  submitBtn,
  loginByCodeBtn,
  forgotPassBtn,
  toggleModeBtn,
  accountPickerBox
);
main.appendChild(box);
updateAuthUI();
return;
}

function openEditProfileModal() {
  if (!state.currentUser) return;
  const user = state.currentUser;
  const backdrop = document.getElementById('customModalBackdrop');
  const modalWindow = backdrop.querySelector('.modal-window');
  const titleEl = document.getElementById('modalTitle');
  const msgEl = document.getElementById('modalMessage');
  const inputEl = document.getElementById('modalInput');
  const cancelBtn = document.getElementById('modalCancelBtn');
  const confirmBtn = document.getElementById('modalConfirmBtn');

  titleEl.textContent = 'Редактировать профиль';
  msgEl.style.display = 'none';
  inputEl.style.display = 'none';
  confirmBtn.textContent = 'Сохранить';

  const formWrap = document.createElement('div');
  formWrap.style.cssText = 'display:flex; flex-direction:column; gap:12px;';

  /* Выбор баннера */
  let newBanner = user.banner || '';
  const bannerBox = document.createElement('div');
  bannerBox.className = 'profile-edit-banner-preview';
  if (newBanner) {
    bannerBox.style.backgroundImage = `url("${newBanner}")`;
  }

  const bannerControls = document.createElement('div');
  bannerControls.style.cssText = 'display:flex; gap:8px; flex-wrap:wrap; z-index:2;';

  const bannerBtn = document.createElement('button');
  bannerBtn.type = 'button';
  bannerBtn.className = 'btn-secondary';
  bannerBtn.style.cssText = 'padding:6px 12px; font-size:12px;';
  bannerBtn.textContent = newBanner ? '🖼 Изменить баннер' : '🖼 Выбрать баннер из галереи';

  const clearBannerBtn = document.createElement('button');
  clearBannerBtn.type = 'button';
  clearBannerBtn.className = 'btn-secondary';
  clearBannerBtn.style.cssText = 'padding:6px 10px; font-size:12px; color:#d9534f; border-color:#f5c2c7;' + (newBanner ? '' : 'display:none;');
  clearBannerBtn.textContent = '✕ Убрать';
  clearBannerBtn.onclick = () => {
    newBanner = '';
    bannerBox.style.backgroundImage = '';
    bannerBtn.textContent = '🖼 Выбрать баннер из галереи';
    clearBannerBtn.style.display = 'none';
  };

  const bannerInput = document.createElement('input');
  bannerInput.type = 'file';
  bannerInput.accept = 'image/*';
  bannerInput.style.display = 'none';
  bannerBtn.onclick = () => bannerInput.click();
  bannerInput.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    newBanner = await processImageFile(file, 1200);
    bannerBox.style.backgroundImage = `url("${newBanner}")`;
    bannerBtn.textContent = '🖼 Изменить баннер';
    clearBannerBtn.style.display = '';
  };

  bannerControls.append(bannerBtn, clearBannerBtn, bannerInput);
  bannerBox.appendChild(bannerControls);

  /* Выбор аватара */
  let newAvatar = user.avatar || DEFAULT_AVATAR;
  const avRow = document.createElement('div');
  avRow.style.cssText = 'display:flex; align-items:center; gap:12px;';
  const avImg = document.createElement('img');
  avImg.src = newAvatar;
  avImg.className = 'user-card-avatar';

  const avBtn = document.createElement('button');
  avBtn.type = 'button';
  avBtn.className = 'btn-secondary';
  avBtn.textContent = '📷 Сменить аватар';

  const avInput = document.createElement('input');
  avInput.type = 'file';
  avInput.accept = 'image/*';
  avInput.style.display = 'none';
  avBtn.onclick = () => avInput.click();
  avInput.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    newAvatar = await processImageFile(file, 300);
    avImg.src = newAvatar;
  };
  avRow.append(avImg, avBtn, avInput);

  const nickField = document.createElement('input');
  nickField.type = 'text';
  nickField.className = 'modal-input';
  nickField.value = user.nickname;
  nickField.placeholder = 'Никнейм (можно менять раз в 7 дней)';

  const now = Date.now();
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const canChangeNick = !user.lastNickChange || (now - user.lastNickChange >= weekMs);
  if (!canChangeNick) {
    nickField.disabled = true;
    const daysLeft = Math.ceil((weekMs - (now - user.lastNickChange)) / (24 * 60 * 60 * 1000));
    const hint = document.createElement('div');
    hint.style.cssText = 'font-size:12px; color:var(--text-muted);';
    hint.textContent = `Смена никнейма будет доступна через ${daysLeft} дн.`;
    formWrap.appendChild(hint);
  }

  const bioField = document.createElement('textarea');
  bioField.className = 'modal-input';
  bioField.rows = 3;
  bioField.value = user.bio || '';
  bioField.placeholder = 'Описание профиля...';

  formWrap.append(bannerBox, avRow, nickField, bioField);
  modalWindow.insertBefore(formWrap, modalWindow.querySelector('.modal-actions'));
  backdrop.classList.add('open');

  const cleanup = () => {
    backdrop.classList.remove('open');
    formWrap.remove();
    cancelBtn.onclick = null;
    confirmBtn.onclick = null;
    backdrop.onclick = null;
  };

  cancelBtn.onclick = cleanup;
  backdrop.onclick = (e) => { if (e.target === backdrop) cleanup(); };
  confirmBtn.onclick = async () => {
    const trimmedNick = nickField.value.trim();
    if (canChangeNick && trimmedNick && trimmedNick !== user.nickname) {
      user.nickname = trimmedNick;
      user.lastNickChange = Date.now();
    }
    user.banner = newBanner;
    user.avatar = newAvatar;
    user.bio = bioField.value.trim();
    await dbPut('users', user);
    cleanup();
    renderHeaderUser();
    renderMain();
  };
}

function openPublicBinderModal(folder, userCards) {
  const backdrop = document.getElementById('customModalBackdrop');
  const modalWindow = backdrop.querySelector('.modal-window');
  const titleEl = document.getElementById('modalTitle');
  const msgEl = document.getElementById('modalMessage');
  const inputEl = document.getElementById('modalInput');
  const cancelBtn = document.getElementById('modalCancelBtn');
  const confirmBtn = document.getElementById('modalConfirmBtn');

  modalWindow.classList.add('modal-wide');
  titleEl.textContent = `📁 Биндер: ${folder.name}`;
  msgEl.style.display = 'none';
  inputEl.style.display = 'none';
  confirmBtn.style.display = 'none';
  cancelBtn.textContent = 'Закрыть';

  const grid = document.createElement('div');
  grid.className = 'cards-grid';
  const cards = userCards.filter(c => (c.binderIds || []).includes(folder.id));
  if (cards.length === 0) {
    grid.innerHTML = '<div class="empty-state">В этом биндере пока нет карт.</div>';
  } else {
    cards.forEach(c => grid.appendChild(createCardElement(c, { mode: 'readonly' })));
  }

  modalWindow.insertBefore(grid, modalWindow.querySelector('.modal-actions'));
  backdrop.classList.add('open');

  const cleanup = () => {
    backdrop.classList.remove('open');
    modalWindow.classList.remove('modal-wide');
    confirmBtn.style.display = '';
    cancelBtn.textContent = 'Отмена';
    grid.remove();
    cancelBtn.onclick = null;
    backdrop.onclick = null;
  };
  cancelBtn.onclick = cleanup;
  backdrop.onclick = (e) => { if (e.target === backdrop) cleanup(); };
}

/* 3. Профиль пользователя */
if (state.currentView === 'profile') {
  const viewedUser = state.users.find(u => u.id === (state.viewedProfileUserId || state.viewedProfileId)) || state.currentUser;
  if (!viewedUser) {
    switchView('auth');
    return;
  }

  if (!Array.isArray(viewedUser.ultGroups)) {
    viewedUser.ultGroups = [];
  }

  const isOwnProfile = state.currentUser && state.currentUser.id === viewedUser.id;
  const profileHeader = document.createElement('div');
  profileHeader.className = 'profile-header-card';

  if (viewedUser.banner) {
    profileHeader.classList.add('has-profile-banner');
    const bannerLayer = document.createElement('div');
    bannerLayer.className = 'profile-banner-bg';
    bannerLayer.style.backgroundImage = `url("${viewedUser.banner}")`;
    profileHeader.appendChild(bannerLayer);
  }

  const avatarZone = document.createElement('div');
  avatarZone.className = 'profile-avatar-zone';

  const avatar = document.createElement('img');
  avatar.src = viewedUser.avatar || DEFAULT_AVATAR;
  avatar.className = 'profile-big-avatar';
  avatarZone.appendChild(avatar);

  const infoCol = document.createElement('div');
  infoCol.className = 'profile-info-col';

  const nameRow = document.createElement('div');
  nameRow.style.cssText = 'display:flex; align-items:center; gap:10px; flex-wrap:wrap;';
  const nameEl = document.createElement('h2');
  nameEl.style.margin = '0';
  nameEl.textContent = viewedUser.nickname;
  nameRow.appendChild(nameEl);

  if (viewedUser.role === 'creator') {
    const b = document.createElement('span');
    b.className = 'role-badge creator';
    b.textContent = '👑 Создатель';
    nameRow.appendChild(b);
  } else if (viewedUser.role === 'moderator') {
    const b = document.createElement('span');
    b.className = 'role-badge moderator';
    b.textContent = '🛡 Модератор';
    nameRow.appendChild(b);
  } else if (viewedUser.role === 'helper') {
    const b = document.createElement('span');
    b.className = 'role-badge helper';
    b.textContent = 'помощник сайта';
    nameRow.appendChild(b);
  }

  const bioEl = document.createElement('div');
  bioEl.className = 'profile-bio';
  bioEl.textContent = viewedUser.bio || 'Описание профиля пока не заполнено.';

  infoCol.append(nameRow, bioEl);

  /* === УЛЬТ-ГРУППЫ (ДО 3 ШТУК ИЗ БАЗЫ КАРТОЧЕК) === */
  const dbGroups = uniqueCaseInsensitive([
    ...(state.groups || []),
    ...(state.globalCards || []).map(c => c.group),
    ...(state.allUserCards || []).map(c => c.group)
  ]);

  const ultWrap = document.createElement('div');
  ultWrap.className = 'ult-groups-bar';

  const createGroupPickerControl = ({ isInitialRect, onSelectGroup }) => {
    const pickerWrap = document.createElement('div');
    pickerWrap.className = 'ult-picker-wrap';

    const triggerBtn = document.createElement('button');
    triggerBtn.type = 'button';
    if (isInitialRect) {
      triggerBtn.className = 'ult-select-rect-btn';
      triggerBtn.innerHTML = '<span>Выбрать ульт группу</span><span>▾</span>';
    } else {
      triggerBtn.className = 'ult-add-circle-btn';
      triggerBtn.title = 'Добавить ещё ульт-группу';
      triggerBtn.textContent = '+';
    }

    const dropdown = document.createElement('div');
    dropdown.className = 'ult-dropdown-menu';

    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'group-search-input';
    searchInput.placeholder = 'Поиск группы из базы...';

    const listBox = document.createElement('div');
    listBox.className = 'group-options-list';

    const renderOptions = (q = '') => {
      listBox.innerHTML = '';
      const lower = q.trim().toLowerCase();
      const selectedSet = new Set((viewedUser.ultGroups || []).map(g => g.toLowerCase()));
      const available = dbGroups.filter(g => !selectedSet.has(g.toLowerCase()) && (!lower || g.toLowerCase().includes(lower)));

      if (available.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'group-option-empty';
        empty.textContent = dbGroups.length === 0 ? 'В базе карточек пока нет групп' : 'Подходящих групп не найдено';
        listBox.appendChild(empty);
        return;
      }

      available.forEach(g => {
        const item = document.createElement('div');
        item.className = 'group-option-item';
        item.textContent = g;
        item.onclick = (e) => {
          e.stopPropagation();
          pickerWrap.classList.remove('open');
          onSelectGroup(g);
        };
        listBox.appendChild(item);
      });
    };

    searchInput.onclick = (e) => e.stopPropagation();
    searchInput.oninput = (e) => renderOptions(e.target.value);

    triggerBtn.onclick = (e) => {
      e.stopPropagation();
      const wasOpen = pickerWrap.classList.contains('open');
      document.querySelectorAll('.ult-picker-wrap.open, .custom-filter-select.open, .custom-select.open, .group-selector.open').forEach(el => {
        el.classList.remove('open');
      });
      if (!wasOpen) {
        pickerWrap.classList.add('open');
        searchInput.value = '';
        renderOptions('');
        setTimeout(() => searchInput.focus(), 20);
      }
    };

    dropdown.append(searchInput, listBox);
    pickerWrap.append(triggerBtn, dropdown);
    return pickerWrap;
  };

  const currentUlts = viewedUser.ultGroups || [];

  if (currentUlts.length > 0) {
    currentUlts.forEach((grp, idx) => {
      const chip = document.createElement('div');
      chip.className = 'ult-group-chip';
      chip.innerHTML = `<span>⭐ ${grp}</span>`;

      if (isOwnProfile) {
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'ult-chip-remove';
        rmBtn.title = 'Убрать группу';
        rmBtn.textContent = '✕';
        rmBtn.onclick = async (e) => {
          e.stopPropagation();
          viewedUser.ultGroups.splice(idx, 1);
          await dbPut('users', viewedUser);
          renderMain();
        };
        chip.appendChild(rmBtn);
      }
      ultWrap.appendChild(chip);
    });
  }

  if (isOwnProfile && currentUlts.length < 3) {
    const picker = createGroupPickerControl({
      isInitialRect: currentUlts.length === 0,
      onSelectGroup: async (chosenGroup) => {
        if (!Array.isArray(viewedUser.ultGroups)) viewedUser.ultGroups = [];
        if (viewedUser.ultGroups.length >= 3) return;
        viewedUser.ultGroups.push(chosenGroup);
        await dbPut('users', viewedUser);
        renderMain();
      }
    });
    ultWrap.appendChild(picker);
  }

  if (ultWrap.children.length > 0) {
    infoCol.appendChild(ultWrap);
  }

  if (isOwnProfile) {
    const actionsRow = document.createElement('div');
    actionsRow.style.cssText = 'display:flex; gap:10px; flex-wrap:wrap; margin-top:8px;';

    const editBtn = document.createElement('button');
    editBtn.className = 'btn-secondary';
    editBtn.textContent = '✏️ Редактировать профиль и аватар';
    editBtn.onclick = () => openEditProfileModal();

    const logoutBtn = document.createElement('button');
    logoutBtn.className = 'btn-secondary';
    logoutBtn.textContent = '🚪 Выйти из аккаунта';
    logoutBtn.onclick = () => {
      if (state.currentUser) {
        removeSessionUserId(state.currentUser.id);
      }
      const nextSessionIds = getSavedSessionIds();
      state.currentUser = nextSessionIds.length > 0
        ? (state.users.find(u => u.id === nextSessionIds[0]) || null)
        : null;
      syncCurrentUserCollections();
      renderHeaderUser();
      renderSidebar();
      switchView('home');
    };

    const deleteAccBtn = document.createElement('button');
    deleteAccBtn.className = 'btn-secondary';
    deleteAccBtn.style.cssText = 'color:#d9534f; border-color:#f5c2c7;';
    deleteAccBtn.textContent = '🗑 Удалить аккаунт';
    deleteAccBtn.onclick = () => deleteUserAccount(viewedUser.id);

    actionsRow.append(editBtn, logoutBtn, deleteAccBtn);
    infoCol.appendChild(actionsRow);
  } else if (state.currentUser) {
    const isFriend = (state.currentUser.friends || []).includes(viewedUser.id);
    const friendBtn = document.createElement('button');
    friendBtn.className = isFriend ? 'btn-secondary' : 'btn-primary';
    friendBtn.style.marginTop = '8px';
    friendBtn.textContent = isFriend ? '✓ В друзьях (удалить)' : '+ Добавить в друзья';
    friendBtn.onclick = async () => {
      const list = state.currentUser.friends || [];
      if (isFriend) {
        state.currentUser.friends = list.filter(id => id !== viewedUser.id);
      } else {
        state.currentUser.friends = [...list, viewedUser.id];
      }
      await dbPut('users', state.currentUser);
      renderMain();
    };
    infoCol.appendChild(friendBtn);
  }

  profileHeader.append(avatarZone, infoCol);
  main.appendChild(profileHeader);

  const tabs = document.createElement('div');
  tabs.className = 'profile-tabs';
  [
    { id: 'dream', label: '✨ Dream cards' },
    { id: 'binders', label: '📁 Биндеры' },
    { id: 'all', label: '🗂 Все карты' }
  ].forEach(t => {
    const btn = document.createElement('button');
    btn.className = 'profile-tab-btn' + (state.profileTab === t.id ? ' active' : '');
    btn.textContent = t.label;
    btn.onclick = () => {
      state.profileTab = t.id;
      renderMain();
    };
    tabs.appendChild(btn);
  });
  main.appendChild(tabs);

  const userCards = state.allUserCards.filter(c => c.ownerId === viewedUser.id);
  const userFolders = state.allFolders.filter(f => f.ownerId === viewedUser.id);
  const visibleFolders = isOwnProfile ? userFolders : userFolders.filter(f => !f.isHidden);
  const hiddenFolderIds = new Set(userFolders.filter(f => f.isHidden).map(f => f.id));

  const visibleCards = isOwnProfile
    ? userCards
    : userCards.filter(c => {
        if (!c.binderIds || c.binderIds.length === 0) return true;
        return !c.binderIds.every(id => hiddenFolderIds.has(id));
      });

  if (state.profileTab === 'dream') {
    const dreams = visibleCards.filter(c => c.isWish);
    if (dreams.length === 0) {
      const emp = document.createElement('div');
      emp.className = 'empty-state';
      emp.textContent = 'В списке Dream cards пока пусто.';
      main.appendChild(emp);
    } else {
      const grid = document.createElement('div');
      grid.className = 'cards-grid catalog-cards-grid';
      dreams.forEach(c => grid.appendChild(createCardElement(c, { mode: isOwnProfile ? 'collection' : 'readonly' })));
      main.appendChild(grid);
    }
  } else if (state.profileTab === 'binders') {
    if (visibleFolders.length === 0) {
      const emp = document.createElement('div');
      emp.className = 'empty-state';
      emp.textContent = isOwnProfile ? 'У вас пока нет биндеров.' : 'У пользователя нет открытых биндеров.';
      main.appendChild(emp);
    } else {
      const grid = document.createElement('div');
      grid.className = 'home-grid';
      visibleFolders.forEach(folder => {
        const count = userCards.filter(c => (c.binderIds || []).includes(folder.id)).length;
        const tile = document.createElement('div');
        tile.className = 'binder-tile';
        const hex = getFolderColor(folder);
        const fRgb = hexToRgbString(hex);
        tile.style.backgroundColor = 'rgba(' + fRgb + ', 0.16)';
        tile.style.borderColor = 'rgba(' + fRgb + ', 0.55)';
        tile.onclick = () => {
          if (isOwnProfile) {
            switchView(folder.id);
          } else {
            openPublicBinderModal(folder, userCards);
          }
        };

        const top = document.createElement('div');
        top.className = 'binder-tile-top';
        const title = document.createElement('div');
        title.className = 'binder-tile-title';
        title.textContent = (folder.isHidden ? '🔒 ' : '') + folder.name;
        top.appendChild(title);

        if (isOwnProfile) {
          const hideBtn = document.createElement('button');
          hideBtn.className = 'pin-binder-btn' + (folder.isHidden ? ' pinned' : '');
          hideBtn.title = folder.isHidden ? 'Скрыт от других (нажмите, чтобы открыть)' : 'Виден всем (нажмите, чтобы скрыть)';
          hideBtn.textContent = folder.isHidden ? '🔒' : '👁';
          hideBtn.onclick = async (e) => {
            e.stopPropagation();
            folder.isHidden = !folder.isHidden;
            await dbPut('folders', folder);
            renderMain();
          };
          top.appendChild(hideBtn);
        }

        const info = document.createElement('div');
        info.className = 'binder-tile-info';
        info.textContent = `Карт: ${count} • Сетка: ${getFolderSlots(folder)} яч.`;
        tile.append(top, info);
        grid.appendChild(tile);
      });
      main.appendChild(grid);
    }
  } else if (state.profileTab === 'all') {
    if (visibleCards.length === 0) {
      const emp = document.createElement('div');
      emp.className = 'empty-state';
      emp.textContent = 'Карт пока нет.';
      main.appendChild(emp);
    } else {
      const grid = document.createElement('div');
      grid.className = 'cards-grid catalog-cards-grid';
      visibleCards.forEach(c => grid.appendChild(createCardElement(c, { mode: isOwnProfile ? 'collection' : 'readonly' })));
      main.appendChild(grid);
    }
  }
  return;
}

/* 4. Друзья и пользователи */
if (state.currentView === 'users') {
  if (!state.currentUser) {
    switchView('auth');
    return;
  }

  const isAdminOrOwner = isModeratorOrCreator();

  const titleRow = document.createElement('div');
  titleRow.className = 'page-title-row';
  titleRow.textContent = 'Пользователи и друзья';
  main.appendChild(titleRow);

  const searchInput = document.createElement('input');
  searchInput.type = 'text';
  searchInput.className = 'create-input';
  searchInput.style.maxWidth = '460px';
  searchInput.placeholder = isAdminOrOwner
    ? 'Поиск пользователей по никнейму или Email...'
    : 'Введите никнейм пользователя для поиска...';
  main.appendChild(searchInput);

  const myFriendsIds = state.currentUser.friends || [];
  const friendsTitle = document.createElement('h3');
  friendsTitle.style.margin = '12px 0 4px';
  friendsTitle.textContent = `Мои друзья (${myFriendsIds.length})`;
  main.appendChild(friendsTitle);

  const friendsGrid = document.createElement('div');
  friendsGrid.className = 'users-grid';
  main.appendChild(friendsGrid);

  const allTitle = document.createElement('h3');
  allTitle.style.margin = '18px 0 4px';
  allTitle.textContent = isAdminOrOwner
    ? 'Все зарегистрированные пользователи'
    : 'Поиск людей по никнейму';
  main.appendChild(allTitle);

  const allGrid = document.createElement('div');
  allGrid.className = 'users-grid';
  main.appendChild(allGrid);

  const renderUserCard = (u) => {
    const card = document.createElement('div');
    card.className = 'user-card';

    const av = document.createElement('img');
    av.src = u.avatar || DEFAULT_AVATAR;
    av.className = 'user-card-avatar';

    const meta = document.createElement('div');
    meta.style.cssText = 'flex:1; min-width:0;';

    const nick = document.createElement('div');
    nick.style.cssText = 'font-weight:700; font-size:15px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;';
    nick.textContent = u.nickname;

    if (u.role === 'creator') {
      const b = document.createElement('span');
      b.className = 'role-badge creator';
      b.textContent = '👑 Создатель';
      nick.appendChild(b);
    } else if (u.role === 'moderator') {
      const b = document.createElement('span');
      b.className = 'role-badge moderator';
      b.textContent = '🛡 Модератор';
      nick.appendChild(b);
    } else if (u.role === 'helper') {
      const b = document.createElement('span');
      b.className = 'role-badge helper';
      b.textContent = 'помощник сайта';
      nick.appendChild(b);
    }

    const bio = document.createElement('div');
    bio.style.cssText = 'font-size:12px; color:var(--text-muted); margin-top:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
    bio.textContent = u.bio || 'Без описания';

    const btns = document.createElement('div');
    btns.style.cssText = 'display:flex; gap:6px; flex-wrap:wrap; margin-top:10px;';

    const openBtn = document.createElement('button');
    openBtn.className = 'btn-secondary';
    openBtn.style.cssText = 'padding:5px 10px; font-size:12px;';
    openBtn.textContent = 'Открыть профиль';
    openBtn.onclick = () => {
      state.viewedProfileUserId = u.id;
      state.profileTab = 'dream';
      switchView('profile');
    };
    btns.appendChild(openBtn);

    if (u.id !== state.currentUser.id && u.id !== HELPER_USER_ID) {
      const msgBtn = document.createElement('button');
      msgBtn.className = 'btn-secondary';
      msgBtn.style.cssText = 'padding:5px 10px; font-size:12px;';
      msgBtn.textContent = '💬 Написать';
      msgBtn.onclick = () => openDirectChatWithUser(u.id);
      btns.appendChild(msgBtn);
    }

    if (u.id !== state.currentUser.id) {
      const isFr = (state.currentUser.friends || []).includes(u.id);
      const frBtn = document.createElement('button');
      frBtn.className = isFr ? 'btn-secondary' : 'btn-primary';
      frBtn.style.cssText = 'padding:5px 10px; font-size:12px;';
      frBtn.textContent = isFr ? '✓ В друзьях' : '+ В друзья';
      frBtn.onclick = async () => {
        const list = state.currentUser.friends || [];
        state.currentUser.friends = isFr ? list.filter(id => id !== u.id) : [...list, u.id];
        await dbPut('users', state.currentUser);
        renderMain();
      };
      btns.appendChild(frBtn);
    }

    if (isCreator() && u.id !== state.currentUser.id) {
      const roleBtn = document.createElement('button');
      roleBtn.className = 'btn-secondary';
      roleBtn.style.cssText = 'padding:5px 10px; font-size:12px;';
      roleBtn.textContent = u.role === 'moderator' ? 'Снять права модератора' : 'Назначить модератором';
      roleBtn.onclick = async () => {
        u.role = u.role === 'moderator' ? 'user' : 'moderator';
        await dbPut('users', u);
        renderMain();
      };
      btns.appendChild(roleBtn);
    }

    meta.append(nick, bio, btns);
    card.append(av, meta);
    return card;
  };

  const renderLists = (q = '') => {
    friendsGrid.innerHTML = '';
    allGrid.innerHTML = '';
    const cleanQ = q.trim();
    const lower = cleanQ.toLowerCase();

    // Друзья отображаются всегда (при вводе текста фильтруются по никнейму)
    const friendsList = state.users.filter(u =>
      myFriendsIds.includes(u.id) &&
      (!lower || u.nickname.toLowerCase().includes(lower) || (isAdminOrOwner && u.email.toLowerCase().includes(lower)))
    );

    if (friendsList.length === 0) {
      friendsGrid.innerHTML = '<div style="font-size:13px; color:var(--text-muted);">Список друзей пуст.</div>';
    } else {
      friendsList.forEach(u => friendsGrid.appendChild(renderUserCard(u)));
    }

    // Полный список виден только Создателю и Модератору/Администратору
    if (isAdminOrOwner) {
      const filtered = state.users.filter(u =>
        !lower || u.nickname.toLowerCase().includes(lower) || u.email.toLowerCase().includes(lower)
      );
      if (filtered.length === 0) {
        allGrid.innerHTML = '<div style="font-size:13px; color:var(--text-muted);">Пользователи не найдены.</div>';
      } else {
        filtered.forEach(u => allGrid.appendChild(renderUserCard(u)));
      }
    } else {
      // Обычный пользователь видит людей только при вводе никнейма в поиск
      if (!cleanQ) {
        allGrid.innerHTML = '<div style="font-size:13px; color:var(--text-muted);">Введите никнейм в строку поиска выше, чтобы найти человека.</div>';
      } else {
        const foundUsers = state.users.filter(u =>
          u.nickname.toLowerCase().includes(lower)
        );
        if (foundUsers.length === 0) {
          allGrid.innerHTML = '<div style="font-size:13px; color:var(--text-muted);">Пользователь с таким никнеймом не найден.</div>';
        } else {
          foundUsers.forEach(u => allGrid.appendChild(renderUserCard(u)));
        }
      }
    }
  };

  searchInput.oninput = (e) => renderLists(e.target.value);
  renderLists();
  return;
}

/* 5. Создание нового биндера */
if (state.currentView === 'create-folder') {
  if (!state.currentUser) {
    switchView('auth');
    return;
  }

  const box = document.createElement('div');
  box.className = 'create-page-box';

  const title = document.createElement('h2');
  title.textContent = 'Создать новый биндер';

  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.className = 'create-input';
  nameInput.placeholder = 'Название биндера (например: Stray Kids — ATE)';

  let selectedGroup = '';
  const groupField = buildSearchableDropdownField({
    placeholder: 'Группа биндера (необязательно)...',
    getOptions: () => state.groups,
    onChangeValue: (val) => { selectedGroup = val.trim(); }
  });

  const privacyLabel = document.createElement('label');
  privacyLabel.style.cssText = 'display:flex; align-items:center; gap:8px; font-size:14px; font-weight:600; cursor:pointer;';
  const privacyCheck = document.createElement('input');
  privacyCheck.type = 'checkbox';
  privacyLabel.append(privacyCheck, document.createTextNode('🔒 Скрыть биндер от других пользователей в профиле'));

  const layoutLabel = document.createElement('div');
  layoutLabel.style.cssText = 'font-weight:700; font-size:14px;';
  layoutLabel.textContent = 'Количество ячеек на странице:';

  let selectedSlots = 6;
  const slotsGrid = document.createElement('div');
  slotsGrid.className = 'slots-selector-grid';

  [
    { slots: 2, desc: 'Разворот 2×1' },
    { slots: 3, desc: 'Разворот 3×1' },
    { slots: 4, desc: 'Разворот 2×2' },
    { slots: 6, desc: 'Лист 3×2' },
    { slots: 9, desc: 'Лист 3×3' },
    { slots: 12, desc: 'Лист 4×3' }
  ].forEach(opt => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'slot-option-btn' + (opt.slots === selectedSlots ? ' active' : '');
    btn.innerHTML = `<span class="slot-num">${opt.slots}</span><span class="slot-desc">${opt.desc}</span>`;
    btn.onclick = () => {
      selectedSlots = opt.slots;
      slotsGrid.querySelectorAll('.slot-option-btn').forEach(el => el.classList.remove('active'));
      btn.classList.add('active');
    };
    slotsGrid.appendChild(btn);
  });

const colorRow = document.createElement('div');
colorRow.className = 'create-color-row';
colorRow.innerHTML = '<span>Цвет обложки биндера:</span>';
const binderColorPicker = createCustomColorPicker({
  value: DEFAULT_ACCENT_HEX
});
colorRow.appendChild(binderColorPicker.element);

  const btnRow = document.createElement('div');
  btnRow.className = 'create-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn-secondary';
  cancelBtn.textContent = 'Отмена';
  cancelBtn.onclick = () => switchView('home');

  const createBtn = document.createElement('button');
  createBtn.type = 'button';
  createBtn.className = 'btn-primary';
  createBtn.textContent = 'Создать биндер';
  createBtn.onclick = async () => {
    const name = nameInput.value.trim();
    if (!name) {
      alert('Введите название биндера.');
      return;
    }
    if (selectedGroup) {
      await ensureTaxonomyEntry({ group: selectedGroup });
    }
    const newFolder = {
      id: 'folder_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      ownerId: state.currentUser.id,
      name,
      group: selectedGroup,
      slotsPerPage: selectedSlots,
color: binderColorPicker.getValue(),
isPinned: false,
isHidden: privacyCheck.checked
};
localStorage.setItem('binder_color_' + newFolder.id, binderColorPicker.getValue());
    await dbPut('folders', newFolder);
    state.allFolders.push(newFolder);
    syncCurrentUserCollections();
    renderSidebar();
    switchView(newFolder.id);
  };

  btnRow.append(createBtn, cancelBtn);
  box.append(title, nameInput, groupField.element, privacyLabel, layoutLabel, slotsGrid, colorRow, btnRow);
  main.appendChild(box);
  return;
}

/* 6. Добавление новой карты */
if (state.currentView === 'add-card') {
  renderAddCardForm(main, () => switchView('my-cards'));
  return;
}

/* 6.5. Папка «Проверка карт» (только для создателя и модераторов) */
if (state.currentView === 'review-cards') {
  if (!isModeratorOrCreator()) {
    switchView('home');
    return;
  }

  const titleRow = document.createElement('div');
  titleRow.className = 'page-title-row';

  const heading = document.createElement('h2');
  heading.className = 'page-title';
  heading.textContent = '🛡 Проверка карт';

  titleRow.appendChild(heading);
  main.appendChild(titleRow);

  const reviewFilter = { query: '', group: '', album: '', type: '', detail: '' };
  const resultsContainer = document.createElement('div');

  const renderReviewGrid = () => {
    resultsContainer.innerHTML = '';
    const filtered = applyCardFilters(state.pendingCards, reviewFilter);
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'Новых заявок на проверку карт пока нет.';
      resultsContainer.appendChild(empty);
    } else {
      const grid = document.createElement('div');
      grid.className = 'cards-grid catalog-cards-grid';
      filtered.forEach(card => grid.appendChild(createCardElement(card, { mode: 'review' })));
      resultsContainer.appendChild(grid);
    }
  };

  const renderReviewFilters = () => {
    const oldBar = main.querySelector('.filter-panel');
    const newBar = buildFilterBar(state.pendingCards, reviewFilter, (isTextSearch) => {
      if (!isTextSearch) renderReviewFilters();
      renderReviewGrid();
    });
    if (oldBar) {
      oldBar.replaceWith(newBar);
    } else {
      main.appendChild(newBar);
    }
  };

  renderReviewFilters();
  main.appendChild(resultsContainer);
  renderReviewGrid();
  return;
}

/* 7. Общий каталог «Cards» */
if (state.currentView === 'cards') {
  if (!state.currentUser) {
    switchView('auth');
    return;
  }

  const titleRow = document.createElement('div');
  titleRow.className = 'page-title-row';

  const heading = document.createElement('h2');
  heading.className = 'page-title';
  heading.textContent = '🌐 Cards (Общая база карт)';

  const addGlobalBtn = document.createElement('button');
  addGlobalBtn.className = 'btn-primary';
  addGlobalBtn.style.flex = 'none';
  addGlobalBtn.textContent = '+ Добавить карту в базу';
  addGlobalBtn.onclick = () => switchView('add-card');

  titleRow.append(heading, addGlobalBtn);
  main.appendChild(titleRow);

  const resultsContainer = document.createElement('div');

  const renderCatalogGrid = () => {
    resultsContainer.innerHTML = '';
    const filtered = applyCardFilters(state.globalCards, state.catalogFilter);
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'В общей базе пока нет подходящих карт.';
      resultsContainer.appendChild(empty);
    } else {
      const grid = document.createElement('div');
      grid.className = 'cards-grid catalog-cards-grid';
      filtered.forEach(card => grid.appendChild(createCardElement(card, { mode: 'catalog' })));
      resultsContainer.appendChild(grid);
    }
  };

  const renderCatalogFilters = () => {
    const oldBar = main.querySelector('.filter-panel');
    const newBar = buildFilterBar(state.globalCards, state.catalogFilter, (isTextSearch) => {
      if (!isTextSearch) renderCatalogFilters();
      renderCatalogGrid();
    });
    if (oldBar) {
      oldBar.replaceWith(newBar);
    } else {
      main.appendChild(newBar);
    }
  };

  renderCatalogFilters();
  main.appendChild(resultsContainer);
  renderCatalogGrid();
  return;
}

/* 8. «My cards» и «Dream cards» */
if (state.currentView === 'my-cards' || state.currentView === 'dream') {
  if (!state.currentUser) {
    switchView('auth');
    return;
  }

  const isDream = state.currentView === 'dream';
  const baseList = isDream ? state.myCards.filter(c => c.isWish) : state.myCards;

  const titleRow = document.createElement('div');
  titleRow.className = 'page-title-row';

  const heading = document.createElement('h2');
  heading.className = 'page-title';
  heading.textContent = isDream ? '✨ Dream cards' : '🃏 My cards';

  const btns = document.createElement('div');
  btns.style.cssText = 'display:flex; gap:10px; flex-wrap:wrap;';

  const fromGlobalBtn = document.createElement('button');
  fromGlobalBtn.className = 'btn-secondary';
  fromGlobalBtn.textContent = '🌐 Выбрать из общей базы Cards';
  fromGlobalBtn.onclick = () => switchView('cards');

  const addBtn = document.createElement('button');
  addBtn.className = 'btn-primary';
  addBtn.style.flex = 'none';
  addBtn.textContent = '+ Добавить новую карту';
  addBtn.onclick = () => switchView('add-card');

  btns.append(fromGlobalBtn, addBtn);
  titleRow.append(heading, btns);
  main.appendChild(titleRow);

  const resultsContainer = document.createElement('div');

  const renderMyCardsGrid = () => {
    resultsContainer.innerHTML = '';
    const filtered = applyCardFilters(baseList, state.myCardsFilter);
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = isDream
        ? 'Список Dream cards пока пуст. Поставьте статус Wish нужным картам!'
        : 'В коллекции «My cards» пока нет карт. Добавьте карту или выберите из общей базы «Cards»!';
      resultsContainer.appendChild(empty);
    } else {
      const grid = document.createElement('div');
      grid.className = 'cards-grid catalog-cards-grid';
      filtered.forEach(card => grid.appendChild(createCardElement(card, { mode: 'collection' })));
      resultsContainer.appendChild(grid);
    }
  };

  const renderMyCardsFilters = () => {
    const oldBar = main.querySelector('.filter-panel');
    const newBar = buildFilterBar(baseList, state.myCardsFilter, (isTextSearch) => {
      if (!isTextSearch) renderMyCardsFilters();
      renderMyCardsGrid();
    });
    if (oldBar) {
      oldBar.replaceWith(newBar);
    } else {
      main.appendChild(newBar);
    }
  };

  renderMyCardsFilters();
  main.appendChild(resultsContainer);
  renderMyCardsGrid();
  return;
}

function formatMessageTime(ts) {
    if (!ts) return '';
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return '';
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
}

/* 10. Вкладка «Сообщения» */
if (state.currentView === 'messages') {
    if (!state.currentUser) {
        switchView('auth');
        return;
    }

    const uid = state.currentUser.id;
    const isHelperAccount = uid === HELPER_USER_ID || state.currentUser.role === 'helper';

    if (!isHelperAccount) {
        const existingHelperChat = state.chats.find(c => c.id === `helper_chat_${uid}`);
        if (!existingHelperChat) {
            await ensureHelperChatForUser(uid);
        }
    }

    const myChats = state.chats
        .filter(c => Array.isArray(c.members) && c.members.includes(uid))
        .sort((a, b) => {
            if (a.type === 'helper' && b.type !== 'helper') return -1;
            if (b.type === 'helper' && a.type !== 'helper') return 1;
            return (b.updatedAt || 0) - (a.updatedAt || 0);
        });

    if (!state.activeChatId && myChats.length > 0) {
        state.activeChatId = myChats[0].id;
    }

    const layoutWrap = document.createElement('div');
    layoutWrap.className = 'chat-layout';

    const sidebarPanel = document.createElement('div');
    sidebarPanel.className = 'chat-sidebar-panel';

    const listTitle = document.createElement('div');
    listTitle.style.cssText = 'font-size:17px; font-weight:700; padding:4px 6px;';
    listTitle.textContent = '💬 Сообщения';
    sidebarPanel.appendChild(listTitle);

    const listScroll = document.createElement('div');
    listScroll.className = 'chat-list-scroll';
    myChats.forEach(chat => {
        const item = document.createElement('div');
        item.className = 'chat-item' + (chat.id === state.activeChatId ? ' active' : '');

        let chatTitle = chat.name || 'Чат';
        let chatAvatar = chat.avatar || DEFAULT_AVATAR;
        let isHelperChat = chat.type === 'helper';
        let targetPeerUser = null;

        if (chat.type === 'direct' || (isHelperChat && isHelperAccount)) {
            const otherId = chat.members.find(id => id !== uid) || uid;
            const otherUser = state.users.find(u => u.id === otherId);
            if (otherUser) {
                targetPeerUser = otherUser;
                chatTitle = otherUser.nickname;
                chatAvatar = otherUser.avatar || DEFAULT_AVATAR;
            }
        } else if (isHelperChat) {
            const helper = state.users.find(u => u.id === HELPER_USER_ID);
            targetPeerUser = helper || { id: HELPER_USER_ID, role: 'helper' };
            chatTitle = helper ? helper.nickname : 'Помощник сайта';
            chatAvatar = helper ? helper.avatar : DEFAULT_AVATAR;
        }

        const chatMsgs = state.messages.filter(m => m.chatId === chat.id);
        const lastMsg = chatMsgs[chatMsgs.length - 1];

        const avWrap = document.createElement('div');
        avWrap.className = 'chat-avatar-status-wrap';

        const av = document.createElement('img');
        av.src = chatAvatar;
        av.className = 'chat-item-avatar';
        avWrap.appendChild(av);

        if (chat.type !== 'group' && targetPeerUser) {
            const presence = getUserPresenceInfo(targetPeerUser, state.currentUser);
            const statusDot = document.createElement('span');
            statusDot.className = 'chat-status-dot ' + (presence.isOnline ? 'online' : 'offline');
            statusDot.title = presence.text;
            avWrap.appendChild(statusDot);
        }

        const info = document.createElement('div');
        info.className = 'chat-item-info';

        const titleRow = document.createElement('div');
        titleRow.className = 'chat-item-title';
        titleRow.textContent = chatTitle;

        if (isHelperChat && !isHelperAccount) {
            const badge = document.createElement('span');
            badge.className = 'role-badge helper';
            badge.style.cssText = 'font-size:9px; padding:1px 6px;';
            badge.textContent = 'помощник сайта';
            titleRow.appendChild(badge);
        } else if (chat.type === 'group') {
            const badge = document.createElement('span');
            badge.className = 'role-badge';
            badge.style.cssText = 'font-size:9px; padding:1px 6px;';
            badge.textContent = `Группа (${chat.members.length})`;
            titleRow.appendChild(badge);
        }

        const previewRow = document.createElement('div');
        previewRow.className = 'chat-item-preview-row';

        const preview = document.createElement('div');
        preview.className = 'chat-item-preview';
        preview.textContent = lastMsg ? lastMsg.text : 'Нет сообщений';

        previewRow.appendChild(preview);

        if (lastMsg && lastMsg.createdAt) {
            const timeBadge = document.createElement('span');
            timeBadge.className = 'chat-item-time';
            timeBadge.textContent = formatMessageTime(lastMsg.createdAt);
            previewRow.appendChild(timeBadge);
        }

        info.append(titleRow, previewRow);
        item.append(avWrap, info);

        item.onclick = () => {
            state.activeChatId = chat.id;
            renderMain();
        };
        listScroll.appendChild(item);
    });

    sidebarPanel.appendChild(listScroll);

    const fabBtn = document.createElement('button');
    fabBtn.type = 'button';
    fabBtn.className = 'fab-create-group';
    fabBtn.title = 'Создать групповой чат (до 20 человек)';
    fabBtn.textContent = '+';
    fabBtn.onclick = () => openCreateGroupChatModal();
    sidebarPanel.appendChild(fabBtn);
    const windowPanel = document.createElement('div');
    windowPanel.className = 'chat-window-panel';

    const activeChat = myChats.find(c => c.id === state.activeChatId);
    if (!activeChat) {
        windowPanel.innerHTML = '<div class="empty-state" style="margin:auto;">Выберите чат слева или создайте группу нажав на «+».</div>';
    } else {
        const isHelperChat = activeChat.type === 'helper';
        let headerTitle = activeChat.name || 'Чат';
        let headerSub = '';
        let headerAvatar = activeChat.avatar || DEFAULT_AVATAR;
        let headerIsOnline = false;

        if (activeChat.type === 'direct' || (isHelperChat && isHelperAccount)) {
            const otherId = activeChat.members.find(id => id !== uid) || uid;
            const otherUser = state.users.find(u => u.id === otherId);
            if (otherUser) {
                headerTitle = otherUser.nickname;
                headerAvatar = otherUser.avatar || DEFAULT_AVATAR;
                const pInfo = getUserPresenceInfo(otherUser, state.currentUser);
                headerSub = pInfo.text;
                headerIsOnline = pInfo.isOnline;
            }
        } else if (isHelperChat) {
            const helper = state.users.find(u => u.id === HELPER_USER_ID);
            headerTitle = helper ? helper.nickname : 'Помощник сайта';
            headerAvatar = helper ? helper.avatar : DEFAULT_AVATAR;
            headerSub = 'в сети';
            headerIsOnline = true;
        } else if (activeChat.type === 'group') {
            headerSub = `${activeChat.members.length} из ${MAX_GROUP_MEMBERS} участников` + (activeChat.description ? ` • ${activeChat.description}` : '');
        }

        const chatColorKey = 'chat_color_' + uid + '_' + activeChat.id;
        const chatWallpaperKey = 'chat_bg_' + uid + '_' + activeChat.id;
        const chatWallpaperPosKey = 'chat_bg_pos_' + uid + '_' + activeChat.id;
        const chatWallpaperBlurKey = 'chat_bg_blur_' + uid + '_' + activeChat.id;
        const chatMsgSizeKey = 'chat_msg_size_' + uid + '_' + activeChat.id;

        const savedChatColor = localStorage.getItem(chatColorKey)
            || localStorage.getItem('chat_global_color_' + uid)
            || getUserAccentHex();
        const savedChatWallpaper = localStorage.getItem(chatWallpaperKey)
            || localStorage.getItem('chat_global_bg_' + uid)
            || '';
        let currentPosStr = localStorage.getItem(chatWallpaperPosKey)
            || localStorage.getItem('chat_global_bg_pos_' + uid)
            || '50% 50%';
        let savedBlurPercent = Number(
            localStorage.getItem(chatWallpaperBlurKey)
            ?? localStorage.getItem('chat_global_bg_blur_' + uid)
            ?? 0
        );
        if (Number.isNaN(savedBlurPercent)) savedBlurPercent = 0;

        let savedMsgSize = Number(
            localStorage.getItem(chatMsgSizeKey)
            ?? localStorage.getItem('chat_global_msg_size_' + uid)
            ?? 14
        );
        if (Number.isNaN(savedMsgSize) || savedMsgSize < 11 || savedMsgSize > 26) savedMsgSize = 14;

        const legacyPosMap = {
            center: '50% 50%',
            top: '50% 0%',
            bottom: '50% 100%',
            left: '0% 50%',
            right: '100% 50%'
        };
        if (legacyPosMap[currentPosStr]) currentPosStr = legacyPosMap[currentPosStr];

        const parsePosPercent = (str) => {
            const parts = (str || '50% 50%').split(/\s+/);
            return {
                x: Math.min(100, Math.max(0, parseFloat(parts[0]) || 50)),
                y: Math.min(100, Math.max(0, parseFloat(parts[1]) || 50))
            };
        };
        let posCoords = parsePosPercent(currentPosStr);

        const winHeader = document.createElement('div');
        winHeader.className = 'chat-window-header';

        const leftHead = document.createElement('div');
        leftHead.style.cssText = 'display:flex; align-items:center; gap:12px; min-width:0;';

        const hAv = document.createElement('img');
        hAv.src = headerAvatar;
        hAv.className = 'chat-item-avatar';

        const hText = document.createElement('div');
        const hName = document.createElement('div');
        hName.style.cssText = 'font-weight:700; font-size:15px; display:flex; align-items:center; gap:6px;';
        hName.textContent = headerTitle;
        if (isHelperChat && !isHelperAccount) {
            const b = document.createElement('span');
            b.className = 'role-badge helper';
            b.textContent = 'помощник сайта';
            hName.appendChild(b);
        }

        const hSubEl = document.createElement('div');
        hSubEl.className = 'chat-header-status' + (headerIsOnline ? ' is-online' : '');
        hSubEl.textContent = headerSub;

        hText.append(hName, hSubEl);
        leftHead.append(hAv, hText);
        winHeader.appendChild(leftHead);

        const headerTools = document.createElement('div');
        headerTools.className = 'chat-header-tools';

        const settingsMenuWrap = document.createElement('div');
        settingsMenuWrap.className = 'chat-settings-dropdown-wrap';

        const toggleSettingsBtn = document.createElement('button');
        toggleSettingsBtn.type = 'button';
        toggleSettingsBtn.className = 'rename-folder-btn';
        toggleSettingsBtn.textContent = '⚙️ Настройки чата ▾';

        const settingsDropdown = document.createElement('div');
        settingsDropdown.className = 'chat-settings-dropdown';

        toggleSettingsBtn.onclick = (e) => {
            e.stopPropagation();
            const isOpen = settingsMenuWrap.classList.contains('open');
            document.querySelectorAll('.chat-settings-dropdown-wrap.open, .custom-filter-select.open, .custom-select.open, .group-selector.open')
                .forEach(el => el.classList.remove('open'));
            if (!isOpen) settingsMenuWrap.classList.add('open');
        };
        settingsDropdown.onclick = (e) => e.stopPropagation();

        const updateWallpaperLayer = (imgUrl, posStr, blurPct) => {
            if (!imgUrl) {
                wpLayer.style.display = 'none';
                wpLayer.style.backgroundImage = '';
                return;
            }
            wpLayer.style.display = 'block';
            wpLayer.style.backgroundImage = 'url("' + imgUrl + '")';
            wpLayer.style.backgroundPosition = posStr;
            const px = (blurPct / 100) * 20;
            wpLayer.style.filter = px > 0 ? `blur(${px.toFixed(1)}px)` : 'none';
            wpLayer.style.transform = px > 0 ? 'scale(1.06)' : 'scale(1)';
        };

        // 1. Цвет сообщений
        const chatColorLabel = document.createElement('div');
chatColorLabel.className = 'chat-dropdown-row';
chatColorLabel.innerHTML = '<span>🎨 Цвет ваших сообщений</span>';
const chatColorPicker = createCustomColorPicker({
    value: savedChatColor,
    onInput: (hex) => {
        localStorage.setItem(chatColorKey, hex);
        msgsArea.style.setProperty('--chat-accent', hex);
    }
});
chatColorLabel.appendChild(chatColorPicker.element);
settingsDropdown.appendChild(chatColorLabel);

        // 2. Размер сообщений + выпадающий ползунок
        const sizeToggleBtn = document.createElement('button');
        sizeToggleBtn.type = 'button';
        sizeToggleBtn.className = 'chat-dropdown-btn';

        const updateSizeBtnText = () => {
            sizeToggleBtn.innerHTML = `<span>🔠 Размер сообщений: <b>${savedMsgSize}px</b></span><span>▾</span>`;
        };
        updateSizeBtnText();

        const sizeSubMenu = document.createElement('div');
        sizeSubMenu.className = 'chat-blur-submenu';
        sizeSubMenu.style.display = 'none';

        const sizeHeaderRow = document.createElement('div');
        sizeHeaderRow.style.cssText = 'display:flex; justify-content:space-between; align-items:center; font-size:12px; font-weight:700;';
        const sizeValLabel = document.createElement('span');
        sizeValLabel.textContent = `Размер текста: ${savedMsgSize}px`;

        const sizeResetSmall = document.createElement('button');
        sizeResetSmall.type = 'button';
        sizeResetSmall.className = 'filter-reset-btn';
        sizeResetSmall.style.cssText = 'height:24px; padding:0 8px; font-size:11px;';
        sizeResetSmall.textContent = '14px';

        sizeHeaderRow.append(sizeValLabel, sizeResetSmall);

        const sizeRange = document.createElement('input');
        sizeRange.type = 'range';
        sizeRange.min = '11';
        sizeRange.max = '26';
        sizeRange.step = '1';
        sizeRange.value = String(savedMsgSize);
        sizeRange.className = 'chat-blur-slider';

        sizeRange.oninput = (e) => {
            savedMsgSize = Number(e.target.value);
            localStorage.setItem(chatMsgSizeKey, String(savedMsgSize));
            sizeValLabel.textContent = `Размер текста: ${savedMsgSize}px`;
            updateSizeBtnText();
            msgsArea.style.setProperty('--chat-msg-size', savedMsgSize + 'px');
        };

        sizeResetSmall.onclick = () => {
            sizeRange.value = '14';
            sizeRange.oninput({ target: sizeRange });
        };

        sizeSubMenu.append(sizeHeaderRow, sizeRange);

        sizeToggleBtn.onclick = () => {
            const isSubOpen = sizeSubMenu.style.display === 'flex';
            sizeSubMenu.style.display = isSubOpen ? 'none' : 'flex';
        };

        // 3. Выбор обоев из галереи
        const wpInput = document.createElement('input');
        wpInput.type = 'file';
        wpInput.accept = 'image/*';
        wpInput.style.display = 'none';

        const wpBtn = document.createElement('button');
        wpBtn.type = 'button';
        wpBtn.className = 'chat-dropdown-btn';
        wpBtn.textContent = '🖼 Выбрать обои из галереи';
        wpBtn.onclick = () => wpInput.click();

        // 4. Кнопка свободного перетаскивания обоев
        let isMoveMode = false;
        const moveWpBtn = document.createElement('button');
        moveWpBtn.type = 'button';
        moveWpBtn.className = 'chat-dropdown-btn';
        moveWpBtn.textContent = '✋ Двигать обои';
        moveWpBtn.style.display = savedChatWallpaper ? 'flex' : 'none';

        const toggleMoveMode = (forceState) => {
            isMoveMode = typeof forceState === 'boolean' ? forceState : !isMoveMode;
            msgsArea.classList.toggle('moving-wallpaper', isMoveMode);
            moveWpBtn.classList.toggle('is-active-tool', isMoveMode);
            moveWpBtn.textContent = isMoveMode ? '✓ Завершить перемещение' : '✋ Двигать обои';
            if (isMoveMode) {
                settingsMenuWrap.classList.remove('open');
                floatingDoneBtn.style.display = 'inline-flex';
            } else {
                floatingDoneBtn.style.display = 'none';
            }
        };
        moveWpBtn.onclick = () => toggleMoveMode();

        // 5. Размытие обоев (блюр) + выпадающий ползунок
        const blurToggleBtn = document.createElement('button');
        blurToggleBtn.type = 'button';
        blurToggleBtn.className = 'chat-dropdown-btn';
        blurToggleBtn.style.display = savedChatWallpaper ? 'flex' : 'none';

        const updateBlurBtnText = () => {
            blurToggleBtn.innerHTML = `<span>💧 Размытие обоев: <b>${savedBlurPercent}%</b></span><span>▾</span>`;
        };
        updateBlurBtnText();

        const blurSubMenu = document.createElement('div');
        blurSubMenu.className = 'chat-blur-submenu';
        blurSubMenu.style.display = 'none';

        const blurHeaderRow = document.createElement('div');
        blurHeaderRow.style.cssText = 'display:flex; justify-content:space-between; align-items:center; font-size:12px; font-weight:700;';
        const blurValLabel = document.createElement('span');
        blurValLabel.textContent = `Степень размытия: ${savedBlurPercent}%`;

        const blurResetSmall = document.createElement('button');
        blurResetSmall.type = 'button';
        blurResetSmall.className = 'filter-reset-btn';
        blurResetSmall.style.cssText = 'height:24px; padding:0 8px; font-size:11px;';
        blurResetSmall.textContent = '0%';

        blurHeaderRow.append(blurValLabel, blurResetSmall);

        const blurRange = document.createElement('input');
        blurRange.type = 'range';
        blurRange.min = '0';
        blurRange.max = '100';
        blurRange.step = '1';
        blurRange.value = String(savedBlurPercent);
        blurRange.className = 'chat-blur-slider';

        blurRange.oninput = (e) => {
            savedBlurPercent = Number(e.target.value);
            localStorage.setItem(chatWallpaperBlurKey, String(savedBlurPercent));
            blurValLabel.textContent = `Степень размытия: ${savedBlurPercent}%`;
            updateBlurBtnText();
            const currentWp = localStorage.getItem(chatWallpaperKey) || savedChatWallpaper;
            updateWallpaperLayer(currentWp, `${posCoords.x}% ${posCoords.y}%`, savedBlurPercent);
        };

        blurResetSmall.onclick = () => {
            blurRange.value = '0';
            blurRange.oninput({ target: blurRange });
        };

        blurSubMenu.append(blurHeaderRow, blurRange);

        blurToggleBtn.onclick = () => {
            const isSubOpen = blurSubMenu.style.display === 'flex';
            blurSubMenu.style.display = isSubOpen ? 'none' : 'flex';
        };

        // 6. Сбросить обои
        const clearWpBtn = document.createElement('button');
        clearWpBtn.type = 'button';
        clearWpBtn.className = 'chat-dropdown-btn danger';
        clearWpBtn.textContent = '🗑 Сбросить обои';
        clearWpBtn.style.display = savedChatWallpaper ? 'flex' : 'none';
        clearWpBtn.onclick = () => {
            if (isMoveMode) toggleMoveMode(false);
            savedBlurPercent = 0;
            blurRange.value = '0';
            updateBlurBtnText();
            blurSubMenu.style.display = 'none';
            localStorage.removeItem(chatWallpaperKey);
            localStorage.removeItem(chatWallpaperPosKey);
            localStorage.removeItem(chatWallpaperBlurKey);
            updateWallpaperLayer('', '50% 50%', 0);
            clearWpBtn.style.display = 'none';
            moveWpBtn.style.display = 'none';
            blurToggleBtn.style.display = 'none';
        };

        wpInput.onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const imgData = await processImageFile(file, 1280);
            try {
                posCoords = { x: 50, y: 50 };
                currentPosStr = '50% 50%';
                localStorage.setItem(chatWallpaperKey, imgData);
                localStorage.setItem(chatWallpaperPosKey, currentPosStr);
                updateWallpaperLayer(imgData, currentPosStr, savedBlurPercent);
                clearWpBtn.style.display = 'flex';
                moveWpBtn.style.display = 'flex';
                blurToggleBtn.style.display = 'flex';
            } catch {
                await showSiteAlert('Фото слишком большое для сохранения в памяти браузера.', 'Ошибка размера');
            }
        };

        // 7. Применить тему для всех чатов
        const applyAllChatsBtn = document.createElement('button');
        applyAllChatsBtn.type = 'button';
        applyAllChatsBtn.className = 'chat-dropdown-btn';
        applyAllChatsBtn.textContent = '✨ Применить тему для всех чатов';
        applyAllChatsBtn.onclick = async () => {
            if (isMoveMode) toggleMoveMode(false);
            settingsMenuWrap.classList.remove('open');
            const currentColor = localStorage.getItem(chatColorKey) || savedChatColor;
            const currentWp = localStorage.getItem(chatWallpaperKey) || savedChatWallpaper || '';
            const currentPos = `${posCoords.x.toFixed(1)}% ${posCoords.y.toFixed(1)}%`;

            localStorage.setItem('chat_global_color_' + uid, currentColor);
            localStorage.setItem('chat_global_msg_size_' + uid, String(savedMsgSize));
            if (currentWp) {
                localStorage.setItem('chat_global_bg_' + uid, currentWp);
                localStorage.setItem('chat_global_bg_pos_' + uid, currentPos);
                localStorage.setItem('chat_global_bg_blur_' + uid, String(savedBlurPercent));
            } else {
                localStorage.removeItem('chat_global_bg_' + uid);
                localStorage.removeItem('chat_global_bg_pos_' + uid);
                localStorage.removeItem('chat_global_bg_blur_' + uid);
            }

            myChats.forEach(c => {
                localStorage.setItem('chat_color_' + uid + '_' + c.id, currentColor);
                localStorage.setItem('chat_msg_size_' + uid + '_' + c.id, String(savedMsgSize));
                if (currentWp) {
                    localStorage.setItem('chat_bg_' + uid + '_' + c.id, currentWp);
                    localStorage.setItem('chat_bg_pos_' + uid + '_' + c.id, currentPos);
                    localStorage.setItem('chat_bg_blur_' + uid + '_' + c.id, String(savedBlurPercent));
                } else {
                    localStorage.removeItem('chat_bg_' + uid + '_' + c.id);
                    localStorage.removeItem('chat_bg_pos_' + uid + '_' + c.id);
                    localStorage.removeItem('chat_bg_blur_' + uid + '_' + c.id);
                }
            });

            await showSiteAlert('Цвет, размер сообщений, обои, размытие и положение применены ко всем вашим чатам!', 'Тема чата применена');
        };
        settingsDropdown.append(sizeToggleBtn, sizeSubMenu, wpBtn, moveWpBtn, blurToggleBtn, blurSubMenu, clearWpBtn, applyAllChatsBtn, wpInput);
        settingsMenuWrap.append(toggleSettingsBtn, settingsDropdown);

        const floatingDoneBtn = document.createElement('button');
        floatingDoneBtn.type = 'button';
        floatingDoneBtn.className = 'rename-folder-btn is-active-tool';
        floatingDoneBtn.textContent = '✓ Готово';
        floatingDoneBtn.style.display = 'none';
        floatingDoneBtn.onclick = () => toggleMoveMode(false);

        headerTools.append(floatingDoneBtn, settingsMenuWrap);

        if (activeChat.type === 'group') {
            const settingsBtn = document.createElement('button');
            settingsBtn.type = 'button';
            settingsBtn.className = 'btn-secondary';
            settingsBtn.style.cssText = 'padding:6px 12px; font-size:12px;';
            settingsBtn.textContent = '⚙️ О группе';
            settingsBtn.onclick = () => openGroupSettingsModal(activeChat);
            headerTools.appendChild(settingsBtn);
        }

        winHeader.appendChild(headerTools);
        windowPanel.appendChild(winHeader);

        const msgsArea = document.createElement('div');
        msgsArea.className = 'chat-messages-area';
        msgsArea.style.setProperty('--chat-accent', savedChatColor);
        msgsArea.style.setProperty('--chat-msg-size', savedMsgSize + 'px');

        const wpLayer = document.createElement('div');
        wpLayer.className = 'chat-wallpaper-layer';
        windowPanel.appendChild(wpLayer);

        if (savedChatWallpaper) {
            updateWallpaperLayer(savedChatWallpaper, `${posCoords.x}% ${posCoords.y}%`, savedBlurPercent);
        }

        let isDraggingBg = false;
        let dragStartX = 0;
        let dragStartY = 0;
        let startPosX = posCoords.x;
        let startPosY = posCoords.y;

        const onDragStart = (clientX, clientY) => {
            if (!isMoveMode) return;
            isDraggingBg = true;
            dragStartX = clientX;
            dragStartY = clientY;
            startPosX = posCoords.x;
            startPosY = posCoords.y;
        };

        const onDragMove = (clientX, clientY) => {
            if (!isDraggingBg || !isMoveMode) return;
            const rect = msgsArea.getBoundingClientRect();
            const dx = clientX - dragStartX;
            const dy = clientY - dragStartY;

            const sensitivity = 100;
            posCoords.x = Math.min(100, Math.max(0, startPosX - (dx / Math.max(1, rect.width)) * sensitivity));
            posCoords.y = Math.min(100, Math.max(0, startPosY - (dy / Math.max(1, rect.height)) * sensitivity));

            wpLayer.style.backgroundPosition = `${posCoords.x.toFixed(1)}% ${posCoords.y.toFixed(1)}%`;
        };

        const onDragEnd = () => {
            if (!isDraggingBg) return;
            isDraggingBg = false;
            currentPosStr = `${posCoords.x.toFixed(1)}% ${posCoords.y.toFixed(1)}%`;
            localStorage.setItem(chatWallpaperPosKey, currentPosStr);
        };

        msgsArea.addEventListener('mousedown', (e) => {
            if (!isMoveMode) return;
            e.preventDefault();
            onDragStart(e.clientX, e.clientY);
        });
        window.addEventListener('mousemove', (e) => onDragMove(e.clientX, e.clientY));
        window.addEventListener('mouseup', onDragEnd);

        msgsArea.addEventListener('touchstart', (e) => {
            if (!isMoveMode || !e.touches[0]) return;
            onDragStart(e.touches[0].clientX, e.touches[0].clientY);
        }, { passive: true });
        msgsArea.addEventListener('touchmove', (e) => {
            if (!isDraggingBg || !e.touches[0]) return;
            e.preventDefault();
            onDragMove(e.touches[0].clientX, e.touches[0].clientY);
        }, { passive: false });
        msgsArea.addEventListener('touchend', onDragEnd);

        const msgs = state.messages.filter(m => m.chatId === activeChat.id);
        const isGroupModerator = activeChat.type === 'group' && (
            activeChat.ownerId === uid || (activeChat.admins || []).includes(uid)
        );

        if (msgs.length === 0) {
            msgsArea.innerHTML = '<div style="text-align:center; color:var(--text-muted); font-size:13px; margin:auto; background:var(--surface-card); padding:8px 14px; border-radius:12px;">Сообщений пока нет.</div>';
        } else {
            msgs.forEach(m => {
                const isMine = m.senderId === uid;
                const row = document.createElement('div');
                row.className = 'msg-bubble-row ' + (isMine ? 'mine' : 'theirs');

                if (!isMine && activeChat.type === 'group') {
                    const sender = state.users.find(u => u.id === m.senderId);
                    const sName = document.createElement('div');
                    sName.className = 'msg-sender-name';
                    sName.textContent = sender ? sender.nickname : 'Пользователь';
                    row.appendChild(sName);
                }

                const bubbleWrap = document.createElement('div');
                bubbleWrap.className = 'msg-bubble-wrap';

                const bubble = document.createElement('div');
                bubble.className = 'msg-bubble' + (m.senderId === HELPER_USER_ID ? ' helper-warning' : '');

                const textSpan = document.createElement('span');
                textSpan.className = 'msg-text';
                textSpan.textContent = m.text;
                bubble.appendChild(textSpan);

                if (m.createdAt) {
                    const timeSpan = document.createElement('span');
                    timeSpan.className = 'msg-time';
                    timeSpan.textContent = formatMessageTime(m.createdAt);
                    bubble.appendChild(timeSpan);
                }

                const canDeleteMsg = (isMine || isGroupModerator) && m.senderId !== HELPER_USER_ID;
                if (canDeleteMsg) {
                    const delMsgBtn = document.createElement('button');
                    delMsgBtn.type = 'button';
                    delMsgBtn.className = 'msg-delete-btn';
                    delMsgBtn.title = 'Удалить сообщение для всех';
                    delMsgBtn.textContent = '🗑';
                    delMsgBtn.onclick = (e) => {
                        e.stopPropagation();
                        deleteChatMessageForAll(m.id);
                    };
                    if (isMine) {
                        bubbleWrap.append(delMsgBtn, bubble);
                    } else {
                        bubbleWrap.append(bubble, delMsgBtn);
                    }
                } else {
                    bubbleWrap.appendChild(bubble);
                }

                row.appendChild(bubbleWrap);
                msgsArea.appendChild(row);
            });
        }
        windowPanel.appendChild(msgsArea);

        setTimeout(() => { msgsArea.scrollTop = msgsArea.scrollHeight; }, 10);
        const canWrite = !isHelperChat || isHelperAccount;
        if (!canWrite) {
            const roNotice = document.createElement('div');
            roNotice.className = 'chat-readonly-notice';
            roNotice.textContent = '🔒 Отправлять сообщения в этот чат может только Помощник сайта.';
            windowPanel.appendChild(roNotice);
        } else {
            const inputBar = document.createElement('div');
            inputBar.className = 'chat-input-bar';

            const msgInput = document.createElement('input');
            msgInput.type = 'text';
            msgInput.className = 'create-input';
            msgInput.style.padding = '10px 14px';
            msgInput.placeholder = 'Напишите сообщение...';

            const sendBtn = document.createElement('button');
            sendBtn.type = 'button';
            sendBtn.className = 'btn-primary';
            sendBtn.style.flex = 'none';
            sendBtn.textContent = 'Отправить';

            const sendMessage = async () => {
                const text = msgInput.value.trim();
                if (!text) return;

                if (containsProfanity(text)) {
                    msgInput.value = '';
                    await recordUserProfanityViolation(state.currentUser, 'Сообщения');
                    if (state.currentUser && !state.currentUser.isBanned) {
                        const left = Math.max(0, MAX_WARNINGS_BEFORE_BAN - (state.currentUser.warningsCount || 0));
                        await showSiteAlert(
                            `Сообщение не отправлено: обнаружена нецензурная лексика. Нарушение записано Помощником сайта (осталось предупреждений: ${left}).`,
                            '⚠️ Предупреждение'
                        );
                        renderMain();
                    }
                    return;
                }

                const newMsg = {
                    id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                    chatId: activeChat.id,
                    senderId: uid,
                    text,
                    createdAt: Date.now()
                };
                await dbPut('messages', newMsg);
                state.messages.push(newMsg);
                activeChat.updatedAt = newMsg.createdAt;
                await dbPut('chats', activeChat);
                renderMain();
            };

            sendBtn.onclick = sendMessage;
            msgInput.onkeydown = (e) => {
                if (e.key === 'Enter') sendMessage();
            };

            inputBar.append(msgInput, sendBtn);
            windowPanel.appendChild(inputBar);
        }
    }

    layoutWrap.append(sidebarPanel, windowPanel);
    main.appendChild(layoutWrap);
    return;
}

/* 9. Просмотр конкретного биндера */
const folder = state.folders.find(f => f.id === state.currentView);
if (!folder) {
  switchView('home');
  return;
}

const folderCards = state.myCards.filter(c => (c.binderIds || []).includes(folder.id));
const slots = getFolderSlots(folder);
const layout = BINDER_LAYOUTS[slots];
const pagesPerView = layout.isSpread ? 2 : 1;
const totalPages = Math.max(1, Math.ceil(folderCards.length / slots));
const maxViewIdx = Math.max(0, Math.ceil(totalPages / pagesPerView) - 1);

if (state.binderPage > maxViewIdx) state.binderPage = maxViewIdx;
if (state.binderPage < 0) state.binderPage = 0;

/* Баннер биндера (загрузка из галереи) */
const banner = document.createElement('div');
banner.className = 'folder-banner' + (folder.banner ? ' has-image' : '');
if (folder.banner) {
  banner.style.backgroundImage = `url("${folder.banner}")`;
}

const bannerInput = document.createElement('input');
bannerInput.type = 'file';
bannerInput.accept = 'image/*';
bannerInput.style.display = 'none';
bannerInput.onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  folder.banner = await processImageFile(file, 1400);
  await dbPut('folders', folder);
  renderMain();
};

const bannerBtn = document.createElement('button');
bannerBtn.type = 'button';
bannerBtn.className = 'banner-overlay';
bannerBtn.textContent = folder.banner ? '🖼 Изменить баннер' : '+ Добавить баннер из галереи';
bannerBtn.onclick = () => bannerInput.click();

banner.append(bannerBtn, bannerInput);
main.appendChild(banner);

/* Верхняя панель биндера: название слева, выбор группы по центру, кнопки справа */
const binderHeader = document.createElement('div');
binderHeader.className = 'binder-header-bar';
binderHeader.style.marginBottom = '20px';

const titleBox = document.createElement('div');
titleBox.className = 'binder-title-box';
const titleText = document.createElement('h2');
titleText.className = 'page-title';
titleText.textContent = (folder.isHidden ? '🔒 ' : '') + folder.name;
titleBox.appendChild(titleText);

/* Выбор группы по центру */
const groupSelector = document.createElement('div');
groupSelector.className = 'group-selector';

const groupTrigger = document.createElement('div');
groupTrigger.className = 'group-trigger';
const groupText = document.createElement('span');
if (folder.group) {
  groupText.textContent = `🎵 ${folder.group}`;
} else {
  groupText.className = 'group-placeholder';
  groupText.textContent = 'Выбрать группу...';
}
const groupArrow = document.createElement('span');
groupArrow.className = 'group-arrow';
groupArrow.textContent = '▾';
groupTrigger.append(groupText, groupArrow);

const groupDropdown = document.createElement('div');
groupDropdown.className = 'group-dropdown';

const groupSearch = document.createElement('input');
groupSearch.type = 'text';
groupSearch.className = 'group-search-input';
groupSearch.placeholder = 'Поиск или новая группа...';

const groupList = document.createElement('div');
groupList.className = 'group-options-list';

const renderGroupOptions = (q = '') => {
  groupList.innerHTML = '';
  const cleanQ = q.trim();
  const lowerQ = cleanQ.toLowerCase();
  const matched = state.groups.filter(g => g.toLowerCase().includes(lowerQ));

  matched.forEach(g => {
    const item = document.createElement('div');
    item.className = 'group-option-item' + ((folder.group || '').toLowerCase() === g.toLowerCase() ? ' selected' : '');
    item.textContent = g;
    item.onclick = (e) => {
      e.stopPropagation();
      groupSelector.classList.remove('open');
      selectOrCreateGroup(folder, g);
    };
    groupList.appendChild(item);
  });

  if (cleanQ && !state.groups.some(g => g.toLowerCase() === lowerQ)) {
    const addItem = document.createElement('div');
    addItem.className = 'group-option-add';
    addItem.textContent = `+ Добавить «${cleanQ}»`;
    addItem.onclick = (e) => {
      e.stopPropagation();
      groupSelector.classList.remove('open');
      selectOrCreateGroup(folder, cleanQ);
    };
    groupList.appendChild(addItem);
  }

  if (folder.group) {
    const clearItem = document.createElement('div');
    clearItem.className = 'group-option-clear';
    clearItem.textContent = '✕ Убрать группу';
    clearItem.onclick = (e) => {
      e.stopPropagation();
      groupSelector.classList.remove('open');
      selectOrCreateGroup(folder, '');
    };
    groupList.appendChild(clearItem);
  }

  if (!groupList.children.length) {
    const empty = document.createElement('div');
    empty.className = 'group-option-empty';
    empty.textContent = 'Введите название группы...';
    groupList.appendChild(empty);
  }
};

groupSearch.onclick = (e) => e.stopPropagation();
groupSearch.oninput = (e) => renderGroupOptions(e.target.value);

groupTrigger.onclick = (e) => {
  e.stopPropagation();
  const wasOpen = groupSelector.classList.contains('open');
  document.querySelectorAll('.custom-filter-select.open, .custom-select.open, .group-selector.open').forEach(el => {
    el.classList.remove('open');
  });
  if (!wasOpen) {
    groupSelector.classList.add('open');
    groupSearch.value = '';
    renderGroupOptions('');
    setTimeout(() => groupSearch.focus(), 20);
  }
};

groupDropdown.append(groupSearch, groupList);
groupSelector.append(groupTrigger, groupDropdown);

/* Кнопки действий справа (включая выбор цвета) */
const rightActions = document.createElement('div');
rightActions.className = 'binder-header-actions';

const pickCardBtn = document.createElement('button');
pickCardBtn.className = 'btn-primary';
pickCardBtn.style.flex = 'none';
pickCardBtn.textContent = '+ Вложить карту';
pickCardBtn.onclick = () => openCardPickerForBinder(folder.id);

const colorLabel = document.createElement('div');
colorLabel.className = 'color-picker-label';
colorLabel.title = 'Изменить цвет биндера';
colorLabel.innerHTML = '<span>🎨 Цвет</span>';
const folderColorPicker = createCustomColorPicker({
  value: getFolderColor(folder),
  onInput: (hex) => {
    folder.color = hex;
    localStorage.setItem('binder_color_' + folder.id, hex);
    setPageAppearance(true, hex);
    renderSidebar();
  },
  onChange: async () => {
    await dbPut('folders', folder);
  }
});
colorLabel.appendChild(folderColorPicker.element);

const renameBtn = document.createElement('button');
renameBtn.className = 'rename-folder-btn';
renameBtn.textContent = '✏️ Переименовать';
renameBtn.onclick = () => renameFolder(folder.id);

const hideToggleBtn = document.createElement('button');
hideToggleBtn.className = 'rename-folder-btn';
hideToggleBtn.textContent = folder.isHidden ? '🔒 Скрыт' : '👁 Виден всем';
hideToggleBtn.onclick = () => toggleHideFolder(folder.id);

const backHomeBtn = document.createElement('button');
backHomeBtn.className = 'rename-folder-btn';
backHomeBtn.textContent = '🏠 На главную';
backHomeBtn.onclick = () => switchView('home');

rightActions.append(pickCardBtn, colorLabel, renameBtn, hideToggleBtn, backHomeBtn);
binderHeader.append(titleBox, groupSelector, rightActions);
main.appendChild(binderHeader);

/* Сцена страниц биндера */
const stage = document.createElement('div');
stage.className = 'binder-book-stage';

const buildBinderSheet = (pageIndex) => {
  const sheet = document.createElement('div');
  sheet.className = 'binder-sheet' + (layout.isSpread ? '' : ' is-single-sheet');

  const grid = document.createElement('div');
  grid.className = 'cards-grid';
  grid.style.setProperty('--grid-cols', layout.cols);

  const startIdx = pageIndex * slots;

  for (let i = 0; i < slots; i++) {
    const card = folderCards[startIdx + i];
    if (card) {
      grid.appendChild(createCardElement(card, { mode: 'binder', binderId: folder.id }));
    } else {
      const emptyCol = document.createElement('div');
      emptyCol.className = 'card-column empty-slot-col';

      const emptySlot = document.createElement('div');
      emptySlot.className = 'add-card-slot';
      emptySlot.innerHTML = '<span class="add-plus-icon">+</span><span class="add-slot-hint">Вложить карту</span>';
      emptySlot.onclick = () => openCardPickerForBinder(folder.id);

      emptyCol.appendChild(emptySlot);
      grid.appendChild(emptyCol);
    }
  }

  const pageNum = document.createElement('div');
  pageNum.className = 'sheet-page-number';
  pageNum.textContent = `Страница ${pageIndex + 1}`;
  sheet.append(grid, pageNum);
  return sheet;
};

if (layout.isSpread) {
  const spread = document.createElement('div');
  spread.className = 'binder-spread-container dir-row';
  const rings = document.createElement('div');
  rings.className = 'binder-rings dir-row';
  rings.innerHTML = '<span class="binder-ring"></span>'.repeat(6);
  spread.append(buildBinderSheet(state.binderPage * 2), rings, buildBinderSheet(state.binderPage * 2 + 1));
  stage.appendChild(spread);
} else {
  /* Одиночный лист (6, 9, 12 ячеек) с кольцами сбоку */
  const isRightRings = state.binderPage % 2 === 0;
  const singleWrap = document.createElement('div');
  singleWrap.className = 'single-sheet-with-rings ' + (isRightRings ? 'rings-right' : 'rings-left');

  const sideRings = document.createElement('div');
  sideRings.className = 'binder-rings side-rings';
  sideRings.innerHTML = '<span class="binder-ring"></span>'.repeat(6);

  const sheetEl = buildBinderSheet(state.binderPage);
  if (isRightRings) {
    singleWrap.append(sheetEl, sideRings);
  } else {
    singleWrap.append(sideRings, sheetEl);
  }
  stage.appendChild(singleWrap);
}
main.appendChild(stage);

const pagination = document.createElement('div');
pagination.className = 'binder-pagination';

const prevBtn = document.createElement('button');
prevBtn.className = 'page-nav-btn';
prevBtn.textContent = '← Назад';
prevBtn.disabled = state.binderPage <= 0;
prevBtn.onclick = () => {
  state.binderPage--;
  renderMain();
};

const pageIndicator = document.createElement('span');
pageIndicator.style.cssText = 'font-size:14px; font-weight:700; color:var(--text-dark); padding:0 8px;';
pageIndicator.textContent = layout.isSpread
  ? `Разворот ${state.binderPage + 1}`
  : `Лист ${state.binderPage + 1} из ${Math.max(totalPages, state.binderPage + 1)}`;

const nextBtn = document.createElement('button');
nextBtn.className = 'page-nav-btn';
nextBtn.textContent = 'Вперёд →';
nextBtn.onclick = () => {
  state.binderPage++;
  renderMain();
};

pagination.append(prevBtn, pageIndicator, nextBtn);
main.appendChild(pagination);
}

document.addEventListener('click', () => {
  document.querySelectorAll('.ult-picker-wrap.open, .chat-settings-dropdown-wrap.open, .custom-filter-select.open, .custom-select.open, .group-selector.open').forEach(el => {
    el.classList.remove('open');
  });
});

/* Запуск приложения */
document.addEventListener('DOMContentLoaded', () => {
  startApp();
});

/* Фоновое обновление статусов, чатов и новых сообщений в реальном времени */
setInterval(async () => {
    if (!state.currentUser || document.visibilityState !== 'visible') return;

    const freshUsers = await sbSelect('app_users', '?select=id,last_seen,hide_last_seen,last_seen_exceptions');
    let changed = false;

    if (Array.isArray(freshUsers)) {
        for (const r of freshUsers) {
            const u = state.users.find(item => item.id === r.id);
            if (!u) continue;
            const newLastSeen = Number(r.last_seen || 0);
            const newHide = Boolean(r.hide_last_seen);
            const newExc = Array.isArray(r.last_seen_exceptions) ? r.last_seen_exceptions : [];

            if (
                u.lastSeen !== newLastSeen ||
                u.hideLastSeen !== newHide ||
                JSON.stringify(u.lastSeenExceptions || []) !== JSON.stringify(newExc)
            ) {
                u.lastSeen = newLastSeen;
                u.hideLastSeen = newHide;
                u.lastSeenExceptions = newExc;
                changed = true;
            }
        }
    }

    if (state.currentView === 'messages') {
        const [freshChats, freshMessages] = await Promise.all([
            sbSelect('chats', '?select=*&order=updated_at.desc'),
            sbSelect('messages', '?select=*&order=created_at.asc')
        ]);

        if (Array.isArray(freshChats) && freshChats.length !== state.chats.length) {
            state.chats = freshChats.map(cloudRowToChat);
            changed = true;
        }
        if (Array.isArray(freshMessages) && freshMessages.length !== state.messages.length) {
            state.messages = freshMessages.map(cloudRowToMessage).sort((a, b) => a.createdAt - b.createdAt);
            changed = true;
        }

        const activeInput = document.querySelector('.chat-input-bar input');
        const isTyping = activeInput && document.activeElement === activeInput && activeInput.value.length > 0;
        if (changed && !isTyping) {
            renderMain();
        }
    }
}, 10000);
