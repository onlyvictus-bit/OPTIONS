"""Group commit for bursts already in memory. Acknowledge only after durable commit."""
from phase1_raw import Recorder, MAX_BYTES, valid
from phase1_capture import istday
import shutil

class BurstRecorder(Recorder):
    def append_batch(self,rows):
        if self.stop.is_set() or self.failure:raise RuntimeError('writer unavailable')
        if type(rows) not in (tuple,list) or not 0<len(rows)<=128:raise ValueError('batch size')
        size=0
        entries=[]
        for data,ns,seq in rows:
            if type(data)!=bytes or len(data)>MAX_BYTES or not valid(ns) or (seq is not None and not valid(seq)):
                raise ValueError('invalid envelope')
            size+=len(data)
            if size>8388608:raise ValueError('batch byte limit')
            payload,digest=self.retention.packet(data)
            entries.append((self.epoch,'packet',ns,seq,payload,istday(ns//1000000),None)+
                           ((digest,) if self.retention.reduced else ()))
        if shutil.disk_usage(self.folder).free<self.reserve+size:raise OSError('disk reserve')
        with self.db:
            self.db.execute('begin immediate')
            if self.db.execute('select count(*) from pending').fetchone()[0]+len(entries)>4095:
                raise BufferError('staging backlog')
            tail=self.db.execute('select tail from state').fetchone()[0]
            self.db.executemany(self.insert,
                                ((tail+i,*row) for i,row in enumerate(entries,1)))
            self.db.execute('update state set tail=?',(tail+len(entries),))
        self.wake.set()
        return tail+len(entries)
