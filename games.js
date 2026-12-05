const gameVocabulary = window.nihongoVocabulary;

if (!gameVocabulary) {
    throw new Error("Словарь не загружен: подключите nihonjin.js перед games.js.");
}

const knownWordStorageKey = "nihongo-known-words";
const storedKnownWords = JSON.parse(localStorage.getItem(knownWordStorageKey) || "[]");

if (!Array.isArray(storedKnownWords) || storedKnownWords.some((key) => typeof key !== "string")) {
    throw new Error("Список знакомых слов повреждён. Очистите данные сайта и перезагрузите страницу.");
}

const knownWordKeys = new Set(storedKnownWords);
const categoryNames = {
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

function getWords(categoryKey) {
    const categories = categoryKey === "all" ? Object.keys(gameVocabulary) : [categoryKey];

    return categories
        .flatMap((key) =>
            gameVocabulary[key].words.map(([kanji, kana, romaji, translation]) => ({
                kanji,
                kana,
                romaji,
                translation,
                category: categoryNames[key]
            }))
        )
        .filter((word) => !knownWordKeys.has(getWordKey(word)));
}

function getWordKey(word) {
    return `${word.kanji}|${word.kana}`;
}

function markWordKnown(word) {
    knownWordKeys.add(getWordKey(word));
    localStorage.setItem(knownWordStorageKey, JSON.stringify([...knownWordKeys]));
}

function shuffle(items) {
    const shuffled = [...items];

    for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const otherIndex = Math.floor(Math.random() * (index + 1));
        [shuffled[index], shuffled[otherIndex]] = [shuffled[otherIndex], shuffled[index]];
    }

    return shuffled;
}

const quizCategory = document.querySelector("#quiz-category");
const quizQuestionCount = document.querySelector("#quiz-question-count");
const quizIntro = document.querySelector("#quiz-intro");
const quizPlay = document.querySelector("#quiz-play");
const quizResult = document.querySelector("#quiz-result");
const quizEmpty = document.querySelector("#quiz-empty");
const quizStart = document.querySelector("#quiz-start");
const quizRestart = document.querySelector("#quiz-restart");
const quizNext = document.querySelector("#quiz-next");
const quizKnow = document.querySelector("#quiz-know");
const quizProgress = document.querySelector("#quiz-progress");
const quizScore = document.querySelector("#quiz-score");
const quizWord = document.querySelector("#quiz-word");
const quizReading = document.querySelector("#quiz-reading");
const quizOptions = document.querySelector("#quiz-options");
const quizFeedback = document.querySelector("#quiz-feedback");
const quizResultScore = document.querySelector("#quiz-result-score");

const quizState = {
    deck: [],
    index: 0,
    score: 0,
    answered: false
};

function createQuizDeck(categoryKey, questionCount) {
    const words = getWords(categoryKey);
    const deck = [];

    if (words.length === 0) {
        return deck;
    }

    while (deck.length < questionCount) {
        deck.push(...shuffle(words).slice(0, questionCount - deck.length));
    }

    return deck;
}

function startQuiz() {
    quizState.deck = createQuizDeck(quizCategory.value, Number(quizQuestionCount.value));
    quizState.index = 0;
    quizState.score = 0;
    quizState.answered = false;
    if (quizState.deck.length === 0) {
        quizIntro.hidden = false;
        quizPlay.hidden = true;
        quizResult.hidden = true;
        updateQuizAvailability();
        return;
    }

    quizIntro.hidden = true;
    quizResult.hidden = true;
    quizPlay.hidden = false;
    renderQuestion();
}

function renderQuestion() {
    const word = quizState.deck[quizState.index];
    const alternatives = shuffle(
        getWords("all")
            .filter((item) => item.translation !== word.translation)
            .map((item) => item.translation)
            .filter((translation, index, translations) => translations.indexOf(translation) === index)
    ).slice(0, 3);
    const answers = shuffle([...alternatives, word.translation]);

    quizState.answered = false;
    quizProgress.textContent = `Вопрос ${quizState.index + 1} из ${quizState.deck.length}`;
    quizScore.textContent = `Счёт: ${quizState.score}`;
    quizWord.textContent = word.kanji;
    quizReading.textContent = word.kana === word.kanji ? word.romaji : `${word.kana} · ${word.romaji}`;
    quizFeedback.textContent = "";
    quizNext.hidden = true;
    quizKnow.disabled = false;
    quizOptions.replaceChildren();

    answers.forEach((answer) => {
        const button = document.createElement("button");
        button.className = "quiz-option";
        button.type = "button";
        button.textContent = answer;
        button.addEventListener("click", () => selectAnswer(button, answer, word.translation));
        quizOptions.append(button);
    });
}

function selectAnswer(selectedButton, answer, correctAnswer) {
    if (quizState.answered) {
        return;
    }

    quizState.answered = true;
    quizKnow.disabled = true;
    const options = quizOptions.querySelectorAll(".quiz-option");
    options.forEach((button) => {
        button.disabled = true;
        if (button.textContent === correctAnswer) {
            button.classList.add("is-correct");
        }
    });

    if (answer === correctAnswer) {
        quizState.score += 1;
        quizFeedback.textContent = "Верно! Отличная работа.";
        quizFeedback.className = "quiz-feedback is-success";
    } else {
        selectedButton.classList.add("is-incorrect");
        quizFeedback.textContent = `Правильный ответ: ${correctAnswer}`;
        quizFeedback.className = "quiz-feedback is-error";
    }

    quizScore.textContent = `Счёт: ${quizState.score}`;
    quizNext.hidden = false;
}

function advanceQuiz() {
    if (quizState.index + 1 === quizState.deck.length) {
        quizPlay.hidden = true;
        quizResult.hidden = false;
        quizResultScore.textContent = `Правильных ответов: ${quizState.score} из ${quizState.deck.length}`;
        return;
    }

    quizState.index += 1;
    renderQuestion();
}

function updateQuizAvailability() {
    const hasWords = getWords(quizCategory.value).length > 0;
    quizEmpty.hidden = hasWords;
    quizStart.disabled = !hasWords;
}

function markQuizWordKnown() {
    if (quizState.answered) {
        return;
    }

    markWordKnown(quizState.deck[quizState.index]);
    quizState.score += 1;
    const completedQuestions = quizState.index + 1;
    const remainingQuestions = Number(quizQuestionCount.value) - completedQuestions;
    quizState.deck = quizState.deck.slice(0, completedQuestions).concat(
        createQuizDeck(quizCategory.value, remainingQuestions)
    );
    advanceQuiz();
}

quizStart.addEventListener("click", startQuiz);
quizRestart.addEventListener("click", startQuiz);
quizNext.addEventListener("click", advanceQuiz);
quizKnow.addEventListener("click", markQuizWordKnown);
quizCategory.addEventListener("change", updateQuizAvailability);
updateQuizAvailability();

const flashcardCategory = document.querySelector("#flashcard-category");
const flashcard = document.querySelector("#flashcard");
const flashcardFront = document.querySelector("#flashcard-front");
const flashcardKanji = document.querySelector("#flashcard-kanji");
const flashcardKana = document.querySelector("#flashcard-kana");
const flashcardBack = document.querySelector("#flashcard-back");
const flashcardHint = document.querySelector("#flashcard-hint");
const flashcardProgress = document.querySelector("#flashcard-progress");
const flashcardPrevious = document.querySelector("#flashcard-prev");
const flashcardNext = document.querySelector("#flashcard-next");
const flashcardKnow = document.querySelector("#flashcard-know");
const flashcardEmpty = document.querySelector("#flashcard-empty");
const flashcardControls = document.querySelector("#flashcard-controls");
let flashcardDeck = [];
let flashcardIndex = 0;
let flashcardFlipped = false;

function renderFlashcard() {
    const word = flashcardDeck[flashcardIndex];
    flashcardKanji.textContent = word.kanji;
    flashcardKana.textContent = word.kana;
    flashcardKana.hidden = word.kana === word.kanji;
    flashcardBack.textContent = `${word.translation}\n${word.romaji}`;
    flashcardProgress.textContent = `Карточка ${flashcardIndex + 1} из ${flashcardDeck.length} · ${word.category}`;
    flashcardHint.textContent = flashcardFlipped ? "Нажми, чтобы вернуться к слову" : "Нажми, чтобы увидеть перевод";
    flashcardFront.hidden = flashcardFlipped;
    flashcardBack.hidden = !flashcardFlipped;
    flashcard.setAttribute("aria-pressed", String(flashcardFlipped));
    flashcard.setAttribute("aria-label", flashcardFlipped ? "Показан перевод. Нажми, чтобы увидеть слово" : "Показать перевод");
}

function resetFlashcards() {
    flashcardDeck = shuffle(getWords(flashcardCategory.value));
    flashcardIndex = 0;
    flashcardFlipped = false;
    const hasWords = flashcardDeck.length > 0;
    flashcard.hidden = !hasWords;
    flashcardProgress.hidden = !hasWords;
    flashcardKnow.hidden = !hasWords;
    flashcardControls.hidden = !hasWords;
    flashcardEmpty.hidden = hasWords;

    if (!hasWords) {
        return;
    }

    renderFlashcard();
}

function markFlashcardKnown() {
    markWordKnown(flashcardDeck[flashcardIndex]);
    resetFlashcards();
}

flashcardCategory.addEventListener("change", resetFlashcards);
flashcardKnow.addEventListener("click", markFlashcardKnown);
flashcard.addEventListener("click", () => {
    flashcardFlipped = !flashcardFlipped;
    renderFlashcard();
});
flashcardPrevious.addEventListener("click", () => {
    flashcardIndex = (flashcardIndex - 1 + flashcardDeck.length) % flashcardDeck.length;
    flashcardFlipped = false;
    renderFlashcard();
});
flashcardNext.addEventListener("click", () => {
    flashcardIndex = (flashcardIndex + 1) % flashcardDeck.length;
    flashcardFlipped = false;
    renderFlashcard();
});

resetFlashcards();
