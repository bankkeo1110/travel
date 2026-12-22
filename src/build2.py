import sys,pickle,json,ctypes,heapq,math
sys.path.insert(0,'/home/claude/src')
import numpy as np,cv2
from scipy import ndimage as nd
from dem import mosaic
from region import REG;rg=REG[sys.argv[1]];O='/home/claude/app/site/data/'+sys.argv[1]+'/';import os;os.makedirs(O,exist_ok=True)
LA,LO=rg['o']; KX=111320*math.cos(math.radians(LA)); KZ=111170
F,TAG,PTS=pickle.load(open('/home/claude/dem/ch.pkl','rb'))
X=lambda lon:(lon-LO)*KX
Z=lambda lat:-(lat-LA)*KZ
D={r:mosaic(r).astype(np.float32) for r in(1200,)}[1200]
W0,N0=6.65,47.51
def sample(x,z,order=3,src=None):
    lon=LO+x/KX; lat=LA-z/KZ
    return nd.map_coordinates(DS if src is None else src,[(N0-lat)*1200-.5,(lon-W0)*1200-.5],order=order,mode='nearest',output=np.float32,prefilter=order>1)
D[D<0]=np.nan
if np.isnan(D).any(): i=nd.distance_transform_edt(np.isnan(D),return_distances=False,return_indices=True);D=D[tuple(i)]
DS=cv2.GaussianBlur(D.astype(np.float32),(0,0),.55)
def noise(n,cell,wl,seed):
    r=np.random.default_rng(seed);m=int(n*cell/wl)+6;a=r.random((m,m),np.float32)*2-1
    c=np.arange(n)*cell/wl+2;gy,gx=np.meshgrid(c,c,indexing='ij');return nd.map_coordinates(a,[gy,gx],order=3,mode='nearest',output=np.float32)
class Win:
    def __init__(s,cx,cz,size,n): s.x0,s.z0,s.size,s.n,s.c=cx-size/2,cz-size/2,size,n,size/n
    def grid(s): c=(np.arange(s.n)+.5)*s.c; return np.meshgrid(s.x0+c,s.z0+c)
    def ras(s,keys,n,line=0,sup=1):
        im=np.zeros((n*sup,n*sup),np.uint8);k=n*sup/s.size
        for a,b,t,R in F.values():
            if (a,b) not in keys or t==1: continue
            P=[np.int32([((X(p)-s.x0)*k*16-8,(Z(q)-s.z0)*k*16-8) for p,q in r]) for r in R]
            if min(p.min() for p in P)<-2**27 : continue
            if max(p[:,0].max() for p in P)<0 or min(p[:,0].min() for p in P)>n*sup*16 or max(p[:,1].max() for p in P)<0 or min(p[:,1].min() for p in P)>n*sup*16: continue
            if t==2: cv2.polylines(im,P,False,255,max(1,line),cv2.LINE_8,4)
            else: cv2.fillPoly(im,P,255,cv2.LINE_8,4)
        return cv2.resize(im,(n,n),interpolation=cv2.INTER_AREA) if sup>1 else im
near=Win(0,0,12288,1024); mid=Win(*rg['mid'],65536,1024); far=Win(X(7.99),Z(46.66),170000,1024)
FOR={(5,1)};LAKE={(11,1),(11,0)};ROCK={(18,2),(18,3)};SCR={(18,1)};ICE={(6,1)}
f01=lambda a:a.astype(np.float32)/255
# flat = lake detection in the DEM (lakes outside the OSM extract)
flat=(nd.maximum_filter(D,5)-nd.minimum_filter(D,5))<=1
lab,k=nd.label(flat);sz=nd.sum(flat,lab,range(k+1));big=(sz>60)[lab]
big=nd.binary_dilation(big,iterations=2).astype(np.float32)
def ao(h,c):
    o=np.zeros_like(h)
    for r in(3,8,20): o+=np.clip((cv2.GaussianBlur(h,(0,0),r)-h)/(r*c),-1,1)
    return np.clip(1-o*.9,.25,1)
def levels(w,riv,h0,c):
    o=np.zeros_like(h0);lb,k=nd.label(w>.35)
    med=nd.median(h0,lb,range(k+1));sz=nd.sum(w>.35,lb,range(k+1));o=np.where(sz[lb]*c*c>9e4,med[lb],nd.minimum_filter(h0,3))
    lo=nd.minimum_filter(h0,max(3,int(150/c)|1));m=(riv>.3).astype(np.float32);g=lambda a:cv2.GaussianBlur(a.astype(np.float32),(0,0),220/c)
    return np.where(riv>.3,g(lo*m)/np.maximum(g(m),1e-3),o)
def slope(h,c): gy,gx=np.gradient(h,c); return np.hypot(gx,gy)
def save(nm,a): 
    import os;from PIL import Image
    if a.dtype==np.uint16: cv2.imwrite(O+nm+'.png',a,[cv2.IMWRITE_PNG_COMPRESSION,9])
    else: Image.fromarray(a,{2:'L',3:{2:'LA',4:'RGBA'}.get(a.shape[-1])}[a.ndim]).save(O+nm+'.png',compress_level=9)
    print(nm,a.shape,a.dtype,os.path.getsize(O+nm+'.png')//1024,'KB')
u8=lambda a:np.clip(a*255+.5,0,255).astype(np.uint8)
meta={'lat':LA,'lon':LO,'kx':KX,'kz':KZ,'win':{}}
# ---- far
gx,gz=far.grid();h=sample(gx,gz,1);h=cv2.GaussianBlur(h,(0,0),.5)
save('far_h',np.uint16(np.clip(h,0,None)*10));w=sample(gx,gz,1,big)
save('far_a',np.dstack([u8(w),u8(ao(h,far.c))]))
# ---- mid
PK=json.load(open('/home/claude/src/peaks.json'))
gx2,gz2=np.meshgrid(mid.x0+(np.arange(2048)+.5)*32,mid.z0+(np.arange(2048)+.5)*32)
h=sample(gx2,gz2);n=2048;h0_=h.copy()
h+=.9*(h-cv2.GaussianBlur(h,(0,0),3.2))*np.clip((h-1100)/700,0,1)       # undo the 90 m smoothing on crests
sl_=cv2.GaussianBlur(slope(h,32),(0,0),1.5);al=np.clip((h-1500)/1300,0,1);amp=np.clip((sl_-.25)*1.5,0,1.4)*(.35+.95*al)
nn=lambda wl,sd:noise(n,32,wl,sd)
wx=nn(1500,31)*160;wz=nn(1500,32)*160
def ridge(wl,sd): return nd.map_coordinates(1-np.abs(nn(wl,sd))*2,[np.arange(n)[:,None]+wz/32,np.arange(n)[None,:]+wx/32],order=1,mode='nearest',output=np.float32)
h+=amp*(ridge(1150,33)*62+ridge(520,34)*40+ridge(240,35)*22+ridge(115,36)*10)
for nm,e,la,lo in PK:
    r=(X(lo)-gx2)**2+(Z(la)-gz2)**2;w=np.where(r<500**2,h0_,-1);j=np.unravel_index(w.argmax(),w.shape);r=(gx2-gx2[j])**2+(gz2-gz2[j])**2
    h+=np.exp(-r/(2*230**2))*(e+8-h[j])
h=np.ascontiguousarray(h,np.float32);hard=np.clip(.15+sl_*.75,0,.9).astype(np.float32)*np.clip((h-620)/300,0,1);hard=np.ascontiguousarray(hard,np.float32);hb=h.copy()
lib=ctypes.CDLL('/home/claude/src/ero.so');P=ctypes.POINTER(ctypes.c_float);lib.erode(h.ctypes.data_as(P),hard.ctypes.data_as(P),n,ctypes.c_float(32),3200000);print('mid erosion',float(np.abs(h-hb).mean()))
hmid=h
lake=f01(mid.ras(LAKE,2048,sup=2));fo=f01(mid.ras(FOR,2048,sup=2));ro=np.maximum(f01(mid.ras(ROCK,2048,sup=2)),.5*f01(mid.ras(SCR,2048,sup=2)));ice=f01(mid.ras(ICE,2048,sup=2))
inside=np.ones_like(h);riv=f01(mid.ras({(11,0)},2048,sup=2));fo=np.maximum(fo,.55*f01(mid.ras({(5,2)},2048,sup=2)))
h2=h;s2=slope(cv2.GaussianBlur(h2,(0,0),1.5),32)
nz=noise(2048,32,900,1)*.5+noise(2048,32,300,2)*.35+noise(2048,32,110,3)*.25
syn=np.clip((nz+.55*np.clip(s2/.45,0,1.4)-.28)*3,0,1)*np.clip((1880-h2+nz*160)/90,0,1)*np.clip((s2-.06)/.1,0,1)
fo=fo*inside+syn*(1-inside)
srk=np.clip((s2-.85+nz*.25)*2.5,0,1)*np.clip((h2-900)/600,0,1)+np.clip((h2-2350+nz*250)/300,0,1)
ro=np.clip(np.maximum(ro,srk*np.where(fo>.5,.3,1)),0,1)
sice=np.clip((h2-2950+nz*250)/200,0,1)*np.clip((.75-s2)*4,0,1);ice=ice*inside+sice*(1-inside)
wl=sample(gx2,gz2,1,big);lake=np.maximum(lake,wl*(1-inside))
sett=f01(mid.ras({(4,i) for i in range(6)},2048,sup=2));sett=np.maximum(np.clip(cv2.GaussianBlur(sett,(0,0),1.2)*2.2,0,1),.42*f01(mid.ras({(20,1)},2048,sup=2)))
def fields(w,n):                              # every field its own tone
    im=np.zeros((n,n),np.uint8);k=n/w.size
    for i,(a,b,t,R) in enumerate(F.values()):
        if a==21: cv2.fillPoly(im,[np.int32([((X(p)-w.x0)*k*16-8,(Z(q)-w.z0)*k*16-8) for p,q in r]) for r in R],60+(i*7919)%190 if b==1 else 30,cv2.LINE_8,4)
    return im
lk_=cv2.GaussianBlur(np.float32(lake>.3),(0,0),1);h=np.where(lake>.35,levels(lake,riv,h0_,32),h);hmid=h
save('mid_h',np.uint16(np.clip(h,0,None)*10))
save('mid_a',np.dstack([u8(fo),u8(ro),u8(lake),u8(ice)]));save('mid_b',np.dstack([u8(sett),u8(ao(h,32)),fields(mid,2048),np.zeros((2048,2048),np.uint8)]))
# ---- near
gx,gz=near.grid();h=sample(gx,gz);n=near.n
fo=f01(near.ras(FOR,2048,sup=2));lake=f01(near.ras(LAKE,2048,sup=2));ro=np.maximum(f01(near.ras(ROCK,2048,sup=2)),.5*f01(near.ras(SCR,2048,sup=2)))
f1=cv2.resize(fo,(n,n),interpolation=cv2.INTER_AREA);l1=cv2.resize(lake,(n,n),interpolation=cv2.INTER_AREA)
blt=cv2.resize(f01(near.ras({(4,i) for i in range(6)},2048,sup=2)),(n,n),interpolation=cv2.INTER_AREA);h0n=h.copy();h-=rg.get('dsm',5)*np.clip(cv2.GaussianBlur(blt,(0,0),5)*1.6,0,1);h-=14*cv2.GaussianBlur(f1,(0,0),4)              # the DEM is a surface model: take the canopy off
s=slope(cv2.GaussianBlur(h,(0,0),2),near.c)
town=1-np.clip(cv2.GaussianBlur(np.float32(blt>.05),(0,0),6)*2.2,0,.93)
cl_=near.ras({(18,3)},n)                             # mapped cliff lines: turn the smeared slope into a wall
if cl_.any() and rg['wall']:
    dc=nd.distance_transform_edt(cl_==0)*near.c;m_=cv2.GaussianBlur(h,(0,0),6);A_=(nd.maximum_filter(m_,13)-nd.minimum_filter(m_,13))/2
    w_=np.clip(1.25-dc/75,0,1)*np.clip((A_-18)/25,0,1);w_=cv2.GaussianBlur(w_.astype(np.float32),(0,0),1.5);h=h*(1-w_)+(m_+A_*np.tanh((h-m_)/(A_*.30+1)))*w_
    s=slope(cv2.GaussianBlur(h,(0,0),1.2),near.c)
base=h.copy();amp=np.clip((s-.18)*1.6,0,1.3)*rg['rough']*town
rd=lambda wl,sd:1-np.abs(noise(n,near.c,wl,sd))*2
h+=amp*(rd(420,11)*13+rd(190,12)*8+rd(85,13)*4.5+rd(40,14)*2)
h+=(noise(n,near.c,260,15)*3+noise(n,near.c,110,16)*1.6+noise(n,near.c,48,17)*.6)*town
# limestone bands: terraces on the steep walls
st=36;q=(h+noise(n,near.c,500,18)*22+noise(n,near.c,120,19)*7)/st;fr=q-np.floor(q);t=fr**3*(fr*(fr*6-15)+10)
k_=np.clip((s-.62)*2.2,0,.85)*rg['wall'];h+=k_*(t-fr)*st
hard=(np.clip(.25+s*1.1,0,1)*town*rg['rough']).astype(np.float32);hard=np.ascontiguousarray(hard)
lib=ctypes.CDLL('/home/claude/src/ero.so');P=ctypes.POINTER(ctypes.c_float);h=np.ascontiguousarray(h,np.float32)
hb=h.copy();lib.erode(h.ctypes.data_as(P),hard.ctypes.data_as(P),n,ctypes.c_float(near.c),900000)
print('erosion',float(np.abs(h-hb).mean()),float((hb-h).max()))
h=h+np.clip(base-h,-45,45)*0  # keep
riv=f01(near.ras({(11,0)},1024,sup=4));lk=np.maximum(f01(near.ras({(11,1)},1024,sup=4)),riv);lv=levels(lk,riv,h0n,near.c);wet=lk>.35
if wet.any():
    dw,ix=nd.distance_transform_edt(~wet,return_indices=True);dw*=near.c;L_=lv[tuple(ix)]
    h=np.where(wet,lv,np.clip(h,np.where(dw<30,L_+np.clip(dw*.05,0,1.5),-1e9),np.where(dw<60,L_+1+dw*.85,1e9)))
    meta['lake']=float(np.median(lv[lk>.9])) if rg.get('lake') else -999
# blend into the mid level at the border
hm=nd.map_coordinates(hmid,[(gz-mid.z0)/32-.5,(gx-mid.x0)/32-.5],order=1,output=np.float32);e=np.minimum.reduce([np.arange(n)[None,:].repeat(n,0),np.arange(n)[:,None].repeat(n,1)]);e=np.minimum(e,e[::-1,::-1]);b=np.clip(e/50,0,1)
h=hm*(1-b)+h*b
save('near_h',np.uint16(np.clip(h,0,None)*10))
s=slope(h,near.c);s2=cv2.resize(s,(2048,2048),interpolation=cv2.INTER_CUBIC)
nz=noise(2048,6,120,21)*.5+noise(2048,6,40,22)*.4
fo=np.clip(fo*(1-np.clip((s2-1.25)*3,0,1)),0,1)
rk=np.clip((s2-.88+nz*.3)*3.5,0,1);ro=np.clip(np.maximum(ro*.85,rk),0,1)
def dist(keys,n,mx):
    k=n/near.size;S=[]
    for a,b,t,R in F.values():
        if t!=2 or (a,b) not in keys: continue
        for r in R:
            p=[((X(q)-near.x0)*k,(Z(w)-near.z0)*k) for q,w in r]
            if max(c[0] for c in p)<0 or min(c[0] for c in p)>n or max(c[1] for c in p)<0 or min(c[1] for c in p)>n: continue
            S+=[u+v for u,v in zip(p,p[1:])]
    S=np.ascontiguousarray(S,np.float32);d=np.full((n,n),1e9,np.float32);L_=ctypes.CDLL('/home/claude/src/sdf.so')
    L_.sdf(d.ctypes.data_as(P),n,ctypes.c_float(near.size/n),S.ctypes.data_as(P),len(S),ctypes.c_float(mx));return np.clip(np.sqrt(d)*near.size/n/mx,0,1)
for a,b,t,R in list(F.values()):                    # single trees and rows
    if a!=23: continue
    for r in R:
        q=[((X(x)-near.x0)/6,(Z(y)-near.z0)/6) for x,y in r]
        if b==2: q=[(u[0]+(v[0]-u[0])*j/m,u[1]+(v[1]-u[1])*j/m) for u,v in zip(q,q[1:]) for m in [max(1,int(math.dist(u,v)/1.6))] for j in range(m)]
        for x,y in q:
            if 0<x<2047 and 0<y<2047: fo[int(y),int(x)]=1
road=dist({(9,i) for i in range(1,7)},2048,25.5);trail=dist({(7,1),(7,4),(8,1),(8,6)},4096,12.75)
pav=f01(near.ras({(22,1)},2048,sup=2))
if 'old' in rg: pav=np.maximum(pav,cv2.fillPoly(np.zeros((2048,2048),np.uint8),[np.int32([((X(x)-near.x0)/6,(Z(y)-near.z0)/6) for y,x in rg['old']])],1)*(1-np.clip(fo+lake,0,1)))
ro=ro*(1-pav)
save('near_a',np.dstack([u8(fo),u8(ro),u8(lake),u8(road)]))
save('near_b',np.dstack([u8(cv2.GaussianBlur(f01(near.ras({(4,i) for i in range(6)},2048,sup=2)),(0,0),1.0)),u8(cv2.resize(ao(h,near.c),(2048,2048))),fields(near,2048),u8(pav)]))
save('near_p',u8(trail))
for nm,w_ in(('near',near),('mid',mid),('far',far)): meta['win'][nm]=[w_.x0,w_.z0,w_.size]

# ---- buildings: cover each footprint with up to six gabled blocks
def blocks(p):
    (cx,cz),(w,d),an=cv2.minAreaRect(p);ar=cv2.contourArea(p)
    if w*d<9: return []
    if w<d: w,d,an=d,w,an+90
    if ar/(w*d)>.80 or ar<130: return [(cx,cz,w,d,an)]
    c,s_=math.cos(math.radians(an)),math.sin(math.radians(an));q=p-[cx,cz];u=np.stack([q[:,0]*c+q[:,1]*s_,-q[:,0]*s_+q[:,1]*c],1)
    g=max(1.,max(w,d)/70);W_,D_=int(w/g)+2,int(d/g)+2;m=cv2.fillPoly(np.zeros((D_,W_),np.uint8),[np.int32((u+[w/2,d/2])/g*16)],1,cv2.LINE_8,4);T=m.sum();o=[]
    for _ in range(6):
        H=np.zeros(W_+1,int);best=(0,)
        for y in range(D_):
            H[:-1]=(H[:-1]+1)*m[y];st=[]
            for x in range(W_+1):
                x0=x
                while st and st[-1][1]>=H[x]:
                    x0,hh=st.pop()
                    if hh*(x-x0)>best[0]: best=(hh*(x-x0),x0,x,y-hh+1,y+1)
                st.append((x0,H[x]))
        if best[0]<max(12/g/g,T*.05): break
        _,x0,x1,y0,y1=best;m[y0:y1,x0:x1]=0;U,V_=((x0+x1)/2*g-w/2),((y0+y1)/2*g-d/2);a_,b_=(x1-x0)*g,(y1-y0)*g;A_=an
        if a_<b_: a_,b_,A_=b_,a_,an+90
        o.append((cx+U*c-V_*s_,cz+U*s_+V_*c,a_+.5,b_+.5,A_))
        if m.sum()<T*.1: break
    return o
num=lambda v:float(str(v).split()[0].replace('m','')) if v and str(v).split()[0].replace('m','').replace('.','',1).isdigit() else 0
old=np.float32([(X(x),Z(y)) for y,x in rg['old']]) if 'old' in rg else None
B=[];nb=0;marks=[]
hh_=lambda x,z:float(cv2.remap(h.astype(np.float32),np.float32([[(x-near.x0)/12-.5]]),np.float32([[(z-near.z0)/12-.5]]),cv2.INTER_LINEAR)[0,0])
for key_,(a,b,t,R) in F.items():
    if a!=4: continue
    p=np.float32([(X(q),Z(r)) for q,r in R[0]]);c=p.mean(0)
    if max(abs(c[0]),abs(c[1]))>6060: continue
    g=TAG.get(key_,{})
    if g.get('name') in rg.get('skip',()) : continue
    if g.get('building') in('roof','carport','garage','garages','greenhouse') and cv2.contourArea(p)<60: continue
    nb+=1;H=num(g.get('height')) or num(g.get('building:levels'))*2.9+(1 if g.get('building:levels') else 0);H=min(H,70)
    sty=1 if old is not None and cv2.pointPolygonTest(old,(float(c[0]),float(c[1])),False)>=0 else rg['style']
    bl=blocks(p)
    for x,z,w,d,an in bl: B+=[round(x*10),round(z*10),round(w*10),round(d*10),round(an)%180,b,sty,round(H*10)]
    if b==5 and bl and g.get('building')!='chapel' and cv2.contourArea(p)>150:
        x,z,w,d,an=max(bl,key=lambda q:q[2]*q[3]);an=math.radians(an);r=w/2-min(3,d/4);marks.append(['tower',round(x+math.cos(an)*r,1),round(z+math.sin(an)*r,1),round(math.degrees(an)),5.5,20,14])
print('buildings',nb,'blocks',len(B)//8)
# ---- routes over the real path and rail network
def graph(ok):
    G={}
    for k,(a,b,t,R) in F.items():
        if t!=2 or not ok(a,b,TAG.get(k,{})): continue
        for r in R:
            for p,q in zip(r,r[1:]):
                P_,Q_=[(round(v[0]*1e6),round(v[1]*1e6)) for v in(p,q)];l=math.hypot((p[0]-q[0])*KX,(p[1]-q[1])*KZ);G.setdefault(P_,[]).append((Q_,l,(a,b)));G.setdefault(Q_,[]).append((P_,l,(a,b)))
    return G
def route(G,pts,cost=lambda k:1):
    nr=lambda la,lo:min(G,key=lambda k:math.hypot((k[0]/1e6-lo)*KX,(k[1]/1e6-la)*KZ));out=[]
    for A,C in zip(pts,pts[1:]):
        a,c=nr(*A),nr(*C);D_={a:0};pv={};Q=[(0,a)]
        while Q:
            d,u=heapq.heappop(Q)
            if u==c:break
            if d>D_[u]:continue
            for v,l,k in G[u]:
                e=d+l*cost(k)
                if e<D_.get(v,1e18):D_[v]=e;pv[v]=u;heapq.heappush(Q,(e,v))
        r=[c]
        while r[-1]!=a:
            if r[-1] not in pv: print('NO ROUTE',A,C);r=[a];break
            r.append(pv[r[-1]])
        out+=r[::-1][1 if out else 0:]
    return [(round((k[0]/1e6-LO)*KX,1),round(-(k[1]/1e6-LA)*KZ,1)) for k in out]
ln=lambda r:sum(math.dist(a,b) for a,b in zip(r,r[1:]))
G=graph(lambda a,b,g:a==7 or a==9 and b>1);meta['routes']={}
for nm,o in rg['routes'].items():
    meta['routes'][nm]={k:route(G,v,(lambda k:3 if k==(7,1) else 1) if k=='bike' else (lambda k:(4 if k[0]==7 else 1) if nm=='bern' else 1 if k[0]==7 or k[1]>4 else 1.6)) for k,v in o.items()}
    for k,r in meta['routes'][nm].items(): e=[hh_(*q) for q in r];print('route',nm,k,round(ln(r)),'m',round(e[0]),'->',round(e[-1]),'min/max',round(min(e)),round(max(e)))
meta['trains']=[]
def rails(sub):                                      # tunnels are missing from the layer: bridge the gaps between loose ends
    G=graph(lambda a,b,g:a==8 and b in sub);e=[k for k,v in G.items() if len(v)==1]
    for i,p in enumerate(e):
        for q in e[:i]:
            l=math.hypot((p[0]-q[0])/1e6*KX,(p[1]-q[1])/1e6*KZ)
            if l<420: G[p].append((q,l*3,(8,1)));G[q].append((p,l*3,(8,1)))
    return G
for t in rg.get('trains',[]): r=route(rails(t['sub']),t['via']);print('train',t['name'],round(ln(r)));meta['trains'].append({k:v for k,v in t.items() if k not in('via','sub')}|{'pts':r})
# ---- cableways, bridges, waterfalls
near_=lambda x,y:max(abs(X(x)),abs(Z(y)))<6100
meta['cables']=[[b]+[round(v,1) for p in R[0] for v in(X(p[0]),Z(p[1]))] for a,b,t,R in F.values() if a==1 and b<3 and near_(*R[0][0]) and near_(*R[0][-1])]
S={}
for k,(a,b,t,R) in F.items():
    g=TAG.get(k,{})
    if t!=2 or g.get('bridge') in(None,'no') or a not in(7,8,9) or (a,b)==(8,2) or not near_(*R[0][0]): continue
    S[k]=[[(X(p),Z(q)) for p,q in R[0]],{7:3.2,8:4.6,9:[0,13,12,11,10,8,5,6][min(b,7)] if a==9 else 8}[a],a]
ks=list(S);ch=True
while ch:                                            # join split ways end to end
    ch=False
    for i in list(S):
        for j in list(S):
            if i==j or i not in S or j not in S or S[i][2]!=S[j][2]: continue
            p,q=S[i][0],S[j][0]
            for u in(p,p[::-1]):
                for v in(q,q[::-1]):
                    if i in S and j in S and math.dist(u[-1],v[0])<.6:
                        d1=np.subtract(u[-1],u[-2]);d2=np.subtract(v[1],v[0])
                        if np.dot(d1,d2)>.7*np.linalg.norm(d1)*np.linalg.norm(d2): S[i][0]=u+v[1:];S[i][1]=max(S[i][1],S[j][1]);del S[j];ch=True
meta['bridges']=[]
for p,w,a in S.values():
    if ln(p)<26: continue
    def end(q,r): d=np.subtract(q,r);d=d/max(np.linalg.norm(d),.1);return max(hh_(q[0]+d[0]*t,q[1]+d[1]*t) for t in(0,8,16))
    meta['bridges'].append([w,a,round(end(p[0],p[1]),1),round(end(p[-1],p[-2]),1)]+[round(v,1) for q in p for v in q])
print('cables',len(meta['cables']),'bridges',len(meta['bridges']),[ (b[0],round(b[2]),round(b[3])) for b in meta['bridges']][:12])
meta['falls']=[]
for x,y,g in PTS:
    if 'waterfall' not in g.values() or not near_(x,y) or not rg['wall']: continue
    x,z=X(x),Z(y);hs=cv2.GaussianBlur(h.astype(np.float32),(0,0),1);gz_,gx_=np.gradient(hs,12);at_=lambda f,x,z:float(cv2.remap(f.astype(np.float32),np.float32([[(x-near.x0)/12-.5]]),np.float32([[(z-near.z0)/12-.5]]),cv2.INTER_LINEAR)[0,0])
    H=(num(g.get('height')) or 160)*.55
    def walk_(sg,x,z,lim):
        o=[]
        for _ in range(70):
            a,b=at_(gx_,x,z),at_(gz_,x,z);l=math.hypot(a,b)
            if l<.45 and len(o)>4 or abs(at_(h,x,z)-at_(h,x0,z0))>lim: break
            x+=sg*a/max(l,.01)*4;z+=sg*b/max(l,.01)*4;o.append((round(x,1),round(z,1)))
        return o
    x0,z0=x,z;p=walk_(1,x,z,H)[::-1]+[(round(x,1),round(z,1))]+walk_(-1,x,z,H);dr=at_(h,*p[0])-at_(h,*p[-1]);print('fall',g.get('name'),round(dr),len(p))
    if dr>50: meta['falls'].append([7 if H>150 else 4]+[v for q in p for v in q])
# ---- labels
lab=[]
for nm,e,la,lo in rg['peaks']:
    r=int((N0-la)*1200);c=int((lo-W0)*1200);w=D[r-6:r+7,c-6:c+7];j=np.unravel_index(w.argmax(),w.shape);lab.append([nm,e,round(X(W0+(c-6+j[1]+.5)/1200)),round(Z(N0-(r-6+j[0]+.5)/1200))]);print(nm,e,w.max(),end=' | ')
for nm,la,lo,up in rg.get('sights',[]): lab.append([nm,0,round(X(lo)),round(Z(la)),up])
for m in rg.get('marks',[]): marks.append([m[0],round(X(m[2]),1),round(Z(m[1]),1)]+list(m[3:]))
meta.update(buildings=B,bs=8,peaks=lab,marks=marks)
json.dump(meta,open(O+'meta.json','w'),ensure_ascii=False,separators=(',',':'))
print('\nmeta',os.path.getsize(O+'meta.json')//1024,'KB')
sh=lambda h,c:(lambda g:np.clip((g[1]*-.6+g[0]*-.6+1)/np.sqrt(1+g[0]**2+g[1]**2)/1.3,0,1))(np.gradient(h,c))
im=np.dstack([cv2.resize(sh(h,12)*255,(1000,1000))]*3).astype(np.uint8);im2=cv2.resize(np.dstack([lake,fo,np.maximum(ro,blt.repeat(2,0).repeat(2,1))])*255,(1000,1000)).astype(np.uint8)
px=lambda r:[np.int32([((x-near.x0)/12.288,(z-near.z0)/12.288) for x,z in r])]
for i,o in enumerate(meta['routes'].values()): cv2.polylines(im,px(o['walk']),False,(0,0,255),2);cv2.polylines(im,px(o['bike']),False,(255,0,0),2)
for t in meta['trains']: cv2.polylines(im,px(t['pts']),False,(0,200,0),2)
for c_ in meta['cables']: cv2.polylines(im,px(list(zip(c_[1::2],c_[2::2]))),False,(0,200,255),1)
cv2.imwrite(f'/tmp/n_{sys.argv[1]}.jpg',np.hstack([im,im2]))
