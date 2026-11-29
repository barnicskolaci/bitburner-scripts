import { evaluateDaedalusEligibility, daedalusCountCrossing, evaluateDaedalusXpHold } from "../daedalus-eligibility-policy.js";
const eligibilityCases = [
  [
    {
      "installed": 48,
      "required": 50,
      "skills": {
        "hacking": 2500
      },
      "cash": 150000000000
    },
    "augmentations"
  ],
  [
    {
      "installed": 48,
      "required": 30,
      "skills": {
        "hacking": 2500
      },
      "cash": 100000000000
    },
    "join"
  ],
  [
    {
      "installed": 30,
      "required": 30,
      "skills": {
        "hacking": 100,
        "strength": 1500,
        "defense": 1500,
        "dexterity": 1500,
        "agility": 1500
      },
      "cash": 100000000000
    },
    "join"
  ],
  [
    {
      "installed": 30,
      "required": 30,
      "skills": {
        "hacking": 2500
      },
      "cash": 90000000000,
      "stocks": 11000000000
    },
    "liquidate"
  ],
  [
    {
      "installed": 30,
      "required": 30,
      "skills": {
        "hacking": 2500
      },
      "cash": 90000000000,
      "stocks": 10000000000
    },
    "money"
  ],
  [
    {
      "installed": 30,
      "required": 30,
      "skills": {
        "hacking": 1875
      },
      "cash": 100000000000
    },
    "hack-xp"
  ],
  [
    {
      "installed": 30,
      "required": 30,
      "skills": {
        "hacking": 1874
      },
      "cash": 100000000000
    },
    "skills"
  ],
  [
    {
      "installed": 30,
      "required": 30,
      "skills": {
        "hacking": 2400
      },
      "cash": 90000000000
    },
    "skills"
  ],
  [
    {
      "installed": 30,
      "required": 30,
      "skills": {
        "hacking": 100,
        "strength": 1500,
        "defense": 1500,
        "dexterity": 1500,
        "agility": 1499
      },
      "cash": 100000000000
    },
    "skills"
  ],
  [
    {
      "installed": null,
      "required": 30,
      "skills": {
        "hacking": 2500
      },
      "cash": 200000000000
    },
    "unknown-count"
  ],
  [
    {
      "installed": 30,
      "skills": {
        "hacking": 2500
      },
      "cash": 200000000000
    },
    "unknown-count"
  ],
  [
    {
      "installed": 30,
      "required": 30,
      "skills": {
        "hacking": 2500
      },
      "cash": 99000000000,
      "stocks": 1100000000
    },
    "liquidate"
  ],
  [
    {
      "installed": 30,
      "required": 30,
      "skills": {
        "hacking": 2500
      },
      "cash": 100000000000,
      "stocks": 0
    },
    "join"
  ]
];
const crossingCases = [
  [
    {
      "installedNames": [
        "A",
        "B"
      ],
      "pendingNames": [
        "C"
      ],
      "required": 3
    },
    1
  ],
  [
    {
      "installedNames": [
        "A",
        "B"
      ],
      "pendingNames": [
        "C",
        "C"
      ],
      "required": 4
    },
    0
  ],
  [
    {
      "installedNames": [
        "A",
        "NeuroFlux Governor",
        "NeuroFlux Governor"
      ],
      "pendingNames": [
        "B"
      ],
      "required": 3
    },
    1
  ],
  [
    {
      "installedNames": [
        "A"
      ],
      "pendingNames": [
        "NeuroFlux Governor",
        "NeuroFlux Governor"
      ],
      "required": 2
    },
    0
  ],
  [
    {
      "installedNames": [
        "A",
        "B"
      ],
      "pendingNames": [
        "A",
        "C"
      ],
      "required": 4
    },
    0
  ],
  [
    {
      "installedNames": [
        "A"
      ],
      "pendingNames": [
        "B",
        "C"
      ],
      "required": 3
    },
    2
  ],
  [
    {
      "installedNames": [
        "A",
        "B"
      ],
      "pendingNames": [
        "C"
      ],
      "required": 2
    },
    0
  ],
  [
    {
      "installedNames": [],
      "pendingNames": [
        "A"
      ],
      "required": null
    },
    0
  ]
];
for (const [input,expected] of eligibilityCases) if(evaluateDaedalusEligibility(input).action!==expected) throw Error(JSON.stringify(input));
for (const [input,expected] of crossingCases) if(daedalusCountCrossing(input)!==expected) throw Error(JSON.stringify(input));
const xpCases = [
  [
    {
      "now": 1000,
      "action": "hack-xp",
      "pendingUnique": 0
    },
    {
      "deadline": 0,
      "hold": false
    }
  ],
  [
    {
      "now": 1000,
      "action": "hack-xp",
      "pendingUnique": 1
    },
    {
      "deadline": 901000,
      "hold": true
    }
  ],
  [
    {
      "now": 900999,
      "priorDeadline": 901000,
      "action": "hack-xp",
      "pendingUnique": 5
    },
    {
      "deadline": 901000,
      "hold": true
    }
  ],
  [
    {
      "now": 901000,
      "priorDeadline": 901000,
      "action": "hack-xp",
      "pendingUnique": 5
    },
    {
      "deadline": 901000,
      "hold": false
    }
  ],
  [
    {
      "now": 150000,
      "priorDeadline": 901000,
      "action": "money",
      "pendingUnique": 3
    },
    {
      "deadline": 901000,
      "hold": false
    }
  ],
  [
    {
      "now": 1000000,
      "priorDeadline": 901000,
      "action": "hack-xp",
      "pendingUnique": 3
    },
    {
      "deadline": 901000,
      "hold": false
    }
  ]
];
for (const [input,expected] of xpCases) if(JSON.stringify(evaluateDaedalusXpHold(input))!==JSON.stringify(expected)) throw Error(JSON.stringify(input));
console.log(`${eligibilityCases.length+crossingCases.length+xpCases.length} Daedalus eligibility tests passed`);
