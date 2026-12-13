import pathlib,subprocess,tempfile
source=pathlib.Path("store-app/ios/ROCKEsports/ROCKEsportsApp.swift").read_text()
model=next(line for line in source.splitlines() if line.startswith("struct Match: Codable"))
test=r'''
var match=Match()
match.title="Synthetic TDM"
match.mode="TDM"
match.date=Date(timeIntervalSince1970:1797160000)
match.score="10-7"
match.notes="Local only"
let other=Match()
precondition(match.id != other.id)
let encoded=try JSONEncoder().encode([match,other])
var decoded=try JSONDecoder().decode([Match].self,from:encoded)
precondition(decoded.count==2 && decoded[0].title==match.title && decoded[0].mode==match.mode && decoded[0].id==match.id && decoded[0].date==match.date && decoded[0].score==match.score && decoded[0].notes==match.notes)
decoded[0].score="11-8"
let edited=try JSONDecoder().decode([Match].self,from:JSONEncoder().encode(decoded))
precondition(edited[0].score=="11-8")
decoded.removeAll{$0.id==match.id}
let retained=try JSONDecoder().decode([Match].self,from:JSONEncoder().encode(decoded))
precondition(retained.count==1 && retained[0].id==other.id)
print("PASS: exact iOS Swift Match model, JSON save/load, edit, delete and unique identifiers; no network.")
'''
with tempfile.TemporaryDirectory() as d:
    p=pathlib.Path(d)/"test.swift"
    p.write_text("import Foundation\n"+model+"\n"+test)
    subprocess.run(["swift",str(p)],check=True,timeout=90)
