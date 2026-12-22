import osmium
for o in osmium.FileProcessor('/home/claude/dem/ch.osm.pbf').with_locations().with_filter(osmium.filter.KeyFilter('man_made','tourism','historic')):
    t=o.tags;y=o.type_str()
    if not(t.get('man_made') in('tower','mast','communications_tower') or t.get('tourism') in('viewpoint',)): continue
    try:l=o.location if y=='n' else o.nodes[0].location if y=='w' else None
    except Exception:continue
    if l and any(abs(l.lat-a)<.05 and abs(l.lon-b)<.07 for a,b in((46.933,7.448),(46.6865,7.6815),(46.578,7.905))) and ('name' in t or t.get('man_made') and 'height' in t): print(round(l.lat,5),round(l.lon,5),dict((k,t[k]) for k in('name','man_made','height','tourism') if k in t))
