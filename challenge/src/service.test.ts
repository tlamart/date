import assert from "node:assert/strict";
import test from "node:test";
import { buildDailyQuestions, isValidDailyQuestionCount } from "./service";

test("accepts daily counts from 1 through 20", () => {
  assert.equal(isValidDailyQuestionCount(1), true);
  assert.equal(isValidDailyQuestionCount(20), true);
  assert.equal(isValidDailyQuestionCount(0), false);
  assert.equal(isValidDailyQuestionCount(21), false);
  assert.equal(isValidDailyQuestionCount(2.5), false);
});

test("builds deterministic daily questions with dynamic lengths", () => {
  assert.equal(buildDailyQuestions("daily", 1).length, 1);
  assert.equal(buildDailyQuestions("daily", 20).length, 20);
  assert.deepEqual(buildDailyQuestions("daily", 7), buildDailyQuestions("daily", 7));
  assert.throws(() => buildDailyQuestions("daily", 0), RangeError);
});
