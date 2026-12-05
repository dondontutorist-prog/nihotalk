const accountStorageKey = "nihongo-discussion-users";
const sessionStorageKey = "nihongo-discussion-session";
const postStorageKey = "nihongo-discussion-posts";

const authFormWrap = document.querySelector("#auth-form-wrap");
const authForm = document.querySelector("#auth-form");
const authLogin = document.querySelector("#auth-login");
const authPassword = document.querySelector("#auth-password");
const authSubmit = document.querySelector("#auth-submit");
const authMessage = document.querySelector("#auth-message");
const authTabs = [...document.querySelectorAll("[data-auth-mode]")];
const loggedIn = document.querySelector("#logged-in");
const loggedInName = document.querySelector("#logged-in-name");
const logoutButton = document.querySelector("#logout-button");
const postForm = document.querySelector("#post-form");
const postText = document.querySelector("#post-text");
const postSubmit = document.querySelector("#post-submit");
const postMessage = document.querySelector("#post-message");
const postList = document.querySelector("#post-list");
const discussionCount = document.querySelector("#discussion-count");

let authMode = "login";
let sessionLogin = localStorage.getItem(sessionStorageKey);

function readJson(key, fallback) {
    try {
        const value = JSON.parse(localStorage.getItem(key) || "null");
        return value ?? fallback;
    } catch {
        return fallback;
    }
}

function bytesToHex(bytes) {
    return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
    return new Uint8Array(hex.match(/.{1,2}/g)?.map((byte) => parseInt(byte, 16)) || []);
}

async function hashPassword(password, saltHex) {
    const salt = hexToBytes(saltHex);
    const passwordBytes = new TextEncoder().encode(password);
    const key = await crypto.subtle.importKey("raw", passwordBytes, "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
        { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
        key,
        256
    );
    return bytesToHex(new Uint8Array(bits));
}

function normalizedLogin(login) {
    return login.trim().toLowerCase();
}

function setAuthMessage(message, success = false) {
    authMessage.textContent = message;
    authMessage.classList.toggle("is-success", success);
}

function setPostMessage(message, success = false) {
    postMessage.textContent = message;
    postMessage.classList.toggle("is-success", success);
}

function renderSession() {
    const accounts = readJson(accountStorageKey, {});
    const account = sessionLogin ? accounts[sessionLogin] : null;

    if (!account) {
        sessionLogin = null;
        localStorage.removeItem(sessionStorageKey);
    }

    authFormWrap.hidden = Boolean(sessionLogin);
    loggedIn.hidden = !sessionLogin;
    postSubmit.disabled = !sessionLogin;
    postText.placeholder = sessionLogin
        ? "Напиши сообщение..."
        : "Войдите, чтобы написать сообщение...";

    if (sessionLogin) {
        loggedInName.textContent = sessionLogin;
    }
}

authTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
        authMode = tab.dataset.authMode;
        authTabs.forEach((item) => {
            const isActive = item === tab;
            item.classList.toggle("is-active", isActive);
            item.setAttribute("aria-selected", String(isActive));
        });
        authSubmit.textContent = authMode === "login" ? "Войти" : "Создать профиль";
        authPassword.autocomplete = authMode === "login" ? "current-password" : "new-password";
        setAuthMessage("");
    });
});

authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const login = normalizedLogin(authLogin.value);
    const password = authPassword.value;

    if (!login || login.length < 3) {
        setAuthMessage("Логин должен содержать не менее 3 символов.");
        return;
    }

    if (!/^[a-z0-9а-я_-]+$/i.test(login)) {
        setAuthMessage("Логин может содержать буквы, цифры, _ и -.");
        return;
    }

    const accounts = readJson(accountStorageKey, {});

    try {
        if (authMode === "register") {
            if (accounts[login]) {
                setAuthMessage("Такой логин уже занят.");
                return;
            }

            const salt = crypto.getRandomValues(new Uint8Array(16));
            const saltHex = bytesToHex(salt);
            accounts[login] = {
                passwordHash: await hashPassword(password, saltHex),
                salt: saltHex
            };
            localStorage.setItem(accountStorageKey, JSON.stringify(accounts));
            sessionLogin = login;
            localStorage.setItem(sessionStorageKey, login);
            authForm.reset();
            setAuthMessage("Профиль создан.", true);
        } else {
            const account = accounts[login];
            if (!account) {
                setAuthMessage("Логин или пароль неверны.");
                return;
            }

            const passwordHash = await hashPassword(password, account.salt);
            if (passwordHash !== account.passwordHash) {
                setAuthMessage("Логин или пароль неверны.");
                return;
            }

            sessionLogin = login;
            localStorage.setItem(sessionStorageKey, login);
            authForm.reset();
        }

        renderSession();
    } catch {
        setAuthMessage("Не удалось выполнить вход. Используйте современный браузер.");
    }
});

logoutButton.addEventListener("click", () => {
    sessionLogin = null;
    localStorage.removeItem(sessionStorageKey);
    setAuthMessage("");
    renderSession();
});

function renderPosts() {
    const posts = readJson(postStorageKey, []);
    const validPosts = Array.isArray(posts) ? posts : [];
    discussionCount.textContent = `${validPosts.length} ${validPosts.length === 1 ? "сообщение" : "сообщений"}`;
    postList.replaceChildren();

    if (validPosts.length === 0) {
        const empty = document.createElement("div");
        empty.className = "discussion-empty";
        empty.textContent = "Сообщений пока нет. Начните первое обсуждение.";
        postList.append(empty);
        return;
    }

    validPosts
        .slice()
        .reverse()
        .forEach((post) => {
            if (!post || typeof post.author !== "string" || typeof post.text !== "string") {
                return;
            }

            const article = document.createElement("article");
            article.className = "discussion-post";

            const header = document.createElement("div");
            header.className = "discussion-post-header";

            const author = document.createElement("span");
            author.className = "discussion-author";
            author.textContent = post.author;

            const time = document.createElement("time");
            time.className = "discussion-time";
            time.dateTime = typeof post.createdAt === "string" ? post.createdAt : "";
            const date = new Date(post.createdAt);
            time.textContent = Number.isNaN(date.getTime())
                ? ""
                : date.toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" });

            const text = document.createElement("p");
            text.textContent = post.text;

            header.append(author, time);
            article.append(header, text);
            postList.append(article);
        });
}

postForm.addEventListener("submit", (event) => {
    event.preventDefault();

    if (!sessionLogin) {
        setPostMessage("Сначала войдите или зарегистрируйтесь.");
        return;
    }

    const text = postText.value.trim();
    if (!text) {
        setPostMessage("Введите текст сообщения.");
        return;
    }

    const posts = readJson(postStorageKey, []);
    const validPosts = Array.isArray(posts) ? posts : [];
    validPosts.push({
        author: sessionLogin,
        text,
        createdAt: new Date().toISOString()
    });
    localStorage.setItem(postStorageKey, JSON.stringify(validPosts.slice(-100)));
    postText.value = "";
    setPostMessage("Сообщение опубликовано.", true);
    renderPosts();
});

renderSession();
renderPosts();
