/** Shared wire and display types for persistent benchmark and manager telemetry. */

export interface BenchmarkFields {
    event: string;
    pid?: number;
    ts?: number;
    node?: number | null;
    nodeStart?: number | null;
    augStart?: number | null;
    [field: string]: unknown;
}

export interface BenchmarkRecord extends BenchmarkFields {
    decision?: string;
    batch?: unknown;
    install?: unknown;
    waitNear?: unknown;
    companyMilestone?: { company?: unknown } | null;
    favorMilestone?: { faction?: unknown } | null;
    next?: { name?: unknown } | null;
    installCountdown?: boolean;
    affordableUnique?: number;
    awaitingUnique?: number;
    installedUnique?: number;
    cores?: number;
    allow?: boolean;
    reason?: unknown;
    phase?: string;
    currentRam?: number;
    nextRam?: number;
    affordableByBudget?: boolean;
    adaptivePriority?: boolean;
    priorityTarget?: number | string | null;
    kind?: string;
    purchased?: boolean;
    roi?: { reason?: string; allow?: boolean } | null;
    addedRam?: number;
    bought?: readonly unknown[];
    workerStarted?: boolean;
    completed?: boolean;
    launch?: { reason?: string } | null;
    company?: string | null;
    faction?: string | null;
    takeCash?: boolean;
    favor?: number;
    waitMs?: number;
    stat?: string;
    target?: number;
    gym?: string;
    previousWork?: string;
    action?: string;
    installed?: number;
    required?: number | null;
    skillReady?: boolean;
    cashReady?: boolean;
    worthReady?: boolean;
    ready?: boolean;
    queued?: number;
    targetRep?: number;
    threshold?: number;
    have4sApi?: boolean;
    haveTixApi?: boolean;
    homePriorityTarget?: number;
    hacknetEnabled?: boolean;
    hackingInvestmentEnabled?: boolean;
    detail?: unknown;
    type?: string;
    key?: string;
    wealth?: number;
    donationCost?: number;
    augCostEstimate?: number;
    directWork?: string;
    infiltrationLocation?: string;
    directRate?: number;
    infiltrationRate?: number;
    selected?: string | null;
    candidates?: readonly { company?: string | null; faction?: string | null }[];
    trainingFaction?: string | null;
    benchmarkOverhead?: BenchmarkProfile;
}

export interface BenchmarkGate {
    ms: number;
    key: readonly unknown[];
}

export interface BenchmarkMarker {
    revision: string;
    nodeStart: number | null;
    augStart: number | null;
    ts: number;
    key: string;
}

export interface BenchmarkProfile {
    calls: number;
    written: number;
    suppressed: number;
    errors: number;
    gateReads: number;
    gateWrites: number;
    appendWrites: number;
    recordChars: number;
    totalMs: number;
    gateMs: number;
    appendMs: number;
    maxMs: number;
    lastWriteMs: number | null;
}

export interface BenchmarkResetInfo {
    currentNode?: number | null;
    lastNodeReset?: number | null;
    lastAugReset?: number | null;
}

export interface CurrentWorkSnapshot {
    type?: string;
    classType?: string;
    crimeType?: string;
    companyName?: string;
    factionName?: string;
}

export interface ProgressionSample {
    work?: CurrentWorkSnapshot | null;
    rep?: number | null;
}

export interface ProgressionTarget {
    status: string;
    pid: number;
    factionName: string;
    currentRep: number;
    targetRep: number;
    updated: number;
    remainingRep: number;
    etaMs: number;
}

export interface FocusStopNote {
    type: string;
    key: string;
    pid: number;
    until: string;
}

export interface DarknetSample {
    time: number;
    money: number;
    xp: number;
}

export interface DarknetData {
    money: number;
    max: number;
    used: number;
    active: number;
    logs: [number, string[]][];
}

export interface ManagerProcessSnapshot {
    filename: string;
    args: (string | number | boolean)[];
    pid: number;
}
