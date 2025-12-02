const express = require('express');
const jwt = require('jsonwebtoken');
const http = require('http');
const https = require('https');
const path = require('path');
const crypto = require('crypto');
const redis = require('redis');

const app = express();
const PORT = 5000;
const SECRET = crypto.randomBytes(32).toString('hex');
const BLOCK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const redis_client = redis.createClient({ host: '127.0.0.1', port: 6379 });

redis_client.on('error', (err) => console.error('Redis error:', err));

const users = {
    'catadmin': { password: crypto.randomBytes(32).toString('hex'), email: 'admin@catpics.internal', r: "admin" },
    'guest': { password: 'password123', email: 'user1@catpics.me' }
};

app.set('query parser', 'extended');
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));

function auth(req, res, next) {
    const h = req.headers.authorization; if (!h || !h.startsWith('Bearer ')) return res.sendStatus(401);
    try { req.user = jwt.verify(h.slice(7), SECRET); next(); } catch (e) { return res.sendStatus(403); }
}

function admin(req, res, next) {
    req.user && req.user.r === 'admin' ? next() : res.sendStatus(403);
}

app.post('/api/login', async (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: 'invalid' });
    if (!users[username] || users[username].password !== password) {
        return res.status(401).json({ error: 'invalid' });
    }
    const token = jwt.sign({ u: username, r: username === 'catadmin' ? 'admin' : 'user' }, SECRET, { expiresIn: '2h' });
    res.json({ token });
});

app.post('/api/reset-request', async (req, res) => {
    const { username } = req.body || {};
    if (!username || !users[username]) return res.status(404).json({ error: 'not_found' });
    const token = crypto.randomBytes(32).toString('hex');
    const key = `reset_${username}`;
    try {
        await redis_client.set(key, token, { EX: 300 });
        res.json({ msg: 'sent' });
    } catch (e) {
        res.status(500).json({ error: 'err' });
    }
});

app.post('/api/reset-password', async (req, res) => {
    const { username, token, new_password } = req.body || {};
    if (!username || !token || !new_password) return res.status(400).json({ error: 'bad' });
    if (!users[username]) return res.status(404).json({ error: 'not_found' });
    const stored = await redis_client.get(`reset_${username}`, async (err, reply) => {
        if (err) {
            return res.status(500).json({ error: 'err' });
        }
        if (reply === token) {
            users[username].password = new_password;
            await redis_client.del(`reset_${username}`);
        }
    });
    res.json({ msg: 'ok' });

})


app.get('/api/stats', auth, async (req, res) => {
    let metric_op = req.query.metric;
    if (!metric_op) return res.status(400).json({ error: 'bad' });
    try {
        metric_op = metric.split("|");
        if (metric_op.length !== 2 && metric_op[0] !== "GET") new Error("bad");
    }
    catch (e) {
        res.status(400).json({ error: 'bad' });
    }

    const val = await redis_client.sendCommand(metric_op[0], metric_op[1]);
    if (val === null) return res.status(404).json({ error: 'not_found' });
    return res.json({ value: val });

});

app.post('/api/proxy', auth, admin, async (req, res) => {
    const { url } = req.body || {}; if (!url || typeof url !== 'string') return res.status(400).json({ error: 'bad' });
    let u; try { u = new URL(url); } catch (_) { return res.status(400).json({ error: 'bad' }); }
    if (BLOCK_HOSTS.has(u.hostname)) return res.status(403).end();
    const useHttp = (u.protocol === 'https:') ? https : http;
    setTimeout(() => {
        const fwdHeaders = {};
        for (const [k, v] of Object.entries(req.headers)) {
            if (!['host', 'connection', 'authorization'].includes(k.toLowerCase())) fwdHeaders[k] = v;
        }
        const options = { hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80), path: u.pathname + u.search, method: 'GET', headers: fwdHeaders };
        const rq = useHttp.request(options, (rr) => {
            res.status(rr.statusCode || 200);
            for (const [k, v] of Object.entries(rr.headers)) res.setHeader(k, v);
            rr.pipe(res);
        });
        rq.on('error', () => res.status(502).end());
        rq.end();
    }, 1500);
});


setTimeout(() => {
    const fs = require('fs').promises;
    const crypto = require('crypto');
    function randomHexBytes(bytes = 32) {
        return crypto.randomBytes(bytes).toString('hex');
    }
    async function writeDynFlagToFile() {
        const flag = process.env.DYN_FLAG;
        if (!flag) {
            throw new Error('Environment variable DYN_FLAG is not set.');
        }
        const filename = `${randomHexBytes(32)}.txt`;
        const filepath = `/file-server/${filename}`;

        await fs.writeFile(filepath, flag, { encoding: 'utf8' });
        await fs.chmod(filepath, 0o777);
    }

    writeDynFlagToFile();
}, 1000);


app.listen(PORT);
