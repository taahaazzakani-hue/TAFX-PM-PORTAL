// The prop-firm challenge engine: positions, profit and loss, and the rules a
// session passes or fails on.
//
// Kept apart from the chart and from React on purpose. Everything here is a
// pure function of (state, event), so the arithmetic that decides whether a
// student passed can be tested directly instead of by clicking through a
// replay. A rule engine nobody can test is a rule engine nobody should trust.
//
// Money is in account currency. Prices are instrument prices. The bridge
// between them is the point value: what one whole point of price movement is
// worth, per lot. That number is per instrument and is set on the session,
// because it belongs to the broker, not to this code — guessing it would make
// every figure on the screen wrong in a way that looks plausible.

// Defaults taken from the portal's own risk calculator, so the two agree:
// index points are a dollar a point per lot, and gold moves a hundred dollars
// per lot for each dollar of price. DE40 is not in the calculator, so it takes
// the index default and is meant to be checked against the broker.
export const POINT_VALUE = {
  USTECH100M: 1,
  US30: 1,
  DE40: 1,
  XAUUSD: 100,
};

export const DEFAULT_SPREAD = {
  USTECH100M: 1.5,
  US30: 2,
  DE40: 1.5,
  XAUUSD: 0.25,
};

export const INSTRUMENT_LABEL = {
  USTECH100M: 'NAS100',
  US30: 'US30',
  DE40: 'DE40',
  XAUUSD: 'Gold',
};

export const DRAWDOWN_KINDS = [
  { k: 'static', t: 'Static', hint: 'The floor is set once at the start and never moves.' },
  { k: 'eod', t: 'End of day', hint: 'The floor trails the balance at the end of each day, and never falls.' },
  { k: 'trailing', t: 'Trailing', hint: 'The floor trails the highest equity reached, tick by tick.' },
];

// A fresh session. Everything the rules need lives in here, so a session can
// be written to the database and read back without losing its place.
export function newSession(cfg) {
  const size = Number(cfg.account_size) || 0;
  return {
    config: {
      instrument: cfg.instrument,
      point_value: Number(cfg.point_value) || POINT_VALUE[cfg.instrument] || 1,
      spread: Number(cfg.spread) || 0,
      account_size: size,
      profit_target: Number(cfg.profit_target) || 0,
      max_loss: Number(cfg.max_loss) || 0,
      drawdown_kind: cfg.drawdown_kind || 'static',
      daily_loss: Number(cfg.daily_loss) || 0,   // 0 means no daily limit
      max_lots: Number(cfg.max_lots) || 0,       // 0 means no cap
      max_days: Number(cfg.max_days) || 0,       // 0 means no limit
    },
    balance: size,
    // The drawdown floor. Static and EOD both start here; trailing moves it on
    // every new equity high.
    floor: size - (Number(cfg.max_loss) || 0),
    peak_equity: size,
    day_start_balance: size,
    day_index: 1,
    day_key: null,          // the calendar day the session is currently on
    position: null,         // { side, lots, entry, opened_at }
    trades: [],
    status: 'running',      // running | passed | failed
    failed_reason: null,
    ended_at: null,
  };
}

// What a position is worth right now, before costs. Shorts are the mirror of
// longs; nothing else differs.
export function openPnl(position, price, pointValue) {
  if (!position) return 0;
  const move = position.side === 'long' ? price - position.entry : position.entry - price;
  return move * position.lots * pointValue;
}

export const equityOf = (s, price) => s.balance + openPnl(s.position, price, s.config.point_value);

// The two sides of the spread. A student buys at the ask and sells at the bid,
// which is the whole reason a round trip starts underwater.
export const askOf = (price, spread) => price + spread / 2;
export const bidOf = (price, spread) => price - spread / 2;

function fail(s, reason) {
  return { ...s, status: 'failed', failed_reason: reason, position: null, ended_at: Date.now() };
}

// Checked after every bar and every fill. Order matters: a breach is a breach
// even on a bar that would also have hit the target, because the firm would
// have closed the account before the target was credited.
export function evaluate(s, price, barTimeMs) {
  if (s.status !== 'running') return s;
  const eq = equityOf(s, price);
  let next = s;

  if (s.config.drawdown_kind === 'trailing' && eq > s.peak_equity) {
    next = { ...next, peak_equity: eq, floor: eq - s.config.max_loss };
  } else if (eq > s.peak_equity) {
    next = { ...next, peak_equity: eq };
  }

  if (next.config.max_loss > 0 && eq <= next.floor) {
    return fail(next, `Equity reached ${fmt(eq)}, at or below the ${fmt(next.floor)} floor.`);
  }

  if (next.config.daily_loss > 0) {
    const dayPnl = eq - next.day_start_balance;
    if (dayPnl <= -next.config.daily_loss) {
      return fail(next, `Lost ${fmt(Math.abs(dayPnl))} on the day, at or past the ${fmt(next.config.daily_loss)} daily limit.`);
    }
  }

  // The target is only banked on a flat account. A firm pays on closed profit,
  // and an open trade that is briefly in target is not a passed evaluation.
  if (next.config.profit_target > 0 && !next.position
    && next.balance - next.config.account_size >= next.config.profit_target) {
    return { ...next, status: 'passed', ended_at: barTimeMs || Date.now() };
  }

  return next;
}

// Crossing into a new calendar day: the daily loss window resets, and an EOD
// floor steps up to yesterday's close if that was higher.
export function rollDay(s, dayKey) {
  if (s.day_key === dayKey) return s;
  const first = s.day_key === null;
  let next = { ...s, day_key: dayKey, day_start_balance: s.balance };
  if (!first) {
    next.day_index = s.day_index + 1;
    if (s.config.drawdown_kind === 'eod') {
      const candidate = s.balance - s.config.max_loss;
      if (candidate > s.floor) next.floor = candidate;
    }
  }
  if (next.config.max_days > 0 && next.day_index > next.config.max_days
      && next.status === 'running') {
    return fail(next, `Ran past the ${next.config.max_days}-day limit without reaching the target.`);
  }
  return next;
}

// Open, add to, reduce or reverse. One entry point, because every one of those
// is the same thing from the account's point of view: lots at a price.
export function trade(s, side, lots, price, barTimeMs) {
  if (s.status !== 'running') return { session: s, error: 'This session has ended.' };
  const n = Number(lots);
  if (!Number.isFinite(n) || n <= 0) return { session: s, error: 'Enter how many lots.' };

  const { spread, point_value: pv, max_lots } = s.config;
  const fillPrice = side === 'long' ? askOf(price, spread) : bidOf(price, spread);
  const pos = s.position;

  // Same direction, or nothing open: the position grows at a blended price.
  if (!pos || pos.side === side) {
    const have = pos ? pos.lots : 0;
    if (max_lots > 0 && have + n > max_lots) {
      return { session: s, error: `That would be ${round(have + n, 2)} lots, over the ${max_lots} limit.` };
    }
    const lotsAfter = have + n;
    const entry = pos ? (pos.entry * have + fillPrice * n) / lotsAfter : fillPrice;
    return {
      session: { ...s, position: { side, lots: lotsAfter, entry, opened_at: pos?.opened_at ?? barTimeMs } },
      fill: { side, lots: n, price: fillPrice },
    };
  }

  // Opposite direction: close what it can, and only what is left over opens a
  // new position the other way.
  const closing = Math.min(pos.lots, n);
  const move = pos.side === 'long' ? fillPrice - pos.entry : pos.entry - fillPrice;
  const realised = move * closing * pv;
  const balance = s.balance + realised;
  const rest = n - closing;

  const record = {
    side: pos.side, lots: closing, entry: pos.entry, exit: fillPrice,
    pnl: realised, opened_at: pos.opened_at, closed_at: barTimeMs,
  };

  let position = null;
  if (rest > 0) {
    if (max_lots > 0 && rest > max_lots) {
      return { session: s, error: `That would be ${round(rest, 2)} lots the other way, over the ${max_lots} limit.` };
    }
    position = { side, lots: rest, entry: fillPrice, opened_at: barTimeMs };
  } else if (closing < pos.lots) {
    position = { ...pos, lots: pos.lots - closing };
  }

  return {
    session: { ...s, balance, position, trades: [...s.trades, record] },
    fill: { side, lots: n, price: fillPrice },
  };
}

// Stops and targets. A line drawn on the chart that does not take you out is
// decoration, so these are checked against every bar the replay reaches.
export function setStops(s, { sl, tp }) {
  if (!s.position) return s;
  const pos = { ...s.position };
  if (sl !== undefined) pos.sl = sl === null ? null : Number(sl);
  if (tp !== undefined) pos.tp = tp === null ? null : Number(tp);
  return { ...s, position: pos };
}

// Closing at an exact price rather than through trade(), because a stop fills
// at its level: the spread is already paid on the way in, and charging it
// again here would make every stop a little worse than the one drawn.
function closeAt(s, price, barTimeMs, reason) {
  const pos = s.position;
  if (!pos) return s;
  const move = pos.side === 'long' ? price - pos.entry : pos.entry - price;
  const pnl = move * pos.lots * s.config.point_value;
  return {
    ...s,
    balance: s.balance + pnl,
    position: null,
    trades: [...s.trades, {
      side: pos.side, lots: pos.lots, entry: pos.entry, exit: price,
      pnl, opened_at: pos.opened_at, closed_at: barTimeMs, exit_reason: reason,
    }],
  };
}

export function applyStops(s, bar) {
  const pos = s.position;
  if (!pos || s.status !== 'running' || !bar) return s;
  const long = pos.side === 'long';
  const hitSL = pos.sl != null && (long ? bar.low <= pos.sl : bar.high >= pos.sl);
  const hitTP = pos.tp != null && (long ? bar.high >= pos.tp : bar.low <= pos.tp);
  if (!hitSL && !hitTP) return s;
  // When one bar contains both levels, open-high-low-close cannot say which
  // came first. Take the stop: assuming the target filled would quietly
  // flatter every result in the session.
  return hitSL
    ? closeAt(s, pos.sl, bar.time * 1000, 'stop')
    : closeAt(s, pos.tp, bar.time * 1000, 'target');
}

export const flatten = (s, price, barTimeMs) =>
  (s.position ? trade(s, s.position.side === 'long' ? 'short' : 'long', s.position.lots, price, barTimeMs) : { session: s });

// Figures for the panel. Computed in one place so the header and the rules
// list can never disagree about how far along a session is.
export function readout(s, price) {
  const eq = equityOf(s, price);
  const net = s.balance - s.config.account_size;
  const target = s.config.profit_target;
  return {
    equity: eq,
    balance: s.balance,
    net,
    realised: net,
    open: openPnl(s.position, price, s.config.point_value),
    floor: s.floor,
    to_floor: eq - s.floor,
    to_target: Math.max(0, target - net),
    target_pct: target > 0 ? Math.max(0, Math.min(100, (net / target) * 100)) : 0,
    lots: s.position ? s.position.lots : 0,
    day_pnl: eq - s.day_start_balance,
  };
}

const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
function fmt(n) {
  return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
