import struct,zlib,collections,pickle
D='/home/claude/dem/sec/'
def vis(b,p):
    r=s=0
    while 1:
        x=b[p];p+=1;r|=(x&127)<<s;s+=7
        if x<128:return r,p
def z(n):return (n>>1)^-(n&1)
def geom(b,p,x,y):
    t=b[p];p+=1
    if t==1: a,p=vis(b,p);c,p=vis(b,p);x+=z(a);y+=z(c);return t,[[(x/1e7,y/1e7)]],p,x,y
    sizes=[]
    if t==2: m,p=vis(b,p);sizes=[m]
    elif t in(3,4,5):
        k,p=vis(b,p)
        if t==4: sizes=[k]
        else:
            for _ in range(k): m,p=vis(b,p);sizes.append(m)
    elif t==6:
        k,p=vis(b,p)
        for _ in range(k):
            q,p=vis(b,p)
            for _ in range(q): m,p=vis(b,p);sizes.append(m)
    else: raise ValueError(t)
    R=[]
    for m in sizes:
        r=[]
        for _ in range(m):
            a,p=vis(b,p);c,p=vis(b,p);x+=z(a);y+=z(c);r.append((x/1e7,y/1e7))
        R.append(r)
    return t,R,p,round(R[0][0][0]*1e7),round(R[0][0][1]*1e7)
def load():
    s=open(D+'6.bin','rb').read();g=open(D+'7.bin','rb').read();F={};bad=0
    for i in range(len(s)//160):
        r=s[4+160*i:4+160*i+160]; n,=struct.unpack_from('<I',r,20); oa,sa,ra,ob,sb,rb=struct.unpack_from('<6Q',r,40)
        A=zlib.decompress(g[oa:oa+sa]);B=zlib.decompress(g[ob:ob+sb]);ids=[];p=0
        for _ in range(n): x,p=vis(A,p);ids.append(x)
        th=A[p:p+n];su=A[p+n:p+2*n];p=x=y=0
        try:
            for k in range(n):
                t,R,p,x1,y1=geom(B,p,x,y)
                if k==0:x,y=x1,y1
                F[ids[k]]=(th[k],su[k],t,R)
        except Exception as e: bad+=1;print('bad',i,n,k,repr(e),p,len(B))
        else:
            if p!=len(B): print('len',i,p,len(B))
    print(len(F),'bad',bad); return F
if __name__=='__main__':
    F=load(); pickle.dump(F,open('/home/claude/dem/F.pkl','wb'))
    c=collections.Counter((a,b,t) for a,b,t,_ in F.values()); print(sorted(c.items()))
