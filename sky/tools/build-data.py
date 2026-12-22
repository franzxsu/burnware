#!/usr/bin/env python3
"""Makes the small data files in sky/data from public sources.

usage: build-data.py <standing-data folder> <folder with d3-celestial's json files> <stdmag.json> <visual.tle>

- airports.json, airlines.json, types.json: Virtual Radar Server standing data (CC0)
- stars.json, lines.json: d3-celestial (BSD-3-Clause), from the Hipparcos catalogue
- satellites.json: how bright each well-known satellite is (Mike McCants' list, via satvisor-data)
"""
import csv, glob, json, re, sys
from pathlib import Path

std, cel, mag, tle = (Path(p) for p in sys.argv[1:5])
out = Path(__file__).resolve().parent.parent / 'data'

def rows(pattern):
    for f in sorted(glob.glob(str(std / pattern))):
        with open(f, encoding='utf-8-sig', newline='') as h:
            yield from csv.DictReader(h)

def save(name, data):
    text = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    (out / name).write_text(text, encoding='utf-8')
    print(f'{name:16} {len(text.encode()):>8,} bytes')

# ---------- airports that appear in at least one route ----------
used = set()
for r in rows('routes/schema-01/*/*.csv'):
    used.update(r['AirportCodes'].split('-'))
# places people know under another name than the database's
CITY = {'RPLC': 'Clark', 'RPVM': 'Cebu', 'RPMD': 'Davao', 'RPVE': 'Boracay', 'RPVK': 'Kalibo', 'WMKK': 'Kuala Lumpur', 'VVTS': 'Ho Chi Minh City',
        'RPLB': 'Subic', 'RPMR': 'General Santos', 'WADD': 'Bali', 'RPSP': 'Bohol', 'RPUB': 'Baguio', 'RPVP': 'Puerto Princesa'}
air = {}
for r in rows('airports/schema-01/*/*.csv'):
    c = r['ICAO'] or r['Code']
    if c not in used or not r['Latitude']: continue
    city = CITY.get(c) or r['Location'] or r['Name']
    city = re.sub(r'\s*\(.*?\)\s*$', '', city) if c not in CITY else city
    city = re.sub(r',.*$', '', city).strip()
    air[c] = [r['IATA'] or '', city, re.sub(r'\bInternational Airport\b', 'Airport', r['Name']).strip(), r['CountryISO2'], round(float(r['Latitude']), 3), round(float(r['Longitude']), 3), round(float(r['AltitudeFeet'] or 0))]
save('airports.json', air)
print('   airports', len(air), 'of', len(used))

# ---------- airlines: ICAO code -> name, IATA code ----------
al = {}
for r in rows('airlines/schema-01/airlines.csv'):
    if len(r['Code']) == 3 and r['Name']: al[r['Code']] = [r['Name'], r['IATA'] or '']
save('airlines.json', al)

# ---------- plane types: code -> name, kind ----------
MAKER = {'Airbus': 0, 'Boeing': 0, 'Embraer': 0, 'Bombardier': 0, 'ATR': 0, 'Cessna': 0, 'Beechcraft': 0, 'Beech': 1, 'De Havilland Canada': 0, 'Gulfstream': 0, 'Dassault': 0, 'Airbus Helicopters': 0, 'Bell': 0, 'Robinson': 0, 'Piper': 0, 'Cirrus': 0, 'Pilatus': 0, 'Lockheed': 0, 'Comac': 0}
NICE = {
 'A19N': 'Airbus A319neo', 'A20N': 'Airbus A320neo', 'A21N': 'Airbus A321neo', 'A318': 'Airbus A318', 'A319': 'Airbus A319', 'A320': 'Airbus A320', 'A321': 'Airbus A321',
 'A306': 'Airbus A300-600', 'A30B': 'Airbus A300', 'A310': 'Airbus A310', 'A332': 'Airbus A330-200', 'A333': 'Airbus A330-300', 'A337': 'Airbus Beluga XL', 'A338': 'Airbus A330-800neo', 'A339': 'Airbus A330-900neo',
 'A342': 'Airbus A340-200', 'A343': 'Airbus A340-300', 'A345': 'Airbus A340-500', 'A346': 'Airbus A340-600', 'A359': 'Airbus A350-900', 'A35K': 'Airbus A350-1000', 'A388': 'Airbus A380',
 'B37M': 'Boeing 737 MAX 7', 'B38M': 'Boeing 737 MAX 8', 'B39M': 'Boeing 737 MAX 9', 'B3XM': 'Boeing 737 MAX 10', 'B712': 'Boeing 717', 'B732': 'Boeing 737-200', 'B733': 'Boeing 737-300', 'B734': 'Boeing 737-400', 'B735': 'Boeing 737-500', 'B736': 'Boeing 737-600',
 'B737': 'Boeing 737-700', 'B738': 'Boeing 737-800', 'B739': 'Boeing 737-900', 'B741': 'Boeing 747-100', 'B742': 'Boeing 747-200', 'B744': 'Boeing 747-400', 'B748': 'Boeing 747-8', 'B752': 'Boeing 757-200', 'B753': 'Boeing 757-300',
 'B762': 'Boeing 767-200', 'B763': 'Boeing 767-300', 'B764': 'Boeing 767-400', 'B772': 'Boeing 777-200', 'B77L': 'Boeing 777-200LR', 'B773': 'Boeing 777-300', 'B77W': 'Boeing 777-300ER', 'B778': 'Boeing 777-8', 'B779': 'Boeing 777-9', 'B788': 'Boeing 787-8', 'B789': 'Boeing 787-9', 'B78X': 'Boeing 787-10',
 'BCS1': 'Airbus A220-100', 'BCS3': 'Airbus A220-300', 'AT43': 'ATR 42-300', 'AT45': 'ATR 42-500', 'AT46': 'ATR 42-600', 'AT72': 'ATR 72', 'AT73': 'ATR 72-200', 'AT75': 'ATR 72-500', 'AT76': 'ATR 72-600',
 'DH8A': 'Dash 8-100', 'DH8B': 'Dash 8-200', 'DH8C': 'Dash 8-300', 'DH8D': 'Dash 8 Q400', 'DHC6': 'Twin Otter', 'CRJ2': 'Bombardier CRJ200', 'CRJ7': 'Bombardier CRJ700', 'CRJ9': 'Bombardier CRJ900', 'CRJX': 'Bombardier CRJ1000',
 'E135': 'Embraer ERJ-135', 'E145': 'Embraer ERJ-145', 'E170': 'Embraer E170', 'E75L': 'Embraer E175', 'E75S': 'Embraer E175', 'E190': 'Embraer E190', 'E195': 'Embraer E195', 'E290': 'Embraer E190-E2', 'E295': 'Embraer E195-E2',
 'C130': 'Lockheed C-130 Hercules', 'C30J': 'Lockheed C-130J Hercules', 'C17': 'Boeing C-17 Globemaster', 'C172': 'Cessna 172', 'C152': 'Cessna 152', 'C208': 'Cessna Caravan', 'BE20': 'Beechcraft King Air 200', 'B350': 'Beechcraft King Air 350', 'BE40': 'Beechjet 400',
 'R22': 'Robinson R22', 'R44': 'Robinson R44', 'R66': 'Robinson R66', 'EC35': 'Airbus H135', 'EC45': 'Airbus H145', 'EC30': 'Airbus H130', 'AS50': 'Airbus H125', 'B407': 'Bell 407', 'B429': 'Bell 429', 'B412': 'Bell 412', 'B505': 'Bell 505', 'A139': 'Leonardo AW139', 'A109': 'Leonardo AW109', 'S76': 'Sikorsky S-76', 'H60': 'Sikorsky Black Hawk',
 'MD11': 'McDonnell Douglas MD-11', 'MD82': 'McDonnell Douglas MD-82', 'MD83': 'McDonnell Douglas MD-83', 'MD90': 'McDonnell Douglas MD-90', 'DC10': 'McDonnell Douglas DC-10', 'C919': 'Comac C919', 'AJ27': 'Comac C909', 'MA60': 'Xian MA60', 'IL76': 'Ilyushin Il-76', 'A124': 'Antonov An-124', 'GLF4': 'Gulfstream IV', 'GLF5': 'Gulfstream V', 'GLF6': 'Gulfstream G650', 'GLEX': 'Bombardier Global Express', 'CL60': 'Bombardier Challenger 600', 'CL35': 'Bombardier Challenger 350', 'P8': 'Boeing P-8 Poseidon', 'B52': 'Boeing B-52', 'K35R': 'Boeing KC-135 tanker', 'B06': 'Bell 206', 'PC12': 'Pilatus PC-12', 'PC24': 'Pilatus PC-24', 'SR22': 'Cirrus SR22', 'SF50': 'Cirrus Vision Jet'}
seen, ty = {}, {}
for r in rows('model-type/schema-01/*.csv'):
    c = r['ICAO']
    if c == 'ZZZZ' or not re.fullmatch(r'[A-Z][A-Z0-9]{1,3}', c or ''): continue
    name = f"{r['Manufacturer']} {r['Model']}".strip()
    score = (r['IsActive'] == '1', -MAKER.get(r['Manufacturer'], 2), -len(name))
    # size: how big it is for the marker on the screen (h helicopter, l light, m medium, w wide)
    kind = 'h' if r['SpeciesCode'] in ('H', 'G', 'T') else {'H': 'w', 'J': 'w', 'M': 'm'}.get(r['WakeTurbulenceCode'], 'l')
    if c not in seen or score > seen[c]: seen[c] = score; ty[c] = [NICE.get(c, name), kind]
for c, n in NICE.items(): ty.setdefault(c, [n, 'm'])
save('types.json', ty)

# ---------- stars you can see, and the lines between them ----------
cons = {c['id']: c['properties']['name'] for c in json.loads((cel / 'constellations.json').read_text())['features']}
stars = json.loads((cel / 'stars.6.json').read_text())['features']
names = json.loads((cel / 'starnames.json').read_text())
keep = []
for s in stars:
    m = s['properties']['mag']
    if m > 5: continue
    lon, lat = s['geometry']['coordinates']; ra = lon % 360
    who = names.get(str(s['id']), {}); n = who.get('name', '') if m <= 3 else ''
    try: bv = float(s['properties'].get('bv') or 0.6)
    except ValueError: bv = 0.6
    keep.append((m, [round(ra, 2), round(lat, 2), round(m, 1), round(bv, 1)] + ([n, cons.get(who.get('c'), '')] if n else [])))
keep.sort(key=lambda k: k[0])
save('stars.json', [k[1] for k in keep])
print('   stars', len(keep), 'named', sum(len(k[1]) > 4 for k in keep))

lines = json.loads((cel / 'constellations.lines.json').read_text())['features']
where = {c['id']: c for c in json.loads((cel / 'constellations.json').read_text())['features']}
res = []
for l in lines:
    c = where.get(l['id'])
    if not c: continue
    segs = l['geometry']['coordinates']
    if l['geometry']['type'] == 'LineString': segs = [segs]
    p = c['geometry']['coordinates']
    res.append([c['properties']['name'], int(c['properties'].get('rank') or 3), round(p[0] % 360, 1), round(p[1], 1), [[round(v, 2) for xy in s for v in (xy[0] % 360, xy[1])] for s in segs]])
save('lines.json', res)

# ---------- how bright each satellite is ----------
std_mag = json.loads(mag.read_text())
ids = [int(l[2:7]) for l in tle.read_text().splitlines() if l.startswith('1 ')]
def m_of(i):
    v = std_mag.get(str(i)) if isinstance(std_mag, dict) else None
    if isinstance(v, dict): v = v.get('mag') or v.get('stdmag')
    if isinstance(v, list): v = v[0]
    return v
# the list only guesses these from their weight, and is far off: the Chinese station and the big phone antennas are bright
FIX = {48274: 0.0, **{int(l2[2:7]): 3.5 if int(n.split('-')[1]) < 6 else 2.3 for n, l2 in zip(tle.read_text().splitlines()[0::3], tle.read_text().splitlines()[1::3]) if n.startswith('SPACEMOBILE')}}
sm = {str(i): round(float(m_of(i)), 1) for i in ids if isinstance(m_of(i), (int, float))}
sm.update({str(k): v for k, v in FIX.items()})
save('satellites.json', sm)
print('   satellites', len(sm), 'of', len(ids))
