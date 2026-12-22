import struct,zlib,numpy as np
D='/home/claude/dem/sec/'
def mosaic(res=1200,W=6.65,S=45.81,E=9.33,N=47.51):
    ix=open(D+'12.bin','rb').read(); d=open(D+'13.bin','rb').read()
    H=round((N-S)*res);Wd=round((E-W)*res); m=np.full((H,Wd),-1,np.int16)
    for i in range(227):
        o=4+96*i; lon,lat,dx,dy=struct.unpack_from('<4d',ix,o+16); w,h=struct.unpack_from('<II',ix,o+48); off,s=struct.unpack_from('<QI',ix,o+80)
        if round(1/dx)!=res: continue
        a=np.frombuffer(zlib.decompress(d[off:off+s]),'<i2').reshape(h,w)
        c=round((lon-W)*res); r=round((N-lat)*res)-h
        r0,r1=max(0,r),min(H,r+h); c0,c1=max(0,c),min(Wd,c+w)
        if r0<r1 and c0<c1: m[r0:r1,c0:c1]=a[r0-r:r1-r,c0-c:c1-c]
    return m
if __name__=='__main__':
    m=mosaic(); print(m.shape,(m<0).sum())
    for nm,la,lo in(('Niederhorn1963',46.7106,7.7747),('Thunersee558',46.68,7.72),('Eiger3967',46.5776,8.0054),('Jungfrau4158',46.5368,7.9626),('Monch4110',46.5586,7.9974),('Niesen2362',46.645,7.6515),('Interlaken567',46.686,7.86),('Matterhorn',45.9764,7.6586),('MontBlanc',45.8326,6.865)):
        r=int((47.51-la)*1200);c=int((lo-6.65)*1200); print(nm,m[max(0,r-4):r+5,c-4:c+5].max(),m[r,c])
