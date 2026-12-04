import assert from 'node:assert/strict';
import {
    companyInviteHackRequirement,
    shouldDeferCompanyFaction,
    shouldDeferNetburners,
    shouldDeferSilhouette,
} from '../faction-invitation-policy.js';

const jobs = [
    { name: 'IT', reqHck: [225], reqCha: [0] },
    { name: 'Software', reqHck: [225, 275, 475, 625, 725, 725, 825, 975], reqCha: [0, 0, 275, 375, 475, 475, 625, 725] },
];
const companyConfigs = [{ name: 'NWO', statModifier: 25 }, { name: 'Fulcrum Secret Technologies' }];
const player = (hacking, charisma = 0, factions = []) => ({ factions, skills: { hacking, charisma } });

assert.equal(shouldDeferSilhouette(player(899, 1000), false, jobs, companyConfigs, 100), true,
    'Silhouette is deferred below the maximum company hacking requirement minus the 100-level margin');
assert.equal(shouldDeferSilhouette(player(900, 650), false, jobs, companyConfigs, 100), false,
    'Silhouette remains eligible at both inclusive skill boundaries');
assert.equal(shouldDeferSilhouette(player(1500, 1000), true, jobs, companyConfigs, 100), true,
    'no-company-work defers an unjoined Silhouette invite even with high skills');
assert.equal(shouldDeferSilhouette(player(0, 0, ['Silhouette']), true, jobs, companyConfigs, 100), false,
    'an existing Silhouette membership bypasses invitation deferral');

assert.equal(shouldDeferNetburners(player(79), 80), true, 'Netburners is deferred one hacking level below its requirement');
assert.equal(shouldDeferNetburners(player(80), 80), false, 'Netburners is eligible exactly at its requirement');
assert.equal(shouldDeferNetburners(player(0, 0, ['Netburners']), 80), false, 'an existing Netburners membership bypasses deferral');

assert.equal(companyInviteHackRequirement('NWO', jobs, companyConfigs), 250,
    'company invite hacking requirement includes the company stat modifier');
assert.equal(companyInviteHackRequirement('Fulcrum Secret Technologies', jobs, companyConfigs), 225,
    'Fulcrum uses the base IT requirement when it has no stat modifier');
assert.equal(shouldDeferCompanyFaction(player(249), 'NWO', 250, false, false, 0), true,
    'company invites are deferred below their hacking requirement');
assert.equal(shouldDeferCompanyFaction(player(250), 'NWO', 250, false, false, 0), false,
    'company invites are eligible exactly at their hacking requirement');
assert.equal(shouldDeferCompanyFaction(player(500), 'NWO', 250, true, false, 0), true,
    'no-company-work defers an unjoined company faction');
assert.equal(shouldDeferCompanyFaction(player(299), 'Fulcrum Secret Technologies', 225, false, true, 300), true,
    'Daedalus victory priority applies the additional Fulcrum hacking gate');
assert.equal(shouldDeferCompanyFaction(player(300), 'Fulcrum Secret Technologies', 225, false, true, 300), false,
    'Fulcrum becomes eligible at the additional hacking gate');
assert.equal(shouldDeferCompanyFaction(player(0, 0, ['NWO']), 'NWO', 250, true, false, 0), false,
    'existing company faction membership bypasses invitation deferral');

console.log('14 faction invitation policy checks passed');
