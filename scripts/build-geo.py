"""Builds data/geo/{us,gb,ca}.tsv from the GeoNames postal code dumps (CC BY 4.0, www.geonames.org).

Download US.zip, GB_full.csv.zip and CA_full.csv.zip from https://download.geonames.org/export/zip/,
unzip them into one folder, then run:  python3 -I scripts/build-geo.py <that folder> data/geo
Output is one line per area: code, latitude, longitude (both rounded to 0.01, about 1 km), place label.
US: 5-digit ZIP. UK: outward code (e.g. SW1A), the average of its full postcodes. Canada: FSA (e.g. M5V).
"""
import sys, csv, collections
src, out = sys.argv[1], sys.argv[2]
def r2(x): return f"{round(float(x),2):.2f}".rstrip('0').rstrip('.')
def rows(name):
    with open(f"{src}/{name}", encoding="utf-8") as f:
        for line in f:
            p = line.rstrip("\n").split("\t")
            if len(p) >= 11 and p[9] and p[10]: yield p
def clean(s):
    s = s.replace("\t", " ").replace("\n", " ").strip()
    # Ward names can be long ("Huntly, Strathbogie and Howe of Alford Ward"): keep the town.
    s = s.split(",")[0].strip()
    if s.endswith(" Ward"): s = s[:-5]
    return s[:40]
# US: one row per ZIP
with open(f"{out}/us.tsv","w",encoding="utf-8") as w:
    n=0
    for p in rows("US.txt"):
        if p[4] in ("AA","AE","AP"): continue  # military mail, no real place
        w.write(f"{p[1]}\t{r2(p[9])}\t{r2(p[10])}\t{clean(p[2])}, {p[4]}\n"); n+=1
    print("us", n)
def grouped(name, key, label):
    g = collections.defaultdict(list)
    for p in rows(name): g[key(p)].append(p)
    res = []
    for k, ps in sorted(g.items()):
        lat = sum(float(p[9]) for p in ps)/len(ps); lng = sum(float(p[10]) for p in ps)/len(ps)
        res.append((k, lat, lng, label(ps)))
    return res
def common(ps, i): return collections.Counter(clean(p[i]) for p in ps if p[i]).most_common(1)[0][0]
gb = grouped("GB_full.txt", lambda p: p[1].split()[0].upper(), lambda ps: common(ps, 2))
with open(f"{out}/gb.tsv","w",encoding="utf-8") as w:
    for k,lat,lng,l in gb: w.write(f"{k}\t{r2(lat)}\t{r2(lng)}\t{l}\n")
print("gb", len(gb))
ca = grouped("CA_full.txt", lambda p: p[1][:3].upper(), lambda ps: common(ps, 2) + ", " + common(ps, 4))
with open(f"{out}/ca.tsv","w",encoding="utf-8") as w:
    for k,lat,lng,l in ca: w.write(f"{k}\t{r2(lat)}\t{r2(lng)}\t{l}\n")
print("ca", len(ca))
