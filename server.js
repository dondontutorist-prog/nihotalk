const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

const rootDir = __dirname;
const databasePath = path.join(rootDir, "discussion.sqlite");
const db = new DatabaseSync(databasePath);
const host = "127.0.0.1";
const port = Number(process.env.PORT || 3000);

db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        login TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        author TEXT NOT NULL,
        text TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (author) REFERENCES users(login)
    );
`);

const sessions = new Map();
const sessionLifetime = 7 * 24 * 60 * 60 * 1000;

function sendJson(response, status, value, extraHeaders = {}) {
    const body = JSON.stringify(value);
    response.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(body),
        "Cache-Control": "no-store",
        ...extraHeaders
    });
    response.end(body);
}

async function readJson(request) {
    let body = "";

    for await (const chunk of request) {
        body += chunk;
        if (body.length > 1024 * 1024) {
            throw new Error("Request body is too large");
        }
    }

    if (!body) {
        return {};
    }

    return JSON.parse(body);
}

function normalizeLogin(login) {
    return typeof login === "string" ? login.trim().toLowerCase() : "";
}

function hashPassword(password, salt) {
    return crypto.pbkdf2Sync(password, salt, 100000, 32, "sha256").toString("hex");
}

function getSessionLogin(request) {
    const cookie = request.headers.cookie || "";
    const match = cookie.match(/(?:^|;\s*)nihongo_session=([^;]+)/);

    if (!match) {
        return null;
    }

    const session = sessions.get(decodeURIComponent(match[1]));
    if (!session || session.expiresAt < Date.now()) {
        if (session) {
            sessions.delete(decodeURIComponent(match[1]));
        }
        return null;
    }

    return session.login;
}

function createSession(response, login) {
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, {
        login,
        expiresAt: Date.now() + sessionLifetime
    });
    response.setHeader("Set-Cookie", `nihongo_session=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${sessionLifetime / 1000}`);
}

function clearSession(response, request) {
    const cookie = request.headers.cookie || "";
    const match = cookie.match(/(?:^|;\s*)nihongo_session=([^;]+)/);
    if (match) {
        sessions.delete(decodeURIComponent(match[1]));
    }
    response.setHeader("Set-Cookie", "nihongo_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Strict");
}

function serveStatic(request, response) {
    const url = new URL(request.url, `http://${request.headers.host || `${host}:${port}`}`);
    const requestedPath = decodeURIComponent(url.pathname);
    let filePath = requestedPath === "/" ? path.join(rootDir, "index.html") : path.join(rootDir, requestedPath.replace(/^\/+/, ""));

    if (!filePath.startsWith(rootDir)) {
        sendJson(response, 403, { error: "Доступ запрещён." });
        return;
    }

    fs.stat(filePath, (error, stats) => {
        if (error || !stats.isFile()) {
            filePath = path.join(rootDir, "404.html");
        }

        fs.readFile(filePath, (readError, content) => {
            if (readError) {
                sendJson(response, 500, { error: "Не удалось прочитать файл." });
                return;
            }

            const extension = path.extname(filePath).toLowerCase();
            const contentTypes = {
                ".html": "text/html; charset=utf-8",
                ".js": "text/javascript; charset=utf-8",
                ".css": "text/css; charset=utf-8",
                ".json": "application/json; charset=utf-8",
                ".svg": "image/svg+xml",
                ".png": "image/png",
                ".jpg": "image/jpeg",
                ".jpeg": "image/jpeg"
            };
            response.writeHead(200, {
                "Content-Type": contentTypes[extension] || "application/octet-stream",
                "X-Content-Type-Options": "nosniff"
            });
            response.end(content);
        });
    });
}

async function handleApi(request, response, url) {
    try {
        if (request.method === "GET" && url.pathname === "/api/session") {
            const login = getSessionLogin(request);
            sendJson(response, 200, { login });
            return;
        }

        if (request.method === "POST" && url.pathname === "/api/auth/register") {
            const body = await readJson(request);
            const login = normalizeLogin(body.login);
            const password = typeof body.password === "string" ? body.password : "";

            if (login.length < 3 || !/^[a-z0-9а-я_-]+$/i.test(login)) {
                sendJson(response, 400, { error: "Логин должен содержать от 3 символов и только буквы, цифры, _ или -." });
                return;
            }
            if (password.length < 6) {
                sendJson(response, 400, { error: "Пароль должен содержать не менее 6 символов." });
                return;
            }

            const existing = db.prepare("SELECT id FROM users WHERE login = ?").get(login);
            if (existing) {
                sendJson(response, 409, { error: "Такой логин уже занят." });
                return;
            }

            const salt = crypto.randomBytes(16).toString("hex");
            db.prepare(
                "INSERT INTO users (login, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?)"
            ).run(login, hashPassword(password, salt), salt, new Date().toISOString());

            createSession(response, login);
            sendJson(response, 201, { login });
            return;
        }

        if (request.method === "POST" && url.pathname === "/api/auth/login") {
            const body = await readJson(request);
            const login = normalizeLogin(body.login);
            const password = typeof body.password === "string" ? body.password : "";
            const account = db.prepare(
                "SELECT login, password_hash, password_salt FROM users WHERE login = ?"
            ).get(login);

            if (!account) {
                sendJson(response, 401, { error: "Логин или пароль неверны." });
                return;
            }

            const actualHash = hashPassword(password, account.password_salt);
            const valid = crypto.timingSafeEqual(
                Buffer.from(actualHash, "hex"),
                Buffer.from(account.password_hash, "hex")
            );
            if (!valid) {
                sendJson(response, 401, { error: "Логин или пароль неверны." });
                return;
            }

            createSession(response, login);
            sendJson(response, 200, { login });
            return;
        }

        if (request.method === "POST" && url.pathname === "/api/auth/logout") {
            clearSession(response, request);
            sendJson(response, 200, { login: null });
            return;
        }

        if (request.method === "GET" && url.pathname === "/api/posts") {
            const posts = db.prepare(
                "SELECT id, author, text, created_at AS createdAt FROM posts ORDER BY id DESC LIMIT 100"
            ).all();
            sendJson(response, 200, { posts });
            return;
        }

        if (request.method === "POST" && url.pathname === "/api/posts") {
            const login = getSessionLogin(request);
            if (!login) {
                sendJson(response, 401, { error: "Сначала войдите или зарегистрируйтесь." });
                return;
            }

            const body = await readJson(request);
            const text = typeof body.text === "string" ? body.text.trim() : "";
            if (!text) {
                sendJson(response, 400, { error: "Введите текст сообщения." });
                return;
            }
            if (text.length > 500) {
                sendJson(response, 400, { error: "Сообщение не должно превышать 500 символов." });
                return;
            }

            db.prepare(
                "INSERT INTO posts (author, text, created_at) VALUES (?, ?, ?)"
            ).run(login, text, new Date().toISOString());
            sendJson(response, 201, { success: true });
            return;
        }

        sendJson(response, 404, { error: "API-маршрут не найден." });
    } catch (error) {
        if (error instanceof SyntaxError) {
            sendJson(response, 400, { error: "Некорректный JSON." });
            return;
        }
        sendJson(response, 500, { error: "Внутренняя ошибка сервера." });
    }
}

const server = http.createServer((request, response) => {
    const url = new URL(request.url, `http://${request.headers.host || `${host}:${port}`}`);

    if (url.pathname.startsWith("/api/")) {
        handleApi(request, response, url);
        return;
    }

    serveStatic(request, response);
});

server.listen(port, host, () => {
    console.log(`Сайт доступен по адресу http://${host}:${port}`);
});
