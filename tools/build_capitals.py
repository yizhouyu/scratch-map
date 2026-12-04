"""Build data/capitals.json: the capital (or capitals) of every country and territory on the world map.

  python3 tools/build_capitals.py [ne_10m_populated_places.geojson]

Coordinates come from Natural Earth 1:10m populated places (public domain), downloaded once unless a path is given.
The choice of cities and the Chinese names are written by hand below (Natural Earth's own Chinese names mix mainland and
Taiwan usage, and its list of capitals is older than some changes, e.g. Astana and Dodoma), and every row was read
through one by one. A few small places that Natural Earth's file lacks carry hand-entered coordinates (accurate to
about 0.01 degree, checked by tests/data.test.mjs to lie on or beside the country's shape).

Keys are the place codes of data/places.json (ISO 3166-1 alpha-3, `XKX` for Kosovo), plus `SOL` (Somaliland) and `CYN`
(Northern Cyprus), which are shapes on the base map without a code of their own.

Row:  CODE: (kind, [city, ...])        kind '' a capital | 'terr' a territory's capital (首府) | 'seat' only a seat of
                                       government, no official capital | 'self' a city-state: the capital is the country
      city = (en, zh, natural-earth-name or None for the same as en, role or None, (lon, lat) or None)
      role = (en, zh) when the capitals split the work

Special cases, as decided:
  * More than one capital, by law or in practice: South Africa, Bolivia, Sri Lanka, Eswatini, Cote d'Ivoire, Burundi,
    Benin, the Netherlands, Malaysia, Yemen. Each city gets a star, with what it does in brackets.
  * No official capital, or a disputed one: Israel (Jerusalem, as Natural Earth and most atlases have it, with "disputed" in brackets and nothing more); Palestine and
    Nauru show their seat of government only; Western Sahara and the shapes with no permanent population show none.
  * City-states (the capital is the country itself): Vatican City, Monaco, Singapore. The card says so; the map marks
    nothing extra, because the dot already is the place.
  * Hong Kong, Macao, Taiwan, Puerto Rico and the US Virgin Islands are drawn as part of China / the United States on the
    world map, so they have no capital of their own.
"""
import json, os, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places.geojson"

EXE, LEG, JUD = ("executive", "行政"), ("legislative", "立法"), ("judicial", "司法")
SEAT, POL, ECO, CON = ("seat of government", "政府所在地"), ("political", "政治"), ("economic", "经济"), ("constitutional", "宪法")

C = {
    # ---- countries
    "AFG": ("", [("Kabul", "喀布尔")]),
    "ALB": ("", [("Tirana", "地拉那")]),
    "DZA": ("", [("Algiers", "阿尔及尔")]),
    "AND": ("", [("Andorra la Vella", "安道尔城", "Andorra")]),
    "AGO": ("", [("Luanda", "罗安达")]),
    "ATG": ("", [("Saint John's", "圣约翰")]),
    "ARG": ("", [("Buenos Aires", "布宜诺斯艾利斯")]),
    "ARM": ("", [("Yerevan", "埃里温")]),
    "AUS": ("", [("Canberra", "堪培拉")]),
    "AUT": ("", [("Vienna", "维也纳")]),
    "AZE": ("", [("Baku", "巴库")]),
    "BHS": ("", [("Nassau", "拿骚")]),
    "BHR": ("", [("Manama", "麦纳麦")]),
    "BGD": ("", [("Dhaka", "达卡")]),
    "BRB": ("", [("Bridgetown", "布里奇顿")]),
    "BLR": ("", [("Minsk", "明斯克")]),
    "BEL": ("", [("Brussels", "布鲁塞尔")]),
    "BLZ": ("", [("Belmopan", "贝尔莫潘")]),
    "BEN": ("", [("Porto-Novo", "波多诺伏", None, ("official", "法定")), ("Cotonou", "科托努", None, SEAT)]),
    "BTN": ("", [("Thimphu", "廷布")]),
    "BOL": ("", [("Sucre", "苏克雷", None, CON), ("La Paz", "拉巴斯", None, SEAT)]),
    "BIH": ("", [("Sarajevo", "萨拉热窝")]),
    "BWA": ("", [("Gaborone", "哈博罗内")]),
    "BRA": ("", [("Brasília", "巴西利亚")]),
    "BRN": ("", [("Bandar Seri Begawan", "斯里巴加湾市")]),
    "BGR": ("", [("Sofia", "索非亚")]),
    "BFA": ("", [("Ouagadougou", "瓦加杜古")]),
    "BDI": ("", [("Gitega", "基特加", None, POL, (29.925, -3.427)), ("Bujumbura", "布琼布拉", None, ECO)]),
    "CPV": ("", [("Praia", "普拉亚")]),
    "KHM": ("", [("Phnom Penh", "金边")]),
    "CMR": ("", [("Yaoundé", "雅温得")]),
    "CAN": ("", [("Ottawa", "渥太华")]),
    "CAF": ("", [("Bangui", "班吉")]),
    "TCD": ("", [("N'Djamena", "恩贾梅纳")]),
    "CHL": ("", [("Santiago", "圣地亚哥")]),
    "CHN": ("", [("Beijing", "北京")]),
    "COL": ("", [("Bogotá", "波哥大", "Bogota")]),
    "COM": ("", [("Moroni", "莫罗尼")]),
    "COG": ("", [("Brazzaville", "布拉柴维尔")]),
    "COD": ("", [("Kinshasa", "金沙萨")]),
    "CRI": ("", [("San José", "圣何塞")]),
    "CIV": ("", [("Yamoussoukro", "亚穆苏克罗", None, POL), ("Abidjan", "阿比让", None, ECO)]),
    "HRV": ("", [("Zagreb", "萨格勒布")]),
    "CUB": ("", [("Havana", "哈瓦那")]),
    "CYP": ("", [("Nicosia", "尼科西亚")]),
    "CZE": ("", [("Prague", "布拉格")]),
    "DNK": ("", [("Copenhagen", "哥本哈根", "København")]),
    "DJI": ("", [("Djibouti", "吉布提市", "Djibouti")]),
    "DMA": ("", [("Roseau", "罗索")]),
    "DOM": ("", [("Santo Domingo", "圣多明各")]),
    "TLS": ("", [("Dili", "帝力")]),
    "ECU": ("", [("Quito", "基多")]),
    "EGY": ("", [("Cairo", "开罗")]),
    "SLV": ("", [("San Salvador", "圣萨尔瓦多")]),
    "GNQ": ("", [("Malabo", "马拉博")]),
    "ERI": ("", [("Asmara", "阿斯马拉")]),
    "EST": ("", [("Tallinn", "塔林")]),
    "SWZ": ("", [("Mbabane", "姆巴巴内", None, EXE), ("Lobamba", "洛班巴", None, LEG)]),
    "ETH": ("", [("Addis Ababa", "亚的斯亚贝巴")]),
    "FJI": ("", [("Suva", "苏瓦")]),
    "FIN": ("", [("Helsinki", "赫尔辛基")]),
    "FRA": ("", [("Paris", "巴黎")]),
    "GAB": ("", [("Libreville", "利伯维尔")]),
    "GMB": ("", [("Banjul", "班珠尔")]),
    "GEO": ("", [("Tbilisi", "第比利斯")]),
    "DEU": ("", [("Berlin", "柏林")]),
    "GHA": ("", [("Accra", "阿克拉")]),
    "GRC": ("", [("Athens", "雅典")]),
    "GRD": ("", [("Saint George's", "圣乔治")]),
    "GTM": ("", [("Guatemala City", "危地马拉城")]),
    "GIN": ("", [("Conakry", "科纳克里")]),
    "GNB": ("", [("Bissau", "比绍")]),
    "GUY": ("", [("Georgetown", "乔治敦")]),
    "HTI": ("", [("Port-au-Prince", "太子港")]),
    "HND": ("", [("Tegucigalpa", "特古西加尔巴")]),
    "HUN": ("", [("Budapest", "布达佩斯")]),
    "ISL": ("", [("Reykjavík", "雷克雅未克")]),
    "IND": ("", [("New Delhi", "新德里")]),
    "IDN": ("", [("Jakarta", "雅加达")]),
    "IRN": ("", [("Tehran", "德黑兰")]),
    "IRQ": ("", [("Baghdad", "巴格达")]),
    "IRL": ("", [("Dublin", "都柏林")]),
    "ISR": ("", [("Jerusalem", "耶路撒冷", None, ("disputed", "有争议"))]),
    "ITA": ("", [("Rome", "罗马")]),
    "JAM": ("", [("Kingston", "金斯敦", "Kingston", None, None, "JAM")]),
    "JPN": ("", [("Tokyo", "东京")]),
    "JOR": ("", [("Amman", "安曼")]),
    "KAZ": ("", [("Astana", "阿斯塔纳", "Nur-Sultan")]),
    "KEN": ("", [("Nairobi", "内罗毕")]),
    "KIR": ("", [("Tarawa", "塔拉瓦")]),
    "XKX": ("", [("Pristina", "普里什蒂纳")]),
    "KWT": ("", [("Kuwait City", "科威特城")]),
    "KGZ": ("", [("Bishkek", "比什凯克")]),
    "LAO": ("", [("Vientiane", "万象")]),
    "LVA": ("", [("Riga", "里加")]),
    "LBN": ("", [("Beirut", "贝鲁特")]),
    "LSO": ("", [("Maseru", "马塞卢")]),
    "LBR": ("", [("Monrovia", "蒙罗维亚")]),
    "LBY": ("", [("Tripoli", "的黎波里")]),
    "LIE": ("", [("Vaduz", "瓦杜兹")]),
    "LTU": ("", [("Vilnius", "维尔纽斯")]),
    "LUX": ("", [("Luxembourg City", "卢森堡市", "Luxembourg")]),
    "MDG": ("", [("Antananarivo", "塔那那利佛")]),
    "MWI": ("", [("Lilongwe", "利隆圭")]),
    "MYS": ("", [("Kuala Lumpur", "吉隆坡"), ("Putrajaya", "布城", None, SEAT)]),
    "MDV": ("", [("Malé", "马累")]),
    "MLI": ("", [("Bamako", "巴马科")]),
    "MLT": ("", [("Valletta", "瓦莱塔")]),
    "MHL": ("", [("Majuro", "马朱罗")]),
    "MRT": ("", [("Nouakchott", "努瓦克肖特")]),
    "MUS": ("", [("Port Louis", "路易港")]),
    "MEX": ("", [("Mexico City", "墨西哥城")]),
    "FSM": ("", [("Palikir", "帕利基尔")]),
    "MDA": ("", [("Chișinău", "基希讷乌")]),
    "MCO": ("self", [("Monaco", "摩纳哥")]),
    "MNG": ("", [("Ulaanbaatar", "乌兰巴托")]),
    "MNE": ("", [("Podgorica", "波德戈里察")]),
    "MAR": ("", [("Rabat", "拉巴特")]),
    "MOZ": ("", [("Maputo", "马普托")]),
    "MMR": ("", [("Naypyidaw", "内比都")]),
    "NAM": ("", [("Windhoek", "温得和克")]),
    "NRU": ("seat", [("Yaren", "亚伦", None, None, (166.921, -0.547))]),
    "NPL": ("", [("Kathmandu", "加德满都")]),
    "NLD": ("", [("Amsterdam", "阿姆斯特丹"), ("The Hague", "海牙", None, SEAT)]),
    "NZL": ("", [("Wellington", "惠灵顿")]),
    "NIC": ("", [("Managua", "马那瓜")]),
    "NER": ("", [("Niamey", "尼亚美")]),
    "NGA": ("", [("Abuja", "阿布贾")]),
    "PRK": ("", [("Pyongyang", "平壤")]),
    "MKD": ("", [("Skopje", "斯科普里")]),
    "NOR": ("", [("Oslo", "奥斯陆")]),
    "OMN": ("", [("Muscat", "马斯喀特")]),
    "PAK": ("", [("Islamabad", "伊斯兰堡")]),
    "PLW": ("", [("Ngerulmud", "恩吉鲁穆德", "Melekeok")]),
    "PSE": ("seat", [("Ramallah", "拉姆安拉")]),
    "PAN": ("", [("Panama City", "巴拿马城")]),
    "PNG": ("", [("Port Moresby", "莫尔兹比港")]),
    "PRY": ("", [("Asunción", "亚松森")]),
    "PER": ("", [("Lima", "利马")]),
    "PHL": ("", [("Manila", "马尼拉")]),
    "POL": ("", [("Warsaw", "华沙")]),
    "PRT": ("", [("Lisbon", "里斯本")]),
    "QAT": ("", [("Doha", "多哈")]),
    "ROU": ("", [("Bucharest", "布加勒斯特")]),
    "RUS": ("", [("Moscow", "莫斯科")]),
    "RWA": ("", [("Kigali", "基加利")]),
    "KNA": ("", [("Basseterre", "巴斯特尔")]),
    "LCA": ("", [("Castries", "卡斯特里")]),
    "VCT": ("", [("Kingstown", "金斯敦")]),
    "WSM": ("", [("Apia", "阿皮亚")]),
    "SMR": ("", [("City of San Marino", "圣马力诺市", "San Marino")]),
    "STP": ("", [("São Tomé", "圣多美")]),
    "SAU": ("", [("Riyadh", "利雅得")]),
    "SEN": ("", [("Dakar", "达喀尔")]),
    "SRB": ("", [("Belgrade", "贝尔格莱德")]),
    "SYC": ("", [("Victoria", "维多利亚")]),
    "SLE": ("", [("Freetown", "弗里敦")]),
    "SGP": ("self", [("Singapore", "新加坡")]),
    "SVK": ("", [("Bratislava", "布拉迪斯拉发")]),
    "SVN": ("", [("Ljubljana", "卢布尔雅那")]),
    "SLB": ("", [("Honiara", "霍尼亚拉")]),
    "SOM": ("", [("Mogadishu", "摩加迪沙")]),
    "ZAF": ("", [("Pretoria", "比勒陀利亚", None, EXE), ("Cape Town", "开普敦", None, LEG), ("Bloemfontein", "布隆方丹", None, JUD)]),
    "KOR": ("", [("Seoul", "首尔")]),
    "SSD": ("", [("Juba", "朱巴")]),
    "ESP": ("", [("Madrid", "马德里")]),
    "LKA": ("", [("Sri Jayawardenepura Kotte", "斯里贾亚瓦德纳普拉科特", None, LEG), ("Colombo", "科伦坡", None, ("executive and judicial", "行政和司法"))]),
    "SDN": ("", [("Khartoum", "喀土穆")]),
    "SUR": ("", [("Paramaribo", "帕拉马里博")]),
    "SWE": ("", [("Stockholm", "斯德哥尔摩")]),
    "CHE": ("", [("Bern", "伯尔尼")]),
    "SYR": ("", [("Damascus", "大马士革")]),
    "TJK": ("", [("Dushanbe", "杜尚别")]),
    "TZA": ("", [("Dodoma", "多多马")]),
    "THA": ("", [("Bangkok", "曼谷")]),
    "TGO": ("", [("Lomé", "洛美")]),
    "TON": ("", [("Nuku'alofa", "努库阿洛法")]),
    "TTO": ("", [("Port of Spain", "西班牙港", "Port-of-Spain")]),
    "TUN": ("", [("Tunis", "突尼斯市")]),
    "TUR": ("", [("Ankara", "安卡拉")]),
    "TKM": ("", [("Ashgabat", "阿什哈巴德")]),
    "TUV": ("", [("Funafuti", "富纳富提")]),
    "UGA": ("", [("Kampala", "坎帕拉")]),
    "UKR": ("", [("Kyiv", "基辅")]),
    "ARE": ("", [("Abu Dhabi", "阿布扎比")]),
    "GBR": ("", [("London", "伦敦")]),
    "USA": ("", [("Washington, D.C.", "华盛顿特区", "Washington,  D.C.")]),
    "URY": ("", [("Montevideo", "蒙得维的亚")]),
    "UZB": ("", [("Tashkent", "塔什干")]),
    "VUT": ("", [("Port Vila", "维拉港")]),
    "VAT": ("self", [("Vatican City", "梵蒂冈城")]),
    "VEN": ("", [("Caracas", "加拉加斯")]),
    "VNM": ("", [("Hanoi", "河内")]),
    "YEM": ("", [("Sanaa", "萨那"), ("Aden", "亚丁", None, ("interim seat of government", "临时政府所在地"))]),
    "ZMB": ("", [("Lusaka", "卢萨卡")]),
    "ZWE": ("", [("Harare", "哈拉雷")]),
    # ---- territories and dependencies drawn as their own shape on the world map
    "ASM": ("terr", [("Pago Pago", "帕果帕果")]),
    "MNP": ("terr", [("Saipan", "塞班", "Capitol Hill")]),
    "GUM": ("terr", [("Hagåtña", "哈加特纳", "Agana")]),
    "SHN": ("terr", [("Jamestown", "詹姆斯敦", None, None, (-5.717, -15.925))]),
    "PCN": ("terr", [("Adamstown", "亚当斯敦", None, None, (-130.103, -25.066))]),
    "AIA": ("terr", [("The Valley", "瓦利", None, None, (-63.057, 18.217))]),
    "FLK": ("terr", [("Stanley", "斯坦利港")]),
    "CYM": ("terr", [("George Town", "乔治敦", "George Town", None, None, "CYM")]),
    "BMU": ("terr", [("Hamilton", "哈密尔顿", "Hamilton", None, None, "BMU")]),
    "VGB": ("terr", [("Road Town", "罗德城", None, None, (-64.622, 18.427))]),
    "TCA": ("terr", [("Cockburn Town", "科伯恩城", "Grand Turk")]),
    "MSR": ("seat", [("Brades", "布兰兹", None, None, (-62.211, 16.792))]),
    "JEY": ("terr", [("Saint Helier", "圣赫利尔", None, None, (-2.105, 49.187))]),
    "GGY": ("terr", [("Saint Peter Port", "圣彼得港", None, None, (-2.536, 49.456))]),
    "IMN": ("terr", [("Douglas", "道格拉斯", "Douglas", None, None, "IMN")]),
    "NIU": ("terr", [("Alofi", "阿洛菲")]),
    "COK": ("terr", [("Avarua", "阿瓦鲁阿")]),
    "ABW": ("terr", [("Oranjestad", "奥拉涅斯塔德")]),
    "CUW": ("terr", [("Willemstad", "威廉斯塔德")]),
    "SXM": ("terr", [("Philipsburg", "菲利普斯堡", None, None, (-63.050, 18.026))]),
    "GRL": ("terr", [("Nuuk", "努克")]),
    "FRO": ("terr", [("Tórshavn", "托尔斯港")]),
    "SPM": ("terr", [("Saint-Pierre", "圣皮埃尔", None, None, (-56.177, 46.779))]),
    "WLF": ("terr", [("Mata-Utu", "马塔乌图", None, None, (-176.174, -13.282))]),
    "MAF": ("terr", [("Marigot", "马里戈特", None, None, (-63.083, 18.067))]),
    "BLM": ("terr", [("Gustavia", "古斯塔维亚", None, None, (-62.850, 17.896))]),
    "PYF": ("terr", [("Papeete", "帕皮提")]),
    "NCL": ("terr", [("Nouméa", "努美阿")]),
    "ALA": ("terr", [("Mariehamn", "玛丽港")]),
    "NFK": ("terr", [("Kingston", "金斯敦", None, None, (167.963, -29.056))]),
    # ---- shapes on the base map that have no code in data/places.json
    "SOL": ("terr", [("Hargeisa", "哈尔格萨")]),
    "CYN": ("terr", [("North Nicosia", "北尼科西亚", None, None, (33.365, 35.190))]),
}


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else None
    raw = open(path, encoding="utf-8").read() if path else urllib.request.urlopen(NE, timeout=180).read().decode("utf-8")
    props = [f["properties"] for f in json.loads(raw)["features"]]
    out = {}
    for code, (kind, cities) in C.items():
        rows = []
        for city in cities:
            city = tuple(city) + (None,) * (6 - len(city))
            en, zh, ne, role, ll, a3 = city
            if ll is None:
                hits = [p for p in props if p["NAME"] == (ne or en) and (a3 is None or p["ADM0_A3"] == a3)]
                # names are shared across countries (La Paz, Kingston, Hamilton...): prefer the city in this country, then a capital
                for keep in (lambda p: p["ADM0_A3"] == code, lambda p: p["FEATURECLA"].startswith("Admin-0"), lambda p: "capital" in p["FEATURECLA"]):
                    if len(hits) > 1 and [p for p in hits if keep(p)]:
                        hits = [p for p in hits if keep(p)]
                assert len(hits) == 1, (code, en, [(p["NAME"], p["ADM0_A3"], p["FEATURECLA"]) for p in hits])
                ll = (hits[0]["LONGITUDE"], hits[0]["LATITUDE"])
            row = {"en": en, "zh": zh, "ll": [round(ll[0], 3), round(ll[1], 3)]}
            if role:
                row["r"] = {"en": role[0], "zh": role[1]}
            rows.append(row)
        o = {"c": rows}
        if kind:
            o["k"] = kind
        out[code] = o
    with open(os.path.join(ROOT, "data", "capitals.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
        f.write("\n")
    print(len(out), "places,", sum(len(v["c"]) for v in out.values()), "capitals")


if __name__ == "__main__":
    main()
