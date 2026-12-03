"""Add what the cards show beyond the shapes: flags, state capitals and provincial capitals. Run only if these change.

  python3 tools/build_extras.py <folder with codes.json, pop.geojson and the unpacked flag-icons package in fl/package>

  data/places.json        gets `a2` (ISO 3166-1 alpha-2, from the i18n-iso-countries code table), used to find the flag
  data/flags/<a2>.svg     flags from flag-icons 7.2.3 (MIT licence, (c) 2013 Panayiotis Lipiridis)
  data/us-states.json     gets `cap` for each state: its capital, from Natural Earth 1:10m populated places (public domain)
  data/cn-provinces.json  gets `cap` for each province-level division: its capital (the city itself for the four
                          municipalities, Hong Kong and Macao), same source; Chinese names are written here by hand
"""
import json, os, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
US_ZH = {"Montgomery": "蒙哥马利", "Juneau": "朱诺", "Phoenix": "菲尼克斯", "Little Rock": "小石城", "Sacramento": "萨克拉门托", "Denver": "丹佛", "Hartford": "哈特福德", "Dover": "多佛", "Washington, D.C.": "华盛顿", "Tallahassee": "塔拉哈西", "Atlanta": "亚特兰大", "Honolulu": "檀香山", "Boise": "博伊西", "Springfield": "斯普林菲尔德", "Indianapolis": "印第安纳波利斯", "Des Moines": "得梅因", "Topeka": "托皮卡", "Frankfort": "法兰克福", "Baton Rouge": "巴吞鲁日", "Augusta": "奥古斯塔", "Annapolis": "安纳波利斯", "Boston": "波士顿", "Lansing": "兰辛", "St. Paul": "圣保罗", "Jackson": "杰克逊", "Jefferson City": "杰斐逊城", "Helena": "海伦娜", "Lincoln": "林肯", "Carson City": "卡森城", "Concord": "康科德", "Trenton": "特伦顿", "Santa Fe": "圣菲", "Albany": "奥尔巴尼", "Raleigh": "罗利", "Bismarck": "俾斯麦", "Columbus": "哥伦布", "Oklahoma City": "俄克拉何马城", "Salem": "塞勒姆", "Harrisburg": "哈里斯堡", "Providence": "普罗维登斯", "Columbia": "哥伦比亚", "Pierre": "皮尔", "Nashville": "纳什维尔", "Austin": "奥斯汀", "Salt Lake City": "盐湖城", "Montpelier": "蒙彼利埃", "Richmond": "里士满", "Olympia": "奥林匹亚", "Charleston": "查尔斯顿", "Madison": "麦迪逊", "Cheyenne": "夏延"}
CN = {  # code: (name in Natural Earth, English, Chinese)
    "BJ": ("Beijing", "Beijing", "北京"), "TJ": ("Tianjin", "Tianjin", "天津"), "HE": ("Shijiazhuang", "Shijiazhuang", "石家庄"), "SX": ("Taiyuan", "Taiyuan", "太原"),
    "NM": ("Hohhot", "Hohhot", "呼和浩特"), "LN": ("Shenyeng", "Shenyang", "沈阳"), "JL": ("Changchun", "Changchun", "长春"), "HL": ("Harbin", "Harbin", "哈尔滨"),
    "SH": ("Shanghai", "Shanghai", "上海"), "JS": ("Nanjing", "Nanjing", "南京"), "ZJ": ("Hangzhou", "Hangzhou", "杭州"), "AH": ("Hefei", "Hefei", "合肥"),
    "FJ": ("Fuzhou", "Fuzhou", "福州"), "JX": ("Nanchang", "Nanchang", "南昌"), "SD": ("Jinan", "Jinan", "济南"), "HA": ("Zhengzhou", "Zhengzhou", "郑州"),
    "HB": ("Wuhan", "Wuhan", "武汉"), "HN": ("Changsha", "Changsha", "长沙"), "GD": ("Guangzhou", "Guangzhou", "广州"), "GX": ("Nanning", "Nanning", "南宁"),
    "HI": ("Haikou", "Haikou", "海口"), "CQ": ("Chongqing", "Chongqing", "重庆"), "SC": ("Chengdu", "Chengdu", "成都"), "GZ": ("Guiyang", "Guiyang", "贵阳"),
    "YN": ("Kunming", "Kunming", "昆明"), "XZ": ("Lhasa", "Lhasa", "拉萨"), "SN": ("Xian", "Xi'an", "西安"), "GS": ("Lanzhou", "Lanzhou", "兰州"),
    "QH": ("Xining", "Xining", "西宁"), "NX": ("Yinchuan", "Yinchuan", "银川"), "XJ": ("Ürümqi", "Ürümqi", "乌鲁木齐"), "TW": ("Taipei", "Taipei", "台北"),
    "HK": ("Hong Kong", "Hong Kong", "香港"), "MO": ("Macau", "Macao", "澳门"),
}
pop = json.load(open(os.path.join(SRC, "pop.geojson"), encoding="utf-8"))["features"]
ll = lambda f: [round(f["geometry"]["coordinates"][0], 3), round(f["geometry"]["coordinates"][1], 3)]
dump = lambda o, p: json.dump(o, open(p, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

p = os.path.join(ROOT, "data", "us-states.json")
d = json.load(open(p, encoding="utf-8"))
caps = {f["properties"]["adm1name"]: f for f in pop if f["properties"].get("adm0_a3") == "USA" and "capital" in (f["properties"].get("featurecla") or "").lower()}
for s in d["states"]:
    f = caps[s["en"]]
    en = " ".join(f["properties"]["name"].split())
    s["cap"] = {"en": en, "zh": US_ZH[en], "ll": ll(f)}
terr = {}
for code, a3, name, zh in (("PRI", "PRI", "San Juan", "圣胡安"),):  # the source has no point for Charlotte Amalie (US Virgin Islands)
    f = [f for f in pop if f["properties"].get("adm0_a3") == a3 and f["properties"]["name"] == name][0]
    terr[code] = {"en": name, "zh": zh, "ll": ll(f)}
d["terr"] = terr
dump(d, p)

p = os.path.join(ROOT, "data", "cn-provinces.json")
d = json.load(open(p, encoding="utf-8"))
for s in d["provinces"]:
    ne, en, zh = CN[s["id"][3:]]
    f = [f for f in pop if f["properties"]["name"] == ne and f["properties"].get("adm0_a3") in ("CHN", "TWN", "HKG", "MAC")]
    assert len(f) == 1, (ne, len(f))
    s["cap"] = {"en": en, "zh": zh, "ll": ll(f[0])}
dump(d, p)

p = os.path.join(ROOT, "data", "places.json")
places = json.load(open(p, encoding="utf-8"))
a2 = {c[1]: c[0] for c in json.load(open(os.path.join(SRC, "codes.json")))}
a2["XKX"] = "XK"
out = os.path.join(ROOT, "data", "flags")
shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
n = 0
for pl in places:
    c = a2.get(pl["id"])
    src = os.path.join(SRC, "fl", "package", "flags", "4x3", (c or "").lower() + ".svg")
    if c and pl["id"] not in ("HKG", "MAC", "TWN") and os.path.exists(src):  # these three are shown as part of China
        pl["a2"] = c.lower(); shutil.copyfile(src, os.path.join(out, c.lower() + ".svg")); n += 1
    else:
        pl.pop("a2", None)
dump(places, p)
print("capitals:", len(caps), "+", len(terr), "and", len(d["provinces"]), "| flags:", n, "| no flag:", [pl["id"] for pl in places if "a2" not in pl])
