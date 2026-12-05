import assert from 'node:assert/strict';
import { autocomplete } from '../work-for-factions.js';

const capturedFlags = [];
const data = { flags: schema => capturedFlags.push(schema) };
const flags = ['first', 'skip', 'o', 'desired-stats', 'desired-augs', 'no-tail-windows', 'tail-x', 'tail-y', 'tail-width', 'tail-height', 'no-focus', 'no-studying', 'pay-for-studies-threshold', 'training-stat-per-multi-threshold', 'no-coding-contracts', 'no-crime', 'no-company-work', 'bounded-background-combat', 'parallel-progression', 'crime-focus', 'fast-crimes-only', 'max-faction-invite-minutes', 'min-homicide-chance-for-kills', 'invites-only', 'prioritize-invites', 'get-invited-to-every-faction', 'karma-threshold-for-gang-invites', 'allow-active-gang-reputation', 'disable-treating-gang-as-sole-provider-of-its-augs', 'infiltrate-for-money-under', 'max-infiltration-difficulty', 'infiltration-debug', 'cross-city-background-training', 'disable-cross-city-background-training', 'no-bladeburner-check', 'singularity-confirmed'];
const suggestions = ['Aevum', 'Bachman_&_Associates', 'BitRunners', 'Blade_Industries', 'Chongqing', 'Clarke_Incorporated', 'CyberSec', 'Daedalus', 'ECorp', 'Four_Sigma', 'Fulcrum_Secret_Technologies', 'Illuminati', 'Ishima', 'KuaiGong_International', 'MegaCorp', 'NWO', 'Netburners', 'New_Tokyo', 'NiteSec', 'OmniTek_Incorporated', 'Sector-12', 'Shadows_of_Anarchy', 'Silhouette', 'Slum_Snakes', 'Speakers_for_the_Dead', 'Tetrads', 'The_Black_Hand', 'The_Covenant', 'The_Dark_Army', 'The_Syndicate', 'Tian_Di_Hui', 'Volhaven'];

assert.deepEqual(autocomplete(data, ['run', 'work-for-factions.js', '--no-focus', '']), []);
assert.deepEqual(capturedFlags[0].map(([name]) => name), flags);
assert.deepEqual(autocomplete(data, ['run', 'work-for-factions.js', '--first', '']), suggestions);
assert.deepEqual(autocomplete(data, ['run', 'work-for-factions.js', '--skip', '']), suggestions);
console.log('Faction work option schema and faction suggestions passed');
