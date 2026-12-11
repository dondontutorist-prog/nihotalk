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

function setAuthMessage(message, success = false) {
    authMessage.textContent = message;
    authMessage.classList.toggle("is-success", success);
}

function setPostMessage(message, success = false) {
    postMessage.textContent = message;
    postMessage.classList.toggle("is-success", success);
}

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || "Не удалось выполнить запрос.");
    }

    return data;
}

function renderSession(login) {
    authFormWrap.hidden = Boolean(login);
    loggedIn.hidden = !login;
    postSubmit.disabled = !login;
    postText.placeholder = login
        ? "Напиши сообщение..."
        : "Войдите, чтобы написать сообщение...";

    if (login) {
        loggedInName.textContent = login;
    }
}

async function loadSession() {
    try {
        const data = await apiRequest("/api/session");
        renderSession(data.login);
    } catch (error) {
        setAuthMessage(error.message);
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
    const login = authLogin.value.trim();
    const password = authPassword.value;

    try {
        const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
        const data = await apiRequest(endpoint, {
            method: "POST",
            body: JSON.stringify({ login, password })
        });
        authForm.reset();
        setAuthMessage(authMode === "register" ? "Профиль создан." : "Вход выполнен.", true);
        renderSession(data.login);
    } catch (error) {
        setAuthMessage(error.message);
    }
});

logoutButton.addEventListener("click", async () => {
    try {
        await apiRequest("/api/auth/logout", { method: "POST", body: "{}" });
        setAuthMessage("");
        renderSession(null);
    } catch (error) {
        setAuthMessage(error.message);
    }
});

async function renderPosts() {
    try {
        const data = await apiRequest("/api/posts");
        const posts = data.posts;
        discussionCount.textContent = `${posts.length} ${posts.length === 1 ? "сообщение" : "сообщений"}`;
        postList.replaceChildren();

        if (posts.length === 0) {
            const empty = document.createElement("div");
            empty.className = "discussion-empty";
            empty.textContent = "Сообщений пока нет. Начните первое обсуждение.";
            postList.append(empty);
            return;
        }

        posts.forEach((post) => {
            const article = document.createElement("article");
            article.className = "discussion-post";

            const header = document.createElement("div");
            header.className = "discussion-post-header";

            const author = document.createElement("span");
            author.className = "discussion-author";
            author.textContent = post.author;

            const time = document.createElement("time");
            time.className = "discussion-time";
            time.dateTime = post.createdAt;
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
    } catch (error) {
        discussionCount.textContent = "Не удалось загрузить сообщения";
        postList.textContent = error.message;
    }
}

postForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    try {
        await apiRequest("/api/posts", {
            method: "POST",
            body: JSON.stringify({ text: postText.value })
        });
        postText.value = "";
        setPostMessage("Сообщение опубликовано.", true);
        await renderPosts();
    } catch (error) {
        setPostMessage(error.message);
    }
});

loadSession();
renderPosts();
