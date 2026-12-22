# Extract the layers build.py needs from the Switzerland OSM file, in the same (theme, sub, type, rings) form as vec.py
import osmium,pickle,collections,sys
from osmium.filter import KeyFilter
W,S,E,N=7.08,46.20,8.46,47.12
NEAR=[(46.933,7.448),(46.6865,7.6815),(46.578,7.905)]      # building detail only around the places
F={};A={};P=[];c=collections.Counter()
inb=lambda x,y:W<x<E and S<y<N
near=lambda x,y:any(abs(y-a)<.058 and abs(x-b)<.085 for a,b in NEAR)
def put(k,th,su,t,R,tags=None):
    F[k]=(th,su,t,R);c[(th,su)]+=1
    if tags:A[k]=tags
ROAD={'motorway':1,'trunk':1,'motorway_link':1,'trunk_link':1,'primary':2,'secondary':3,'primary_link':2,'secondary_link':3,'tertiary':4,'residential':5,'unclassified':5,'living_street':5,'service':6,'pedestrian':7}
PATH={'footway':1,'path':1,'bridleway':1,'steps':1,'track':4,'cycleway':4}
def area(o,t):
    if 'building' in t: return (4,{'residential':1,'house':1,'apartments':2,'commercial':3,'retail':3,'industrial':4,'church':5,'cathedral':5,'chapel':5}.get(t['building'],0))
    l,n,w=t.get('landuse'),t.get('natural'),t.get('waterway')
    if l=='forest' or n=='wood': return (5,1)
    if n=='scrub': return (5,2)
    if n=='glacier': return (6,1)
    if n=='water' or w=='riverbank' or l=='reservoir': return (11,0 if t.get('water') in('river','canal','stream') or w=='riverbank' else 1)
    if n=='scree' or n=='shingle': return (18,1)
    if n in('bare_rock','rock'): return (18,2)
    if l in('residential','commercial','industrial','retail'): return (20,1)
    if l in('farmland','vineyard','orchard'): return (21,{'farmland':1,'vineyard':2,'orchard':3}[l])
    if t.get('highway')=='pedestrian' or t.get('place')=='square': return (22,1)
fp=osmium.FileProcessor(sys.argv[1]).with_areas().with_filter(KeyFilter('building','landuse','natural','waterway','highway','railway','aerialway','place','leisure'))
KEEP=('name','height','building:levels','roof:shape','roof:levels','bridge','layer','ele','building','railway','aerialway','waterway','natural','surface')
for o in fp:
    t=o.tags;y=o.type_str()
    if y=='n':
        if not inb(o.location.lon,o.location.lat): continue
        x,q=o.location.lon,o.location.lat
        if t.get('natural')=='tree' and near(x,q): put(('n',o.id),23,1,1,[[(x,q)]])
        elif t.get('natural') in('peak',) or t.get('waterway')=='waterfall' or t.get('natural')=='waterfall' or t.get('place') in('village','town','city','hamlet','suburb') or t.get('railway')=='station' or t.get('aerialway')=='station': P.append((x,q,{k:t[k] for k in KEEP if k in t}|{k:t[k] for k in('place',) if k in t}))
    elif y=='w':
        h,r,a,n=t.get('highway'),t.get('railway'),t.get('aerialway'),t.get('natural')
        k=None
        if h in ROAD:k=(9,ROAD[h])
        elif h in PATH:k=(7,PATH[h])
        elif r in('rail','narrow_gauge','funicular','tram','light_rail'):k=(8,{'funicular':6,'tram':2}.get(r,1))
        elif a in('cable_car','gondola','chair_lift','mixed_lift'):k=(1,{'cable_car':1,'gondola':2,'mixed_lift':2}.get(a,3))
        elif n=='cliff':k=(18,3)
        elif n=='tree_row':k=(23,2)
        if not k or t.get('tunnel') in('yes','building_passage') and k[0]!=7 or t.get('area')=='yes': continue
        try:p=[(m.lon,m.lat) for m in o.nodes]
        except Exception: continue
        if not p or not inb(*p[0]): continue
        if k[0] in(7,8,9,23) and not near(*p[0]) and not near(*p[-1]): continue
        put(('w',o.id),*k,2,[p],{q:t[q] for q in KEEP if q in t})
    elif y=='a':
        k=area(o,t)
        if not k: continue
        for i,ring in enumerate(o.outer_rings()):
            p=[(m.lon,m.lat) for m in ring]
            xs=[q[0] for q in p];ys=[q[1] for q in p]
            if max(xs)<W or min(xs)>E or max(ys)<S or min(ys)>N: continue
            if k[0] in(4,22) and not near(*p[0]): continue
            R=[p]+[[(m.lon,m.lat) for m in q] for q in o.inner_rings(ring)]
            put(('a',o.id,i),*k,3,R,{q:t[q] for q in KEEP if q in t} if k[0] in(4,11,22) else None)
print(len(F),len(P),sorted(c.items()));pickle.dump((F,A,P),open('/home/claude/dem/ch.pkl','wb'))
