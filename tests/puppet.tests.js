import assert from 'node:assert/strict';
import { autocomplete } from '../puppet.js';

const serverNames = ['home', 'n00dles', 'foodnstuff'];
assert.deepEqual(autocomplete({ servers: serverNames }, ['run', 'puppet.js', '']), serverNames);
console.log('Puppet autocomplete returns available servers');
