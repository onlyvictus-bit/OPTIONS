"""Single-consumer replay pacing. Controls may run on other threads.

The caller owns the dataset cursor and must discard any delivery whose token
no longer equals generation. Seek invalidates queued work, it never fabricates
a book. The next delivery starts a new timeline from its own receipt.
"""
from fractions import Fraction
from threading import Condition
from time import monotonic_ns


def _rate(value):
    if type(value) not in (float, int) or not 1 <= value <= 10:
        raise ValueError('replay speed must be 1 through 10')
    return Fraction(str(value))


class ReplayClock:
    def __init__(self, speed=1, *, now=monotonic_ns, wait_for=None):
        self._cv = Condition()
        self._now = now
        self._wait = wait_for or self._cv.wait
        self._speed = _rate(speed)
        self._anchor = self._last = self._epoch = None
        self._generation = 0
        self._paused = False
        self._inflight = False

    @property
    def generation(self):
        with self._cv:
            return self._generation

    def _advance(self):
        now = self._now()
        if self._anchor is not None:
            if now < self._anchor:
                raise RuntimeError('monotonic clock reversed')
            if not self._paused:
                self._position += (now-self._anchor)*self._speed
            self._anchor = now
        return now

    def set_speed(self, speed):
        rate = _rate(speed)
        with self._cv:
            self._advance()
            self._speed = rate
            self._cv.notify_all()

    def pause(self):
        with self._cv:
            self._advance()
            self._paused = True
            self._cv.notify_all()

    def resume(self):
        with self._cv:
            self._advance()
            self._paused = False
            self._cv.notify_all()

    def seek(self):
        with self._cv:
            self._generation += 1
            self._anchor = self._last = self._epoch = None
            self._cv.notify_all()
            return self._generation

    def wait(self, event, *, generation=None):
        """Wait for one ordered event. Explicit gaps break timing continuity."""
        stamp = event.get('ingest_ts_ns')
        gap = event['kind'] == 'gap'
        epoch = event.get('epoch')
        with self._cv:
            token = self._generation
            if generation is not None and generation != token:
                return None
            if self._inflight:
                raise RuntimeError('one replay consumer required')
            if not gap:
                if type(stamp) is not int or not 0 < stamp < 2**63:
                    raise ValueError('receipt required')
                if self._last is not None and (stamp < self._last or epoch != self._epoch):
                    raise ValueError('receipt regression or epoch switch requires gap')
            self._inflight = True
            try:
                while token == self._generation:
                    if self._paused:
                        self._wait(None)
                        continue
                    now = self._advance()
                    if self._anchor is None:
                        if gap:
                            return token
                        self._anchor, self._position = now, stamp
                    # A gap may be undated or carry the timestamp of a
                    # rejected, regressing packet. Never move time backwards.
                    if type(stamp) is int and 0 < stamp < 2**63 and stamp > self._position:
                        remaining = (stamp-self._position)/self._speed
                        self._wait(min(60, float(remaining)/1e9))
                        continue
                    if gap:
                        self._anchor = self._last = self._epoch = None
                    else:
                        self._last, self._epoch = stamp, epoch
                    return token
                return None
            finally:
                self._inflight = False
