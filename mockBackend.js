const DB_KEY = 'prodigy_db_v1';

function getDB() {
    const data = localStorage.getItem(DB_KEY);
    if (data) return JSON.parse(data);
    return {
        users: [
            { id: 1, username: 'Alice', email: 'alice@test.com', password: '123' },
            { id: 2, username: 'Bob', email: 'bob@test.com', password: '123' },
            { id: 3, username: 'Charlie', email: 'charlie@test.com', password: '123' }
        ],
        posts: [
            { id: 1, user_id: 1, content: 'Just set up my new profile! Excited to be here.', media_data: null, tags: '#welcome #new', created_at: new Date().toISOString() },
            { id: 2, user_id: 2, content: 'Learning some amazing web development tricks today.', media_data: null, tags: '#coding #webdev', created_at: new Date().toISOString() }
        ],
        comments: [],
        likes: [],
        follows: []
    };
}

function saveDB(db) {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
}

const originalFetch = window.fetch;

window.fetch = async function(url, options) {
    if (typeof url === 'string' && url.includes('/api/')) {
        const method = options?.method || 'GET';
        await new Promise(resolve => setTimeout(resolve, 200));
        
        let path = url;
        try { path = new URL(url).pathname; } catch (e) {}
        
        let searchParams = new URLSearchParams();
        try { searchParams = new URL(url).searchParams; } catch (e) {}

        if (url.startsWith('http')) {
            path = new URL(url).pathname;
        } else if (url.includes('?')) {
            path = url.split('?')[0];
            searchParams = new URLSearchParams(url.split('?')[1]);
        } else {
            path = url;
        }

        const apiPath = path.substring(path.indexOf('/api/'));
        const body = options?.body ? JSON.parse(options.body) : null;
        let db = getDB();
        
        const okResponse = (data) => Promise.resolve(new Response(JSON.stringify(data), { status: 200, headers: {'Content-Type': 'application/json'} }));
        const errorResponse = (msg, status = 500) => Promise.resolve(new Response(JSON.stringify({ error: msg }), { status, headers: {'Content-Type': 'application/json'} }));

        // POST /api/auth/register
        if (method === 'POST' && apiPath === '/api/auth/register') {
            if (db.users.find(u => u.username === body.username || u.email === body.email)) {
                return errorResponse("Username or Email already exists.", 400);
            }
            const newUser = { id: Date.now(), username: body.username, email: body.email, password: body.password };
            db.users.push(newUser);
            saveDB(db);
            return okResponse({ user: { id: newUser.id, username: newUser.username, email: newUser.email } });
        }
        
        // POST /api/auth/login
        if (method === 'POST' && apiPath === '/api/auth/login') {
            const user = db.users.find(u => u.email === body.email && u.password === body.password);
            if (!user) return errorResponse("Invalid email or password.", 401);
            return okResponse({ user: { id: user.id, username: user.username, email: user.email } });
        }
        
        // GET /api/users/:id
        if (method === 'GET' && apiPath.match(/^\/api\/users\/(\d+)$/)) {
            const id = parseInt(apiPath.match(/^\/api\/users\/(\d+)$/)[1]);
            const user = db.users.find(u => u.id === id);
            if (!user) return errorResponse("User not found.", 404);
            return okResponse({ user: { id: user.id, username: user.username, email: user.email } });
        }
        
        // GET /api/users/suggested
        if (method === 'GET' && apiPath === '/api/users/suggested') {
            const userId = parseInt(searchParams.get('userId') || 0);
            const suggested = db.users
                .filter(u => u.id !== userId)
                .slice(0, 3)
                .map(u => ({
                    id: u.id,
                    username: u.username,
                    isFollowing: db.follows.some(f => f.follower_id === userId && f.following_id === u.id)
                }));
            return okResponse({ users: suggested });
        }
        
        // POST /api/users/:id/follow
        if (method === 'POST' && apiPath.match(/^\/api\/users\/(\d+)\/follow$/)) {
            const followingId = parseInt(apiPath.match(/^\/api\/users\/(\d+)\/follow$/)[1]);
            const followerId = body.followerId;
            const existing = db.follows.findIndex(f => f.follower_id === followerId && f.following_id === followingId);
            let following = false;
            if (existing >= 0) {
                db.follows.splice(existing, 1);
            } else {
                db.follows.push({ follower_id: followerId, following_id: followingId });
                following = true;
            }
            saveDB(db);
            return okResponse({ success: true, following });
        }
        
        // GET /api/users/:id/profile
        if (method === 'GET' && apiPath.match(/^\/api\/users\/(\d+)\/profile$/)) {
            const userId = parseInt(apiPath.match(/^\/api\/users\/(\d+)\/profile$/)[1]);
            const postCount = db.posts.filter(p => p.user_id === userId).length;
            const followerCount = db.follows.filter(f => f.following_id === userId).length;
            const followingCount = db.follows.filter(f => f.follower_id === userId).length;
            return okResponse({ postCount, followerCount, followingCount });
        }
        
        // POST /api/posts
        if (method === 'POST' && apiPath === '/api/posts') {
            const newPost = {
                id: Date.now(),
                user_id: body.user_id,
                content: body.content,
                media_data: body.media_data,
                tags: body.tags,
                created_at: new Date().toISOString()
            };
            db.posts.push(newPost);
            saveDB(db);
            return okResponse({ success: true, postId: newPost.id });
        }
        
        // GET /api/posts
        if (method === 'GET' && apiPath === '/api/posts') {
            const userId = parseInt(searchParams.get('userId') || 0);
            const enrichedPosts = db.posts.map(p => {
                const user = db.users.find(u => u.id === p.user_id) || {};
                const likeCount = db.likes.filter(l => l.post_id === p.id).length;
                const commentCount = db.comments.filter(c => c.post_id === p.id).length;
                const isLiked = db.likes.some(l => l.post_id === p.id && l.user_id === userId);
                return { ...p, username: user.username, likeCount, commentCount, isLiked };
            }).sort((a, b) => b.id - a.id);
            return okResponse({ posts: enrichedPosts });
        }
        
        // POST /api/posts/:id/like
        if (method === 'POST' && apiPath.match(/^\/api\/posts\/(\d+)\/like$/)) {
            const postId = parseInt(apiPath.match(/^\/api\/posts\/(\d+)\/like$/)[1]);
            const userId = body.userId;
            const existing = db.likes.findIndex(l => l.post_id === postId && l.user_id === userId);
            let liked = false;
            if (existing >= 0) {
                db.likes.splice(existing, 1);
            } else {
                db.likes.push({ post_id: postId, user_id: userId });
                liked = true;
            }
            saveDB(db);
            return okResponse({ success: true, liked });
        }
        
        // GET /api/posts/:id/comments
        if (method === 'GET' && apiPath.match(/^\/api\/posts\/(\d+)\/comments$/)) {
            const postId = parseInt(apiPath.match(/^\/api\/posts\/(\d+)\/comments$/)[1]);
            const postComments = db.comments.filter(c => c.post_id === postId).map(c => {
                const user = db.users.find(u => u.id === c.user_id) || {};
                return { ...c, username: user.username };
            }).sort((a, b) => a.id - b.id);
            return okResponse({ comments: postComments });
        }
        
        // POST /api/posts/:id/comments
        if (method === 'POST' && apiPath.match(/^\/api\/posts\/(\d+)\/comments$/)) {
            const postId = parseInt(apiPath.match(/^\/api\/posts\/(\d+)\/comments$/)[1]);
            const newComment = {
                id: Date.now(),
                post_id: postId,
                user_id: body.userId,
                content: body.content,
                created_at: new Date().toISOString()
            };
            db.comments.push(newComment);
            saveDB(db);
            return okResponse({ success: true, commentId: newComment.id });
        }

        return errorResponse("Not Found", 404);
    }
    
    return originalFetch(url, options);
};

console.log("Mock database initialized via localStorage.");
