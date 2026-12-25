# Counts the door figures again from the CSV, without the project's code. python3 experiments/door-check.py experiments/results/door-check.csv
import csv, sys
rows = [r for r in csv.DictReader(open(sys.argv[1])) if r['start'] == 'unresolved' and float(r['entrance']) > float(r['width'])]
case = lambda r: tuple(float(r[k]) for k in ('width', 'length', 'axle', 'entrance', 'approach', 'exit'))
none = [r for r in rows if r['result'] == 'none']
print(f"no tested path in {len(none)} of {len(rows)} cases with an entrance wider than the chair; without repeated dimensions {len({case(r) for r in none})} of {len({case(r) for r in rows})}")
