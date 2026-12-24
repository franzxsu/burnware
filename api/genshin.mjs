/* Genshin Companion's helper on the server (a Vercel Function). This file is made by genshin/tools/build-api.mjs, change the parts in
   genshin/server/ instead. What it does is chosen with ?do=...  Nothing about the person is stored. */
const part_names = (() => {
// English names for the map, for the time when HoYoLAB doesn't answer and the names come in Chinese. The game's own words where it has them (texts of
// DimbreathBot/AnimeGameData, version 7.3), the others translated by hand.
const NAMES = {
  "3个宝匣": "3 Treasure Caskets",
  "8个石碑": "8 Stone Tablets",
  "「三运河之地」": "The Sands of Three Canals",
  "「五绿洲」的孑遗": "Debris of Panjvahe",
  "「元素立方」": "\"Elemental Cube\"",
  "「元素立方」展柜": "\"Elemental Cube\" Display Case",
  "「冬契军」总部": "\"Winter Pact Army\" Headquarters",
  "「冷鲜肉」": "Chilled Meat",
  "「千年珍珠骏麟王庭」": "\"Millennial Pearl Seahorse Court\"",
  "「回声之子」": "\"Children of Echoes\"",
  "「回声之子」聚居处": "\"Children of Echoes\" Settlement",
  "「大枢纽」": "\"Grand Hub\"",
  "「天火之冠」": "Skyfire Circlet",
  "「悬木人」": "\"Scions of the Canopy\"",
  "「星星果」": "Stellafruit",
  "「昼夜」转换机关": "Day/Night Switching Device",
  "「棋子」激活器件": "\"Chess Piece\" Activation Device",
  "「沃陆之邦」": "\"Collective of Plenty\"",
  "「沙上楼阁」": "Desert Pavilion",
  "「流泉之众」": "\"People of the Springs\"",
  "「清籁丸」": "\"Seiraimaru\"",
  "「灰余晶」中的魔物": "Monsters in \"Gray Crystals\"",
  "「烟谜主」": "\"Masters of the Night-Wind\"",
  "「特殊招募计划」执行官": "\"Special Recruitment Program\" Harbinger",
  "「碑铭」的碎片": "\"Stele Inscription\" Fragment",
  "「神的棋盘」": "Safhe Shatranj",
  "「终端」": "\"Terminal\"",
  "「臻冰造物」": "\"Perpetual Ice Creation\"",
  "「花羽会」": "\"Flower-Feather Clan\"",
  "「蟹之主的宫殿·上层」": "\"Crab Lord's Palace: Upper Level\"",
  "「蟹之主的宫殿·下层」": "\"Crab Lord's Palace: Lower Level\"",
  "「识者之证」": "Proof of the Cognoscenti",
  "「造物图纸」": "\"Creation Blueprint\"",
  "「铁甲熔火帝皇御座」": "\"Throne of the Fire and Iron Emperor\"",
  "「锋刃林泽」东侧地道": "Asipattravana Swamp: East Tunnel",
  "「阳矩蕊」和「阴矩萼」": "Yang Stamen and Yin Calyx",
  "七天神像": "Statue of The Seven",
  "万水之源·大枫丹湖": "Source of All Waters: Great Lake",
  "万火之瓯": "Basin of Unnumbered Flames",
  "万相石": "Trishiraite",
  "万种母树": "Harvisptokhm",
  "三乘种子": "Triyana Seed",
  "三角机关": "Triangular Mechanism",
  "上级通路": "Upper-Level Passage",
  "上风蚀地": "Land of Upper Setekh",
  "下级通路": "Lower-Level Passage",
  "下风蚀地": "Land of Lower Setekh",
  "不灭衍生造物": "Undying Created Construct",
  "世界任务": "World Quests",
  "丘丘人": "Hilichurl",
  "丘丘射手": "Hilichurl Shooter",
  "丘丘暴徒": "Mitachurl",
  "丘丘游侠": "Hilichurl Rogue",
  "丘丘王": "Hilichurl King",
  "丘丘萨满": "Hilichurl Shaman",
  "业果木": "Karmaphala Wood",
  "丛林树蛙": "Jungle Tree Frog",
  "中央实验室遗址": "Central Laboratory Ruins",
  "丰饶绿洲": "Sobek Oasis",
  "临时主矿道": "Ad-Hoc Main Tunnel",
  "丹砂崖": "Cinnabar Cliff",
  "丹迪": "Dandy",
  "久雨莲": "Pluie Lotus",
  "乌吉恩圈": "Ugen Ring",
  "乌吉恩圈·动力中心": "Ugen Ring: Power Center",
  "乌吉恩圈·动力引擎": "Ugen Ring: Power Engine",
  "乌吉恩圈·地下洞穴": "Ugen Ring: Underground Cave",
  "乌翅雁": "Black-Winged Goose",
  "乐章": "Musical Movement",
  "九条阵屋": "Kujou Encampment",
  "书柜": "Bookcase",
  "书籍": "Books",
  "二净甸": "Vissudha Field",
  "云上的宫殿": "Palace Above the Clouds",
  "云岩裂叶": "Skysplit Gembloom",
  "云来海": "Sea of Clouds",
  "互动文本": "Interactive Text",
  "亡者狭廊": "Passage of Ghouls",
  "交互奖励": "Interaction Reward",
  "亮灰猎犬": "Light Gray Hound",
  "人格之象限": "Quadrant of Personality",
  "仙像": "Sacred Simulacrum",
  "仙灵": "Seelie",
  "仙灵之庭": "Court of the Seelie",
  "伊比尼伯龙之眼": "Eye of Ibiniborun",
  "伊黎耶岛·地下水脉": "Erinnyes Isle: Underground Waterway",
  "伊黎耶岛·地下洞窟": "Erinnyes Isle: Underground Cave",
  "伊黎耶岛东侧水道": "Waterway East of Erinnyes Isle",
  "伊黎耶林区": "Erinnyes Forest",
  "伏仙洞": "Adeptus's Repose",
  "伏鳌谷": "Fuao Vale",
  "众叶觉蕊": "Stamen of Myriad Leaves",
  "众岩之里": "Land of Myriad Megaliths",
  "优兰尼娅湖": "Loch Urania",
  "优兰尼娅湖水下": "Loch Urania Underwater",
  "优恩花园": "Hortus Euergetis",
  "传接球": "Pass the Ball",
  "传说中的天蛇船": "Legendary Tonatiuh",
  "传说壁画的洞窟-1": "Legend Mural Cave 1",
  "传说壁画的洞窟-2": "Legend Mural Cave 2",
  "传说壁画的洞窟-3": "Legend Mural Cave 3",
  "传送点": "Waypoint",
  "传送锚点": "Teleport Waypoint",
  "伦波岛": "Lempo Isle",
  "伪装鲨鲨独角鱼": "Pseudoshark Unihornfish",
  "低语森林": "Whispering Woods",
  "佛玛洛鳐": "Formalo Ray",
  "佩特莉可镇": "Petrichor",
  "侦察单元": "Recon Bots",
  "便携轴承": "Portable Bearing",
  "俱利鼓": "Kory Drum",
  "候召的厅堂": "Summoning Hall",
  "做游戏": "Play Games",
  "元素方碑": "Elemental Monuments",
  "元能尖碑": "Primal Obelisk",
  "元能构装体": "Primal Construct",
  "元能沙钟": "Primal Sand Bell",
  "元能火种": "Primal Ember",
  "兆载永劫龙兽": "Aeonblight Drake",
  "先驱秘源统辖阵列": "Pioneer Secret Source Overseer Array",
  "先驱秘源造像·宣谕模块": "Pioneer Secret Source Statue: Herald",
  "光映的宝箱": "Light-Reflecting Chest",
  "光澜彩镜": "Prismatic Light Mirror",
  "克什尼克之炬": "Kshahrewar Torch",
  "克什尼克晶矿": "Kshahrewar Crystal Ore",
  "克什尼克矿区": "Kshahrewar Mining Area",
  "八酝岛": "Yashiori Island",
  "兰那罗1": "Aranara 1",
  "兰那罗2": "Aranara 2",
  "共鸣海葵": "Resonant Anemone",
  "其数千亿之书": "Book of Hundreds of Billions",
  "兽境之狼": "Rifthound",
  "兽怪暴徒": "Beast-Monster Thug",
  "兽肉": "Raw Meat",
  "冠饰鹰": "Crested Eagle",
  "冬凌草": "Winter Icelea",
  "冰星果": "Icy Star Fruit",
  "冰映之镜宫": "Ice-Reflecting Mirror Palace",
  "冰晶蝶": "Cryo Crystalfly",
  "冰神瞳": "Cryoculus",
  "冰醋栗": "Ice Gooseberry",
  "冰雾花花朵": "Mist Flower Corolla",
  "冰风组曲": "Icewind Suite",
  "冰魄虫": "Ice Soul Bug",
  "冲撞岩": "Pulverite",
  "冷冽巨斧鱼": "Frosted Axehead Fish",
  "净光翎": "Plume of Purifying Light",
  "净觉花": "Sunyata Flower",
  "凛角鹿": "Rimehorn Deer",
  "凝月泪滴": "Moon-Condensed Teardrop",
  "凝露镇": "Dewfreeze Town",
  "凯雷丝之翼": "Wing of Keres",
  "出魂试炼之所": "Soul-Departure Trial Site",
  "刃连岛": "Jinren Island",
  "分流识海": "Sea of Shifting Sentience",
  "切片辖域守护者·巡查型": "Segment-Domain Keeper: Patrol Type",
  "切片辖域守护者·整理型": "Segment-Domain Keeper: Organization Type",
  "切萨勒姆宫": "Caesareum Palace",
  "列柱沙原": "Hypostyle Desert",
  "列车墓地": "Train Graveyard",
  "列车总站": "Grand Central Station",
  "列车总站出站层": "Grand Central Station: Exit Level",
  "列车总站站台层": "Grand Central Station: Platform Level",
  "初露之源": "Spring of the First Dewdrop",
  "刺梨岩": "Guiztli Ridge",
  "刺梨岩内部洞穴": "Guiztli Ridge Inner Cave",
  "刺梨岩内部洞穴·北区": "Guiztli Ridge Inner Cave: North",
  "刺梨岩内部洞穴·西区": "Guiztli Ridge Inner Cave: West",
  "刺葵木": "Mountain Date Wood",
  "刻拉蒂之眼": "Eye of Kratti",
  "剑柄": "Sword Hilt",
  "动动脖子": "Move Your Neck",
  "动物": "Animal",
  "努尔寂石阵列": "Nur Silent Stone Array",
  "劫波莲": "Kalpalata Lotus",
  "势能球": "Potential Energy Orbs",
  "勇士的挑战": "Warrior's Challenges",
  "化城郭": "Gandharva Ville",
  "北风的王狼，奔狼的领主": "Boreas, Wolf of the North",
  "区域特产": "Local Specialties",
  "千壑沙地": "Desert of Hadramaveth",
  "千年珍珠骏麟": "Millennial Pearl Seahorse",
  "千来神祠": "Chirai Shrine",
  "千风神殿": "Thousand Winds Temple",
  "半永恒统辖矩阵": "Algorithm of Semi-Intransient Matrix of Overseer Network",
  "半空的廊道": "Midair Corridor",
  "华丽的宝箱": "Luxurious Chest",
  "华光林": "Huaguang Stone Forest",
  "单位燃素": "Unit of Phlogiston",
  "南十字·死兆星": "The Crux: The Alcor",
  "南天门": "Nantianmen",
  "卡布狄斯堡遗迹": "Fort Charybdis Ruins",
  "卡皮托利姆·旧宫": "Capitolium: Old Palace",
  "卡皮托利姆·谐律院": "Capitolium: Collegium Phonascorum",
  "卡皮托林山": "Clivus Capitolinus",
  "卡菈格警备场": "Kalag Guard Grounds",
  "卡萨扎莱宫": "The Palace of Alcazarzaray",
  "印有海螺纹样的物品": "Conch-Patterned Item",
  "却砂木": "Sandbearer Wood",
  "厄布拉神柱": "Pillar of Embla",
  "厄里那斯": "Elynas",
  "厄里那斯内部·北区": "Inside Elynas: North Area",
  "厄里那斯内部·南区": "Inside Elynas: South Area",
  "压力机关": "Pressure Plate Device",
  "厚羽围脖雉": "Thick-Ruffed Pheasant",
  "原海异种": "Primordial Sea Offshoot",
  "双向通路": "Two-Way Passage",
  "双辉长翎鹮": "Dual-Glow Long-Plumed Ibis",
  "发光髓": "Luminescent Spine",
  "发条机关": "Clockwork Mek",
  "受侵蚀的石室": "Eroded Stone Chamber",
  "古代坚冰": "Ancient Rime",
  "古代遗迹": "Ancient Ruins",
  "古兽冰原": "Ancient Beast Icefield",
  "古岩龙蜥": "Primo Geovishap",
  "古旧发掘处": "Old Excavation Site",
  "古月力": "Ancient Moon Power",
  "古月源珠": "Ancient Moon Source Orb",
  "古月风暴研究所": "Ancient Moon Storm Institute",
  "古月风暴研究所·上层": "Ancient Moon Storm Institute: Upper",
  "古月风暴研究所·下层": "Ancient Moon Storm Institute: Lower",
  "古石螺": "Atapetra Conch",
  "古老废弃车站": "Ancient Abandoned Station",
  "古老的山洞": "Ancient Mountain Cave",
  "古茶树坡": "Teatree Slope",
  "古遗迹步道": "Ancient Ruins Trail",
  "古鳞者空窟-L1": "Ancient Scaled Ones' Hollow: L1",
  "古鳞者空窟-L2": "Ancient Scaled Ones' Hollow: L2",
  "叩响隐秘门扉之所": "Where One Knocks on the Secret Door",
  "叮铃哐啷蛋卷工坊": "Clink-Clank Krumkake Craftshop",
  "可塑方台": "Malleable Platform",
  "史莱姆": "Slimes",
  "叶绿扇尾鸽": "Leaf-Green Fantail Pigeon",
  "吉光虫": "Lucky Glowbug",
  "名椎滩": "Nazuchi Beach",
  "吹沙角鲀": "Sandstorm Angler",
  "呼呼丘": "Huha Hill",
  "啁哳之沙": "The Sands of Al-Azif",
  "商人": "Merchant",
  "喀万驿": "Caravan Ribat",
  "善见地": "Ashavan Realm",
  "嗅嗅鼹鼠": "Sniffer Mole",
  "嗜髓蜥": "Marrow Lizard",
  "嘟嘟莲": "Calla Lily",
  "噩影泽地": "Dreadshade Mire",
  "噩梦的温床": "Nursery of Nightmares",
  "四叶印": "Four-Leaf Sigil",
  "回响海螺": "Echoing Conch",
  "回声海螺": "Echoing Conch",
  "回旋的高塔": "Spiraling High Tower",
  "固凝珠": "Coagulation Pearl",
  "固晶甲虫": "Crystal-Solid Beetle",
  "图特摩斯的秘密据点": "Thutmose's Secret Stronghold",
  "图腾挑战": "Totem Challenge",
  "圣山之心": "Heart of the Sacred Mountain",
  "圣显厅": "Khaj-Nisut",
  "圣火竞技场": "Stadium of the Sacred Flame",
  "圣火竞技场·市集与神庙": "Sacred Flame Stadium: Market & Temple",
  "圣火竞技场·战士休憩处": "Sacred Flame Stadium: Warriors' Rest",
  "圣章石": "Shrine Sigil Stone",
  "圣途试炼遗迹·入口长廊": "Pilgrimage Trial Ruins: Entry Corridor",
  "圣途试炼遗迹·分道誓约之地": "Pilgrimage Trial Ruins: Parting Oath",
  "圣遗物": "Artifacts",
  "圣金虫": "Scarab",
  "圣骸兽": "Consecrated Beast",
  "圣鹮": "Sacred Ibis",
  "地下水泽": "Underground Waterway",
  "地下的支流": "Underground Tributary",
  "地下研究所": "Underground Research Institute",
  "地下能源发生站": "Underground Power Station",
  "地中之盐": "Sal Terrae",
  "地底的列车站": "Underground Train Station",
  "地方传奇": "Local Legend",
  "地标": "Landmark",
  "地热喷口": "Geothermal Vent",
  "地脉之花": "Ley Line Blossom",
  "地面矿区": "The Surface",
  "坍塌的隧道": "Collapsed Tunnel",
  "坚岩隘谷": "Tequemecan Valley",
  "坠星山谷": "Starfell Valley",
  "垂钓": "Fishing",
  "垂钓点": "Fishing Point",
  "垂香木": "Fragrant Cedar Wood",
  "堇瓜": "Lavender Melon",
  "塔尼特露营地": "Tanit Camps",
  "塞西莉亚花": "Cecilia",
  "墩墩桃": "Zaytun Peach",
  "复原核心": "Restoration Core",
  "复苏水团": "Recovery Orb",
  "夏栎木": "Pedunculate Oak Wood",
  "夏槲果": "Midsommar Berry",
  "夏诺蒂拉与揭示之书": "Canotila and the Book of Revealing",
  "夜泊石": "Noctilucous Jade",
  "夜色明眼鱼": "Nightgaze Crystal-Eye",
  "夜角鸮": "Horned Night Owl",
  "大伟丘": "Great Wei Mound",
  "大方广": "Mahavaipulya Chamber",
  "大方广之间·图书馆一层": "Mahavaipulya Chamber: Library 1F",
  "大方广之间·图书馆三层": "Mahavaipulya Chamber: Library 3F",
  "大方广之间·图书馆二层": "Mahavaipulya Chamber: Library 2F",
  "大方广之间·图书馆四层": "Mahavaipulya Chamber: Library 4F",
  "大日御舆": "Dainichi Mikoshi",
  "大游彩鱼": "Colossal Chromafish",
  "大灵显化身": "Great Spiritual Manifestation",
  "大雪猪王": "Great Snowboar King",
  "天云峠": "Amakumo Peak",
  "天云草实": "Amakumo Fruit",
  "天工峡": "Tiangong Gorge",
  "天攀艏": "Skyclimb Prow",
  "天臂池": "Yazadaha Pool",
  "天蛇船": "Tonatiuh",
  "天衡山": "Mt. Tianheng",
  "天遒谷": "Tianqiu Valley",
  "太阳蟹": "Sun Crab",
  "失落的苗圃": "Lost Nursery",
  "失落的远古之花": "Lost Ancient Flower",
  "奇异的「牙齿」": "Strange Tooth",
  "奇异的海螺": "Mysterious Conch",
  "奇异的生物": "Strange Creature",
  "奇怪的铁钱": "Strange Iron Coin",
  "奇特的岩石": "Unique Rocks",
  "奇馈宝箱": "Remarkable Chest",
  "奎瑟尔的发条工坊·下层": "Quesnel's Clockwork Workshop: Lower",
  "奎瑟尔的发条工坊·中层": "Quesnel's Clockwork Workshop: Middle",
  "奎瑟尔的发条工坊·入口": "Quesnel's Clockwork Workshop: Entrance",
  "奔狼领": "Wolvendom",
  "奥奇卡纳塔": "Ochkanatlan",
  "奥摩斯港": "Port Ormos",
  "奥藏山": "Mt. Aocang",
  "奶油雪圆鳍": "Cream Snow Lumpfish",
  "如翼之峰": "Winglike Peak",
  "妖狸": "Bake-Danuki",
  "妖精绿艾": "Fairy Green Mugwort",
  "子探测单元": "Subdetection Unit",
  "孑遗的留迹": "Remnants of Tetenanco",
  "孔雀木": "Aralia Wood",
  "孤云阁": "Guyun Stone Forest",
  "守望者·堕天": "Watcher: Fallen Vigil",
  "安提库旧港·上层": "Antiquum Old Port: Upper Level",
  "安提库旧港·下层": "Antiquum Old Port: Lower Level",
  "安瓦蒂尼尔湖": "Amsvartnir",
  "安眠处": "Annapausis",
  "安饶之野": "Atocpan",
  "宗室密藏之地": "Noblesse Secret Treasury",
  "宝玦口": "Jademouth",
  "实验性场力发生装置": "Experimental Field Generator",
  "审议之庭": "Chamber of Deliberation",
  "宿影花": "Nocturnal Blossom",
  "寒天之钉": "Skyfrost Nail",
  "寒涌石": "Icy Pebble",
  "封锁点Ⅰ": "Blockade Point I",
  "封锁点Ⅱ": "Blockade Point II",
  "封锁点Ⅲ": "Blockade Point III",
  "封锁点Ⅳ": "Blockade Point IV",
  "封锁点Ⅴ": "Blockade Point V",
  "将军蟹": "General Crab",
  "小小硬猬兽": "Little Hedgehog Beast",
  "小灯草": "Small Lamp Grass",
  "小石堆": "Small Rock Pile",
  "层岩巨渊": "The Chasm",
  "层岩巨渊·地下矿区": "The Chasm: Underground Mines",
  "居尔城墟神殿·上层": "Gurabad Ruins Temple: Upper Level",
  "居尔城墟神殿·下层": "Gurabad Ruins Temple: Lower Level",
  "屏障发生器": "Barrier Generator",
  "山中之馆的三楼": "Mountain Manor: Third Floor",
  "山中之馆的二楼": "Mountain Manor: Second Floor",
  "山中之馆的前厅": "Mountain Manor: Front Hall",
  "山中之馆的天顶": "Mountain Manor: Rooftop Dome",
  "山中洞窟·一层": "Mountain Cave: Level 1",
  "山中洞窟·三层": "Mountain Cave: Level 3",
  "山中洞窟·二层": "Mountain Cave: Level 2",
  "山中洞窟·四层": "Mountain Cave: Level 4",
  "山脉的横裂": "Cross-Rift of the Mountain Range",
  "岩之印": "Geo Sigil",
  "岩块": "Rock Block",
  "岩居蟹": "Rock Crab",
  "岩晶蝶": "Geo Crystalfly",
  "岩神瞳": "Geoculus",
  "岩种子": "Geograna",
  "岩龙蜥": "Geovishap",
  "崇高大道": "Alta Semita",
  "崎岖石厅": "Stony Halls",
  "嵌合海盘兽": "Chimeric Sea Disc Beast",
  "嵌合翼骏狮": "Chimeric Winged Gryphon",
  "巡猎者屋下的工坊": "Workshop Under the Hunter's Cabin",
  "巡猎者木屋": "Hunter's Cabin",
  "巡陆艇": "Landcruiser",
  "巡风渔鸥": "Windchaser Gull",
  "巨人峡谷": "Wadi Al-Majuj",
  "巨人洞": "Giant's Cave",
  "巨型碎石": "Large Rubble",
  "巨大炬火的炉心": "Giant Torch: Furnace Core",
  "巨大炬火的环形道": "Giant Torch: Ring Road",
  "巨渊主矿区": "The Chasm: Main Mining Area",
  "巨渊之口": "The Chasm's Maw",
  "巨蛇岩洞": "The Serpent's Cave",
  "已遭废弃的列车站-B1": "Abandoned Train Station: B1",
  "已遭废弃的列车站-B2": "Abandoned Train Station: B2",
  "布拉维的藏书室": "Blavi's Library",
  "希汐岛": "Hiisi Island",
  "帔髦獾": "Chic Badger",
  "帕哈岛": "Paha Isle",
  "帕蒂沙兰": "Padisarah",
  "帮派占据的洞窟": "Gang-Occupied Cave",
  "常世之荚": "Tokoyo Legume",
  "常夜灵庙": "Evernight Temple",
  "幕形态黑体物质笼实验室": "Curtain-Form Blackbody Cage Lab",
  "平冠鹱": "Flat-Crested Shearwater",
  "平海砦": "Fort Hiraumi",
  "幻人的襁褓": "Cradle of the Tulpa",
  "幻写灵": "Monetoo",
  "幻写画之地": "Land of Phantom Drawings",
  "幻影": "Phantom",
  "幻影壁画": "Phantom Mural",
  "幻梦之门": "Dreamy Gate",
  "幼岩龙蜥": "Geovishap Hatchling",
  "幽光星星": "Lumitoile",
  "幽光萤石": "Glowing Fluorite",
  "幽林枝": "Foggy Forest Branch",
  "幽林雾道": "Foggy Forest Path",
  "幽灯蕈": "Fluorescent Fungus",
  "幽静暗道": "Secluded Hidden Path",
  "庆云顶": "Qingyun Peak",
  "废墟之下的蜿蜒暗道": "Winding Path Beneath the Ruins",
  "废弃实验室·上方水域": "Abandoned Lab: Upper Waters",
  "废弃实验室·遗址": "Abandoned Lab: Ruins",
  "废弃实验室·遗址下层": "Abandoned Lab: Lower Ruins",
  "废弃的工坊": "Abandoned Workshop",
  "废弃避难所·检修区": "Abandoned Bunker: Maintenance Zone",
  "废弃避难所·监督办公室": "Abandoned Bunker: Supervisory Office",
  "废弃避难所·研究区": "Abandoned Bunker: Research Zone",
  "开采研究所·实验区": "Mining Research Institute: Lab Area",
  "开采研究所·通道": "Mining Research Institute: Passage",
  "异彩海葵": "Iridescent Sea Anemone",
  "异种合成魔兽": "Heterogeneous Chimera",
  "异色水母": "Odd-Colored Jellyfish",
  "异色猎刀鳐": "Xenochromatic Hunter's Ray",
  "异色球球章鱼": "Odd-Colored Ball Octopus",
  "异色膨膨兽": "Odd-Colored Blubberbeast",
  "异色重甲蟹": "Odd-Colored Heavy Crab",
  "弹弹菇": "Bouncy Mushroom",
  "归离原": "Guili Plains",
  "彩冰镇": "Colorice Town",
  "彩彩崖": "Colorfall Cliffs",
  "彩石顶": "Teticpac Peak",
  "影中高塔之谷": "Valley of the Tower in Shadows",
  "影像海螺": "Imaging Conch",
  "影向山": "Mt. Yougou",
  "影域的孔洞": "Shadow Realm Hole",
  "影域遗物宝库": "Shadow Realm Relic Vault",
  "影生翼滴": "Shadowborn Wingdrop",
  "往昔的桓那兰那": "Old Vanarana",
  "往昔的桓那兰那·失梦的国土": "Old Vanarana: Land of Lost Dreams",
  "往昔的桓那兰那·沙中故里": "Old Vanarana: Home Amid the Sands",
  "徒水岩窟": "Water-Wading Rock Cave",
  "御伽木": "Otogi Wood",
  "御使雕像": "Statue of the Vassals",
  "微光角菌": "Glowing Hornshroom",
  "微解谜": "Mini Puzzle",
  "忍冬之树": "Frostbearing Tree",
  "忧昙花": "Udumbara Flower",
  "急冻树": "Cryo Regisvine",
  "恒光元件": "Lumen Component",
  "恒常机关阵列": "Perpetual Mechanical Array",
  "悠悠度假村": "Easybreeze Holiday Resort",
  "悠悠徽章": "Easybreeze Badge",
  "悠悠集市": "Easybreeze Market",
  "悬练山": "Mt. Xuanlian",
  "悬赏证物": "Bounty Evidence",
  "悬铃木": "Mallow Wood",
  "悲悼的圣所": "Sanctuary of Mourning",
  "悼灵花": "Mourning Flower",
  "惑饲滩": "Wakukau Shoal",
  "愚人众·债务处理人": "Fatui Agent: Debt Collector",
  "愚人众·役人": "Fatui Operative",
  "愚人众·萤术士": "Fatui Cicin Mage",
  "愚人众先遣队": "Fatui Skirmisher",
  "愚人众特辖队": "Fatui Oprichniki",
  "愚妄行宫": "Qusayr Al-Inkhida'",
  "愿望之象限": "Quadrant of Desire",
  "慈皑圣原": "Merciful White Sacred Plain",
  "慕风蘑菇": "Philanemo Mushroom",
  "戟冠鸟": "Halberd-Crest Bird",
  "技忆团块": "Skill Memory Cluster",
  "折胫谷": "Wounded Shin Valley",
  "护世森": "Lokapala Jungle",
  "拔植物": "Pullable Plant",
  "拜达港": "Bayda Harbor",
  "拟似燃素独角鱼": "Phony Phlogiston Unihornfish",
  "指引": "Guide Marker",
  "指引仙灵": "Seelie",
  "挖掘宝箱": "Buried Chest (Dig)",
  "挪德卡莱": "Nod-Krai",
  "挪德卡莱聚所": "Nod-Krai Gathering Place",
  "挪德卡莱藏物箱": "Nod-Krai Storage Box",
  "掣电树": "Electro Regisvine",
  "掣电树的篱阴": "Electro Regisvine's Shade",
  "提提岛": "Tete Isle",
  "摇曳鳗鳗": "Swaying Eels",
  "摘星崖": "Starsnatch Cliff",
  "摩拉": "Mora",
  "摹忆中枢": "Memory Core",
  "擒霞客": "Dawncatcher",
  "支流隐匿处": "Hidden Spot by the Tributary",
  "敌人": "Enemies",
  "敲击点": "Strike Point",
  "文物展柜": "Relic Display Case",
  "斗棘鱼": "Betta",
  "新基捷城": "New Kitezh City",
  "新枫丹科学院": "New Fontaine Research Institute",
  "旅者环形山": "Traveler's Crater",
  "旋曜玉帛": "Radiant Spincrystal Silk",
  "无名遗迹": "Nameless Ruins",
  "无奇巨斧鱼": "Common Axehead Fish",
  "无妄坡": "Wuwang Hill",
  "无想之间": "Apathic Interval",
  "无想刃狭间": "Musoujin Gorge",
  "无明之间·一层": "Chamber of Ignorance: Level 1",
  "无明砦": "Fort Mumei",
  "无智的凝冰体": "Mindless Frozen Body",
  "无相之冰": "Cryo Hypostasis",
  "无相之岩": "Geo Hypostasis",
  "无相之水": "Hydro Hypostasis",
  "无相之水·翻涌之地": "Hydro Hypostasis Surging Grounds",
  "无相之火": "Pyro Hypostasis",
  "无相之草": "Dendro Hypostasis",
  "无相之草·盘踞之地": "Dendro Hypostasis Lair",
  "无相之雷": "Electro Hypostasis",
  "无相之风": "Anemo Hypostasis",
  "无覆之间·一层": "Uncovered Chamber: Level 1",
  "无覆之间·三层": "Uncovered Chamber: Level 3",
  "无覆之间·二层": "Uncovered Chamber: Level 2",
  "无郁夷摩隐匿之地": "Mawtiyima Yaksha's Hideout",
  "无郁稠林": "Mawtiyima Forest",
  "日落果": "Sunsettia",
  "旧基捷城": "Old Kitezh City",
  "旧日之海": "Sea of Bygone Eras",
  "旧日古族的统御之所": "Ruling Seat of the Ancient Race",
  "旧窟暗道": "Old Cavern Hidden Path",
  "明冠山地": "Brightcrown Mountains",
  "明冠峡": "Brightcrown Canyon",
  "明石灯": "Lightstone Lamp",
  "明蕴镇": "Mingyun Village",
  "昔日皇帝行宫的厅堂": "Hall of the Emperor's Former Palace",
  "星砂滩": "Starsand Shoal",
  "星空生物捕捉站": "Astral Creature Capture Station",
  "星荧洞窟": "Starglow Cavern",
  "星落湖": "Starfell Lake",
  "星蕈": "Starshroom",
  "星螺": "Starconch",
  "星贯长峡": "Starpiercing Long Gorge",
  "星银矿石": "Starsilver",
  "显像机关": "Robot",
  "显像机关单体": "Single Robot Unit",
  "晚霞翻车鲀": "Dusk Sunfish",
  "晨曦酒庄": "Dawn Winery",
  "普通的宝箱": "Common Chest",
  "晴天鳅鳅": "Sunny Loach",
  "晶化骨髓": "Crystal Marrow",
  "晶树溶洞": "Crystal Tree Cavern",
  "晶核": "Crystalline Core",
  "晶矿虫": "Crystal Ore Bug",
  "晶萤": "Crystalfly Glow",
  "暗流的峡谷": "Undercurrent Canyon",
  "暗面基地·运输层": "Dark Side Base: Transport Level",
  "暝垣山": "Mt. Mingyuan",
  "暝彩鸟": "Dusk Bird",
  "暮云角鲀": "Sunset Cloud Angler",
  "暮暮羊": "Duskwool Goat",
  "曙光车站": "Dawnlight Station",
  "曚云神社": "Mouun Shrine",
  "曜石图腾柱": "Obsidian Totem Pole",
  "曼陀草": "Mandragora",
  "曾为无忧的庭院": "The Once Carefree Courtyard",
  "最后的藏宝地·入口": "The Final Treasure Site: Entrance",
  "最后的藏宝地·终点": "The Final Treasure Site: Destination",
  "最后的藏宝地·门厅": "The Final Treasure Site: Entrance Hall",
  "月之微粒": "Lunar Particle",
  "月之暗面": "Dark Side of the Moon",
  "月之高地": "Lunar Highlands",
  "月光雪圆鳍": "Moonlight Snow Lumpfish",
  "月凝壁障": "Lunar Conflux Barrier",
  "月心深坑": "Moon Core Deep Pit",
  "月渊之境": "Realm of the Moon Abyss",
  "月灵": "Kuuhenki",
  "月灵旅路": "Moonlanes",
  "月灵盈藏之地": "Kuuhenki's Hidden Troves",
  "月灵龛": "Lunar Shrine of Depths",
  "月矩力": "Kuuvahki",
  "月矩力中继机关": "Kuuvahki Relay Device",
  "月矩力试验设计局": "Kuuvahki Experimental Design Bureau",
  "月矩力试验设计局·下层": "Kuuvahki Design Bureau: Lower Level",
  "月矩力试验设计局·中层": "Kuuvahki Design Bureau: Middle Level",
  "月矩力试验设计局·南区": "Kuuvahki Design Bureau: South Area",
  "月矩力试验设计局·销毁车间": "Kuuvahki Design Bureau: Scrap Shop",
  "月矩力试验设计局·顶层": "Kuuvahki Design Bureau: Top Floor",
  "月矩露滴": "Kuuvahki Dewdrops",
  "月神瞳": "Lunoculus",
  "月芒水母": "Moonray Jellyfish",
  "月芒霜鳍鲸": "Moonray Frostfin Whale",
  "月荡海": "Moonwave Sea",
  "月莲": "Nilotpala Lotus",
  "月萤虫": "Moonglow Firefly",
  "月落银": "Moonfall Silver",
  "朏耀果": "Glimmerfruit",
  "望崖营壁": "Cliffwatch Camp",
  "望泷村": "Bourou Village",
  "望舒客栈": "Wangshu Inn",
  "望风山地": "Stormbearer Mountains",
  "望风角": "Stormbearer Point",
  "木匣藏物箱": "Wooden Crate Storage Box",
  "木材": "Wood",
  "朱喙鹈鹕": "Red-Billed Pelican",
  "朱羽古团雀": "Red-Plumed Archaic Finch",
  "机关立方": "Mechanism Cube",
  "杉木": "Fir Wood",
  "杜南纳前进站": "Dunana Forward Station",
  "杜南纳前进站·上层": "Dunana Forward Station: Upper Level",
  "杜南纳前进站·下层": "Dunana Forward Station: Lower Level",
  "杜南纳深坑": "Dunana Deep Pit",
  "来歆山": "Mt. Laixin",
  "松木": "Pine Wood",
  "松果": "Pinecone",
  "松珀香": "Pine Amber",
  "松茸": "Matsutake",
  "松鼠": "Squirrel",
  "极地熊": "Polar Bear",
  "析晶植被": "Crystallized Vegetation",
  "析晶褶伞": "Crystallized Parasol Mushroom",
  "林中黯道": "Gloomy Forest Trail",
  "果酒湖": "Cider Lake",
  "枣椰": "Ajilenakh Nut",
  "枫丹": "Fontaine",
  "枫丹动能工程科学研究院区": "Fontaine Research Institute of Kinetic Energy Engineering Region",
  "枫丹地灵龛": "Fontaine Shrine of Depths",
  "枫丹廷": "Court of Fontaine",
  "枫丹廷区": "Court of Fontaine Region",
  "枫丹藏物箱": "Fontaine Storage Box",
  "枫木": "Maple Wood",
  "枯叶紫英": "Withering Purpurbloom",
  "枯竭之螺杯": "Drained Conch Cup",
  "柔柔羊": "Softwool Goat",
  "柔灯港": "Lumidouce Harbor",
  "柔灯铃": "Lumidouce Bell",
  "柱殿中央区": "Pillar Hall Central Zone",
  "柴薪之丘": "Huitztli Hill",
  "柽木": "Athel Wood",
  "树王圣体菇": "Rukkhashava Mushrooms",
  "树莓": "Berry",
  "栗栗羊": "Chestnut-Wool Goat",
  "格鲁波夫": "Glubov",
  "桃椰子木": "Peach Palm Wood",
  "桑格吉拉光机": "Sangekilah Light Device",
  "桓西隧道": "Vana West Tunnel",
  "桓那兰那": "Vanarana",
  "桓那兰那·南侧小径": "Vanarana: South Path",
  "桤木": "Alder Wood",
  "桥路需通": "Bridge to Be Connected",
  "桦木": "Birch Wood",
  "梅洛彼得堡": "Fortress of Meropide",
  "梅洛彼得堡·废弃生产区": "Meropide: Abandoned Production Zone",
  "梅洛彼得堡·接待处": "Meropide: Reception",
  "梅洛彼得堡·生产区上层": "Meropide: Upper Production Zone",
  "梅洛彼得堡·生产区下层": "Meropide: Lower Production Zone",
  "梅洛彼得堡·监舍区": "Meropide: Cell Block",
  "梅洛彼得堡·管理区": "Meropide: Administrative Area",
  "梦之树": "Tree of Dreams",
  "梦见木": "Yumemiru Wood",
  "棉韧花": "Cotton Tough Flower",
  "棋盘棋子": "Board Game Pieces",
  "棕鹿": "Brown Deer",
  "棱晶": "Prism Crystal",
  "植绒草": "Flocking Grass",
  "椴木": "Linden Wood",
  "榛木": "Hazelnut Wood",
  "欢兴礼券": "Joyeux Voucher",
  "欢声飞羽": "Jubilant Feather",
  "欧庇克莱歌剧院": "Opera Epiclese",
  "欧维家地窖": "Ouvey Family Cellar",
  "欧蒂克莱尔": "Eau Claire",
  "正觉之间": "Chamber of Right Enlightenment",
  "武器": "Weapons",
  "歧之地": "Kunado's Locus",
  "死域": "The Withering",
  "死随念棺": "Maranasati Casket",
  "残夜的碎玉": "Shattered Night Jade",
  "残辉岩窟": "Fading Light Grotto",
  "毗波耶": "Viparyas",
  "氲气点": "Aerosol Point",
  "水下城墟·中心区域": "Underwater Ruins: Central Area",
  "水下城墟·北部区域": "Underwater Ruins: North Area",
  "水下城墟·外围区域": "Underwater Ruins: Outer Area",
  "水下岩道": "Underwater Rock Passage",
  "水下洞窟": "Underwater Cave",
  "水与土之眼·上部": "Eye of Water and Earth: Upper Part",
  "水与土之眼·殿堂": "Eye of Water and Earth: Hall",
  "水与土的洞窟·外围渠道": "Water and Earth Cave: Outer Channel",
  "水仙十字结社": "The Narzissenkreuz Ordo",
  "水天丛林": "Apam Woods",
  "水形幻人": "Hydro Tulpa",
  "水文数据中枢处理站": "Hydrological Data Processing Station",
  "水晶块": "Crystal Chunk",
  "水晶宴": "Crystalfish",
  "水晶矿": "Crystal Chunk",
  "水晶蝶": "Hydro Crystalfly",
  "水月池": "Suigetsu Pool",
  "水月洞天": "Water Moon Grotto",
  "水洞": "Water Cave",
  "水源浮岛": "Water Source Floating Isle",
  "水玉果实": "Hydrogranum Fruit",
  "水球": "Water Orb",
  "水球彩蛋": "Water Orb Easter Egg",
  "水神瞳": "Hydroculus",
  "永凝冻土": "Permafrost",
  "永恒生命的宿梦处": "Dreaming Place of Eternal Life",
  "永恒绿洲": "Eternal Oasis",
  "汐印石": "Tideseal Stone",
  "汐歌洞窟": "Tidesong Cavern",
  "汐藻": "Tidalga",
  "沉波蜜桃": "Peach of the Deep Waves",
  "沉玉仙茗": "Chenyu Adeptea",
  "沉玉谷·上谷": "Chenyu Vale: Upper Vale",
  "沉玉谷·南陵": "Chenyu Vale: Southern Mountain",
  "沉珑渊府": "Sunken Jade Abyss Palace",
  "沉眠幽境": "Slumbering Realm",
  "沉船残骸": "Shipwreck",
  "沐光之台": "Light-Bathed Platform",
  "沙上楼阁·倒影": "Desert Pavilion: Reflection",
  "沙上筑塔": "Building Towers on Sand",
  "沙堆": "Sand Pile",
  "沙狐": "Desert Fox",
  "沙脂蛹": "Sand Grease Pupa",
  "沙虫隧道·上层": "Sandworm Tunnel: Upper Level",
  "沙虫隧道·上方通路": "Sandworm Tunnel: Passage Above",
  "沙虫隧道·下层": "Sandworm Tunnel: Lower Level",
  "沙虫隧道·中层": "Sandworm Tunnel: Middle Level",
  "泡泡桔": "Bulle Fruit",
  "波波心羽鲈": "Rippling Heartfeather Bass",
  "泥蛙": "Mud Frog",
  "洋红扇尾鸽": "Magenta Fantail Pigeon",
  "洞口": "Cave Entrance",
  "活力之家": "Dar al-Shifa",
  "活力之家·地下黯道": "Dar al-Shifa: Underground Path",
  "活动机关": "Event Mechanism",
  "流向瀑布的河道": "River Channel to the Waterfall",
  "流明晶石": "Lumenspar",
  "流沙鳗鳗": "Quicksand Eel",
  "流溢的深渊之力": "Overflowing Abyssal Power",
  "流火的实验地·浅层": "Flowfire Test Site: Shallow Level",
  "流火的实验地·深层": "Flowfire Test Site: Deep Level",
  "流炎地下河·上层": "Flowfire Underground River: Upper",
  "流炎地下河·下层": "Flowfire Underground River: Lower",
  "流纹京紫蝶鱼": "Purple Shirakodai",
  "流纹茶蝶鱼": "Tea-Colored Shirakodai",
  "流纹褐蝶鱼": "Brown Shirakodai",
  "流莲光景": "Scenes of Flowing Lotuses",
  "浅濑神社": "Asase Shrine",
  "浊水幻灵": "Hydro Eidolon",
  "浪沫羽鳃": "Sprayfeather Gill",
  "浪浪湾": "Wavey Bay",
  "浪涛锚定者": "Wave Anchorer",
  "浪船锚点": "Waverider Waypoint",
  "浮土静界": "The Upper Sanctum",
  "浮沤泊": "Floating Bubble Lake",
  "浮流鸟": "Drifting Stream Bird",
  "浮燃鸟": "Drifting Flame Bird",
  "浮罗囿": "Realm of Farakhkert",
  "浮羽之湾": "Tecoloapan Bay",
  "海屑镇": "Seacrumb Town",
  "海崖鹦": "Puffin",
  "海柱之路": "Road of Sea Pillars",
  "海涛斧枪鱼": "Streaming Axe Marlin",
  "海灵芝": "Sea Ganoderma",
  "海祇岛": "Watatsumi Island",
  "海草": "Seagrass",
  "海蓝蟹": "Ocean Crab",
  "海露花": "Romaritime Flower",
  "涌流地": "Toyac Springs",
  "淤泥悬核": "Sludge Hanging Core",
  "深栗猎犬": "Dark Chestnut Hound",
  "深海鳗鳗": "Deep-Sea Eel",
  "深海龙蜥": "Bathysmal Vishap",
  "深海龙蜥之群": "Bathysmal Vishap Herd",
  "深渊使徒": "Abyss Herald",
  "深渊法师": "Abyss Mage",
  "深渊的雾障": "Abyssal Fog Barriers",
  "深潜斗士急流鱼": "Diving Rapidfighting Fish",
  "深罪浸礼者": "Iniquitous Baptist",
  "深赤之石": "Scarlet Quartz",
  "深邃拟覆叶": "Tenebrous Mimiflora",
  "深邃摹结株": "Tenebrous Papilla",
  "深黯钓客": "Fisher of Hidden Depths",
  "深黯魇语之主": "Lord of the Hidden Depths: Whisperer of Nightmares",
  "淹埋的地下遗迹": "Buried Underground Ruins",
  "清心": "Qingxin",
  "清水玉": "Clearwater Jade",
  "清泉镇": "Springvale",
  "清理单元": "Cleaning Bots",
  "清籁丸·上层": "Seiraimaru: Upper Level",
  "清籁丸·下层": "Seiraimaru: Lower Level",
  "清籁丸·中层": "Seiraimaru: Middle Level",
  "清籁岛": "Seirai Island",
  "渊下宫": "Enkanomiya",
  "渊海髓矿": "Aphotium Ore",
  "渊青宝珠": "Orb of the Blue Depths",
  "渌华池": "Luhua Pool",
  "温暖仙灵": "Warming Seelie",
  "游炎古琵鹭": "Flame-Wading Spoonbill",
  "游雪的护刃": "Snow-Wandering Blade Guard",
  "湖中垂柳": "Weeping Willow of the Lake",
  "湖光铃兰": "Lakelight Lily",
  "湮晦的魔眼": "Evil Eye of Obscurity",
  "源火之圣座": "Throne of the Primal Fire",
  "溶水域": "Ameyalco Waters",
  "滩涂洞窟": "Mudflat Cave",
  "漂流瓶": "Drifting Bottle",
  "漂浮的风史莱姆": "Floating Anemo Slime",
  "漫水的古迹": "Flooded Ancient Site",
  "漫流的古道": "Overflowing Ancient Path",
  "漫野的洞窟": "Sprawling Cave",
  "潮汐奏音的洞窟": "Cave of Tidal Melodies",
  "澄晶实": "Spinel Fruit",
  "火晶蝶": "Pyro Crystalfly",
  "火榴树根系·地热的流涌": "Flamegranate Roots: Geothermal Flow",
  "火榴树根系·温热洞窟": "Flamegranate Roots: Warm Cave",
  "火炬机关": "Torch Puzzle",
  "火神瞳": "Pyroculus",
  "火鹦之塔·下层": "Tower of the Flame Parrot: Lower Level",
  "灰余晶": "Gray Crystals",
  "灰河": "Fleuve Cendre",
  "灰灰楼林木": "Ashen Aratiku Wood",
  "灰羽鸽": "Gray-Feathered Pigeon",
  "灰蓝伞雀": "Gray-Blue Umbrellafinch",
  "灰雪猫": "Gray Snow Cat",
  "灰颈鹳": "Gray-Necked Stork",
  "灵光游蜉": "Khvarena Wisp",
  "灵光铭文的残片": "Khvarena Inscription Fragment",
  "灵壁的洞窟": "Cave of the Spirit Wall",
  "灵宝铎": "Treasured Spirit Bell",
  "灵枢庭": "Lingshu Courtyard",
  "灵濛山": "Mt. Lingmeng",
  "灵矩关": "Lingju Pass",
  "灵芯": "Spirit Wick",
  "灵觉隐修的迷者": "Wayward Hermetic Spiritspeaker",
  "灵谷木": "Spirit Grain Tree",
  "灵魂之象限": "Quadrant of Soul",
  "灼灼彩菊": "Brilliant Chrysanthemum",
  "炉壳山鼬": "Furnace Shell Mountain Weasel",
  "炬木": "Torch Wood",
  "炭灰雪圆鳍": "Ash Snow Lumpfish",
  "炮鲀": "Pufferfish",
  "炽岩斗士急流鱼": "Magma Rapidfighting Fish",
  "炽热的洞窟·上层": "Scorching Cave: Upper Level",
  "炽热的洞窟·下层": "Scorching Cave: Lower Level",
  "炽热骗骗花": "Pyro Whopperflower",
  "炽铁巨斧鱼": "Blazing Axehead Fish",
  "烈焰花花蕊": "Flaming Flower Stamen",
  "烘烘心羽鲈": "Blazing Heartfeather Bass",
  "烛伞蘑菇": "Candlecap Mushroom",
  "烟山的山心": "Heart of the Smoking Mountain",
  "烟硌山峰": "Ashveil Peak",
  "烬火炽燃所其一·上层": "Ember Forge No. 1: Upper Level",
  "烬火炽燃所其一·下层": "Ember Forge No. 1: Lower Level",
  "烬火炽燃所其三·入口": "Ember Forge No. 3: Entrance",
  "烬火炽燃所其三·古迹": "Ember Forge No. 3: Ancient Ruins",
  "烬火炽燃所其三·窟道": "Ember Forge No. 3: Tunnels",
  "烬火炽燃所其二·上层": "Ember Forge No. 2: Upper Level",
  "烬火炽燃所其二·下层": "Ember Forge No. 2: Lower Level",
  "烬芯花": "Embercore Flower",
  "焰羽谷": "Flamefeather Valley",
  "煅石之轮": "Tablet of Tona",
  "熔岩游像": "Wandering Lava Statue",
  "熔岩辉龙像": "Lava Dragon Statue",
  "熔裂的罅隙": "Molten Fissure",
  "燃爆木": "Flammabomb Wood",
  "燃素蜜虫": "Phlogiston Honey Bug",
  "爆炎树": "Pyro Regisvine",
  "特普洛绿洲": "Teplo Oasis",
  "特诺奇兹托克·东部洞穴": "Tenochtzitoc: East Cave",
  "特诺奇兹托克·北部洞穴": "Tenochtzitoc: North Cave",
  "特诺奇兹托克·西部洞穴": "Tenochtzitoc: West Cave",
  "特辖地研究所": "Special Territory Research Institute",
  "狂风之核": "Eye of the Storm",
  "狂风屏障": "Gale Barrier",
  "狐": "Fox",
  "狭间之街": "The Narrows",
  "獭懒羊": "Slothsheep",
  "玄文兽": "Xuanwen Beast",
  "玉玉心羽鲈": "Jade Heartfeather Bass",
  "玉玦断片": "Broken Jade Disc Piece",
  "玉鼎传香": "Jade Incense Cauldron",
  "王山厅·正堂": "Wangshan Hall: Main Hall",
  "王山厅·秘阁": "Wangshan Hall: Secret Chamber",
  "玛歌的温室·入口": "Marguerite's Greenhouse: Entrance",
  "玛歌的温室·培养区": "Marguerite's Greenhouse: Nursery",
  "珉光虫": "Jadelight Bug",
  "珉林": "Minlin",
  "珊瑚宫": "Sangonomiya Shrine",
  "珊瑚真珠": "Sango Pearl",
  "珊瑚蝶": "Coral Butterfly",
  "珍贵的宝箱": "Precious Chest",
  "琉璃峰": "Glaze Peak",
  "琉璃百合": "Glaze Lily",
  "琉璃花鳉": "Glaze Medaka",
  "琉璃袋": "Violetgrass",
  "琉背古彩龟": "Glazeback Archaic Turtle",
  "琉鳞石": "Dracolite",
  "琥牢山": "Mt. Hulao",
  "琥珀": "Amber",
  "琥珀猎犬": "Amber Hound",
  "琼玑野": "Qiongji Estuary",
  "瑶光滩": "Yaoguang Shoal",
  "璃冠鸽": "Glaze-Crowned Pigeon",
  "璃月": "Liyue",
  "璃月地灵龛": "Liyue Shrine of Depths",
  "璃月港": "Liyue Harbor",
  "璃沙郊": "Lisha",
  "璇珑花": "Intricate Blooms",
  "甘金岛": "Amakane Island",
  "甘露池": "Amrita Pool",
  "甘露游蜉": "Amrita Wisp",
  "甘露花海": "Vourukasha Oasis",
  "甜甜花": "Sweet Flower",
  "甜甜花鳉": "Sweet-Flower Medaka",
  "由厄难撑开的裂口": "Rift Torn Open by Calamity",
  "电气传导": "Electro Conduction",
  "电气水晶": "Electro Crystal",
  "电气骗骗花": "Electro Whopperflower",
  "画中天": "World in a Painting",
  "疗养院旧址": "Old Sanatorium Site",
  "白冕宫": "White Crown Palace",
  "白栗栎木": "White Chestnut Oak Wood",
  "白桦木": "White Birch Wood",
  "白桦雪葬地": "White Birch Snow Burial Ground",
  "白梣木": "Ash Wood",
  "白淞镇": "Poisson",
  "白灵果": "Lakkaberry",
  "白狐之野": "Byakko Plain",
  "白萝卜": "Radish",
  "白铁块": "White Iron Chunk",
  "白铁矿": "White Iron Chunk",
  "白露区": "Belleau Region",
  "白驮兽": "White Pack Beast",
  "白鸽": "White Pigeon",
  "皮拉米达城": "Piramida",
  "盈月之镜": "The Moon Mirror",
  "盐蚀洞窟": "Salt-Eroded Cave",
  "盗宝团": "Treasure Hoarder",
  "相位之门": "Phase Gate",
  "真果角鲀": "True Fruit Angler",
  "眠龙谷": "Wyrmrest Valley",
  "知比山": "Shirikoro Peak",
  "石堆藏物箱": "Stone Pile Storage Box",
  "石山之中": "Within the Stone Mountain",
  "石柱的封印": "Stone Pillar Seal",
  "石火坠陨处": "Fallingstar Fields",
  "石珀": "Cor Lapis",
  "石门": "Stone Gate",
  "矿底的阴影浮流之地": "Shadow Drift Land Below the Mine",
  "矿洞深底": "Bottom of the Mine",
  "矿物": "Ores",
  "破损的石板": "Damaged Stone Slate",
  "破碎的结界晶核": "The Shattered Barrier Core",
  "硫晶支脉": "Sulfurous Veins",
  "碎石藏物箱": "Rubble Storage Box",
  "碧团雀": "Emerald Finch",
  "碧水原": "Bishui Plain",
  "祓行之路": "Path of Purification",
  "祖遗庙宇": "Ancestral Temple",
  "神无冢": "Kannazuka",
  "神柱的根系": "Divine Pillar's Roots",
  "神樱": "Sacred Sakura",
  "神秘的刻像": "Mysterious Carvings",
  "神秘的石板": "Mysterious Stone Slate",
  "神秘的肉": "Mysterious Meat",
  "神里屋敷": "Kamisato Estate",
  "祷告的大礼堂": "Grand Prayer Hall",
  "禅那园": "Pardis Dhyai",
  "离岛": "Ritou",
  "离渡谷": "Chinvat Ravine",
  "禽肉": "Fowl",
  "私物堆砌的秘所": "Secret Den Piled with Belongings",
  "秋分山西侧": "West Slopes of Mont Automnequi",
  "科洛列夫茨基剧院": "Korolevsky Theatre",
  "秘仪圣殿": "Khemenu Temple",
  "秘仪圣殿·地下区域": "Khemenu Temple: Underground Area",
  "秘仪圣殿·地下深处": "Khemenu Temple: Deep Underground",
  "秘仪圣殿·密室": "Khemenu Temple: Secret Chamber",
  "秘仪圣殿·门厅": "Khemenu Temple: Entrance Hall",
  "秘境": "Domain",
  "秘源机关·巡戒使": "Secret Source Scout Sweeper",
  "秘源机兵·寻捕械": "Secret Source Automaton: Hunter-Seeker",
  "秘源机兵·构型械": "Secret Source Automaton: Configuration Device",
  "秘源机兵·统御械": "Secret Source Automaton: Overseer Device",
  "秘源龙像...首？": "Secret Source Dragon Statue: Head?",
  "秘闻交易": "Secret Intel Trade",
  "稳定器": "Stabilizer",
  "稻妻": "Inazuma",
  "稻妻地灵龛": "Inazuma Shrine of Depths",
  "稻妻城": "Inazuma City",
  "空之柱殿·前厅": "Temple of Space Pillar Hall: Front Hall",
  "空之柱殿·后厅": "Temple of Space Pillar Hall: Rear Hall",
  "空之神殿": "Temple of Space",
  "空寂走廊": "Nothing Passage",
  "空洞之梦的破壳处": "Hatching Place of the Hollow Dream",
  "空羽蛾": "Etherwing Moth",
  "空间操纵": "Spatial Dragging",
  "穿越山侧的甬道": "Passage Through the Mountainside",
  "窃酿者的基地": "Wine Thief's Base",
  "站台": "Platform Station",
  "竹笋": "Bamboo Shoot",
  "竹节": "Bamboo Segment",
  "笈名海滨": "Oina Beach",
  "笼酸浆": "Lantern Groundcherry",
  "篝火/火把": "Bonfire / Torch",
  "精华拜受处": "Places of Essence Worship",
  "精石铜城·上层": "City of Brass: Upper Level",
  "精石铜城·下层": "City of Brass: Lower Level",
  "精致的宝箱": "Exquisite Chest",
  "素素凶凶鲨": "Veggie Mauler Shark",
  "紫晶块": "Amethyst Lump",
  "紫金渔鸥": "Purple-Gold Gull",
  "綦假龙": "Cerulean Doppeldrake",
  "繁花斗士急流鱼": "Floral Rapidfighting Fish",
  "红冠雀": "Red-Crowned Finch",
  "红尾鼬": "Red-Tailed Weasel",
  "红果果菇": "Red Berryshroom",
  "红狐": "Crimson Fox",
  "红甜菜": "Red Beet",
  "红角蜥": "Red Horned Lizard",
  "纯水精灵": "Oceanids",
  "纳塔": "Natlan",
  "纳塔地灵龛": "Natlan Shrine of Depths",
  "纳塔藏物箱": "Natlan Storage Box",
  "纳塔龙众": "Natlan Saurians",
  "纸蛙跳远": "Paper Frog Long Jump",
  "绀田地道·上层": "Konda Tunnel: Upper Level",
  "绀田地道·下层": "Konda Tunnel: Lower Level",
  "绀田地道·中层": "Konda Tunnel: Middle Level",
  "绀田村": "Konda Village",
  "组合模块": "Assembly Modules",
  "终夜长茔": "Final Night Cemetery",
  "绘有涂鸦的裂石": "Broken, Graffiti-Marked Stone",
  "绝云椒椒": "Jueyun Chili",
  "绝云间": "Jueyun Karst",
  "绝海之下": "Beneath the Desolate Sea",
  "统律之心·内里": "Heart of the Ordinance: Interior",
  "统律之心·密道": "Heart of the Ordinance: Secret Path",
  "统律机关的中心": "Center of the Ordinance Mechanism",
  "绯木村": "Higi Village",
  "绯樱绣球": "Sakura Bloom",
  "绯红玉髓": "Crimson Agate",
  "维护机关·初始能力型": "Maintenance Mek: Initial Configuration",
  "维护机关·态势控制者": "Maintenance Mek: Situation Controller",
  "维护机关·水域清理者": "Maintenance Mek: Water Body Cleaner",
  "维护机关·澄金领队型": "Maintenance Mek: Gold Leader",
  "维护机关·白金典藏型": "Maintenance Mek: Platinum Collection",
  "维摩庄": "Vimara Village",
  "绵驮兽": "Woolly Pack Beast",
  "绿洲隧道": "Oasis Tunnel",
  "绿角蜥": "Green Horned Lizard",
  "缄默": "Silence",
  "群玉阁": "Jade Chamber",
  "翘枝崖": "Quahuacan Cliff",
  "翘英庄": "Qiaoying Village",
  "翠玦坡": "Cuijue Slope",
  "翠翎恐蕈": "Jadeplume Terrorshroom",
  "翠翎恐蕈的巢窟": "Jadeplume Terrorshroom's Nest",
  "翡玉斧枪鱼": "Halcyon Jade Axe Marlin",
  "老石": "Archaic Stone",
  "聚光台座": "Spotlight Pedestal",
  "聚流映灯": "Current-Gathering Lamp",
  "聚火祭验所": "Flame-Melding Ritual Grounds",
  "聚香海岸": "Samudra Coast",
  "肉龙掌": "Saurian Claw Succulent",
  "肌生晶石的妖精": "Crystal-Fleshed Fairy",
  "肺棘鱼": "Lunged Stickleback",
  "背包/素材": "Backpack / Materials",
  "胡萝卜": "Carrot",
  "能量点": "Energy Point",
  "自鸣簧管": "Self-Sounding Reed Pipe",
  "至冬": "Snezhnaya",
  "至冬地灵龛": "Snezhnaya Shrine of Depths",
  "至冬堡": "Snezhnaya Fortress",
  "至冬宫": "Zapolyarny Palace",
  "至冬聚所": "Snezhnaya Gathering Place",
  "至冬藏物箱": "Snezhnaya Storage Box",
  "臻冰之山的洞窟": "Cave of the Perpetual Ice Mountain",
  "臻冰之山的深处": "Depths of the Perpetual Ice Mountain",
  "舍身步道·遗迹上层": "Sacrifice Trail: Upper Ruins",
  "舍身步道·遗迹下层": "Sacrifice Trail: Lower Ruins",
  "舍身陷坑": "Self-Sacrifice Sinkhole",
  "芒索斯山东麓": "Mont Esus East",
  "芒脊守宫": "Spineback Gecko",
  "芒荒储物箱": "Pneumousia Storage Box",
  "花鳉": "Medaka",
  "苍晶区": "Beryl Region",
  "苍晶螺": "Beryl Conch",
  "苍灵鲤": "Spirit Carp",
  "苍绒狼": "Grayfur Wolf",
  "苍风高地": "Windwail Highland",
  "苔原之隙": "Tundra Crevice",
  "苔骨荒原": "Barrowmoss Barrens",
  "苦厄之路": "Path of Misery",
  "苦壑之下": "Beneath Kipumaki",
  "苦壑崖": "Kipumaki Cliff",
  "苦炮鲀": "Bitter Pufferfish",
  "苦离果": "Nirodha Fruit",
  "苦种": "Cacahuatl",
  "苦苦羊": "Bitterwool Goat",
  "英灵的享殿": "Sanctum of Departed Heroes",
  "苹果": "Apple",
  "茂知祭场": "Moshiri Ceremonial Site",
  "茉洁站": "Marcotte Station",
  "茉洁草": "Marcotte",
  "茸茸獾": "Fluffy Badger",
  "茸蕈窟": "Chatrakam Cave",
  "茸蕈窟·北面地下遗迹": "Chatrakam Cave: North Ruins",
  "茸蕈窟·南面洞窟": "Chatrakam Cave: South Cave",
  "荆夫港": "Dornman Port",
  "草晶蝶": "Dendro Crystalfly",
  "草桩": "Grass Stake",
  "草石头": "Grass Stone",
  "草神瞳": "Dendroculus",
  "草种子": "Dendrograna",
  "荒海": "Araumi",
  "荒海遗迹·地下一层": "Araumi Ruins: Basement 1",
  "荒海遗迹·地下二层": "Araumi Ruins: Basement 2",
  "荒石苍漠": "Gavireh Lajavard",
  "荒芒机关": "Pneuma/Ousia Device",
  "荒野树妖": "Wilderness Treant",
  "荒野狂猎": "Wild Hunt",
  "荒野的洞窟": "Wilderness Cave",
  "荧光狭道": "The Glowing Narrows",
  "药蝶谷": "Yaodie Valley",
  "荻花洲": "Dihua Marsh",
  "荼泥黑渊": "Tunigi Hollow",
  "荼诃之座": "Ruins of Dahri",
  "荼诃落谷": "Valley of Dahri",
  "莫尔泰区": "Morte Region",
  "莲蓬": "Lotus Head",
  "菅名山": "Mt. Kanna",
  "菫鹮": "Violet Ibis",
  "萃凝晶": "Condessence Crystal",
  "萃华木": "Cuihua Wood",
  "落叶松木": "Larch Wood",
  "落日鳅鳅": "Sunset Loach",
  "落落莓": "Valberry",
  "落谷山内·洞窟上层": "Valley of Dahri: Upper Cave",
  "落谷山内·洞窟下层": "Valley of Dahri: Lower Cave",
  "蒙德": "Mondstadt",
  "蒙德地灵龛": "Mondstadt Shrine of Depths",
  "蒙德城": "City of Mondstadt",
  "蒲公英籽": "Dandelion Seed",
  "蓄水阶池": "Cascade Pools",
  "蓝宝石": "Sapphire",
  "蓝昼明眼鱼": "Azuregaze Crystal-Eye",
  "蓝染花鳉": "Aizen Medaka",
  "蓝珀湖": "Blue Amber Lake",
  "蓝蛙": "Blue Frog",
  "蓝角蜥": "Blue Horned Lizard",
  "蓬蓬果": "Puffy Fruit",
  "蔓生灵心": "Burgeoning Spirit",
  "蕈兽": "Fungus",
  "蕈猪": "Shroomboar",
  "蕈菌点亮的洞窟小径": "Mushroom-Lit Cave Path",
  "蕴光异兽": "Radiant Beast",
  "蕴光月守宫": "Radiant Moongecko",
  "蕴光月幻蝶": "Radiant Moonfly",
  "薄红蟹": "Pale Red Crab",
  "薄荷": "Mint",
  "藏宝图": "Treasure Map",
  "藏镜仕女": "Mirror Maiden",
  "藤兜砦": "Fort Fujitou",
  "藤纹陆鳗鳗": "Vine-Patterned Unagi",
  "蘑菇": "Mushroom",
  "虚海望": "Voidsea Outlook",
  "虹光凶凶鲨": "Neon Mauler Shark",
  "虹彩蔷薇": "Rainbow Rose",
  "虹晶星花鱼": "Iridescent Starflower Fish",
  "虹滴晶": "Rainbowdrop Crystal",
  "蛇回捷径": "Snake Return Shortcut",
  "蛇心之地": "The Serpent's Heart",
  "蛇神之首": "Serpent's Head",
  "蛇肠之路": "The Serpent's Bowels",
  "蛇骨矿洞": "Jakotsu Mine",
  "蛋卷螺栓": "Krumkake Bolt",
  "蜥蜴尾巴": "Lizard Tail",
  "蝴蝶": "Butterfly",
  "螃蟹": "Crab",
  "融雪引流道上层": "Snowmelt Channel: Upper Level",
  "融雪引流道下层": "Snowmelt Channel: Lower Level",
  "融雪引流道出入口": "Snowmelt Channel: Entrance and Exit",
  "螺帽章鱼": "Washer Octopus",
  "血斛": "Dendrobium",
  "被掩埋起来的": "Buried Object",
  "被束缚的宝箱": "Bound Chest",
  "褪色古堡·上层": "Faded Castle: Upper Level",
  "褪色古堡·中层": "Faded Castle: Middle Level",
  "褪色古堡·底层": "Faded Castle: Bottom Level",
  "褪色古堡·陈列馆": "Faded Castle: Exhibit Hall",
  "西格德的遗物": "Sigurd's Relic",
  "西风戍垒": "Favonius Keep",
  "西风骑士团遗迹·地下一层": "Knights of Favonius Ruins: Basement 1",
  "西风骑士团遗迹·地下三层": "Knights of Favonius Ruins: Basement 3",
  "西风骑士团遗迹·地下二层": "Knights of Favonius Ruins: Basement 2",
  "覆雪之路": "Snow-Covered Path",
  "见闻": "Experience",
  "观景点": "Viewpoint",
  "觉王之殿": "Fane of Ashvattha",
  "觐见夜魂之柱": "An Audience With the Nightsoul Pillar",
  "解谜宝箱": "Puzzle Chest",
  "誓言之灯": "Lamp of Oaths",
  "誓言岬": "Cape Oath",
  "训练场": "Training Ground",
  "记忆之象限": "Quadrant of Memory",
  "证悟木": "Adhigama Wood",
  "识别卡": "ID Card",
  "诡谲的地下设施": "Eerie Underground Facility",
  "诸界秘展之厅": "Secret Hall of the Realms",
  "诺思托伊区": "Nostoi Region",
  "调查": "Investigate",
  "谐律簧管": "Harmonious Reed Pipe",
  "谐律院": "Collegium Phonascorum",
  "谒圣山峡": "Pilgrimage Gorge",
  "谒颂幽境": "Yasna Monument",
  "谜土与夜魂的祭祀所": "Shrine of Mystery Soil and Nightsoul",
  "豁口钥匙": "Notched Key",
  "豚兽": "Capybara",
  "豚兽「大王！」": "Capybara \"King!\"",
  "豪斗旅纪": "Valiant Chronicles",
  "贝洛沃迪港": "Belovodye Harbor",
  "贪食匿叶龙山王": "Gluttonous Yumkasaur Mountain King",
  "贯穿山体的罅裂": "Fissure Through the Mountain",
  "贵重收集物": "Valuable Collectibles",
  "赤团雀": "Crimson Finch",
  "赤尾蜥": "Red-Tailed Lizard",
  "赤念果": "Henna Berry",
  "赤望台": "Chiwang Terrace",
  "赤棕伞雀": "Russet Umbrellafinch",
  "赤王陵": "The Mausoleum of King Deshret",
  "赤王陵·中层": "Mausoleum of King Deshret: Middle Level",
  "赤王陵·主厅": "Mausoleum of King Deshret: Main Hall",
  "赤王陵·底层": "Mausoleum of King Deshret: Bottom Level",
  "赤王陵东部·岩窟区域": "King Deshret East: Grotto Area",
  "赤王陵东部·权杖厅": "King Deshret East: Scepter Hall",
  "赤王陵南部·地下遗迹": "King Deshret South: Underground Ruins",
  "赤王陵西北·岩窟上层": "King Deshret NW: Upper Grotto",
  "赤王陵西北·岩窟下层": "King Deshret NW: Lower Grotto",
  "赤王陵西北·岩窟中层": "King Deshret NW: Middle Grotto",
  "赤王陵西南·下层遗迹": "King Deshret SW: Lower Ruins",
  "赤王陵西南·中层通道": "King Deshret SW: Middle Passage",
  "赤王陵西南·地下遗迹": "King Deshret SW: Underground Ruins",
  "赤王陵西南·岩窟区域": "King Deshret SW: Grotto Area",
  "赤璋城垣": "Chizhang Wall",
  "赤甜星花鱼": "Red Sweet Starflower Fish",
  "赤胁鸽": "Red-Flanked Pigeon",
  "赤腹兰鸻": "Red-Bellied Blue Plover",
  "赤鬃古林猪": "Red-Maned Forest Boar",
  "赤魔王": "Akai Maou",
  "赤鳍陆鳗鳗": "Red-Finned Unagi",
  "赤鹳": "Red Stork",
  "赫斯珀利德斯之馆": "Hall of Hesperides",
  "超重型陆巡舰·机动战垒": "Super-Heavy Landrover: Mechanized Fortress",
  "越石村": "Koseki Village",
  "跋松顶": "Hills of Barsom",
  "跋松顶地道": "Hills of Barsom Tunnel",
  "跳出回旋长廊之后": "After Leaving the Spiral Corridor",
  "踏鞴砂": "Tatarasuna",
  "踞石山": "Coatepec Mountain",
  "踞石山之底": "Bottom of Coatepec Mountain",
  "软猬兽": "Soft Hedgehog Beast",
  "轻策庄": "Qingce Village",
  "辉木": "Brightwood",
  "辖域守护者": "Domain Keeper",
  "边域地灵龛": "Borderland Shrine of Depths",
  "达达乌帕谷": "Dadaupa Gorge",
  "达马山": "Mt. Damavand",
  "达马山遗迹·上层": "Mt. Damavand Ruins: Upper Level",
  "达马山遗迹·下层": "Mt. Damavand Ruins: Lower Level",
  "迁能终端": "Energy Transfer Terminal",
  "迅使试炼的钥石": "Swift Envoy Trial Keystone",
  "近月的隙间": "Interstice of the Nearing Moon",
  "远古圣山": "Ancient Sacred Mountain",
  "远古圣山的龙居地": "Ancient Sacred Mountain: Dragon Dwelling",
  "连线石板": "Connecting Stone Slates",
  "迪弗旧窟": "Dev's Cavern",
  "迪芙妲鳐": "Divda Ray",
  "迷失洞窟": "Lost Cave",
  "逐浪野": "Wavechaser Plain",
  "通往觉树之堂的水道": "Waterway to the Fane of Ashvattha",
  "通往隐秘之处的道路": "Road to the Hidden Place",
  "通行证": "Pass Permit",
  "逢岳之野": "Autake Plains",
  "逾渊地墟·上层": "Abyss-Crossing Ruins: Upper Level",
  "逾渊地墟·下层": "Abyss-Crossing Ruins: Lower Level",
  "遁玉陵": "Dunyu Ruins",
  "道成林": "Avidya Forest",
  "遗忘之路": "Chemin Oublie",
  "遗珑埠": "Yilong Wharf",
  "遗留庙宇的祭奠所": "Memorial Site of the Abandoned Temple",
  "遗誓者的圣所": "Sanctum of the Oathbearer",
  "遗迹之烛": "Ruin Candle",
  "遗迹守卫": "Ruin Guard",
  "遗迹巨蛇": "Ruin Serpent",
  "遗迹机兵": "Ruin Sentinel",
  "遗迹猎者": "Ruin Hunter",
  "遗迹重机": "Ruin Grader",
  "遗迹龙兽": "Ruin Drake",
  "避让之丘": "The Dune of Elusion",
  "避难所密钥卡": "Bunker Keycard",
  "那夏镇": "Nasha Town",
  "部族秘藏之所": "Tribal Secret Spaces",
  "部族龙形武士": "Tribal Saurian Warrior",
  "醅幽花": "Brewblossoms",
  "采樵谷": "Lumberpick Valley",
  "重力仪": "Gravimeter",
  "重拳出击鸭": "Knuckle Duckle",
  "野伏众": "Nobushi",
  "野外的苗圃": "Wild Nursery",
  "金团雀": "Golden Finch",
  "金屋": "Golden House",
  "金焰绒翼龙暴君": "Goldflame Qucusaur Tyrant",
  "金蕨": "Golden Fern",
  "金赤假龙": "Golden Koi",
  "金鱼草": "Snapdragon",
  "金鳅鳅": "Golden Loach",
  "钝角犀": "Blunt-Horned Rhino",
  "钥匙": "Key",
  "钩钩果": "Wolfhook",
  "铁块": "Iron Chunk",
  "铁甘洞": "Tighan Cave",
  "铁甲熔火帝皇": "Emperor of Fire and Iron",
  "铁矿": "Iron Chunk",
  "铁穆山": "Temir Mountains",
  "铁穆洞": "Temir Cave",
  "铄石之丘": "The Dune of Magma",
  "银冷杉木": "Silver Fir Wood",
  "银月之庭": "Silvermoon Hall",
  "锅": "Cooking Pot",
  "锋刃林泽": "Asipattravana Swamp",
  "锋刃隧道·上层": "Blade Tunnel: Upper Level",
  "锋刃隧道·下层": "Blade Tunnel: Lower Level",
  "锋萼花": "Blade Calyx Flower",
  "锖假龙": "Rusty Koi",
  "锦落庭": "Carp's Rest",
  "锦落庭·祀珑": "Carp's Rest: Votive Rainjade",
  "键纹Ⅰ": "Key Sigil I",
  "键纹Ⅱ": "Key Sigil II",
  "键纹Ⅲ": "Key Sigil III",
  "键纹Ⅳ": "Key Sigil IV",
  "键纹Ⅴ": "Key Sigil V",
  "镀金旅团": "The Eremites",
  "镇守之森": "Chinju Forest",
  "镇灵监牢": "Liloupar's Cell",
  "镌光铭印": "Light-Carved Inscription",
  "镔铁沙丘": "Dunes of Steel",
  "镜璧山": "Tezcatepetonco Range",
  "镜面外的厅堂": "Halls Beyond the Mirror",
  "镜面外的廊道": "Corridors Beyond the Mirror",
  "镜面外的弃墟": "Ruins Beyond the Mirror",
  "长生仙": "Abiding Angelfish",
  "长颈角犀": "Long-Necked Rhino",
  "阻勒隘": "Gate of Zulqarnain",
  "阻勒隘·地下洞窟": "Gate of Zulqarnain: Underground Cave",
  "阿佩普的行宫花园": "Apep's Resort",
  "阿兰·吉约丹的安眠处": "Alain Guillotin's Resting Place",
  "阿如村": "Aaru Village",
  "阿陀河谷": "Ardravi Valley",
  "降诸魔山": "Devantaka Mountain",
  "降诸魔山·巨像之下": "Devantaka Mountain: Under the Colossus",
  "降诸魔山水封洞窟": "Devantaka Mountain: Water-Sealed Cave",
  "限时挑战": "Time Trial Challenge",
  "隆崛坡": "Tepeacac Rise",
  "隐世修行之处": "Hermit's Training Site",
  "隐居处": "Retreat",
  "隐山猊兽": "Solitary Suanni",
  "隐蔽的实验室": "Concealed Laboratory",
  "隐蔽的研究室": "Concealed Research Lab",
  "隙境原体": "Rift Prototype",
  "雅努斯之门": "Initium Iani",
  "雨的尽头": "The Rain's End",
  "雪中君": "Snowstrider",
  "雪团雀": "Snow Finch",
  "雪地犬": "Snow Dog",
  "雪杨木": "Snow Poplar Wood",
  "雪桦车站": "Snow Birch Station",
  "雪狐": "Snow Fox",
  "雪猪": "Snowboar",
  "雪球花": "Snowball Flower",
  "雪翅雁": "Snow-Winged Goose",
  "雪葬之都·旧宫": "Entombed City - Ancient Palace",
  "雪葬之都·近郊": "Entombed City - Outskirts",
  "雪隐鼬": "Snow Weasel",
  "雪驼鹿": "Snow Moose",
  "雷图礁·隧路": "Leitu Reef: Tunnel Path",
  "雷晶蝶": "Electro Crystalfly",
  "雷灵": "Electro Spirit",
  "雷石": "Thunder Stone",
  "雷神瞳": "Electroculus",
  "雷种子": "Electrograna",
  "雷霆探针": "Lightning Strike Probe",
  "雷音权现": "Thunder Manifestation",
  "雷鸣仙": "Raimei Angelfish",
  "雾灵渚": "Misty Spirit Islet",
  "霓裳花": "Silk Flower",
  "霜仙花": "Frost Fairy Flower",
  "霜夜巡天灵主": "Frostnight Herra",
  "霜夜灵嗣": "Frostnight Scion",
  "霜月": "Frost Moon",
  "霜月之坊": "Frostmoon Enclave",
  "霜月藏物箱": "Frost Moon Storage Box",
  "霜殛寒峰": "Frostslay Frigid Peak",
  "霜盏花": "Frostlamp Flower",
  "霜精的村落": "Frost Sprite Village",
  "霜鳍鲸": "Frostfin Whale",
  "露天宝箱": "Open-Air Chest",
  "露景泉": "Fountain of Lucine",
  "青仙星花鱼": "Azure Starflower Fish",
  "青冠雀": "Blue-Crowned Finch",
  "青墟浦": "Qingxu Pool",
  "青榉木": "Green Beech Wood",
  "青浪翻车鲀": "Greenwave Sunfish",
  "青蛙": "Frog",
  "青蜜莓": "Quenepa Berry",
  "青金斧枪鱼": "Lazurite Axe Marlin",
  "青雷鼬": "Blue Thunder Weasel",
  "非有非无有之笼": "Cage of Suchness",
  "非有非无有之笼·偏观": "Cage of Suchness: Side Chamber",
  "靡穷深壑": "Chasm of Endless Decay",
  "面具鼬": "Masked Weasel",
  "靴子鼬": "Booted Weasel",
  "鞴南小径": "Tatara South Path",
  "页岩龟": "Shale Turtle",
  "须弥": "Sumeru",
  "须弥地灵龛": "Sumeru Shrine of Depths",
  "须弥城": "Sumeru City",
  "须弥蔷薇": "Sumeru Rose",
  "须弥解谜": "Sumeru Puzzle",
  "须罗蕈的受困处": "Where the Sura Fungus Was Trapped",
  "须罗蕈的藏身地": "Sura Fungus Hideout",
  "预言女神的礼物": "Gift of the Goddess of Prophecy",
  "颗粒果": "Grainfruit",
  "颜料弹": "Paint Bomb",
  "风之厄灵": "Anemo Eidolon",
  "风化的碑石": "Weathered Obelisk",
  "风啸山坡": "Galesong Hill",
  "风息山": "Windrest Peak",
  "风息花": "Windrest Flower",
  "风晶蝶": "Anemo Crystalfly",
  "风滚草": "Tumbleweed",
  "风神瞳": "Anemoculus",
  "风蚀小径": "Wind-Eroded Path",
  "风蚀沙虫": "Setekh Wenut",
  "风起地": "Windrise",
  "风车机关": "Windmill Mechanism",
  "风车菊": "Windwheel Aster",
  "风车镇": "Millhaven",
  "风龙废墟": "Stormterror's Lair",
  "飘浮灵": "Specter",
  "飞行器": "Flying Machine",
  "飞鼠的空中冒险": "Flying Squirrel Sky Adventure",
  "飞鼯": "Flying Squirrel",
  "食材": "Cooking Ingredient",
  "食谱": "Recipe",
  "饱饮之丘": "The Dune of Carouses",
  "首杀敌人": "First-Kill Enemy",
  "香柏木": "Cypress Wood",
  "香辛果": "Harra Fruit",
  "香醉坡": "Gandha Hill",
  "马尾": "Horsetail",
  "马斯克礁": "Musk Reef",
  "驼角鹿": "Camel-Antlered Deer",
  "骗骗花": "Whopperflower",
  "高塔尽头的回旋长廊": "Spiral Corridor at the Tower's Top",
  "高车巡游": "Tall Cart Parade",
  "高速换行站": "High-Speed Track Switch Station",
  "鬼兜虫": "Onikabuto",
  "魔偶剑鬼": "Maguu Kenki",
  "魔像督军": "Legatus Golem",
  "魔像禁卫": "Praetorian Golem",
  "魔女的小屋": "Witch's Lodge",
  "魔女的花园": "The Witch's Garden",
  "魔导书": "Grimoire",
  "魔晶块": "Magical Crystal Chunk",
  "魔水制作材料": "Magic Water Ingredients",
  "鱼肉": "Fish",
  "鲸井小弟": "Kid Kujirai",
  "鳅鳅宝玉": "Loach Pearl",
  "鳗肉": "Eel Meat",
  "鸟蛋": "Bird Egg",
  "鸣神大社·神樱": "Grand Narukami Shrine: Sacred Sakura",
  "鸣神岛": "Narukami Island",
  "鸣草": "Naku Weed",
  "鸦": "Crow",
  "鸩棘鱼": "Venomspine Fish",
  "鹤观": "Tsurumi Island",
  "鹤观遗迹·上层": "Tsurumi Ruins: Upper Level",
  "鹤观遗迹·下层": "Tsurumi Ruins: Lower Level",
  "鹰翔海滩": "Falcon Coast",
  "麓阳书院": "Luyang Academy",
  "黄琮墟 ": "Huangcong Ruins",
  "黄金大鮟鱇": "Golden Anglerfish",
  "黄金宫殿·上层": "Golden Palace: Upper Level",
  "黄金宫殿·下层": "Golden Palace: Lower Level",
  "黄金王兽": "Golden Wolflord",
  "黄金蟹": "Golden Crab",
  "黎翡区": "Liffey Region",
  "黑体物质笼发生站": "Blackbody Cage Generating Station",
  "黑王鸽": "Black King Pigeon",
  "黑蛇众": "Black Serpent Knight",
  "龙脊雪山": "Dragonspine",
};
return { NAMES };
})();

const part_map = (() => {
/* The official interactive map, for the live map. Its server doesn't answer other web pages, so this asks for the app and passes on only
   what is needed. Nothing of the map is kept in this project: pictures and places always come from there.
   Three places are tried, one after the other: HoYoLAB (English), the Chinese twin, and a public weekly copy on GitHub. */
const { NAMES } = part_names;
const HL = 'https://sg-public-api-static.hoyolab.com/common/map_user/ys_obc', CN = 'https://waf-api-takumi.mihoyo.com/common/map_user/ys_obc', GH = 'https://raw.githubusercontent.com/kxxoling/genshin-map-data/main/data';
/** The maps of the game. `scale`: map units per metre, where it isn't 1 (measured with teleport points, whose place in the game is known). */
const MAPS = [
  { id: 2, slug: 'teyvat', name: 'Teyvat' }, { id: 7, slug: 'enkanomiya', name: 'Enkanomiya' }, { id: 9, slug: 'chasm-underground', name: 'The Chasm, underground' },
  { id: 34, slug: 'sea-of-bygone-eras', name: 'Sea of Bygone Eras' }, { id: 36, slug: 'ancient-sacred-mountain', name: 'Ancient Sacred Mountain' },
  { id: 37, slug: 'temple-of-space', name: 'Temple of Space', scale: 0.944 }, { id: 40, slug: 'frostmoon', name: 'Frostmoon', scale: 0.574 },
];
const UA = 'Mozilla/5.0 (compatible; GenshinCompanion/1.0)';
const TILE = { h: (id, v, n) => `https://act-webstatic.hoyoverse.com/map_manage/map/${id}/${v}/${n}.webp`, m: (id, v, n) => `https://act-webstatic.mihoyo.com/ys-map-op/map/${id}/${v}/${n}.webp`, g: (id, v, n) => `${GH}/${MAPS.find((m) => m.id === id)?.slug}/tiles/${n}.webp` };
const HOUR = 3600, DAY = 24 * HOUR;
const keep = (s, stale = 14 * DAY) => `public, max-age=${Math.min(s, HOUR)}, s-maxage=${s}, stale-while-revalidate=${stale}`, FOREVER = 'public, max-age=31536000, s-maxage=31536000, immutable';
const ok = (body, cache) => ({ status: 200, body, cache }), no = (status, error) => ({ status, body: { error }, cache: 'no-store' });
const r1 = (v) => Math.round(Number(v) * 10) / 10;

async function ask(fetch, url, ms = 20000) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*' }, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r;
}
async function api(fetch, base, path, id, more = '') {
  const j = await (await ask(fetch, `${base}/${path}?map_id=${id}&app_sn=ys_obc&lang=${base === CN ? 'zh-cn' : 'en-us'}${more}`)).json();
  if (j.retcode !== 0 || !j.data) throw new Error(`${path} says ${j.retcode} ${j.message ?? ''}`);
  return j.data;
}
/** Tries HoYoLAB, then the Chinese site, then the copy. `only`: go straight to the one that worked before. */
async function first(only, ways) {
  let why; const order = only && ways[only] ? [only, ...Object.keys(ways).filter((k) => k !== only)] : Object.keys(ways);
  for (const k of order) try { return { from: k, ...(await ways[k]()) }; } catch (e) { why ??= e; }
  throw why;
}

/** What a map looks like: where its corner is, how big, which version of the pictures is current. */
const infoOf = (m, d) => {
  if (!d?.map_version || !Array.isArray(d.origin) || !Array.isArray(d.total_size)) throw new Error('No map details');
  return { id: m.id, name: m.name, scale: m.scale ?? 1, v: d.map_version, origin: d.origin, total: d.total_size, pad: d.padding ?? [0, 0], size: d.original_map_size ?? d.total_size };
};
async function info(q, fetch) {
  const one = (m) => first(null, {
    h: async () => infoOf(m, (await api(fetch, HL, 'v3/map/info', m.id)).info?.detail_v2), m: async () => infoOf(m, (await api(fetch, CN, 'v3/map/info', m.id)).info?.detail_v2),
    g: async () => { const d = await (await ask(fetch, `${GH}/${m.slug}/meta.json`)).json(); return infoOf(m, { map_version: d.mapVersion, origin: d.origin, total_size: d.totalSize, padding: d.padding, original_map_size: d.originalMapSize }); },
  });
  const all = await Promise.allSettled(MAPS.map(one)), maps = all.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  return maps.some((m) => m.id === 2) ? ok({ maps }, keep(HOUR / 2, DAY)) : no(503, 'The official map does not answer right now');
}

/** All kinds of things on the map, in their groups. */
const kindsOf = (tree) => tree.map((g) => ({ id: g.id, name: g.name, list: (g.children ?? []).map((c) => ({ id: c.id, name: c.name, icon: c.icon })) }));
/** Points as flat lists per kind: id, x, y, more (more = region * 4 + sign, sign: 1 underground, 2 under water, 3 flooded cave). Floors of caves apart. */
function pointsOf(list) {
  const kinds = {}, floors = {};
  for (const p of list) { const f = p.point_group?.floor_id ?? p.floorId; (kinds[p.label_id ?? p.labelId] ??= []).push(p.id, r1(p.x_pos ?? p.x), r1(p.y_pos ?? p.y), (p.area_id ?? p.areaId ?? 0) * 4 + ((p.icon_sign ?? p.iconSign ?? 0) & 3)); if (f) (floors[f] ??= []).push(p.id); }
  return { kinds, floors };
}
const floorsOf = (list) => list.flatMap((g) => (g.floors ?? []).filter((f) => f.overlay?.url).map((f, i) => ({ id: f.id, group: g.id, n: i, name: f.floor_name || f.floor_name_short || '', url: f.overlay.url, box: [f.overlay.l_x, f.overlay.l_y, f.overlay.r_x, f.overlay.r_y].map(r1) })));
const placesOf = (list, area = 0) => list.flatMap((n) => { const a = n.area_id || n.areaId || area, b = n.bounds ?? [n.l_x, n.l_y, n.r_x, n.r_y]; return [...(n.name ? [{ name: n.name, a, box: b.map(Math.round) }] : []), ...placesOf(n.children ?? [], a)]; });
const areasOf = (list) => list.map((a) => ({ id: a.id, name: a.name, map: a.map_id ?? a.mapId, box: (a.bounds ?? [a.l_x, a.l_y, a.r_x, a.r_y]).map(Math.round) }));

const HAN = /[\u4e00-\u9fff]/, en = (o) => (HAN.test(o.name ?? '') ? { ...o, name: NAMES[o.name.trim()] ?? NAMES[o.name] ?? o.name } : o);
/** The Chinese sources with English names. */
const english = (l) => ({ kinds: l.kinds.map((g) => ({ ...en(g), list: g.list.map(en) })), floors: l.floors.map(en), places: l.places.map(en), areas: l.areas.map(en) });
const mapFor = (q) => MAPS.find((m) => m.id === Number(q.get('id')));
async function points(q, fetch) {
  const m = mapFor(q); if (!m) return no(400, 'Which map?');
  const site = (base) => async () => { const l = (await api(fetch, base, 'v3/map/point/list', m.id)).point_list; if (!l?.length) throw new Error('No points'); return pointsOf(l); };
  return ok(await first(q.get('s'), { h: site(HL), m: site(CN), g: async () => pointsOf(await (await ask(fetch, `${GH}/${m.slug}/points.json`)).json()) }), keep(6 * HOUR));
}
async function land(q, fetch) {
  const m = mapFor(q); if (!m) return no(400, 'Which map?');
  const site = (base) => async () => {
    const [t, g, p, a] = await Promise.all([api(fetch, base, 'v2/map/label/tree', m.id), api(fetch, base, 'v2/map/point_group', m.id).catch(() => ({})), api(fetch, base, 'v1/map/map_anchor/list', m.id).catch(() => ({})), api(fetch, base, 'v1/map/get_area_pageLabel', 2).catch(() => ({}))]);
    if (!t.tree?.length) throw new Error('No list of things'); return english({ kinds: kindsOf(t.tree), floors: floorsOf(g.list ?? []), places: placesOf(p.list ?? []), areas: areasOf(a.list ?? []) });
  };
  return ok(await first(q.get('s'), { h: site(HL), m: site(CN), g: async () => {
    const j = async (f) => (await ask(fetch, `${GH}/${f}`)).json(), [t, p, a] = await Promise.all([j(`${m.slug}/labels.json`), j(`${m.slug}/locations.json`).catch(() => []), j('areas.json').catch(() => [])]);
    const kinds = kindsOf(t); for (const g of kinds) for (const c of g.list) c.icon = `${GH}/${m.slug}/${c.icon}`; return english({ kinds, floors: [], places: placesOf(p), areas: areasOf(a) });
  } }), keep(6 * HOUR));
}
/** The note and the picture that belong to one point: how to get there, what opens it. */
async function point(q, fetch) {
  const id = Number(q.get('id')), p = Number(q.get('p')); if (!mapFor(q) || !Number.isInteger(p) || p < 1) return no(400, 'Which point?');
  const site = (base) => async () => { const i = (await api(fetch, base, 'v1/map/point/info', id, `&point_id=${p}`)).info ?? {}; const text = String(i.content ?? '').slice(0, 1200); return { text: HAN.test(text) ? '' : text, img: /^https:\/\//.test(i.img ?? '') ? i.img : '', video: i.video?.detail?.urls?.[0]?.url ?? '' }; };
  return ok(await first(q.get('s'), { h: site(HL), m: site(CN) }), keep(7 * DAY));
}

const VER = /^[0-9a-f]{16,64}$/, num = (q, k, most) => { const v = Number(q.get(k)); return q.get(k) != null && Number.isInteger(v) && v >= 0 && v <= most ? v : null; };
const nameOf = (x, y, k) => `${x}_${y}_${k ? 'N' : 'P'}${k}`;
/** One tile (256 x 256). A place without a map has no tile, or an almost empty file. */
async function oneTile(fetch, s, id, v, x, y, k) {
  for (let again = 0; ; again++) try {
    const r = await fetch(TILE[s](id, v, nameOf(x, y, k)), { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(12000) });
    if (r.status === 404) return null; if (!r.ok) throw new Error(String(r.status));
    const b = new Uint8Array(await r.arrayBuffer()); return b.length < 100 ? null : b;
  } catch (e) { if (again > 1) throw e; }
}
async function tile(q, fetch) {
  const m = mapFor(q), s = q.get('s'), v = q.get('v'), k = num(q, 'k', 4), x = num(q, 'x', 400), y = num(q, 'y', 400);
  if (!m || !TILE[s] || !VER.test(v ?? '') || k == null || x == null || y == null) return no(400, 'Which tile?');
  const b = await oneTile(fetch, s, m.id, v, x, y, k); return b ? { status: 200, body: b, type: 'image/webp', cache: FOREVER } : { ...no(404, 'No map there'), cache: keep(DAY) };
}
/** Many tiles in one answer: length of a list (4 bytes), the list [[x, y, bytes], ...] as JSON, then the files one after the other. */
async function pack(q, fetch) {
  const m = mapFor(q), s = q.get('s'), v = q.get('v'), k = num(q, 'k', 4), [x0, y0, x1, y1] = ['x0', 'y0', 'x1', 'y1'].map((n) => num(q, n, 400));
  if (!m || !TILE[s] || !VER.test(v ?? '') || k == null || [x0, y0, x1, y1].includes(null) || x1 < x0 || y1 < y0 || (x1 - x0 + 1) * (y1 - y0 + 1) > 340) return no(400, 'Which tiles?');
  const jobs = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) jobs.push([x, y]);
  const got = new Array(jobs.length); let at = 0;
  await Promise.all(Array.from({ length: 24 }, async () => { for (let i; (i = at++) < jobs.length;) got[i] = await oneTile(fetch, s, m.id, v, ...jobs[i], k); }));
  const list = [], parts = []; got.forEach((b, i) => { if (b) { list.push([...jobs[i], b.length]); parts.push(b); } });
  const head = new TextEncoder().encode(JSON.stringify(list)), out = new Uint8Array(4 + head.length + parts.reduce((n, b) => n + b.length, 0)); new DataView(out.buffer).setUint32(0, head.length); out.set(head, 4);
  let o = 4 + head.length; for (const b of parts) { out.set(b, o); o += b.length; }
  return { status: 200, body: out, type: 'application/octet-stream', cache: FOREVER };
}
/** The picture of a cave floor. Only from the map's own picture servers. */
const PICTURE = /^https:\/\/(?:act-upload|act-webstatic|act|upload-static|webstatic|webstatic-sea|upload-os-bbs)\.(?:hoyoverse|mihoyo|hoyolab)\.com\/[\w\-/.]+\.(?:png|webp|jpe?g)$/;
async function floor(q, fetch) {
  const u = q.get('u') ?? ''; if (!PICTURE.test(u)) return no(400, 'Not a picture of the map');
  const r = await ask(fetch, u); return { status: 200, body: r.body, type: /^image\//.test(r.headers.get('content-type') ?? '') ? r.headers.get('content-type') : 'image/png', cache: FOREVER };
}

const PARTS = { info, points, land, point, tile, pack, floor };
return { MAPS, infoOf, kindsOf, pointsOf, floorsOf, placesOf, areasOf, PARTS };
})();

const part_uid = (() => {
/* His characters by UID. Enka.Network reads the public Character Showcase of the game, nobody has to sign in anywhere.
   Its rules and error codes: https://github.com/EnkaNetwork/API-docs (api.md and docs/gi/api.md). Say who is asking (user-agent), don't ask again
   before `ttl` seconds are over, slow down after a 429. The answer keeps Enka's own names, but only the few fields js/characters/import.js reads. */
const UA = 'GenshinCompanion/1.0 (+https://github.com/franzxsu/burnware)', SITE = 'https://enka.network/api/uid/';
const SHOW = 'In the game open the Paimon menu, choose Edit Profile, then Edit Showcase. Add your characters, turn on "Show Character Details" and save. Then try again in a few minutes.';
/** What went wrong, in plain words: [status, text, seconds to wait before asking again]. */
const TROUBLE = {
  wrong_uid: [400, 'This is not a UID. It has 9 or 10 digits, you find it in the bottom right corner of the game.', 0],
  not_found: [404, 'No player has this UID. Compare it with the number in the bottom right corner of the game.', 60],
  profile_unavailable: [404, `The game does not show this profile, and no characters are on display. ${SHOW}`, 60],
  maintenance: [424, 'The game is down for maintenance or was just updated, so profiles cannot be read. Try again in a few hours.', 600],
  upstream_busy: [429, 'Too many people are asking right now. Wait a minute, then try again.', 60],
  upstream_fail: [500, 'Enka.Network, the site that reads profiles, could not read this one. Try again in a few minutes.', 60],
  down: [503, 'Enka.Network, the site that reads profiles, is not working right now. Try again later.', 60],
  upstream_timeout: [504, 'The game did not answer in time. Try again in a few minutes.', 60],
};
const BY_STATUS = { 400: 'wrong_uid', 404: 'not_found', 424: 'maintenance', 429: 'upstream_busy', 500: 'upstream_fail', 504: 'upstream_timeout' };

/** Answers of the last minutes, for as long as asking again would bring the same: UID -> { until, answer }. '*' holds back everybody after a 429. */
const recent = new Map();
const left = (key) => Math.ceil(((recent.get(key)?.until ?? 0) - Date.now()) / 1000);
function keep(key, seconds, answer) {
  if (recent.size > 300) recent.clear();
  recent.set(key, { until: Date.now() + seconds * 1000, answer });
  return answer;
}
function sorry(code, key, seconds) {
  const [status, error, wait] = TROUBLE[code], s = seconds ?? wait, answer = { status, body: { error, code, wait: s }, cache: 'no-store' };
  return s ? keep(key, s, answer) : answer;
}

const fields = (from, names) => Object.fromEntries(names.filter((n) => from?.[n] != null).map((n) => [n, from[n]]));
const item = (e) => (e.weapon ? { itemId: e.itemId, weapon: fields(e.weapon, ['level', 'promoteLevel', 'affixMap']) } : {
  itemId: e.itemId, reliquary: fields(e.reliquary, ['level']),
  // answers from before 2025 have no setId, there it stands in the name of the picture: UI_RelicIcon_15032_4
  flat: { setId: Number(/_(\d+)_\d+$/.exec(e.flat?.icon ?? '')?.[1]), ...fields(e.flat, ['setId', 'rankLevel', 'equipType', 'reliquaryMainstat', 'reliquarySubstats']) },
});
const character = (a) => ({
  ...fields(a, ['avatarId', 'skillDepotId', 'talentIdList', 'skillLevelMap']),
  propMap: Object.fromEntries([1002, 4001].map((k) => [k, fields(a.propMap?.[k], ['val'])])), equipList: (a.equipList ?? []).map(item),
});

/** ?uid=800000000 -> { uid, region, playerInfo, avatarInfoList, hint? }. hint: what to do when the showcase has nothing to read. */
async function uid(q, fetch) {
  const id = (q.get('uid') ?? '').replace(/\s/g, '');
  if (!/^[1-9]\d{8,9}$/.test(id)) return sorry('wrong_uid');
  if (left('*') > 0) return sorry('upstream_busy', '*', left('*'));
  if (left(id) > 0) { const { answer } = recent.get(id), s = left(id); return answer.status === 200 ? { ...answer, cache: fresh(s) } : { ...answer, body: { ...answer.body, wait: s } }; }
  let r, j;
  try {
    r = await fetch(SITE + id, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    j = await r.json().catch(() => null); // a 429 or an error of the web server comes without JSON
  } catch { return sorry('down', id); }
  if (r.status === 429) return sorry('upstream_busy', '*', Math.min(900, Math.max(60, Number(r.headers.get('retry-after')) || 0)));
  if (!r.ok) return sorry(TROUBLE[j?.code] ? j.code : BY_STATUS[r.status] ?? 'down', id);
  if (!j?.playerInfo && !j?.avatarInfoList) return sorry('upstream_fail', id);

  const list = (j.avatarInfoList ?? []).map(character), known = !j.profileUnavailable; // Enka fills in a made-up player when the game hides the real one
  const hint = list.length ? undefined : j.playerInfo?.showAvatarInfoList?.length ? `Your characters are on display, but their details are hidden. ${SHOW}` : `Your showcase is empty. ${SHOW}`;
  const ttl = Math.min(3600, Math.max(5, Number(j.ttl) || 60));
  return keep(id, ttl, { status: 200, body: { uid: id, region: j.region, playerInfo: known ? fields(j.playerInfo, ['nickname', 'level', 'worldLevel']) : {}, avatarInfoList: list, hint }, cache: fresh(ttl) });
}
/** Vercel and the browser keep the answer until Enka would have a new one. */
function fresh(s) { return `public, max-age=${s}, s-maxage=${s}`; }
return { uid };
})();

const part_codes = (() => {
/* Gift codes that work right now. Four public lists are asked at once and put together. No account is involved and no code is ever guessed:
   checked  hoyo-codes.seria.moe (github.com/seriaati/hoyo-codes) tries every code in the real game once a day and lists only the good ones
   listed   api.ennead.cc (github.com/torikushiii/hoyoverse-api) has working and ended codes with what they give
   wiki     the page "Promotional Code" of the Genshin wiki: the day a code was found, when it ends, and of which codes only one can be used
   copy     github.com/GachaPoint/GachaPoint-Data, a file that a robot renews every three hours: also has dates, and is there when the others aren't
   A list that doesn't answer, or looks different than expected, is left out. */
const LISTS = {
  checked: 'https://hoyo-codes.seria.moe/codes?game=genshin',
  listed: 'https://api.ennead.cc/mihoyo/genshin/codes',
  wiki: 'https://genshin-impact.fandom.com/api.php?action=parse&page=Promotional_Code&prop=wikitext&format=json',
  copy: 'https://raw.githubusercontent.com/GachaPoint/GachaPoint-Data/main/promocodes.json',
};
const LINK = 'https://genshin.hoyoverse.com/en/gift?code=', DAY = 86400000;
const CODE = /^[A-Z0-9]{6,24}$/, tidy = (code) => String(code ?? '').trim().toUpperCase();

const NUMBER = '\\d{1,3}(?:[ ,.\\u00a0\\u202f]\\d{3})+|\\d+', amount = (n) => Number(n.replace(/\D/g, ''));
/** What a code gives, from '60 Primogems, 5 Adventurer's Exp', 'Primogem*60;Mora*10000' or ['Primogem ×60']: [{ name, n }]. */
function rewardsOf(what) {
  const parts = Array.isArray(what) ? what : String(what ?? '').split(/;|&|\band\b|,(?!\d{3}(?!\d))/);
  return parts.map((p) => String(p).replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '')).filter(Boolean).map((p) => {
    const front = new RegExp(`^[x×]?\\s?(${NUMBER})\\s?[x×*]?\\s(.+)$`, 'i').exec(p), back = new RegExp(`^(.+?)\\s?[x×*]\\s?(${NUMBER})$`, 'i').exec(p);
    const [name, n] = back ? [back[1].trim(), amount(back[2])] : front ? [front[2].trim(), amount(front[1])] : [p, null];
    // Only Mora comes in thousands. One list had "20000 Hero's Wit" in December 2026, so such an amount counts as unknown.
    return { name: name.replace(/^Primogems$/i, 'Primogem').replace(/^(Adventurer's Exp)\w*$/i, "Adventurer's Experience"), n: n >= 1000 && name !== 'Mora' ? null : n };
  });
}

/** hoyo-codes: { codes: [{ code, status: 'OK', rewards: 'text' }] } */
function fromChecked(j) {
  if (!Array.isArray(j?.codes)) throw new Error('No codes in the answer');
  return { active: j.codes.filter((c) => (c.status ?? 'OK') === 'OK').map((c) => ({ code: tidy(c.code), rewards: rewardsOf(c.rewards) })), ended: [] };
}
/** ennead: { active: [{ code, rewards: ['Primogem ×60'] }], inactive: [...] } */
function fromListed(j) {
  if (!Array.isArray(j?.active)) throw new Error('No codes in the answer');
  return { active: j.active.map((c) => ({ code: tidy(c.code), rewards: rewardsOf(c.rewards) })), ended: (j.inactive ?? []).map((c) => tidy(c.code)) };
}

const PLACE = { NA: 'america', EU: 'europe', SEA: 'asia', SAR: 'tw' };
/** The wiki: rows like {{Code Row|CODE1;CODE2|G|Primogem*60;Mora*10000|2026-12-16|unknown}}. Codes in one row: only one of them can be used. */
function fromWiki(j) {
  const text = j?.parse?.wikitext?.['*'], active = [];
  if (typeof text !== 'string' || !text.includes('{{Code Row')) throw new Error('No codes on the page');
  const rows = text.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '').split(/==\s*(?:Expired|Inactive|History)/i)[0].split(/\{\{\s*Code Row\s*\|/).slice(1);
  for (const row of rows) {
    const cells = row.split('}}')[0].split('|').map((c) => c.trim()), [code, server = '', gives, found, ends = ''] = cells.filter((c) => !/^\w+\s*=/.test(c));
    if (cells.some((c) => /^notacode\s*=\s*yes/i.test(c)) || /^exp/i.test(ends)) continue;
    const where = server.toUpperCase().split(/[^A-Z]+/).filter(Boolean), all = !where.length || where.some((w) => w === 'A' || w === 'G'), only = where.map((w) => PLACE[w]).filter(Boolean);
    if (!all && !only.length) continue; // China has codes of its own
    const d = /^(\d{4}-\d\d-\d\d)(?: (\d{1,2}:\d\d))?$/.exec(ends), codes = code.split(/[;,/]/).map(tidy).filter((c) => CODE.test(c));
    for (const c of codes) active.push({
      code: c, rewards: rewardsOf(gives?.split(';')), added: /^\d{4}-\d\d-\d\d$/.test(found) ? found : null,
      until: d ? Date.parse(`${d[1]}T${(d[2] ?? '23:59').padStart(5, '0')}Z`) : null, only: all ? null : only, group: codes.length > 1 ? codes[0] : null,
    });
  }
  return { active, ended: [] };
}
/** GachaPoint: { codes: [{ game_type: 0, code, is_active, status, rewards_description_en, created_at, expires_at, expiry_confidence }] } */
function fromCopy(j) {
  if (!Array.isArray(j?.codes)) throw new Error('No codes in the file');
  const mine = j.codes.filter((c) => c.game_type === 0), on = (c) => c.is_active === true && c.status !== 'EXPIRED';
  return {
    active: mine.filter(on).map((c) => ({
      code: tidy(c.code), rewards: rewardsOf(c.rewards_description_en), added: c.created_at?.slice(0, 10) ?? null,
      until: c.expires_at && c.expiry_confidence === 'official' ? Date.parse(c.expires_at) : null, // the others are guesses
    })), ended: mine.filter((c) => !on(c)).map((c) => tidy(c.code)),
  };
}
const READ = { checked: fromChecked, listed: fromListed, wiki: fromWiki, copy: fromCopy };

/** One list of the working codes. `sure`: tried in the game, or (when that list doesn't answer) named by two lists that work apart from each other. */
function merge(got, now, server) {
  const all = new Map(), ended = new Set(Object.values(got).flatMap((g) => g.ended));
  // The wiki's amounts are typed in by people who look at them, so they go first; the others are read from web pages by programs.
  for (const from of ['wiki', 'listed', 'checked', 'copy']) for (const c of got[from]?.active ?? []) {
    if (!CODE.test(c.code)) continue;
    const k = all.get(c.code) ?? { code: c.code, rewards: [], added: null, until: null, only: null, group: null, by: [] };
    if (!k.rewards.length) k.rewards = c.rewards;
    if (c.added && (!k.added || c.added < k.added)) k.added = c.added;
    k.until ??= c.until ?? null; k.only ??= c.only ?? null; k.group ??= c.group ?? null; k.by.push(from); all.set(c.code, k);
  }
  // The copy keeps codes long after they ended. If nobody else names one, only fresh ones count: a month, and four days for the big ones from livestreams.
  const primos = (c) => c.rewards.find((r) => r.name === 'Primogem')?.n ?? 0, old = (c) => c.by.join() === 'copy' && !(now - Date.parse(c.added ?? 0) < DAY * (primos(c) >= 100 ? 4 : 30));
  return [...all.values()].filter((c) => !old(c))
    .filter((c) => (c.until === null || c.until > now) && (c.by.includes('checked') || !ended.has(c.code)) && (!server || !c.only || c.only.includes(server)))
    .map(({ by, ...c }) => ({ ...c, primos: primos(c), sure: by.includes('checked') || (!got.checked && by.includes('wiki') && by.includes('listed')) }))
    .sort((a, b) => b.sure - a.sure || (b.added ?? '').localeCompare(a.added ?? '') || a.code.localeCompare(b.code));
}

async function ask(fetch, url) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; gift-code-list/1.0)', accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r.json();
}
/** ?do=codes[&server=asia|europe|america|tw] gives { at, from: the lists that answered, link, codes: [{ code, rewards: [{ name, n }], primos,
 *  added: 'YYYY-MM-DD' or null, until (ms) or null, only: servers or null, group: only one code of a group can be used, sure }] } */
async function codes(query, fetch, now = Date.now()) {
  const names = Object.keys(LISTS), got = {};
  (await Promise.allSettled(names.map(async (n) => READ[n](await ask(fetch, LISTS[n]))))).forEach((r, i) => { if (r.status === 'fulfilled') got[names[i]] = r.value; });
  const from = Object.keys(got);
  if (!from.length) return { status: 503, body: { error: 'The lists with codes do not answer right now' }, cache: 'no-store' };
  const keep = from.length === names.length ? 1800 : 300; // with a list missing, ask again sooner
  return { status: 200, body: { at: now, from, link: LINK, codes: merge(got, now, query?.get('server')) }, cache: `public, max-age=300, s-maxage=${keep}, stale-while-revalidate=${DAY / 1000}` };
}
return { rewardsOf, fromChecked, fromListed, fromWiki, fromCopy, merge, codes };
})();

const part_news = (() => {
/* Banners, events and the big fights that are on now, with the moment they end. Three open places are asked at once, none needs a login:
   calendar  api.ennead.cc (github.com/torikushiii/hoyoverse-api) passes on HoYoLAB's own event calendar, with exact times
   notices   the game's notice board, the same one the game shows; it is asked for the right server
   robot     github.com/UIGF-org/CurrentBannerWatcher (MIT): the banners a robot reads from the notices, in one small file
   The first that answers is used, the others fill in what it doesn't know. If nobody answers there is no news, and nothing is made up. */
const CALENDAR = 'https://api.ennead.cc/mihoyo/genshin/calendar?lang=en-us', ROBOT = 'https://raw.githubusercontent.com/UIGF-org/CurrentBannerWatcher/main/banner-data.json';
const HOUR = 3600000, DAY = 24 * HOUR;
const HOURS = { asia: 8, europe: 1, america: -5, tw: 8 }, REGION = { asia: 'os_asia', europe: 'os_euro', america: 'os_usa', tw: 'os_cht' };
// The notice board wants the number of a player; this one belongs to nobody and all projects that read the board use one like it.
const board = (what, server) => `https://sg-hk4e-api.hoyoverse.com/common/hk4e_global/announcement/api/${what}?game=hk4e&game_biz=hk4e_global&lang=en&bundle_id=hk4e_global&platform=pc&region=${REGION[server]}&level=55&uid=100000000`;

/** '2026/12/15 14:59' or '2026-12-15 14:59:59' on a clock so many hours from UTC, as milliseconds. */
const moment = (text, hours) => { const m = /(\d{4})[/-](\d\d?)[/-](\d\d?) (\d\d?):(\d\d)/.exec(text ?? ''); return m ? Date.UTC(m[1], m[2] - 1, m[3], m[4] - hours, m[5]) : null; };

/** ennead's calendar: { events, banners, challenges } with seconds as times. */
function fromCalendar(j, server = 'asia') {
  if (!Array.isArray(j?.banners) || !Array.isArray(j.events)) throw new Error('No calendar in the answer');
  // The times are those of one server, Asia until now. The Abyss and the Theater change at 04:00, which tells whose clock it is.
  const four = (j.challenges ?? []).find((c) => c.start_time), zone = four ? ((40 - new Date(four.start_time * 1000).getUTCHours()) % 24) - 12 : 8;
  // Everything follows each server's own clock, except a new version: it comes for everybody at once, at 07:00 in Asia in this calendar.
  const time = (s) => (!s ? null : zone === 8 && s % 86400 === 23 * 3600 ? s * 1000 : s * 1000 + (zone - HOURS[server]) * HOUR);
  const primos = (e) => [e.special_reward, ...(e.rewards ?? [])].reduce((sum, r) => sum + (r?.name === 'Primogem' ? r.amount || 0 : 0), 0);
  const who = ({ id, name, icon }) => ({ id, name, icon }), span = (x) => ({ from: time(x.start_time), until: time(x.end_time) });
  const FIGHT = { ActTypeTower: 'abyss', ActTypeRoleCombat: 'theater', ActTypeHardChallenge: 'onslaught' };
  return {
    banners: j.banners.map((b) => {
      const all = [...(b.characters ?? []), ...(b.weapons ?? [])], stars = (n) => all.filter((x) => x.rarity === n).map(who);
      return { kind: /chronicled|lightrace/i.test(b.name) ? 'choice' : b.characters?.length ? 'character' : 'weapon', title: null, version: b.version ?? null, five: stars(5), four: stars(4), ...span(b) };
    }),
    events: j.events.filter((e) => !FIGHT[e.type_name]).map((e) => ({ name: e.name, primos: primos(e), double: e.type_name === 'ActTypeDouble', ...span(e) })),
    fights: [...(j.challenges ?? []), ...j.events].filter((e) => FIGHT[e.type_name]).map((e) => ({ id: FIGHT[e.type_name], primos: primos(e), ...span(e) })),
  };
}

const ELEMENT = 'Pyro|Hydro|Anemo|Electro|Dendro|Cryo|Geo', WEAPON = 'Sword|Claymore|Polearm|Bow|Catalyst';
/** The words of a notice, line by line. Times look like <t class="t_lc">...</t>: t_lc is the clock of the server, t_gl (here marked @8) is UTC+8 for all. */
const words = (html) => String(html ?? '')
  .replace(/(?:&lt;|<)t class="(t_\w+)"[^>&]*(?:&gt;|>)([^<&]*)(?:&lt;|<)\/t(?:&gt;|>)/g, (_, kind, time) => (kind === 't_gl' ? `${time}@8` : time))
  .replace(/<\/(?:p|td|tr|div|li|h\d)>|<br[^>]*>/gi, '\n').replace(/<[^>]*>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&quot;|[“”]/g, '"').replace(/&#39;|’/g, "'").replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/ ?\n\s*/g, '\n').trim();
const TIME = '\\d{4}/\\d\\d?/\\d\\d? \\d\\d?:\\d\\d(?:@8)?', SPAN = new RegExp(`(After the Version [\\d.]+ update|${TIME})\\s*[–—-]\\s*(${TIME})`);

/** The game's notice board: the list says what a notice is, the contents have the times in their text. */
function fromNotices(list, contents, server = 'asia') {
  if (!Array.isArray(list?.data?.list) || !Array.isArray(contents?.data?.list)) throw new Error('No notices in the answer');
  const text = new Map(contents.data.list.map((c) => [c.ann_id, words(c.content)])), read = (t) => moment(t, /@8/.test(t) ? 8 : HOURS[server]);
  const banners = [], events = [], fights = [];
  for (const a of list.data.list.filter((g) => g.type_id === 1).flatMap((g) => g.list)) { // 1: wishes and events
    const body = text.get(a.ann_id) ?? '', at = body.search(/Duration/), m = at < 0 ? null : SPAN.exec(body.slice(at, at + 400)), title = words(a.title);
    const from = m ? read(m[1]) : null, until = m ? read(m[2]) : moment(a.end_time, list.data.timezone ?? HOURS[server]);
    if (/^Event Wish/i.test(title)) {
      const table = body.split(/[●※]/)[0], named = (of) => [...table.matchAll(new RegExp(`^(?:"[^"]*" ?)?([^"(\\n]+?) ?\\((?:${of})\\)`, 'gm'))].map((x) => ({ name: x[1].trim() }));
      const people = named(ELEMENT), arms = named(WEAPON), kind = /Chronicled|Lightrace/i.test(title) ? 'choice' : people.length ? 'character' : 'weapon', first = { character: 1, weapon: 2 }[kind] ?? Infinity;
      const all = [...people, ...arms]; if (all.length) banners.push({ kind, title: /"([^"]+)"/.exec(title)?.[1] ?? null, version: /Version ([\d.]+) update/.exec(body)?.[1] ?? null, five: all.slice(0, first), four: all.slice(first), from, until });
    } else if (/^Stygian Onslaught/i.test(title)) fights.push({ id: 'onslaught', primos: null, from, until });
    else if (!/bundle|top-?up|battle pass|bequeathed bounty/i.test(title)) events.push({ name: words(a.subtitle) || title, primos: null, double: /double/i.test(title), from, until });
  }
  return { banners, events, fights };
}

/** The robot's file: { number: { UIGF_pool_type, UpOrangeList: [ids], start_time, end_time, version_number, order_number, 'en-us': { banner_name } } } */
function fromRobot(j, server = 'asia') {
  const KIND = { 301: 'character', 400: 'character', 302: 'weapon', 500: 'choice' }, ids = (l) => (l ?? []).map((id) => ({ id }));
  const all = Object.values(j ?? {}).filter((b) => KIND[b?.UIGF_pool_type]);
  if (!all.length) throw new Error('No banners in the file');
  return {
    banners: all.map((b) => ({ // the first banners of a version start with the update, at one moment for everybody
      kind: KIND[b.UIGF_pool_type], title: b['en-us']?.banner_name ?? null, version: b.version_number ?? null, five: ids(b.UpOrangeList), four: ids(b.UpPurpleList),
      from: moment(b.start_time, b.order_number === 1 ? 8 : HOURS[server]), until: moment(b.end_time, HOURS[server]),
    })), events: [], fights: [],
  };
}

const same = (a, b) => (a.title && a.title === b.title) || a.five.some((x) => b.five.some((y) => (x.id && x.id === y.id) || (x.name && x.name === y.name)));
/** Puts the answers together and leaves out what is over. */
function merge(got, now) {
  const on = (x) => x.until === null || x.until > now, lists = [got.calendar, got.notices, got.robot].filter(Boolean);
  const banners = (lists.map((l) => l.banners.filter(on)).find((l) => l.length) ?? []).map((b) => {
    const twins = lists.flatMap((l) => l.banners).filter((o) => o !== b && o.kind === b.kind && same(b, o));
    const more = (k) => b[k] ?? twins.find((o) => o[k])?.[k] ?? null;
    return { ...b, title: more('title'), version: more('version'), from: more('from') };
  });
  const known = new Map((got.notices?.events ?? []).map((e) => [e.name.toLowerCase(), e]));
  const events = (got.calendar ? got.calendar.events.map((e) => { // an event that hasn't started has no times in the calendar, but often a notice
    const n = known.get(e.name.toLowerCase()); return e.until === null && n ? { ...e, from: n.from, until: n.until } : e;
  }) : got.notices?.events.filter((e) => e.until - now < 60 * DAY) ?? []).filter(on); // longer: things for new players
  return { banners, events: events.sort((a, b) => (a.until ?? Infinity) - (b.until ?? Infinity)), fights: (got.calendar?.fights ?? got.notices?.fights ?? []).filter(on) };
}

async function ask(fetch, url) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; event-calendar/1.0)', accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r.json();
}
/** ?do=news[&server=asia|europe|america|tw] gives { at, server, from: who answered, version, banners: [{ kind: 'character'|'weapon'|'choice', title,
 *  version, five: [{ id, name, icon }], four, from, until }], events: [{ name, primos, double, from, until }], fights: [{ id: 'abyss'|'theater'|'onslaught',
 *  primos, from, until }] }. Times are milliseconds; null = not known yet. From `robot` alone only ids are known, not names. The answer
 *  can be a few hours old, so the app has to compare `until` with its own clock. */
async function news(query, fetch, now = Date.now()) {
  const want = query?.get('server'), server = Object.hasOwn(HOURS, want ?? '') ? want : 'asia', got = {};
  const ways = {
    calendar: async () => fromCalendar(await ask(fetch, CALENDAR), server),
    notices: async () => fromNotices(...(await Promise.all(['getAnnList', 'getAnnContent'].map((w) => ask(fetch, board(w, server))))), server),
    robot: async () => fromRobot(await ask(fetch, ROBOT), server),
  };
  await Promise.all(Object.entries(ways).map(async ([k, way]) => { try { got[k] = await way(); } catch { /* left out */ } }));
  const from = Object.keys(ways).filter((k) => got[k]);
  if (!from.length) return { status: 503, body: { error: 'Nobody who knows the banners answers right now' }, cache: 'no-store' };
  const all = merge(got, now), version = all.banners.find((b) => b.version)?.version ?? null;
  return { status: 200, body: { at: now, server, from, version, ...all }, cache: `public, max-age=300, s-maxage=${got.calendar ? 3600 : 600}, stale-while-revalidate=${DAY / 1000}` };
}
return { fromCalendar, fromNotices, fromRobot, merge, news };
})();

const part_index = (() => {

const { PARTS: mapParts } = part_map;
const { uid } = part_uid;
const { codes } = part_codes;
const { news } = part_news;

const PARTS = { ...mapParts, uid, codes, news };
async function GET(req) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return Response.json({ error: 'Only for the app itself' }, { status: 403 });
  const q = new URL(req.url, 'http://x').searchParams, part = Object.hasOwn(PARTS, q.get('do') ?? '') ? PARTS[q.get('do')] : null;
  if (!part) return Response.json({ error: 'Unknown question' }, { status: 400 });
  try {
    const a = await part(q, fetch), raw = a.type || a.body instanceof Uint8Array || a.body instanceof ReadableStream;
    return new Response(raw ? a.body : JSON.stringify(a.body), { status: a.status, headers: { 'content-type': a.type ?? 'application/json; charset=utf-8', 'cache-control': a.cache ?? 'no-store', 'x-content-type-options': 'nosniff' } });
  } catch (e) { return Response.json({ error: 'The other server does not answer right now', why: String(e?.message ?? e).slice(0, 200) }, { status: 503, headers: { 'cache-control': 'no-store' } }); }
}
return { GET };
})();

export const GET = part_index.GET;
