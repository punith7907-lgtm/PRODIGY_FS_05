const API_URL = 'http://localhost:3000/api';
let currentUser = null;
let currentMediaBase64 = null;

function getAvatarStyle(username) {
    if (!username) return '';
    let hash = 0;
    for (let i = 0; i < username.length; i++) {
        hash = username.charCodeAt(i) + ((hash << 5) - hash);
    }
    const colors = [
        ['#6366f1', '#a855f7'], // Indigo-purple
        ['#ec4899', '#f43f5e'], // Pink-rose
        ['#06b6d4', '#3b82f6'], // Cyber-cyan-blue
        ['#10b981', '#059669'], // Emerald-green
        ['#f59e0b', '#d97706'], // Amber-orange
        ['#ef4444', '#b91c1c'], // Vivid red
        ['#a855f7', '#ec4899']  // Purple-pink gradient
    ];
    const index = Math.abs(hash) % colors.length;
    const [c1, c2] = colors[index];
    return `background: linear-gradient(135deg, ${c1} 0%, ${c2} 100%); border: 2px solid rgba(255,255,255,0.25);`;
}


async function initDB() {
    // We are now using a real backend, so we just check if user is logged in
    const storedUserId = sessionStorage.getItem('currentUserId');
    if (storedUserId) {
        try {
            const res = await fetch(`${API_URL}/users/${storedUserId}`);
            if (res.ok) {
                const data = await res.json();
                currentUser = data.user;
            }
        } catch (err) {
            console.error("Failed to fetch user:", err);
        }
    }
    updateUIState();
}

function updateUIState() {
    const authModal = document.getElementById('authModal');
    const mainLayout = document.getElementById('mainLayout');
    
    if (currentUser && currentUser.username) {
        authModal.style.display = 'none';
        mainLayout.style.display = 'block';
        
        const avatarEl = document.getElementById('currentUserAvatar');
        avatarEl.innerText = currentUser.username.charAt(0).toUpperCase();
        avatarEl.style.cssText = getAvatarStyle(currentUser.username);
        
        loadFeed();
        loadSuggestedUsers();
        updateProfileSummary();
    } else {
        authModal.style.display = 'flex';
        mainLayout.style.display = 'none';
    }
}

function switchAuthTab(tab) {
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById('registerFields').style.display = tab === 'register' ? 'block' : 'none';
    document.getElementById('authSubmitBtn').innerText = tab === 'register' ? 'Register' : 'Login';
    
    if(tab === 'register') {
        document.querySelectorAll('.tab-btn')[1].classList.add('active');
        document.getElementById('username').required = true;
    } else {
        document.querySelectorAll('.tab-btn')[0].classList.add('active');
        document.getElementById('username').required = false;
    }
    document.getElementById('authError').innerText = '';
}

async function handleAuth(e) {
    e.preventDefault();
    const isRegister = document.getElementById('registerFields').style.display !== 'none';
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const errorEl = document.getElementById('authError');

    try {
        if (isRegister) {
            const username = document.getElementById('username').value.trim();
            const res = await fetch(`${API_URL}/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, email, password })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            currentUser = data.user;
        } else {
            const res = await fetch(`${API_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            currentUser = data.user;
        }
        sessionStorage.setItem('currentUserId', currentUser.id);
        updateUIState();
    } catch (err) {
        errorEl.innerText = err.message || "An error occurred.";
    }
}

function logout() {
    currentUser = null;
    sessionStorage.removeItem('currentUserId');
    updateUIState();
}

function handleMediaSelect(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(event) {
        currentMediaBase64 = event.target.result;
        document.getElementById('mediaPreview').src = currentMediaBase64;
        document.getElementById('mediaPreviewContainer').style.display = 'block';
    };
    reader.readAsDataURL(file);
}

function removeMedia() {
    currentMediaBase64 = null;
    document.getElementById('mediaPreview').src = "";
    document.getElementById('mediaPreviewContainer').style.display = 'none';
    document.getElementById('mediaUpload').value = "";
}

async function createPost() {
    const content = document.getElementById('postContent').value.trim();
    if (!content && !currentMediaBase64) return;

    const tags = (content.match(/#[a-zA-Z0-9_]+/g) || []).join(' ');

    try {
        const res = await fetch(`${API_URL}/posts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                user_id: currentUser.id,
                content,
                media_data: currentMediaBase64,
                tags
            })
        });
        if (res.ok) {
            document.getElementById('postContent').value = '';
            removeMedia();
            loadFeed();
            updateProfileSummary();
        }
    } catch(err) {
        console.error(err);
    }
}

async function loadFeed() {
    const feedContainer = document.getElementById('postsFeed');
    feedContainer.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Loading posts...</div>';

    try {
        const res = await fetch(`${API_URL}/posts?userId=${currentUser ? currentUser.id : ''}`);
        const data = await res.json();
        
        feedContainer.innerHTML = '';
        data.posts.forEach(post => {
            renderPost(post, feedContainer);
        });
    } catch(e) {
        console.error(e);
        feedContainer.innerHTML = '<p class="error-text">Failed to load feed.</p>';
    }
}

function renderPost(post, container) {
    const card = document.createElement('div');
    card.className = 'glass-panel post-card';
    card.id = `post-${post.id}`;

    let mediaHtml = '';
    if (post.media_data) {
        if(post.media_data.startsWith('data:video')) {
            mediaHtml = `<video class="post-media" controls src="${post.media_data}"></video>`;
        } else {
            mediaHtml = `<img class="post-media" src="${post.media_data}" alt="Post media">`;
        }
    }

    let tagsHtml = '';
    if (post.tags) {
        tagsHtml = `<div class="post-tags">${post.tags.split(' ').map(t => `<span>${t}</span>`).join(' ')}</div>`;
    }

    card.innerHTML = `
        <div class="post-header">
            <div class="avatar-placeholder" style="${getAvatarStyle(post.username)}">${post.username.charAt(0).toUpperCase()}</div>
            <div class="post-user-info">
                <h4>${post.username}</h4>
                <span>${new Date(post.created_at).toLocaleString()}</span>
            </div>
        </div>
        <div class="post-content">${post.content}</div>
        ${mediaHtml}
        ${tagsHtml}
        <div class="post-interactions">
            <button class="interaction-btn ${post.isLiked ? 'liked' : ''}" onclick="toggleLike(${post.id})">
                <i class="${post.isLiked ? 'fas' : 'far'} fa-heart"></i> <span id="like-count-${post.id}">${post.likeCount || 0}</span>
            </button>
            <button class="interaction-btn" onclick="toggleComments(${post.id})">
                <i class="far fa-comment"></i> <span id="comment-count-${post.id}">${post.commentCount || 0}</span>
            </button>
            <button class="interaction-btn">
                <i class="fas fa-share"></i> Share
            </button>
        </div>
        <div class="comments-section" id="comments-section-${post.id}" style="display: none;">
            <div class="comment-input-area">
                <input type="text" id="comment-input-${post.id}" placeholder="Write a comment..." onkeypress="handleComment(event, ${post.id})">
                <button class="btn-primary" style="padding: 0.5rem 1rem;" onclick="addComment(${post.id})">Post</button>
            </div>
            <div class="comment-list" id="comment-list-${post.id}"></div>
        </div>
    `;

    container.appendChild(card);
}

async function toggleLike(postId) {
    try {
        const res = await fetch(`${API_URL}/posts/${postId}/like`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser.id })
        });
        if (res.ok) {
            const data = await res.json();
            if (data.liked) addNotification(postId, 'like');
            loadFeed();
        }
    } catch(e) { console.error(e); }
}

function toggleComments(postId) {
    const section = document.getElementById(`comments-section-${postId}`);
    if (section.style.display === 'block') {
        section.style.display = 'none';
    } else {
        section.style.display = 'block';
        loadComments(postId);
    }
}

function handleComment(e, postId) {
    if (e.key === 'Enter') {
        addComment(postId);
    }
}

async function addComment(postId) {
    const input = document.getElementById(`comment-input-${postId}`);
    const content = input.value.trim();
    if (!content) return;

    try {
        const res = await fetch(`${API_URL}/posts/${postId}/comments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser.id, content })
        });
        if (res.ok) {
            input.value = '';
            addNotification(postId, 'comment');
            loadComments(postId);
            
            let countEl = document.getElementById(`comment-count-${postId}`);
            countEl.innerText = parseInt(countEl.innerText) + 1;
        }
    } catch(e) { console.error(e); }
}

async function loadComments(postId) {
    const list = document.getElementById(`comment-list-${postId}`);
    list.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i></div>';
    
    try {
        const res = await fetch(`${API_URL}/posts/${postId}/comments`);
        const data = await res.json();
        list.innerHTML = '';
        data.comments.forEach(comment => {
            list.innerHTML += `
                <div class="comment-item">
                    <strong>${comment.username}:</strong> <span>${comment.content}</span>
                </div>
            `;
        });
    } catch(e) { console.error(e); }
}

function addNotification(postId, type) {
    const badge = document.getElementById('notificationBadge');
    badge.style.display = 'block';
    badge.innerText = parseInt(badge.innerText || 0) + 1;
    
    const list = document.getElementById('notificationsList');
    if(list.querySelector('.empty-state')) list.innerHTML = '';
    
    list.innerHTML = `
        <div style="padding: 0.5rem; border-bottom: 1px solid var(--glass-border); font-size:0.9rem">
            Someone ${type}d your post!
        </div>
    ` + list.innerHTML;
}

function toggleNotifications() {
    const dd = document.getElementById('notificationsDropdown');
    dd.style.display = dd.style.display === 'block' ? 'none' : 'block';
    document.getElementById('notificationBadge').style.display = 'none';
    document.getElementById('notificationBadge').innerText = '0';
}

async function loadSuggestedUsers() {
    const list = document.getElementById('suggestedUsersList');
    list.innerHTML = '';
    
    try {
        const res = await fetch(`${API_URL}/users/suggested?userId=${currentUser ? currentUser.id : ''}`);
        const data = await res.json();
        data.users.forEach(user => {
            list.innerHTML += `
                <div class="suggested-user-card">
                    <div class="suggested-user-info">
                        <div class="avatar-placeholder" style="${getAvatarStyle(user.username)}">${user.username.charAt(0).toUpperCase()}</div>
                        <span>${user.username}</span>
                    </div>
                    <button class="btn-follow ${user.isFollowing ? 'following' : ''}" onclick="toggleFollow(${user.id})">
                        ${user.isFollowing ? 'Following' : 'Follow'}
                    </button>
                </div>
            `;
        });
    } catch(e){ console.error(e); }
}

async function toggleFollow(userId) {
    try {
        const res = await fetch(`${API_URL}/users/${userId}/follow`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ followerId: currentUser.id })
        });
        if (res.ok) {
            loadSuggestedUsers();
            updateProfileSummary();
        }
    } catch(e) { console.error(e); }
}

async function updateProfileSummary() {
    const panel = document.getElementById('profileSummaryPanel');
    
    try {
        const res = await fetch(`${API_URL}/users/${currentUser.id}/profile`);
        const data = await res.json();
        
        panel.innerHTML = `
            <div class="profile-card-header"></div>
            <div class="profile-card-body">
                <div class="avatar-placeholder" style="${getAvatarStyle(currentUser.username)}">
                    ${currentUser.username.charAt(0).toUpperCase()}
                </div>
                <h3>${currentUser.username}</h3>
                <p>${currentUser.email}</p>
                
                <div class="profile-stats-grid">
                    <div class="profile-stats-item">
                        <strong>${data.postCount || 0}</strong>
                        <span>Posts</span>
                    </div>
                    <div class="profile-stats-item" style="cursor: pointer;" onclick="showProfile()">
                        <strong>${data.followerCount || 0}</strong>
                        <span>Followers</span>
                    </div>
                    <div class="profile-stats-item" style="cursor: pointer;" onclick="showProfile()">
                        <strong>${data.followingCount || 0}</strong>
                        <span>Following</span>
                    </div>
                </div>
            </div>
        `;
    } catch(e) { console.error(e); }
}

async function showProfile() {
    const modal = document.getElementById('profileModal');
    const content = document.getElementById('profileModalContent');
    modal.style.display = 'flex';
    content.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Loading profile...</div>';
    
    try {
        const res = await fetch(`${API_URL}/users/${currentUser.id}/profile`);
        const data = await res.json();
        
        content.innerHTML = `
            <div style="display:flex; flex-direction:column; align-items:center; text-align:center;">
                <div class="avatar-placeholder" style="width: 80px; height: 80px; font-size: 2.2rem; margin-bottom: 1.2rem; ${getAvatarStyle(currentUser.username)}">
                    ${currentUser.username.charAt(0).toUpperCase()}
                </div>
                <h2 class="gradient-text" style="font-size: 1.8rem; margin-bottom: 0.2rem; font-family: 'Plus Jakarta Sans', sans-serif;">${currentUser.username}</h2>
                <p style="color: var(--text-secondary); font-size: 0.95rem; margin-bottom: 1.5rem;">${currentUser.email}</p>
                
                <div style="width: 100%; padding: 1.2rem; background: rgba(255,255,255,0.03); border: 1px solid var(--border-glass); border-radius: 16px; margin-bottom: 1.5rem;">
                    <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.5rem; text-transform: uppercase; font-weight: 700; letter-spacing: 0.5px;">Account Verification Status</p>
                    <span style="display:inline-flex; align-items:center; gap: 0.4rem; color: var(--success); font-weight: 600; font-size: 0.95rem;">
                        <i class="fas fa-circle-check"></i> ProDigy Verified Member
                    </span>
                </div>

                <div class="profile-stats-grid" style="width: 100%; border-top: 1px dashed var(--border-glass); padding-top: 1.2rem;">
                    <div class="profile-stats-item">
                        <strong>${data.postCount || 0}</strong>
                        <span>Posts</span>
                    </div>
                    <div class="profile-stats-item">
                        <strong>${data.followerCount || 0}</strong>
                        <span>Followers</span>
                    </div>
                    <div class="profile-stats-item">
                        <strong>${data.followingCount || 0}</strong>
                        <span>Following</span>
                    </div>
                </div>
            </div>
        `;
    } catch(e) {
        console.error(e);
        content.innerHTML = '<p class="error-text">Failed to load profile details.</p>';
    }
}

function closeProfileModal() {
    document.getElementById('profileModal').style.display = 'none';
}

window.onload = initDB;
