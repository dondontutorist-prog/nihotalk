const knownPageVocabulary = window.nihongoVocabulary;

if (!knownPageVocabulary) {
    throw new Error("Словарь не загружен: подключите nihonjin.js перед known.js.");
}

const knownPageStorageKey = "nihongo-known-words";
const knownPageStoredKeys = JSON.parse(localStorage.getItem(knownPageStorageKey) || "[]");

if (!Array.isArray(knownPageStoredKeys) || knownPageStoredKeys.some((key) => typeof key !== "string")) {
    throw new Error("Список знакомых слов повреждён. Очистите данные сайта и перезагрузите страницу.");
}

const knownPageKeys = new Set(knownPageStoredKeys);
const knownPageCategories = {
    verbs: "Глаголы",
    adjectives: "Прилагательные",
    nouns: "Существительные",
    adverbs: "Наречия",
    pronouns: "Местоимения",
    particles: "Частицы",
    hiragana: "Хирагана",
    katakana: "Катакана",
    "kanji-n5": "Кандзи N5"
};
const knownWordList = document.querySelector("#known-word-list");
const knownCount = document.querySelector("#known-count");
const knownEmpty = document.querySelector("#known-empty");
const knownEmptyTitle = document.querySelector("#known-empty-title");
const knownEmptyDescription = document.querySelector("#known-empty-description");
const knownEmptyAction = document.querySelector("#known-empty-action");
const knownSearchInput = document.querySelector("#known-search-input");

function getKnownWordKey(word) {
    return `${word.kanji}|${word.kana}`;
}

function getKnownWords() {
    const wordsByKey = new Map();

    Object.entries(knownPageVocabulary).forEach(([categoryKey, category]) => {
        category.words.forEach(([kanji, kana, romaji, translation]) => {
            const word = { kanji, kana, romaji, translation };
            const wordKey = getKnownWordKey(word);

            if (!knownPageKeys.has(wordKey)) {
                return;
            }

            const existing = wordsByKey.get(wordKey);
            if (existing) {
                existing.categories.add(knownPageCategories[categoryKey]);
            } else {
                wordsByKey.set(wordKey, {
                    ...word,
                    key: wordKey,
                    categories: new Set([knownPageCategories[categoryKey]])
                });
            }
        });
    });

    return [...wordsByKey.values()];
}

function renderKnownWords() {
    const allWords = getKnownWords();
    const query = knownSearchInput.value.trim().toLocaleLowerCase("ru");
    const words = query
        ? allWords.filter((word) => {
            const searchableText = [
                word.kanji,
                word.kana,
                word.romaji,
                word.translation,
                [...word.categories].join(" ")
            ].join(" ").toLocaleLowerCase("ru");

            return searchableText.includes(query);
        })
        : allWords;

    knownWordList.replaceChildren();
    knownCount.textContent = query
        ? `Найдено: ${words.length} из ${allWords.length}`
        : `Всего отмечено: ${allWords.length}`;

    const isEmpty = words.length === 0;
    knownEmpty.hidden = !isEmpty;
    knownWordList.hidden = isEmpty;

    if (isEmpty) {
        if (allWords.length === 0) {
            knownEmptyTitle.textContent = "Пока здесь пусто";
            knownEmptyDescription.textContent = "Отмечай слова кнопкой «Знаю» в карточках или викторине — они появятся здесь.";
            knownEmptyAction.hidden = false;
            knownEmptyAction.innerHTML = 'Открыть игры <span aria-hidden="true">→</span>';
            knownEmptyAction.setAttribute("href", "games.html");
        } else {
            knownEmptyTitle.textContent = "Ничего не найдено";
            knownEmptyDescription.textContent = "Попробуй изменить запрос или очистить поиск.";
            knownEmptyAction.hidden = true;
        }
    }

    words.forEach((word) => {
        const card = document.createElement("article");
        card.className = "known-word-card";

        const japanese = document.createElement("div");
        japanese.className = "known-word-japanese";

        const mainForm = document.createElement("span");
        mainForm.className = "known-word-main-form";
        mainForm.textContent = word.kanji;
        japanese.append(mainForm);

        if (word.kana !== word.kanji) {
            const reading = document.createElement("span");
            reading.className = "known-word-reading";
            reading.textContent = word.kana;
            japanese.append(reading);
        }

        const details = document.createElement("div");
        details.className = "known-word-details";

        const translation = document.createElement("span");
        translation.className = "known-word-translation";
        translation.textContent = word.translation;

        const pronunciation = document.createElement("span");
        pronunciation.className = "known-word-romaji";
        pronunciation.textContent = word.romaji;
        details.append(translation, pronunciation);

        const categories = document.createElement("span");
        categories.className = "known-word-category";
        categories.textContent = [...word.categories].join(" · ");

        const restoreButton = document.createElement("button");
        restoreButton.className = "button button-secondary known-word-restore";
        restoreButton.type = "button";
        restoreButton.textContent = "Вернуть в обучение";
        restoreButton.addEventListener("click", () => {
            knownPageKeys.delete(word.key);
            localStorage.setItem(knownPageStorageKey, JSON.stringify([...knownPageKeys]));
            renderKnownWords();
        });

        card.append(japanese, details, categories, restoreButton);
        knownWordList.append(card);
    });
}

knownSearchInput.addEventListener("input", renderKnownWords);
renderKnownWords();
