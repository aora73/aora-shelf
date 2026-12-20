p='fact-sheets/index.html'
s=open(p,encoding='utf-8').read()
if 'bushrangers.html' not in s:
    anchor='const SHEETS = [\n'
    assert s.count(anchor)==1
    entry='''  {
    title: "In the Tracks of Australian Bushrangers",
    desc: "Five 4WD places to cross the paths of Australia's bushrangers: Stringybark Creek & Powers Lookout (VIC), Ben Hall's Cave (NSW), Thunderbolt's Hideout (NSW), Strzelecki Track & Innamincka (SA) and Moondyne Country (WA) — history, access, track conditions, fees and camping.",
    url: SHELF + "bushrangers.html",
    pdf: SHELF + "bushrangers.pdf",
    thumb: "thumbs/bushrangers.jpg",
    regions: ["vic", "nsw", "sa"], regionLabel: "VIC / NSW / SA / WA", topic: "travel", accent: "routes",
    keys: "bushrangers bushranger ned kelly harry power ben hall thunderbolt fred ward harry readford captain starlight moondyne joe stringybark creek powers lookout weddin mountains tenterfield strzelecki track innamincka cooper creek avon valley toodyay history heritage vic nsw sa wa victoria new south wales south australia western australia"
  },
'''
    s=s.replace(anchor, anchor+entry)
    open(p,'w',encoding='utf-8').write(s)
p='index.html'
s=open(p,encoding='utf-8').read()
if 'bushrangers.html' not in s:
    anchor='      ["Kati Thanda–Lake Eyre Fact Sheet",'
    assert s.count(anchor)==1
    line='      ["In the Tracks of Australian Bushrangers", "Five 4WD places to cross the paths of Australia\'s bushrangers — Stringybark Creek & Powers Lookout, Ben Hall\'s Cave, Thunderbolt\'s Hideout, the Strzelecki Track & Innamincka, and Moondyne Country.", "https://aora73.github.io/aora-shelf/bushrangers.html"],\n'
    s=s.replace(anchor, line+anchor)
    open(p,'w',encoding='utf-8').write(s)
print('entries ok')
