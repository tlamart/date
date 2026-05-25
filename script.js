const months = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

const days = [
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
  "Dimanche",
];

const modes = {
  unlimited: {
    duration: null,
    hideDateAfter: null,
  },
  twoMinutes: {
    duration: 2 * 60 * 1000,
    hideDateAfter: null,
  },
  hard: {
    duration: null,
    hideDateAfter: 3 * 1000,
  },
};

const menu = document.querySelector("#menu");
const stats = document.querySelector("#stats");
const dateDisplay = document.querySelector("#dateDisplay");
const dayButtons = document.querySelector("#dayButtons");
const result = document.querySelector("#result");
const endControls = document.querySelector("#endControls");
const homeButton = document.querySelector("#homeButton");
const replayButton = document.querySelector("#replayButton");
const resetButton = document.querySelector("#resetButton");
const timer = document.querySelector("#timer");
const timerFill = document.querySelector("#timerFill");
const elapsedTimeDisplay = document.querySelector("#elapsedTime");
const score = document.querySelector("#score");

const minimumYear = 1700;
const maximumYear = 2099;
const nextRoundDelay = 450;

let currentAnswer = "";
let currentMode = "unlimited";
let correctAnswers = 0;
let wrongAnswers = 0;
let shouldResetStreak = false;
let timerStart = 0;
let timerInterval = 0;
let elapsedTime = 0;
let roundStartElapsedTime = 0;
let nextRoundTimeout = 0;
let hideDateTimeout = 0;

function isLeapYear(year) {
  return year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0);
}

function daysInMonth(year, monthIndex) {
  const monthLengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (monthIndex === 1 && isLeapYear(year)) {
    return 29;
  }
  return monthLengths[monthIndex];
}

function getWeekdayName(year, monthIndex, day) {
  const month = monthIndex + 1;
  const adjustment = Math.floor((14 - month) / 12);
  const adjustedYear = year + 4800 - adjustment;
  const adjustedMonth = month + 12 * adjustment - 3;
  const julianDayNumber =
    day +
    Math.floor((153 * adjustedMonth + 2) / 5) +
    365 * adjustedYear +
    Math.floor(adjustedYear / 4) -
    Math.floor(adjustedYear / 100) +
    Math.floor(adjustedYear / 400) -
    32045;

  return days[julianDayNumber % 7];
}

function formatYear(year) {
  return String(year).padStart(4, "0");
}

function makeRandomDate() {
  const year =
    Math.floor(Math.random() * (maximumYear - minimumYear + 1)) + minimumYear;
  const monthIndex = Math.floor(Math.random() * 12);
  const day = Math.floor(Math.random() * daysInMonth(year, monthIndex)) + 1;

  return {
    day,
    monthIndex,
    year,
    label: `${day} ${months[monthIndex]} ${formatYear(year)}`,
  };
}

function formatElapsedTime(milliseconds) {
  return `${(milliseconds / 1000).toFixed(1)}s`;
}

function isTimedMode() {
  return modes[currentMode].duration !== null;
}

function updateTimer() {
  if (isTimedMode()) {
    const duration = modes[currentMode].duration;
    const remainingTime = duration - (Date.now() - timerStart);
    const progress = Math.max(0, remainingTime / duration);

    timerFill.style.transform = `scaleX(${progress})`;

    if (remainingTime <= 0) {
      finishTimedMode();
    }
    return;
  }

  elapsedTimeDisplay.textContent = formatElapsedTime(Date.now() - timerStart);
  timerFill.style.transform = "scaleX(1)";
}

function updateScore() {
  if (isTimedMode()) {
    score.textContent = `Correct: ${correctAnswers} · Wrong: ${wrongAnswers}`;
    return;
  }

  score.textContent = `Good answers: ${correctAnswers}`;
}

function startTimer(resetElapsedTime = false) {
  clearInterval(timerInterval);
  if (resetElapsedTime) {
    elapsedTime = 0;
  }
  timerStart = Date.now() - elapsedTime;
  updateTimer();
  timerInterval = setInterval(updateTimer, 100);
}

function startTimedTimer() {
  clearInterval(timerInterval);
  timerStart = Date.now();
  updateTimer();
  timerInterval = setInterval(updateTimer, 100);
}

function stopTimer() {
  clearInterval(timerInterval);
  elapsedTime = Date.now() - timerStart;
  updateTimer();
}

function resetButtons() {
  document.querySelectorAll(".day-button").forEach((button) => {
    button.disabled = false;
    button.classList.remove("correct", "incorrect");
  });
}

function clearDateHide() {
  clearTimeout(hideDateTimeout);
  dateDisplay.classList.remove("date-hidden");
}

function disableButtons() {
  document.querySelectorAll(".day-button").forEach((button) => {
    button.disabled = true;
  });
}

function showGame() {
  menu.classList.add("hidden");
  stats.classList.remove("hidden");
  dateDisplay.classList.remove("hidden");
  dayButtons.classList.remove("hidden");
}

function showMenu() {
  clearInterval(timerInterval);
  clearTimeout(nextRoundTimeout);
  clearDateHide();
  menu.classList.remove("hidden");
  stats.classList.add("hidden");
  dateDisplay.classList.add("hidden");
  dayButtons.classList.add("hidden");
  endControls.classList.add("hidden");
  elapsedTimeDisplay.classList.add("hidden");
  result.textContent = "";
  result.className = "result";
}

function prepareDate() {
  clearDateHide();
  const date = makeRandomDate();
  currentAnswer = getWeekdayName(date.year, date.monthIndex, date.day);

  dateDisplay.textContent = date.label;
  result.textContent = "";
  result.className = "result";
  endControls.classList.add("hidden");
  resetButton.classList.remove("hidden");
  resetButtons();

  if (modes[currentMode].hideDateAfter !== null) {
    hideDateTimeout = setTimeout(() => {
      dateDisplay.classList.add("date-hidden");
    }, modes[currentMode].hideDateAfter);
  }
}

function startUnlimitedRound() {
  showGame();
  timer.classList.add("hidden");
  elapsedTimeDisplay.classList.add("hidden");

  if (shouldResetStreak) {
    correctAnswers = 0;
    shouldResetStreak = false;
    updateScore();
    startTimer(true);
  } else {
    startTimer();
  }

  roundStartElapsedTime = elapsedTime;
  prepareDate();
}

function startTimedRound() {
  if (Date.now() - timerStart >= modes[currentMode].duration) {
    finishTimedMode();
    return;
  }

  prepareDate();
}

function startMode(modeName) {
  currentMode = modeName;
  correctAnswers = 0;
  wrongAnswers = 0;
  shouldResetStreak = false;
  elapsedTime = 0;
  clearTimeout(nextRoundTimeout);
  showGame();
  updateScore();

  if (isTimedMode()) {
    timer.classList.remove("hidden");
    elapsedTimeDisplay.classList.add("hidden");
    startTimedTimer();
    startTimedRound();
    return;
  }

  startUnlimitedRound();
}

function finishTimedMode() {
  clearInterval(timerInterval);
  clearTimeout(nextRoundTimeout);
  clearDateHide();
  timerFill.style.transform = "scaleX(0)";
  result.textContent = "Time's up";
  result.className = "result";
  disableButtons();
  replayButton.classList.add("hidden");
  endControls.classList.remove("hidden");
}

function markAnswer(selectedButton, isCorrect) {
  document.querySelectorAll(".day-button").forEach((button) => {
    button.disabled = true;
    if (button.dataset.day === currentAnswer) {
      button.classList.add("correct");
    }
  });

  if (isCorrect) {
    correctAnswers += 1;
    result.textContent = "Correct";
    result.classList.add("success");
  } else {
    wrongAnswers += 1;
    selectedButton.classList.add("incorrect");
    result.textContent = "Wrong";
    result.classList.add("error");
  }

  updateScore();
}

function handleUnlimitedGuess(selectedButton, isCorrect) {
  clearDateHide();
  stopTimer();
  markAnswer(selectedButton, isCorrect);

  if (!isCorrect) {
    elapsedTime = roundStartElapsedTime;
    elapsedTimeDisplay.textContent = formatElapsedTime(elapsedTime);
    shouldResetStreak = true;
  }

  elapsedTimeDisplay.classList.remove("hidden");
  replayButton.classList.toggle("hidden", !isCorrect);
  resetButton.classList.toggle("hidden", isCorrect);
  endControls.classList.remove("hidden");
}

function handleTimedGuess(selectedButton, isCorrect) {
  clearDateHide();
  markAnswer(selectedButton, isCorrect);

  nextRoundTimeout = setTimeout(() => {
    startTimedRound();
  }, nextRoundDelay);
}

function handleGuess(event) {
  const selectedButton = event.currentTarget;
  const selectedDay = selectedButton.dataset.day;
  const isCorrect = selectedDay === currentAnswer;

  if (isTimedMode()) {
    handleTimedGuess(selectedButton, isCorrect);
    return;
  }

  handleUnlimitedGuess(selectedButton, isCorrect);
}

function createButtons() {
  days.forEach((day) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "day-button";
    button.dataset.day = day;
    button.textContent = day;
    button.addEventListener("click", handleGuess);
    dayButtons.append(button);
  });
}

document.querySelectorAll(".mode-button").forEach((button) => {
  button.addEventListener("click", () => {
    startMode(button.dataset.mode);
  });
});

homeButton.addEventListener("click", showMenu);
replayButton.addEventListener("click", startUnlimitedRound);
resetButton.addEventListener("click", () => {
  startMode(currentMode);
});

createButtons();
updateScore();
