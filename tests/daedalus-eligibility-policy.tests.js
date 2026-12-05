import { evaluateDaedalusEligibility, daedalusCountCrossing, evaluateDaedalusXpHold, planDaedalusShareSale } from "../daedalus-eligibility-policy.js";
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
const ready=evaluateDaedalusEligibility({installed:46,required:30,skills:{hacking:2600},cash:10e9});
const corp={public:true,shareSaleCooldown:0,numShares:100e6,sharePrice:1500};
const sale=(x={})=>planDaedalusShareSale({eligibility:ready,corp,cash:10e9,...x});
const saleCases=[
  [sale(),{shares:100e6,reason:"sell",gap:90.5e9}],
  [sale({corp:{...corp,sharePrice:5000}}),{shares:36200000,reason:"sell",gap:90.5e9}],
  [sale({cash:100.6e9,eligibility:{...ready,cashReady:true}}),{shares:0,reason:"cash-ready"}],
  [sale({eligibility:evaluateDaedalusEligibility({installed:46,required:30,skills:{hacking:1400},cash:10e9})}),{shares:0,reason:"other-requirements"}],
  [sale({eligibility:evaluateDaedalusEligibility({installed:20,required:30,skills:{hacking:2600},cash:10e9})}),{shares:0,reason:"other-requirements"}],
  [sale({inDaedalus:true}),{shares:0,reason:"not-needed"}],
  [sale({hasRedPill:true}),{shares:0,reason:"not-needed"}],
  [sale({corp:{...corp,public:false}}),{shares:0,reason:"not-public"}],
  [sale({corp:{...corp,shareSaleCooldown:5}}),{shares:0,reason:"cooldown"}],
  [sale({corp:{...corp,numShares:1000}}),{shares:1000,reason:"sell",gap:90.5e9}],
  [sale({corp:{...corp,numShares:0}}),{shares:0,reason:"no-shares"}],
];
for (const [actual,expected] of saleCases) if(JSON.stringify(actual)!==JSON.stringify(expected)) throw Error(JSON.stringify([actual,expected]));
console.log(`${eligibilityCases.length+crossingCases.length+xpCases.length+saleCases.length} Daedalus eligibility tests passed`);
