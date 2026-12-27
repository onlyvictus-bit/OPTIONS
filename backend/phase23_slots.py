"""Pure offline Dhan subscription planner and lifecycle intents. No token or I/O.

Supply an independently verified *shared* budget after accounting for other
endpoints and an explicit set of eligible (segment, security ID, depth) triples.
Limits are ceilings, never evidence of an entitlement. Do not infer unused slots.
"""
from dataclasses import dataclass

LIMIT = {5: 5000, 20: 50, 200: 1}
NS = 10**9


@dataclass(frozen=True)
class Request:
    segment: str
    sid: str
    level: int
    pinned: bool = False

    def __post_init__(self):
        if (type(self.level) is not int or self.level not in LIMIT or
                type(self.segment) is not str or not 0 < len(self.segment) <= 32 or
                not self.segment.isascii() or not self.segment.isidentifier() or
                type(self.sid) is not str or not 0 < len(self.sid) <= 10 or
                not self.sid.isascii() or not self.sid.isdigit() or
                self.sid.startswith('0') or int(self.sid) >= 2**31 or type(self.pinned) is not bool):
            raise ValueError('subscription')

    @property
    def key(self):
        return self.segment, self.sid, self.level


@dataclass(frozen=True)
class Plan:
    slots: tuple[tuple[Request, ...], ...]
    blocked: tuple[tuple[Request, str], ...]
    rotated: tuple[int, ...] = ()


def batches(slot):
    if (not slot or len(slot)>LIMIT[slot[0].level] or
            any(r.level!=slot[0].level for r in slot) or
            len({r.key for r in slot})!=len(slot)):
        raise ValueError('invalid slot')
    return tuple(tuple(slot[i:i+100]) for i in range(0,len(slot),100))


def plan(requests, *, capacity, external, eligible, previous=None, allow_change=False):
    """Deterministic proposed plan. Any affected old slot requires explicit rebind."""
    if ((capacity is not None and (type(capacity) is not int or not 0<=capacity<=5)) or
            (external is not None and (type(external) is not int or external<0)) or
            (eligible is not None and not isinstance(eligible,(set,frozenset)))):
        raise ValueError('unverified budget or eligibility')
    unique = {}
    for r in requests:
        if r.pinned or r.key not in unique:
            unique[r.key] = r
    unknown = capacity is None or external is None
    budget = 0 if unknown else max(0,capacity-external)
    slots,blocked = [],[]
    for r in sorted(unique.values(),key=lambda x:(not x.pinned,-x.level,x.segment,int(x.sid))):
        if unknown:
            blocked.append((r,'unknown_capacity'))
        elif eligible is None or r.key not in eligible:
            blocked.append((r,'ineligible'))
        else:
            for slot in slots:
                if slot[0].level==r.level and len(slot)<LIMIT[r.level]:
                    slot.append(r)
                    break
            else:
                if len(slots)<budget:
                    slots.append([r])
                else:
                    blocked.append((r,'capacity'))
    result = tuple(map(tuple,slots))
    old = () if previous is None else previous.slots
    rotated = tuple(i for i,slot in enumerate(old) if i>=len(result) or result[i]!=slot)
    if rotated and allow_change is not True:
        raise ValueError('subscription change requires explicit approval and new epoch')
    return Plan(result,tuple(blocked),rotated)


class Link:
    """One logical slot, serial calls, integer ns. Actions are intents only.

    Tick on timers even for quiet markets. Only ping() updates heartbeat.
    Call observe after sequence checks, dedup and validation of a complete book.
    New authorisation/capacity decisions remain outside this state machine.
    """
    def __init__(self,level,*,warmup=2,heartbeat_ns=40*NS,warn_ns=1800*NS):
        if (type(level) is not int or level not in LIMIT or
                any(type(n) is not int or n<=0 for n in (warmup,heartbeat_ns,warn_ns))):
            raise ValueError('link policy')
        self.level,self.warmup = level,warmup
        self.heartbeat_ns,self.warn_ns = heartbeat_ns,warn_ns
        self.state = 'OFFLINE'
        self.epoch = self._attempt = self._now = 0
        self._counts = {}
        self._expiry = self._last_ping = self._retry = 0
        self._warned = False

    @property
    def active(self):
        return self.state=='CONNECTED'

    def _reset(self,state):
        self._counts.clear()
        self.state = state

    def _clock(self,now_ns):
        if type(now_ns) is not int or not 0<now_ns<2**63:
            raise ValueError('clock')
        if now_ns<self._now:
            if self.active:
                self._reset('OFFLINE')
            return False
        self._now = now_ns
        return True

    def connect(self,now_ns,expiry_ns):
        if not self._clock(now_ns):
            return ('clock_regression',)
        if self.state not in ('OFFLINE','RETRY','AUTH_LOST') or (self.state=='RETRY' and now_ns<self._retry):
            raise ValueError('link blocked or already connected')
        if type(expiry_ns) is not int or not now_ns<expiry_ns<2**63:
            self._reset('AUTH_LOST')
            return ('auth_lost',)
        self._reset('CONNECTED')
        self.epoch += 1
        self._last_ping = now_ns
        self._expiry = expiry_ns
        self._warned = False
        return ('resubscribe','keyframe_required')+self.tick(now_ns)

    def disconnect(self,now_ns,code=0):
        if type(code) is not int:
            raise ValueError('disconnect code')
        monotone = self._clock(now_ns)
        if self.state in ('STOPPED','CAPACITY_BLOCKED','ENTITLEMENT_BLOCKED'):
            return ()
        # DhanHQ-py marketfeed.py::server_disconnection, codes 805–809.
        if code==805:
            self._reset('CAPACITY_BLOCKED')
            return ('capacity_blocked',)
        if code==806:
            self._reset('ENTITLEMENT_BLOCKED')
            return ('entitlement_blocked',)
        if not monotone:
            return ('clock_regression',)
        if code in (401,403,807,808,809) or now_ns>=self._expiry:
            self._reset('AUTH_LOST')
            return ('auth_lost',)
        if not self.active:
            return ()
        self._reset('RETRY')
        self._retry = now_ns+min(60,2**self._attempt)*NS
        self._attempt = min(6,self._attempt+1)
        return ('disconnect','backoff')

    def tick(self,now_ns):
        if not self._clock(now_ns):
            return ('clock_regression',)
        if self.state not in ('CONNECTED','RETRY'):
            return ()
        if now_ns>=self._expiry:
            return self.disconnect(now_ns,401)
        actions = ()
        if not self._warned and self._expiry-now_ns<=self.warn_ns:
            self._warned = True
            actions = ('renew_required',)
        if self.active and now_ns-self._last_ping>=self.heartbeat_ns:
            return actions+('heartbeat_timeout',)+self.disconnect(now_ns)
        if self.state=='RETRY' and now_ns>=self._retry:
            return actions+('retry_due',)
        return actions

    def ping(self,now_ns):
        actions = self.tick(now_ns)
        if self.active:
            self._last_ping = now_ns
            return ('pong',)+actions
        return actions

    def observe(self,key,continuous=True):
        if not self.active or continuous is not True:
            self._counts.pop(key,None)
            return False
        if key not in self._counts and len(self._counts)>=LIMIT[self.level]:
            raise ValueError('slot limit')
        self._counts[key] = min(self.warmup,self._counts.get(key,0)+1)
        if self.ready(key):
            self._attempt = 0
            return True
        return False

    def ready(self,key):
        return self.active and self._counts.get(key,0)>=self.warmup

    def stop(self):
        self._reset('STOPPED')
