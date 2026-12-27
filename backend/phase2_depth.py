"""Offline retention policy. Validate the whole side before discarding deeper levels."""
import hashlib,struct
from functools import lru_cache
from phase1_packets import HEADER,ROW,strict_frames

def limit(request):
    if type(request)!=int or request not in (20,200):raise ValueError('save depth must be 20 or 200')
    return request

class Retention:
    def __init__(self,decoder,save_depth):
        self.decoder=decoder
        self.depth=min(decoder.level,limit(save_depth))
        self.reduced=self.depth<decoder.level
        self.check=lru_cache(2048)(decoder._price)
    def packet(self,data):
        if not self.reduced:
            try:
                if self.depth==20:strict_frames(data,20,self.decoder.segment,self.decoder.sid)
                elif self.depth==5:self.decoder.feed(data,1)
            except (ValueError, ArithmeticError, struct.error):
                return b'!',None
            return data,None
        # Store only an irreversible digest for cross-tail duplicate detection.
        digest=hashlib.sha256(data).digest()
        result=bytearray()
        offset=0
        try:
            frames=strict_frames(data,self.decoder.level,self.decoder.segment,self.decoder.sid)
            for f in frames:
                for row in f['depth']:
                    if row['quantity']:self.check(row['price'])
                size,code,seg,sid,count=HEADER.unpack_from(data,offset)
                keep=min(count,self.depth)
                result.extend(HEADER.pack(HEADER.size+ROW.size*keep,code,seg,sid,keep))
                first=offset+HEADER.size
                result.extend(data[first:first+keep*ROW.size])
                offset+=size
            if not frames or offset!=len(data):raise ValueError('incomplete packet')
        except (ValueError,ArithmeticError,struct.error):
            # Decoder converts a non-frame to an explicit gap + quarantine.
            return b'!',digest
        return bytes(result),digest

def sample(row,save_depth):
    limit(save_depth)
    if row['kind']!='snapshot':return row
    if max(len(row['bids']),len(row['asks']))>row['depth']:raise ValueError('incorrect depth')
    if row['depth']<=save_depth:return row
    bids,asks=row['bids'][:save_depth],row['asks'][:save_depth]
    return dict(row,bids=bids,asks=asks,source_depth=row['depth'],depth=save_depth,
                projected=True,order_counts=all(x[2] is not None for x in bids+asks))
