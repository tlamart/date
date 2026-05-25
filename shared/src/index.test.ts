import assert from "node:assert/strict";
import test from "node:test";
import {
  applyAnswer,
  chooseBestGuess,
  createRoomCode,
  createSeededRandom,
  daysInMonth,
  formatCorrectRatio,
  getCorrectRatio,
  getWeekdayName,
  isLeapYear,
  makeDateChallenge,
  makeRandomDate,
} from "./index";

test("calculates leap years by Gregorian rules", () => {
  assert.equal(isLeapYear(2000), true);
  assert.equal(isLeapYear(1900), false);
  assert.equal(isLeapYear(2024), true);
  assert.equal(isLeapYear(2023), false);
});

test("uses leap years for February length", () => {
  assert.equal(daysInMonth(2024, 1), 29);
  assert.equal(daysInMonth(2023, 1), 28);
  assert.equal(daysInMonth(2026, 0), 31);
});

test("returns expected weekday names", () => {
  assert.equal(getWeekdayName(2026, 4, 25), "Lundi");
  assert.equal(getWeekdayName(2000, 0, 1), "Samedi");
  assert.equal(getWeekdayName(1970, 0, 1), "Jeudi");
});

test("seeded random date generation is deterministic", () => {
  const first = makeDateChallenge("same-seed");
  const second = makeDateChallenge("same-seed");
  const other = makeDateChallenge("other-seed");

  assert.deepEqual(first, second);
  assert.notDeepEqual(first.date, other.date);
});

test("seeded random values stay in the Math.random range", () => {
  const random = createSeededRandom("range-seed");

  for (let index = 0; index < 20; index += 1) {
    const value = random();
    assert.equal(value >= 0, true);
    assert.equal(value < 1, true);
  }
});

test("makeRandomDate respects the supported date range", () => {
  const date = makeRandomDate(createSeededRandom("date-range"));

  assert.equal(date.year >= 1700, true);
  assert.equal(date.year <= 2099, true);
  assert.equal(date.monthIndex >= 0, true);
  assert.equal(date.monthIndex <= 11, true);
  assert.equal(date.day >= 1, true);
  assert.equal(date.day <= daysInMonth(date.year, date.monthIndex), true);
});

test("room code generation uses four readable characters", () => {
  const code = createRoomCode(() => 0);

  assert.equal(code, "AAAA");
  assert.match(code, /^[A-Z2-9]{4}$/);
});

test("score helpers update and format answer ratios", () => {
  let score = {
    correctAnswers: 0,
    wrongAnswers: 0,
  };

  assert.equal(getCorrectRatio(score), 0);
  assert.equal(formatCorrectRatio(score), "0%");

  score = applyAnswer(score, true);
  score = applyAnswer(score, false);
  score = applyAnswer(score, true);

  assert.deepEqual(score, {
    correctAnswers: 2,
    wrongAnswers: 1,
  });
  assert.equal(getCorrectRatio(score), 2 / 3);
  assert.equal(formatCorrectRatio(score), "67%");
});

test("best guess helper keeps the fastest guess", () => {
  const first = chooseBestGuess(null, {
    elapsedTime: 1200,
    dateLabel: "1 janvier 2000",
  });
  const slower = chooseBestGuess(first, {
    elapsedTime: 1500,
    dateLabel: "2 janvier 2000",
  });
  const faster = chooseBestGuess(slower, {
    elapsedTime: 800,
    dateLabel: "3 janvier 2000",
  });

  assert.deepEqual(slower, first);
  assert.deepEqual(faster, {
    elapsedTime: 800,
    dateLabel: "3 janvier 2000",
  });
});
