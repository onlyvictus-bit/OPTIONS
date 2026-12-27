/**
 * Offline depth rule host. Pipe one validated synthetic book envelope per line.
 * stdout is the decision log. Persist it separately from the raw input journal.
 * Sequence numbers are per market and consecutive; use a new host per replay.
 * This module never contacts an alert destination, provider or credential store.
 */
import { once } from 'node:events';
import { runScript } from '../build/tools/src/app/script/lang/index.js';

const args = process.argv.slice(2);
const fakeOwner = args.includes('--fake-owner');
const flag = args.find(s => s.startsWith('--threshold='));
if (args.some(s => s !== '--fake-owner' && s !== flag) || (flag && !/^(0\.\d{1,8}|1)$/.test(flag.slice(12)))) {
  throw Error('Usage: node work/phase1_rules.mjs [--threshold=0.5] [--fake-owner]');
}
const threshold = flag ? Number(flag.slice(12)) : 0.5;
if (!(threshold > 0 && threshold <= 1)) throw Error('Invalid absolute imbalance threshold');
const markets = new Map();
const source = `
if (!options.roundedBelow && options.ratio >= options.limit) alert("BID_IMBALANCE")
if (!options.roundedBelow && options.ratio <= -options.limit) alert("ASK_IMBALANCE")
`;
const na = Float64Array.of(NaN);

// Fixture only. No secrets, no system clock and no external calls. A failed
// advance renewal keeps the old lifetime. Expiry and recovery each cut a gap.
function lifecycle(state, row, now, result) {
  const owner = state.owner ??= { expiry: now + 600000, lost: false };
  const ttl = owner.expiry - now;
  if (ttl <= 0 && !owner.lost) {
    owner.lost = true;
    result.gap = 'AUTH_LOST';
  } else if (ttl <= 300000) {
    if (row.fake_renewal_failed === true) result.renewal = 'FAILED';
    else {
      owner.expiry = now + 600000;
      result.renewal = 'SIMULATED';
      if (owner.lost) result.gap = 'REAUTHENTICATED';
      owner.lost = false;
    }
  }
  result.auth_seconds = Math.max(0, (owner.expiry - now) / 1000);
  return owner.lost ? 'EXPIRED' : 'VALID';
}

function evaluate(row) {
  const result = { decision: 'SUPPRESSED', offline: true, delivered: false };
  const suppress = reason => ({ ...result, reason });
  if (row?.synthetic !== true) return suppress('SYNTHETIC_ONLY');
  const { market, seq_no: seq, ingest_ts_ns: stamp, metrics } = row;
  if (typeof market !== 'string' || !/^[A-Za-z0-9_.:/-]{1,96}$/.test(market)
      || !Number.isSafeInteger(seq) || seq < 1 || typeof stamp !== 'string'
      || !/^[1-9]\d{0,18}$/.test(stamp) || BigInt(stamp) > 9223372036854775807n) return suppress('INVALID_EVENT');
  const ns = BigInt(stamp), now = Number(ns / 1000000n);
  Object.assign(result, { market, seq_no: seq, ingest_ts_ns: stamp });
  if (!markets.has(market) && markets.size >= 256) return suppress('MARKET_LIMIT');
  const state = markets.get(market) ?? { seq: 0, ns: 0n };
  if (seq <= state.seq) return suppress('DUPLICATE_OR_REGRESSION');
  const skip = state.seq > 0 && seq !== state.seq + 1;
  state.seq = seq;
  markets.set(market, state);
  if (ns < state.ns) return suppress('CLOCK_STEP');
  state.ns = ns;
  const auth = fakeOwner ? lifecycle(state, row, now, result) : row.auth;
  if (result.gap) return suppress(result.gap);
  if (skip || row.gap_before === true || row.kind === 'gap') return suppress('GAP');
  if (row.kind !== undefined && !['book','snapshot','depth'].includes(row.kind)) return suppress('INVALID_EVENT');
  if (row.alerts_enabled === false) return suppress('DISABLED');
  if (row.sampled !== false || row.is_downsampled === true) return suppress('SAMPLED_OR_UNKNOWN');
  if (row.session !== 'CONTINUOUS' || row.continuous_eligible === false) return suppress('SESSION');
  if (row.health !== 'HEALTHY' || row.heartbeat_ok === false) return suppress('HEALTH');
  if (auth !== 'VALID' || (row.auth_seconds !== undefined &&
      (!Number.isFinite(row.auth_seconds) || row.auth_seconds <= 0))) return suppress('AUTH');
  const value = metrics?.imbalance;
  if (metrics?.crossed !== false || typeof value !== 'string' ||
      !/^-?(?:0|1)(?:\.\d{1,28})?$/.test(value) || Math.abs(Number(value)) > 1 ||
      ![metrics.bid_levels_observed,metrics.ask_levels_observed].every(n =>
        Number.isInteger(n) && n >= 1 && n <= 200)) return suppress('INVALID_METRICS');
  // Feed the metric as a numeric option. No invented candles or trade volume.
  // DepthLens returns decimal text. Keep comparisons exact even if a value just
  // below the boundary would round up when converted to binary64.
  const scaled = s => {
    const [whole, frac = ''] = s.replace('-', '').split('.');
    return BigInt(whole + frac.padEnd(28, '0'));
  };
  const limit = scaled(flag ? flag.slice(12) : '0.5');
  const size = scaled(value);
  if (size > 10n ** 28n) return suppress('INVALID_METRICS');
  const ratio = Number(value);
  const roundedBelow = size < limit && Math.abs(ratio) >= threshold;
  const vm = runScript('depthlens-imbalance', source, { ratio, limit: threshold, roundedBelow }, {
    tf: 1, time: Float64Array.of(now), open: na, high: na, low: na, close: na,
    volume: na, forming: false, sources: {},
  });
  if (!vm.ok) return suppress('VM_ERROR');
  const signal = vm.alerts?.[0]?.text;
  return { ...result, decision: signal ? 'MATCH' : 'NO_MATCH',
    reason: signal ?? 'BELOW_THRESHOLD', imbalance: value, threshold, vm_steps: vm.steps };
}

async function write(decision) {
  if (!process.stdout.write(JSON.stringify(decision) + '\n')) await once(process.stdout,'drain');
}
const invalid = { decision: 'SUPPRESSED', reason: 'INVALID_LINE', offline: true, delivered: false };
let pending = '', oversized = false;
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) {
  let pos = 0;
  while (pos < chunk.length) {
    const end = chunk.indexOf('\n',pos);
    const part = chunk.slice(pos,end === -1 ? chunk.length : end);
    if (part.length + pending.length > 1048576) oversized = true;
    if (!oversized) pending += part;
    if (end === -1) break;
    let decision = invalid;
    if (!oversized) {
      try { decision = evaluate(JSON.parse(pending)); }
      catch (e) { if (!(e instanceof SyntaxError)) throw e; }
    }
    await write(decision);
    pending = ''; oversized = false; pos = end + 1;
  }
}
if (pending || oversized) await write(invalid); // Truncated final line cannot fire.
