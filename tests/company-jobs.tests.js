import assert from 'node:assert/strict';
import * as policy from '../company-policy.js';

const position = (name, field, nextPosition, salary, requiredReputation, requiredSkills) =>
    ({ name, field, nextPosition, salary, requiredReputation, requiredSkills });
const positions = [
    position('IT Intern', 'IT', 'IT Analyst', 26, 0, { hacking: 225 }),
    position('IT Analyst', 'IT', 'IT Manager', 66, 7000, { hacking: 250 }),
    position('IT Manager', 'IT', 'Systems Administrator', 132, 35000, { hacking: 375, charisma: 275 }),
    position('Systems Administrator', 'IT', null, 410, 175000, { hacking: 475, charisma: 300 }),
    position('Business Intern', 'Business', 'Business Analyst', 46, 0, { hacking: 225, charisma: 225 }),
    position('Business Analyst', 'Business', 'Business Manager', 100, 8000, { hacking: 230, charisma: 275 }),
    position('Business Manager', 'Business', 'Operations Manager', 200, 40000, { hacking: 275, charisma: 325 }),
    position('Operations Manager', 'Business', null, 660, 200000, { hacking: 275, charisma: 450 }),
];
const input = { positions, skills: { hacking: 400, charisma: 465 }, rep: 51844, currentName: 'IT Manager' };
const select = overrides => policy.selectCompanyJob({ ...input, ...overrides });
assert.equal(select().position.name, 'Business Manager');
assert.equal(select().applyField, 'Business');
assert.equal(select().next.name, 'Operations Manager');
assert.equal(select({ currentName: 'Business Manager' }).applyField, null, 'already working the best job');
assert.equal(select({ skills: { hacking: 430, charisma: 300 } }).position.name, 'IT Manager', 'respect skill and reputation requirements');
assert.equal(select({ positions: positions.filter(p => p.name !== 'Business Intern') }).applyField, null,
    'an eligible upper position cannot be reached if the track entry is unavailable');
assert.equal(select({ rep: 35000 }).position.name, 'IT Manager', 'do not treat an unreachable promotion as an offer');
assert.equal(select({ skills: { hacking: 400, charisma: 400 } }).position.name, 'Business Manager', 'use wages to break a reputation tie');
console.log('8 company job selection checks passed');
