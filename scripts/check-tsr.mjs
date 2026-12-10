import { readFileSync } from 'node:fs';

const { numPassedTests, numFailedTests, numPendingTests, numTodoTests, numTotalTests } = JSON.parse(
  readFileSync('coverage/tests.json', 'utf8'),
);
const executed = numPassedTests + numFailedTests;
const unexecuted = numTotalTests - executed;
const rate = executed > 0 ? `${(100 * numPassedTests) / executed}%` : 'no aplicable';

console.log(`TSR: ${numPassedTests}/${executed} (${rate})`);
console.log(
  `Sin ejecutar: ${unexecuted} (omitidas: ${numPendingTests}, pendientes: ${numTodoTests})`,
);
if (
  executed === 0 ||
  numFailedTests !== 0 ||
  unexecuted !== 0 ||
  numPendingTests !== 0 ||
  numTodoTests !== 0
) {
  process.exitCode = 1;
}
