const authFormWrap = document.querySelector("#auth-form-wrap");
const authForm = document.querySelector("#auth-form");
const authEmail = document.querySelector("#auth-email");
const authDisplayNameField = document.querySelector("#auth-display-name-field");
const authDisplayName = document.querySelector("#auth-display-name");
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

if (!window.supabase || !window.nihongoSupabaseConfig) {
    throw new Error("Supabase не настроен: проверьте supabase-config.js и подключение библиотеки.");
}

const supabaseClient = window.supabase.createClient(
    window.nihongoSupabaseConfig.url,
    window.nihongoSupabaseConfig.publishableKey
);
let authMode = "login";

function setAuthMessage(message, success = false) {
    authMessage.textContent = message;
    authMessage.classList.toggle("is-success", success);
}

function setPostMessage(message, success = false) {
    postMessage.textContent = message;
    postMessage.classList.toggle("is-success", success);
}

function getDisplayName(user) {
    return user.user_metadata?.display_name || user.email?.split("@")[0] || "Участник";
}

function renderSession(user) {
    const isLoggedIn = Boolean(user);
    authFormWrap.hidden = isLoggedIn;
    loggedIn.hidden = !isLoggedIn;
    postSubmit.disabled = !isLoggedIn;
    postText.placeholder = isLoggedIn
        ? "Напиши сообщение..."
        : "Войдите, чтобы написать сообщение...";

    if (user) {
        loggedInName.textContent = getDisplayName(user);
    }
}

function setAuthMode(mode) {
    authMode = mode;
    authTabs.forEach((tab) => {
        const isActive = tab.dataset.authMode === mode;
        tab.classList.toggle("is-active", isActive);
        tab.setAttribute("aria-selected", String(isActive));
    });

    const isRegister = mode === "register";
    authDisplayNameField.hidden = !isRegister;
    authDisplayName.required = isRegister;
    authSubmit.textContent = isRegister ? "Создать профиль" : "Войти";
    authPassword.autocomplete = isRegister ? "new-password" : "current-password";
    setAuthMessage("");
}

authTabs.forEach((tab) => {
    tab.addEventListener("click", () => setAuthMode(tab.dataset.authMode));
});

authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    authSubmit.disabled = true;

    try {
        const email = authEmail.value.trim();
        const password = authPassword.value;

        if (authMode === "register") {
            const displayName = authDisplayName.value.trim();
            if (displayName.length < 3 || !/^[a-z0-9а-я_-]+$/i.test(displayName)) {
                throw new Error("Имя должно содержать от 3 символов: буквы, цифры, _ или -.");
            }

            const { data, error } = await supabaseClient.auth.signUp({
                email,
                password,
                options: {
                    data: { display_name: displayName.toLowerCase() }
                }
            });
            if (error) {
                throw error;
            }

            authForm.reset();
            if (data.session) {
                renderSession(data.session.user);
                setAuthMessage("Профиль создан.", true);
            } else {
                setAuthMessage("Проверь почту и подтверди адрес, затем войди.");
            }
        } else {
            const { data, error } = await supabaseClient.auth.signInWithPassword({
                email,
                password
            });
            if (error) {
                throw error;
            }

            authForm.reset();
            renderSession(data.user);
            setAuthMessage("Вход выполнен.", true);
        }
    } catch (error) {
        setAuthMessage(error.message || "Не удалось выполнить вход.");
    } finally {
        authSubmit.disabled = false;
    }
});

logoutButton.addEventListener("click", async () => {
    try {
        const { error } = await supabaseClient.auth.signOut();
        if (error) {
            throw error;
        }
        setAuthMessage("");
        renderSession(null);
    } catch (error) {
        setAuthMessage(error.message || "Не удалось выйти из аккаунта.");
    }
});

async function loadSession() {
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) {
        setAuthMessage(error.message);
        return;
    }
    renderSession(data.session?.user || null);
}

async function renderPosts() {
    const { data, error } = await supabaseClient
        .from("discussion_posts")
        .select("id, author, content, created_at")
        .order("created_at", { ascending: false })
        .limit(100);

    if (error) {
        discussionCount.textContent = "Не удалось загрузить сообщения";
        postList.textContent = error.code === "PGRST205"
            ? "Таблица обсуждений не создана. Выполните supabase/schema.sql в Supabase → SQL Editor."
            : error.message;
        return;
    }

    discussionCount.textContent = `${data.length} ${data.length === 1 ? "сообщение" : "сообщений"}`;
    postList.replaceChildren();

    if (data.length === 0) {
        const empty = document.createElement("div");
        empty.className = "discussion-empty";
        empty.textContent = "Сообщений пока нет. Начните первое обсуждение.";
        postList.append(empty);
        return;
    }

    data.forEach((post) => {
        const article = document.createElement("article");
        article.className = "discussion-post";

        const header = document.createElement("div");
        header.className = "discussion-post-header";

        const author = document.createElement("span");
        author.className = "discussion-author";
        author.textContent = post.author;

        const time = document.createElement("time");
        time.className = "discussion-time";
        time.dateTime = post.created_at;
        const date = new Date(post.created_at);
        time.textContent = Number.isNaN(date.getTime())
            ? ""
            : date.toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" });

        const text = document.createElement("p");
        text.textContent = post.content;

        header.append(author, time);
        article.append(header, text);
        postList.append(article);
    });
}

postForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    postSubmit.disabled = true;

    try {
        const { data, error: sessionError } = await supabaseClient.auth.getUser();
        if (sessionError) {
            throw sessionError;
        }
        if (!data.user) {
            throw new Error("Сначала войдите или зарегистрируйтесь.");
        }

        const content = postText.value.trim();
        if (!content) {
            throw new Error("Введите текст сообщения.");
        }

        const { error } = await supabaseClient.from("discussion_posts").insert({
            user_id: data.user.id,
            author: getDisplayName(data.user),
            content
        });
        if (error) {
            throw error;
        }

        postText.value = "";
        setPostMessage("Сообщение опубликовано.", true);
        await renderPosts();
    } catch (error) {
        setPostMessage(error.message || "Не удалось опубликовать сообщение.");
    } finally {
        postSubmit.disabled = false;
    }
});

supabaseClient.auth.onAuthStateChange((_event, session) => {
    renderSession(session?.user || null);
});

setAuthMode("login");
loadSession();
renderPosts();
