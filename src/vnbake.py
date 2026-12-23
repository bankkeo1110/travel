# Paints one Vietnamese place over the coarse base of build3.py: cover, water, roads, footprints, routes, bridges and landmarks from vn.py.
import sys,json,math,pickle,ctypes,heapq,collections,numpy as np,cv2,mercantile
from PIL import Image
from pmtiles.reader import Reader,MmapSource
nm=sys.argv[1];O='/home/claude/app/site/data/'+nm+'/';D='/home/claude/dem/vn/'
R_={
 'danang':dict(cap=80000,walk=[(16.0610,108.2222),(16.0612,108.2300),(16.0605,108.2400),(16.0600,108.2468)],bike=[(16.0900,108.2475),(16.1002,108.2775)],
  peaks=[('Đỉnh Bàn Cờ',693,16.1196,108.2867),('Ngũ Hành Sơn',106,16.0040,108.2628)],sights=[('Cầu Rồng',16.0612,108.2279,42),('Chùa Linh Ứng',16.1002,108.2784,80),('Biển Mỹ Khê',16.0640,108.2490,14),('Chợ Hàn',16.0684,108.2243,30)],
  marks=[('dragon',16.06106,108.22437,0,16.06128,108.23146),('quanam',16.1003,108.2788,0)],view=(16.0535,108.2262,150,16.0700,108.2300,40)),
 'hue':dict(cap=70000,walk=[(16.4690,107.5790),(16.4672,107.5800),(16.4690,107.5860),(16.4700,107.5875),(16.4676,107.5902)],bike=[(16.4683,107.5850),(16.4620,107.5700),(16.4537,107.5450)],
  peaks=[('Núi Ngự Bình',103,16.4418,107.5961),('Núi Kim Phụng',475,16.3903,107.5355)],sights=[('Ngọ Môn',16.4677,107.5791,36),('Kỳ Đài',16.4662,107.5805,60),('Chùa Thiên Mụ',16.4537,107.5446,34),('Cầu Trường Tiền',16.4689,107.5889,24),('Chợ Đông Ba',16.4724,107.5886,24)],
  marks=[('ngomon',16.4677,107.5791,-53),('kydai',16.4662,107.5806,-53),('thienmu',16.45335,107.54480,0),('truongtien',16.47015,107.58746,0,16.46763,107.59025)],view=(16.4590,107.5840,190,16.4700,107.5785,20)),
 'phongnha':dict(cap=9000,walk=[(17.6085,106.3040),(17.5980,106.2920),(17.5900,106.2840)],bike=[(17.6122,106.3062),(17.5960,106.2885)],
  peaks=[],sights=[('Động Phong Nha',17.5801,106.2840,40),('Sông Son',17.6030,106.2975,12)],marks=[],view=(17.6040,106.3010,130,17.5870,106.2820,60)),
 'phuyen':dict(cap=40000,walk=[(13.3465,109.2860),(13.3535,109.2932)],bike=[(13.3230,109.2790),(13.3390,109.2800),(13.3465,109.2880)],
  peaks=[],sights=[('Gành Đá Đĩa',13.3542,109.2938,22),('Nhà thờ Mằng Lăng',13.3342,109.2260,30),('Đầm Ô Loan',13.2830,109.2700,12)],marks=[('basalt',13.35425,109.29385,0)],view=(13.35365,109.29455,13,13.3546,109.2933,2)),
}[nm]
meta=json.load(open(O+'meta.json'));LA,LO,KX,KZ=(meta[k] for k in('lat','lon','kx','kz'));X=lambda lo:(lo-LO)*KX;Z=lambda la:-(la-LA)*KZ
F,TAG,PTS,BL=pickle.load(open(D+nm+'.pkl','rb'))
# tiles the basemap leaves out are open sea
rd=Reader(MmapSource(open(D+'vn.pmtiles','rb')))
for t in mercantile.tiles(LO-33500/KX,LA-33500/KZ,LO+33500/KX,LA+33500/KZ,14):
    if rd.get(t.z,t.x,t.y) is None: b=mercantile.bounds(t);F[('sea',t.x,t.y)]=(11,2,3,[[(b.west,b.north),(b.east,b.north),(b.east,b.south),(b.west,b.south)]])
f01=lambda a:a.astype(np.float32)/255;u8=lambda a:np.clip(a*255+.5,0,255).astype(np.uint8);bl=lambda a,s:cv2.GaussianBlur(np.float32(a),(0,0),s)
def ras(size,keys,n,line=1,sup=2):
    m=n*sup;k=m/size;im=np.zeros((m,m),np.uint8)
    for a,b,t,R in F.values():
        if (a,b) not in keys: continue
        P=[np.int32([((X(p)+size/2)*k*16-8,(Z(q)+size/2)*k*16-8) for p,q in r]) for r in R];lo=min(p.min() for p in P);hi=max(p.max() for p in P)
        if t==2: cv2.polylines(im,P,False,255,line,cv2.LINE_8,4)
        else: cv2.fillPoly(im,P,255,cv2.LINE_8,4)
    return f01(cv2.resize(im,(n,n),interpolation=cv2.INTER_AREA))
def save(k,a): Image.fromarray(a,'L' if a.ndim==2 else 'RGBA').save(O+k+'.png',compress_level=9)
WATER={(11,0),(11,1),(11,2)};N=2048;S0,S1=12288,65536
wt=np.maximum(ras(S0,WATER,N),ras(S0,{(12,1),(12,2)},N,1)*.8);fo=np.maximum(ras(S0,{(5,1)},N),.55*ras(S0,{(5,2)},N));ro=ras(S0,{(18,1),(18,2)},N);sand=ras(S0,{(24,1)},N);farm=ras(S0,{(21,1),(21,3)},N);pav=ras(S0,{(22,1),(22,2)},N)
P=ctypes.POINTER(ctypes.c_float);sdf=ctypes.CDLL('/home/claude/src/sdf.so')
def dist(keys,m,mx):
    k=m/S0;S=[]
    for a,b,t,R in F.values():
        if t!=2 or (a,b) not in keys: continue
        for r in R:
            p=[((X(q)+S0/2)*k,(Z(w)+S0/2)*k) for q,w in r]
            if max(c[0] for c in p)<0 or min(c[0] for c in p)>m or max(c[1] for c in p)<0 or min(c[1] for c in p)>m: continue
            S+=[u+v for u,v in zip(p,p[1:])]
    S=np.ascontiguousarray(S,np.float32);d=np.full((m,m),1e9,np.float32);sdf.sdf(d.ctypes.data_as(P),m,ctypes.c_float(S0/m),S.ctypes.data_as(P),len(S),ctypes.c_float(mx));return np.clip(np.sqrt(d)*S0/m/mx,0,1)
road=dist({(9,i) for i in range(1,7)},N,25.5);save('near_p',u8(dist({(7,1),(7,4),(8,1)},4096,12.75)))
# ---- footprints: nearest and largest first, up to the cap; none on the water
wbig=cv2.resize(wt,(N,N));c0=np.array([(X(p[1]),Z(p[0])) for p in R_['walk']+R_['bike']]);im=np.zeros((N*2,N*2),np.uint8);cand=[]
for p,h,fl in BL:
    q=np.float32(np.stack([(p[:,0]-LO)*KX,-(p[:,1]-LA)*KZ],1));c=q.mean(0);cv2.fillPoly(im,[np.int32((q+S0/2)/3*16)],255,cv2.LINE_8,4)
    i,j=int(np.clip((c[1]+S0/2)/6,0,N-1)),int(np.clip((c[0]+S0/2)/6,0,N-1));ar=cv2.contourArea(q)
    if wbig[i,j]>.6 or ar<14: continue
    if any(m[0] in('ngomon','kydai','thienmu') and math.hypot(X(m[2])-c[0],Z(m[1])-c[1])<(50 if m[0]!='thienmu' else 11) for m in R_['marks']): continue
    d=np.hypot(c0[:,0]-c[0],c0[:,1]-c[1]).min();cand.append((d/math.sqrt(ar+max(h-8,0)*20),q,h,ar))
built=f01(cv2.resize(im,(N,N),interpolation=cv2.INTER_AREA));cand.sort(key=lambda c:c[0]);B=[]
for _,q,h,ar in cand[:R_['cap']]:
    (cx,cz),(w,d),an=cv2.minAreaRect(q)
    if w<d: w,d,an=d,w,an+90
    k=max(.62,min(1,ar/max(w*d,1)))**.5;B+=[round(cx*10),round(cz*10),round(w*k*10),round(d*k*10),round(an)%180,0,4,round(min(h,150)*10)]
print(nm,'footprints',len(BL),'drawn',len(B)//8,'height known',np.mean([c[2]>0 for c in cand]))
green=ras(S0,{(26,1),(26,2),(26,3)},N);pav=np.maximum(pav,np.clip((bl(built,5)-.12)*4,0,.85)*(1-fo)*(1-farm)*(1-green)*(1-sand))      # town ground is concrete, not grass
dry=1-np.clip(wt*2,0,1);fo*=dry*(1-np.clip(built*3,0,1));fld=np.zeros((N,N),np.uint8);fld[farm>.5]=60;fld[(sand>.4)&(wt<.5)]=14
w1=ras(S1,WATER,N);f1=np.maximum(ras(S1,{(5,1)},N),.55*ras(S1,{(5,2)},N));r1=ras(S1,{(18,1),(18,2)},N);s1=.42*ras(S1,{(20,1)},N);fa=ras(S1,{(21,1),(21,3)},N);dry1=1-np.clip(w1*2,0,1)
save('mid_a',np.dstack([u8(f1*dry1),u8(r1*dry1),u8(w1),np.zeros((N,N),np.uint8)]));save('mid_b',np.dstack([u8(s1*dry1),np.full((N,N),255,np.uint8),np.where(fa>.5,60,0).astype(np.uint8),np.zeros((N,N),np.uint8)]))
# ---- routes on the mapped network; tiles cut every road, so ends within a few metres are joined
G=collections.defaultdict(list);nodes={};grid=collections.defaultdict(list)
def node(x,z):
    i,j=int(x//6),int(z//6)
    for a in(-1,0,1):
        for b in(-1,0,1):
            for k in grid[i+a,j+b]:
                if math.dist(nodes[k],(x,z))<4: return k
    k=len(nodes);nodes[k]=(x,z);grid[i,j].append(k);return k
FOOT=nm=='hue'                                        # the Trường Tiền bridge is mapped as footways
for k_,(a,b,t,R) in F.items():
    if t==2 and (a==9 or a==7 and (FOOT or not TAG.get(k_,{}).get('bridge'))):
        for r in R:
            q=[(X(x),Z(y)) for x,y in r];e=[]
            for u,v in zip(q,q[1:]): m=max(1,int(math.dist(u,v)//25));e+=[(u[0]+(v[0]-u[0])*i/m,u[1]+(v[1]-u[1])*i/m) for i in range(m)]
            ids=[node(*p) for p in e+[q[-1]]]
            for u,v in zip(ids,ids[1:]):
                if u!=v: l=math.dist(nodes[u],nodes[v])*(1.25 if a==9 and b==1 else 1);G[u].append((v,l));G[v].append((u,l))
seen={};comp=0
for s in G:
    if s in seen: continue
    st=[s];seen[s]=comp
    while st:
        for v,_ in G[st.pop()]:
            if v not in seen: seen[v]=comp;st.append(v)
    comp+=1
big=collections.Counter(seen.values()).most_common(1)[0][0];main=[k for k in G if seen[k]==big]
def route(pts):
    out=[];nr=[min(main,key=lambda k:math.dist(nodes[k],(X(lo),Z(la)))) for la,lo in pts]
    for a,c in zip(nr,nr[1:]):
        D_={a:0};pv={};Q=[(0,a)]
        while Q:
            d,u=heapq.heappop(Q)
            if u==c: break
            for v,l in G[u]:
                if d+l<D_.get(v,1e18): D_[v]=d+l;pv[v]=u;heapq.heappush(Q,(d+l,v))
        r=[c]
        while r[-1]!=a: r.append(pv[r[-1]])
        out+=r[::-1][1 if out else 0:]
        print('   leg',round(D_[c]),end='')
    p=[nodes[k] for k in out];return [(round(x,1),round(z,1)) for x,z in p]
meta['routes']={nm:{k:route(R_[k]) for k in('walk','bike')}}
for k,r in meta['routes'][nm].items(): print('route',k,round(sum(math.dist(a,b) for a,b in zip(r,r[1:]))),'m; off by',[round(min(math.dist(q,(X(lo),Z(la))) for q in r)) for la,lo in R_[k]])
# ---- bridges: join the pieces that tiles cut, then keep the long ones; the page finds the heights
W_={1:13,2:12,3:11,4:10,5:7,6:5};S=[]
for k,(a,b,t,R) in F.items():
    if t==2 and TAG.get(k,{}).get('bridge') and a in(8,9,7)[:3 if FOOT else 2]: S.append([[(X(x),Z(y)) for x,y in R[0]],W_.get(b,8) if a==9 else 5 if a==8 else 3,a])
ch=True
while ch:
    ch=False
    for i in range(len(S)):
        for j in range(len(S)):
            if i==j or not S[i] or not S[j] or S[i][2]!=S[j][2]: continue
            for u,v in[(u,v) for u in(S[i][0],S[i][0][::-1]) for v in(S[j][0],S[j][0][::-1])]:
                    if S[j] and math.dist(u[-1],v[0])<14:
                        d1,d2=np.subtract(u[-1],u[0]),np.subtract(v[-1],v[0])
                        if np.dot(d1,d2)>.9*np.linalg.norm(d1)*np.linalg.norm(d2): S[i][0]=u+v;S[j]=None;ch=True
    S=[s for s in S if s]
S.sort(key=lambda s:-math.dist(s[0][0],s[0][-1]));meta['bridges']=[]
for p,w,a in S:
    p=[(u[0]+(v[0]-u[0])*i/m,u[1]+(v[1]-u[1])*i/m) for u,v in zip(p,p[1:]) for m in[max(1,math.ceil(math.dist(u,v)/24))] for i in range(m)]+[p[-1]]      # short pieces, so the deck can arch
    L=sum(math.dist(u,v) for u,v in zip(p,p[1:]));mid=p[len(p)//2] if len(p)>2 else ((p[0][0]+p[1][0])/2,(p[0][1]+p[1][1])/2)
    if a==7:
        w=9 if L>300 else 3
        if any(b[1]==7 and math.dist((np.mean(b[4::2]),np.mean(b[5::2])),np.mean(p,0))<14 for b in meta['bridges']): continue
    if L<30 or max(abs(v) for q in p for v in q)>6050: continue
    meta['bridges'].append([w,a,None,None]+[round(v,1) for q in p for v in q])
print('bridges',len(meta['bridges']),[round(math.dist(b[4:6],b[-2:])) for b in meta['bridges']][:14])
# banks run close to the paths: give every route dry ground, but keep the water under real crossings
g6=lambda x,z:(int(np.clip((z+S0/2)/6,0,N-1)),int(np.clip((x+S0/2)/6,0,N-1)))
for r in meta['routes'][nm].values():
    q=[(u[0]+(v[0]-u[0])*i/m,u[1]+(v[1]-u[1])*i/m) for u,v in zip(r,r[1:]) for m in[max(1,int(math.dist(u,v)/4))] for i in range(m)];run=[]
    for p in q+[None]:
        if p and wt[g6(*p)]>.2: run.append(p);continue
        if run and len(run)*4<60:
            for x,z in run: i,j=g6(x,z);wt[max(0,i-2):i+3,max(0,j-2):j+3]=0
        run=[]
for m in R_['marks']:
    if m[0]=='basalt': i,j=g6(X(m[2]),Z(m[1]));pav[i-11:i+12,j-11:j+12]=1;fo[i-11:i+12,j-11:j+12]=0;dry[:]=np.maximum(dry,pav)
save('near_a',np.dstack([u8(fo),u8(ro*dry),u8(wt),u8(road)]));save('near_b',np.dstack([u8(bl(built,1)),np.full((N,N),255,np.uint8),fld,u8(pav*dry)]))
meta['peaks']=[[a,e,round(X(lo)),round(Z(la))] for a,e,la,lo in R_['peaks']]+[[a,0,round(X(lo)),round(Z(la)),u] for a,la,lo,u in R_['sights']]
meta['marks']=[[m[0],round(X(m[2]),1),round(Z(m[1]),1),m[3]]+([round(X(m[5]),1),round(Z(m[4]),1)] if len(m)>4 else []) for m in R_['marks']]
a,b,u,c,d,h=R_['view'];meta['view']=[round(X(b)),u,round(Z(a)),round(X(d)),h,round(Z(c))];meta.update(buildings=B,bs=8,town=2 if nm=='phuyen' else 1,lake=-999)      # 2: ground at zero is sea, whatever the map's coastline says
json.dump(meta,open(O+'meta.json','w'),ensure_ascii=False,separators=(',',':'))
open(O+'SOURCES.txt','a').write('Cover, water, roads, bridges and footprints: (c) OpenStreetMap contributors (ODbL), via the Protomaps basemap; building heights are estimates. Fine heights are streamed by the page.\n')
im=np.full((N,N,3),235,np.uint8);im[fo>.4]=(120,170,110);im[farm>.5]=(120,220,200);im[sand>.4]=(130,215,245);im[wt>.5]=(200,150,80);im[road<.15]=(150,150,150)
for i in range(0,len(B),8): cv2.circle(im,(int((B[i]/10+S0/2)/6),int((B[i+1]/10+S0/2)/6)),1,(60,60,150),-1)
px=lambda r:np.int32([((x+S0/2)/6,(z+S0/2)/6) for x,z in r])
cv2.polylines(im,[px(meta['routes'][nm]['walk'])],False,(0,0,255),5);cv2.polylines(im,[px(meta['routes'][nm]['bike'])],False,(255,0,0),5)
for b in meta['bridges']: cv2.polylines(im,[px(list(zip(b[4::2],b[5::2])))],False,(255,0,255),4)
cv2.imwrite(f'/tmp/n_{nm}.jpg',cv2.resize(im,(900,900),interpolation=cv2.INTER_AREA))
