import { evaluateEarlyCycle } from "../early-cycle-policy.js";

const cases = [
  [
    "no batch",
    0,
    0,
    120,
    false,
    "normal",
    null
  ],
  [
    "NF excluded by caller",
    0,
    0,
    35,
    false,
    "normal",
    null
  ],
  [
    "one not enough",
    0,
    1,
    90,
    false,
    "normal",
    null
  ],
  [
    "four before threshold",
    0,
    4,
    9,
    false,
    "normal",
    null
  ],
  [
    "four at ten",
    0,
    4,
    10,
    false,
    "install",
    4
  ],
  [
    "four middle window",
    5,
    4,
    22,
    false,
    "install",
    3
  ],
  [
    "three at nineteen",
    3,
    3,
    19,
    false,
    "normal",
    null
  ],
  [
    "three at twenty",
    3,
    3,
    20,
    false,
    "install",
    3
  ],
  [
    "two at thirty-four",
    8,
    2,
    34,
    false,
    "normal",
    null
  ],
  [
    "two at thirty-five",
    8,
    2,
    35,
    false,
    "install",
    2
  ],
  [
    "near target grace",
    3,
    3,
    20,
    true,
    "wait",
    3
  ],
  [
    "grace expires",
    3,
    3,
    25,
    true,
    "install",
    3
  ],
  [
    "no renewed grace on smaller threshold",
    3,
    4,
    35,
    true,
    "install",
    2
  ],
  [
    "last eligible installed count",
    11,
    2,
    40,
    false,
    "install",
    2
  ],
  [
    "mature cycle",
    12,
    4,
    40,
    false,
    "normal",
    null
  ],
  [
    "special route or opt out",
    0,
    4,
    40,
    false,
    "normal",
    null,
    false
  ],
  [
    "invalid count",
    -1,
    4,
    40,
    false,
    "normal",
    null
  ],
  [
    "invalid age",
    0,
    4,
    -1,
    false,
    "normal",
    null
  ]
];

function runCases(fn,cases) {
  for (const [name,installedUnique,pendingUnique,minutes,nearTarget,decision,minUnique,eligible=true] of cases) {
    const actual=fn({eligible,installedUnique,pendingUnique,ageMs:minutes*60000,nearTarget});
    if(actual.decision!==decision||actual.minUnique!==minUnique)throw new Error(name+": "+JSON.stringify(actual));
  }
  return cases.length;
}
console.log(`${runCases(evaluateEarlyCycle, cases)} early-cycle policy tests passed`);
