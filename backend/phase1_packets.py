"""Strict offline boundary for the copied Dhan FullDepth parser. No socket access."""
from recorder.app.dhan_depth import HEADER,ROW,SIDE_CODES,decode_depth_frames,DepthBookAssembler
from orb20 import SEGMENTS

def strict_frames(data,level,segment,sid):
    if type(level)!=int or level not in (20,200) or type(data)!=bytes or not 0<len(data)<=1048576:
        raise ValueError('invalid depth envelope')
    if segment not in SEGMENTS or not str(sid).isdigit() or not 0<int(sid)<2**31:
        raise ValueError('invalid subscription')
    offset=0
    while offset<len(data):
        if len(data)-offset<HEADER.size:raise ValueError('partial header')
        length,code,seg,security,tail=HEADER.unpack_from(data,offset)
        count,remainder=divmod(length-HEADER.size,ROW.size)
        if code==50:raise ValueError('provider disconnect')
        if code not in SIDE_CODES or seg!=SEGMENTS[segment] or security!=int(sid):
            raise ValueError('unrequested frame')
        if not 0<count<=level or remainder or offset+length>len(data):
            raise ValueError('partial or oversized body')
        if level==200 and tail!=count:raise ValueError('row count mismatch')
        offset+=length
    frames=decode_depth_frames(data,level=level)
    for f in frames:
        prior=None
        padded=False
        for x in f['depth']:
            p=x['price']
            if p==x['quantity']==x['orders']==0:
                padded=True
                continue
            if padded or p<=0 or x['quantity']<=0:raise ValueError('invalid depth')
            if prior is not None and (p>=prior if f['side']=='bids' else p<=prior):
                raise ValueError('unordered depth')
            prior=p
        if prior is None:raise ValueError('empty depth')
    return frames
