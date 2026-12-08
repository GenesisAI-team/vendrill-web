import { readFileSync } from 'node:fs';

const { numPassedTests, numTotalTests } = JSON.parse(readFileSync('coverage/tests.json', 'utf8'));
const passed = numTotalTests > 0 && numPassedTests === numTotalTests;
console.log(`TSR: ${numPassedTests}/${numTotalTests} (${numTotalTests ? 100 * numPassedTests / numTotalTests : 0}%)`);
if (!passed) process.exitCode = 1;
