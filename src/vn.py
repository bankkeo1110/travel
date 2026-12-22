# Vietnam vectors for build2.py: OSM basemap tiles (Protomaps schema) + building footprints, in the (theme, sub, type, rings) form of osm.py
import sys,gzip,math,pickle,collections,glob,numpy as np,cv2,mercantile,mapbox_vector_tile as M,pyarrow.parquet as pq
from pmtiles.reader import Reader,MmapSource
D='/home/claude/dem/vn/'
REG={'danang':(16.056,108.235,'da_nang_0[1-6]'),'hue':(16.465,107.575,'hue_0[23567]'),'phongnha':(17.590,106.285,'quang_tri_03'),'phuyen':(13.325,109.270,'dak_lak_0[12]')}
ROAD={'motorway':1,'trunk':1,'motorway_link':1,'trunk_link':1,'primary':2,'secondary':3,'primary_link':2,'secondary_link':3,'tertiary':4,'tertiary_link':4,'residential':5,'unclassified':5,'living_street':5,'alley':5,'service':6,'driveway':6,'pedestrian':7}
PATH={'track':4,'cycleway':4}
LAND={'wood':(5,1),'forest':(5,1),'nature_reserve':None,'scrub':(5,2),'farmland':(21,1),'orchard':(21,3),'residential':(20,1),'commercial':(20,1),'industrial':(20,1),'beach':(24,1),'sand':(24,1),'bare_rock':(18,2),'scree':(18,1),'pedestrian':(22,1),'wetland':(25,1),'grass':(26,1),'grassland':(26,1),'meadow':(26,1),'park':(26,2),'garden':(26,2),'cemetery':(26,3),'golf_course':(26,1),'pitch':(26,1),'aerodrome':(22,2),'runway':(22,2)}
def ll(t,n=4096):
    b=mercantile.xy_bounds(t);w=(b.right-b.left)/n;R=6378137
    return lambda x,y:(math.degrees((b.left+x*w)/R),math.degrees(2*math.atan(math.exp((b.bottom+y*w)/R))-math.pi/2))
def run(nm):
    la,lo,pat=REG[nm];kx=111320*math.cos(math.radians(la));rd=Reader(MmapSource(open(D+'vn.pmtiles','rb')));F={};A={};P=[];C=collections.Counter()
    def box(r): return lo-r/kx,la-r/111170,lo+r/kx,la+r/111170
    N=box(6900)
    for t in mercantile.tiles(*box(33500),14):
        d=rd.get(t.z,t.x,t.y)
        if not d: continue
        f=ll(t);bb=mercantile.bounds(t);close=bb.east>N[0] and bb.west<N[2] and bb.north>N[1] and bb.south<N[3]
        for lay,v in M.decode(gzip.decompress(d)).items():
            for i,x in enumerate(v['features']):
                g=x['geometry'];p=x['properties'];k=p.get('kind');q=p.get('kind_detail');ty=g['type'];key=None;T={}
                if ty=='Point':
                    if lay in('pois','places') and close and p.get('name'): P.append((*f(*g['coordinates']),{'kind':k,'detail':q,'name':p['name'],'en':p.get('name:en')}))
                    continue
                if lay=='water': key=(11,2) if k=='ocean' else (11,0) if k in('river','stream','canal') or q in('river','canal','stream') else (11,1); 
                elif lay=='landuse': key=LAND.get(k)
                elif lay=='earth' and k=='cliff': key=(18,3)
                elif lay=='landuse' and k in('citywalls',): key=(27,1)
                elif lay=='roads' and close:
                    if p.get('is_tunnel'): continue
                    key=(8,1) if k=='rail' else (1,2) if k=='aerialway' else (9,ROAD[q]) if q in ROAD else (7,PATH.get(q,1)) if k=='path' else None
                    if p.get('is_bridge'): T['bridge']='yes'
                if not key: 
                    if lay!='roads': C[(lay,k)]+=0
                    if lay in('landuse','earth') and k not in('earth',): C[(lay,k)]+=1
                    continue
                if not close and key[0] in(26,22): continue
                if p.get('name'): T['name']=p['name']
                co=g['coordinates'];parts=[co] if ty in('LineString','Polygon') else co
                for j,c in enumerate(parts):
                    line='Line' in ty
                    if line and key[0]==11: key=(12,1 if k=='river' else 2)       # stream centre lines
                    if key[0] in(11,20,21,24,25,26) and line: continue
                    R=[[f(*z) for z in c]] if line else [[f(*z) for z in r] for r in c]
                    F[(lay,t.x,t.y,i,j)]=(*key,2 if line else 3,R);C[key]+=1
                    if T: A[(lay,t.x,t.y,i,j)]=T
    B=[]
    for fn in sorted(glob.glob(D+'b/'+pat+'.parquet')):
        t=pq.read_table(fn).to_pydict()
        for i,(x,y) in enumerate(zip(t['lon_e6'],t['lat_e6'])):
            if abs(x/1e6-lo)*kx>6060 or abs(y/1e6-la)*111170>6060: continue
            r=t['ring'][i];h=t['height_dm'][i] or 0
            if r: q=np.cumsum(np.vstack([[0,0],np.frombuffer(r,'<i2').reshape(-1,2)]),0);p=np.stack([(x+q[:,0])/1e6,(y+q[:,1])/1e6],1)
            else:
                l,w,a=t['length_dm'][i]/20,t['width_dm'][i]/20,math.radians(t['angle_cdeg'][i]/100);c,s=math.cos(a),math.sin(a);p=np.array([[x/1e6+(u*c-v*s)/kx,y/1e6+(u*s+v*c)/111170] for u,v in((l,w),(-l,w),(-l,-w),(l,-w))])
            B.append((p,h/10,t['floors'][i] or 0))
    pickle.dump((F,A,P,B),open(D+nm+'.pkl','wb'));H=np.array([b[1] for b in B]);print('==',nm,len(F),'buildings',len(B),'h median/99%/max',np.median(H),np.percentile(H,99),H.max());print({k:v for k,v in sorted(C.items(),key=str) if v})
    S=1100;im=np.full((S,S,3),225,np.uint8);px=lambda r:np.int32([((a-lo)*kx+6144,(la-b)*111170+6144) for a,b in r])*S//12288
    col={5:(120,170,110),11:(200,150,80),21:(120,220,200),20:(200,205,215),24:(150,225,250),18:(110,110,120),26:(140,210,150),25:(170,190,140),22:(180,180,200)}
    for th in(20,21,26,25,5,18,24,22,11):
        for a,b,t,R in F.values():
            if a==th and t==3: cv2.fillPoly(im,[px(r) for r in R],col[th])
    for p,h,_ in B: cv2.fillPoly(im,[px(p)],(60,60,150) if h<15 else (20,20,230))
    for a,b,t,R in F.values():
        if t==2 and a in(9,7,8,18,12): cv2.polylines(im,[px(R[0])],False,{9:(40,40,40),7:(150,60,150),8:(0,0,0),18:(0,0,160),12:(200,120,40)}[a],2 if a==9 and b<4 else 1,cv2.LINE_AA)
    cv2.imwrite(f'/tmp/v_{nm}.png',im);return P
if __name__=='__main__':
    for n in sys.argv[1:] or REG: 
        P=run(n);print([p[2]['name'] for p in P if p[2]['kind'] in('attraction','peak','monument','memorial','cave_entrance','beach','place_of_worship','castle','citywalls','ruins','viewpoint','museum','lighthouse')][:60])
