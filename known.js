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
    const words = getKnownWords();
    knownWordList.replaceChildren();
    knownCount.textContent = `Всего отмечено: ${words.length}`;
    knownEmpty.hidden = words.length > 0;
    knownWordList.hidden = words.length === 0;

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

renderKnownWords();
