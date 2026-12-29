// tint: [얕은 물빛, 깊은 물빛], vis: 안개 농도(작을수록 멀리 보임)
export const WORLD_R = 1620;
export const PLACES = [
  { id: 'home', name: '등대섬', x: 0, z: 0, r: 75, depth: 0, surface: 1, line: '출발하는 섬. 선착장과 등대가 있습니다.' },
  { id: 'coral', name: '산호 정원', x: 205, z: -130, r: 85, depth: 12, song: 0, tint: ['#3fd0c9', '#0a4a78'], vis: .014,
    line: '얕은 산호초. 수심 12미터.', hint: '등대섬 북동쪽, 물빛이 옥색으로 바뀌는 곳' },
  { id: 'ship', name: '가라앉은 범선', x: -330, z: 215, r: 75, depth: 52, song: 1, tint: ['#3b9fb0', '#0a2f4a'], vis: .017,
    line: '옆으로 누운 돛대 두 개짜리 배.', hint: '등대섬 남서쪽 바다 밑' },
  { id: 'kelp', name: '켈프 숲', x: 430, z: 330, r: 125, depth: 34, song: 2, tint: ['#62b97c', '#083c46'], vis: .019,
    line: '30미터까지 자란 해초가 빽빽합니다.', hint: '남동쪽, 물이 초록으로 짙어지는 곳' },
  { id: 'jelly', name: '해파리 성당', x: -640, z: -390, r: 110, depth: 150, song: 3, tint: ['#7f7fe0', '#1d1450'], vis: .014,
    line: '등불해파리가 사는 돌기둥 유적.', hint: '북서쪽 깊은 물' },
  { id: 'city', name: '잠긴 도시', x: 400, z: -780, r: 150, depth: 105, song: 4, tint: ['#54b7c4', '#0b2c55'], vis: .012,
    line: '가운데 큰 돔이 있는 옛 도시.', hint: '북쪽 먼바다, 넓고 고른 바닥' },
  { id: 'whale', name: '고래의 안식처', x: -910, z: 340, r: 105, depth: 235, song: 5, tint: ['#4f8fb8', '#071c3c'], vis: .013,
    line: '커다란 고래 뼈가 남아 있습니다.', hint: '서쪽 끝 깊은 바다' },
  { id: 'crystal', name: '수정 협곡', x: 960, z: 470, r: 135, depth: 215, deep: 300, song: 6, tint: ['#c07fd6', '#2a1150'], vis: .014,
    line: '바닥이 갈라진 틈에 수정이 자랍니다.', hint: '남동쪽 끝, 바닥이 갈라진 곳' },
  { id: 'abyss', name: '심연의 문', x: -130, z: -1240, r: 150, depth: 640, tint: ['#3a62b8', '#050a26'], vis: .010,
    line: '수심 640미터. 일곱 음이 있어야 열립니다.', hint: '가장 북쪽의 깊은 구덩이' },
  { id: 'isle', name: '떠다니는 섬', x: -300, z: -640, r: 70, depth: 0, moving: 1, line: '거북 등에 숲이 있습니다. 계속 움직입니다.', hint: '북쪽 바다를 떠다니는 섬. 해도에 위치가 바뀝니다' },
  { id: 'giant', name: '잠든 거인', x: 760, z: -240, r: 75, depth: 78, tint: ['#5fb0a8', '#0b3047'], vis: .014,
    line: '얼굴과 손만 남은 거대한 석상.', hint: '동쪽 바다 밑' },
  { id: 'vents', name: '숨 쉬는 굴뚝', x: -280, z: 830, r: 80, depth: 390, tint: ['#b87a5a', '#2a0f1e'], vis: .018,
    line: '뜨거운 물이 솟는 해저 굴뚝.', hint: '남쪽 바다, 수심 390미터' },
  { id: 'arch', name: '바람의 문', x: 90, z: 660, r: 95, depth: 22, surface: 1, line: '배로 지나갈 수 있는 바위 문.', hint: '남쪽 수평선에 선 돌문' }
];
/** 깊이에 따라 달라지는 바다의 층 */
export const ZONES = [[0, '햇빛 바다', ''], [60, '어스름 바다', '수심 60미터'], [180, '한밤 바다', '수심 180미터. 햇빛이 닿지 않습니다'], [420, '심연', '수심 420미터']];
export const byId = Object.fromEntries(PLACES.map(p => [p.id, p]));

// 뭍: x, z, 해안 반지름, 높이
export const ISLES = [
  [0, 0, 52, 11], [-120, 60, 16, 7], [150, 330, 26, 16], [-520, -90, 34, 24], [620, 90, 22, 13], [-90, -520, 20, 18],
  [860, -620, 40, 30], [-700, 760, 38, 22], [560, 760, 30, 19], [-1040, -240, 44, 34], [1180, -40, 28, 21],
  [40, 632, 15, 13], [138, 688, 17, 16], [-620, -1010, 26, 26], [330, 1080, 34, 20]
];

export const SONGS = [
  { note: '산호의 음', gift: '등불', desc: '등불이 더 밝고 멀리 비칩니다.' },
  { note: '돛의 음', gift: '큰 바람', desc: '배 속도가 빨라집니다.' },
  { note: '숲의 음', gift: '지느러미', desc: '헤엄 속도가 빨라집니다.' },
  { note: '등불의 음', gift: '울림', desc: '노래가 두 배 멀리 닿습니다.' },
  { note: '도시의 음', gift: '옛 해도', desc: '안 가 본 장소가 해도에 표시됩니다.' },
  { note: '고래의 음', gift: '메아리', desc: '노래하면 가까운 편지와 보물상자가 빛기둥으로 대답합니다.' },
  { note: '수정의 음', gift: '깊은 눈', desc: '깊은 물에서 더 멀리 보입니다.' }
];

export const BEASTS = [
  { id: 'sardine', name: '정어리 떼', text: '수백 마리가 뭉쳐 다닙니다. 가까이 가면 갈라집니다.', where: '햇빛이 드는 물' },
  { id: 'clown', name: '흰동가리', text: '말미잘 근처에 삽니다.', where: '산호 정원' },
  { id: 'tang', name: '파랑쥐돔', text: '파란 몸에 노란 꼬리.', where: '산호와 켈프 사이' },
  { id: 'turtle', name: '푸른바다거북', text: '붙잡고 함께 헤엄칠 수 있습니다.', where: '얕은 바다' },
  { id: 'dolphin', name: '돌고래', text: '배가 빠르게 달리면 옆으로 따라옵니다.', where: '달리는 배 옆' },
  { id: 'manta', name: '만타가오리', text: '날개폭 5미터. 붙잡고 헤엄칠 수 있습니다.', where: '열린 바다' },
  { id: 'shark', name: '고래상어', text: '가장 큰 물고기. 붙잡고 헤엄칠 수 있습니다.', where: '열린 바다' },
  { id: 'whale', name: '혹등고래', text: '노래하면 노래로 대답합니다. 붙잡고 헤엄칠 수 있습니다.', where: '열린 바다' },
  { id: 'moon', name: '보름달물해파리', text: '잔잔한 물에 떠다닙니다.', where: '잔잔한 물' },
  { id: 'lamp', myth: 1, name: '등불해파리', text: '해파리 성당에만 삽니다. 노래하면 밝아집니다.', where: '해파리 성당' },
  { id: 'octopus', name: '대왕문어', text: '가라앉은 범선에 눌러앉았습니다.', where: '가라앉은 범선' },
  { id: 'lantern', name: '샛비늘치', text: '배에 불빛이 있는 작은 물고기.', where: '깊은 물' },
  { id: 'oarfish', name: '산갈치', text: '길이 10미터. 깊은 물에서 천천히 헤엄칩니다.', where: '깊은 물' },
  { id: 'angler', name: '초롱아귀', text: '머리에 단 불빛으로 먹이를 부릅니다.', where: '숨 쉬는 굴뚝' },
  { id: 'deer', myth: 1, rare: 1, name: '산호사슴', text: '사슴의 앞몸과 물고기 꼬리. 붙잡고 헤엄칠 수 있습니다.', where: '해 뜰 무렵의 산호 정원과 켈프 숲' },
  { id: 'paper', myth: 1, rare: 1, name: '종이가오리', text: '옛 해도로 접은 가오리. 몸에 항로가 그려져 있습니다.', where: '비나 안개가 낀 날, 가라앉은 범선과 잠긴 도시' },
  { id: 'moonrabbit', myth: 1, rare: 1, name: '달토끼 바다소', text: '밤에 자면서 떠다닙니다. 붙잡아도 깨지 않습니다.', where: '밤, 잠든 거인 둘레' },
  { id: 'butterfly', myth: 1, rare: 1, name: '물나비', text: '날개가 빛나는 작은 나비. 떼로 날아다닙니다.', where: '밤의 해파리 성당과 수정 협곡' },
  { id: 'fox', myth: 1, rare: 1, name: '아홉꼬리 물여우', text: '겁이 많습니다. 천천히 다가가야 합니다.', where: '해 질 무렵의 잠긴 도시' },
  { id: 'crab', myth: 1, rare: 1, name: '등대게', text: '등에 등대를 지고 다니는 큰 게.', where: '한밤 바다의 바닥' },
  { id: 'dragon', myth: 1, rare: 1, name: '해룡', text: '몸길이 34미터. 붙잡고 헤엄칠 수 있습니다.', where: '비 오는 날의 깊은 바다' },
  { id: 'isleturtle', myth: 1, name: '섬을 진 거북', text: '떠다니는 섬의 정체.', where: '떠다니는 섬 아래' },
  { id: 'starwhale', myth: 1, name: '별고래', text: '일곱 음을 모아 심연의 문에서 부르면 나타납니다.', where: '심연의 문' }
];

// 친구들. sit: 배에 앉는 높이, swims: 배 곁을 헤엄치며 따라온다
export const PETS = [
  { id: 'otter', kind: '아기 해달', name: '몽이', tone: 1, sit: .34, text: '배 위에 조개를 올려 두는 버릇이 있습니다.', where: '등대섬 선착장 앞 수면' },
  { id: 'dumbo', kind: '솜털 문어', name: '두부', tone: 1.35, sit: .42, place: 'ship', off: [24, -20], text: '귀를 팔랑거리며 헤엄칩니다.', where: '가라앉은 범선 곁' },
  { id: 'sprout', kind: '새싹거북', name: '싹이', tone: .8, sit: .38, place: 'kelp', off: [-32, -30], text: '등에 새싹이 났습니다.', where: '켈프 숲 가장자리' },
  { id: 'kit', kind: '아기 물여우', name: '여울', tone: 1.2, sit: .42, place: 'city', off: [-44, 36], text: '꼬리가 아직 세 개입니다.', where: '잠긴 도시의 바깥 골목' },
  { id: 'puff', kind: '달복어', name: '보름', tone: 1.5, sit: .5, place: 'crystal', off: [-34, 20], text: '기쁘면 밝아집니다.', where: '수정 협곡 근처' },
  { id: 'drake', kind: '아기 해룡', name: '미르', tone: .7, swims: 1, place: 'abyss', off: [172, 20], text: '해룡의 새끼. 재채기를 자주 합니다.', where: '심연의 벽, 중간의 턱' },
  { id: 'starling', kind: '아기 별고래', name: '별이', tone: .55, swims: 1, text: '별고래의 새끼.', where: '별고래를 만난 뒤' }
];

// 유리병 편지: x, z (바닥에 놓임)
export const LETTERS = [
  { x: 95, z: -40, t: '선착장에서 동쪽으로 나가면 해달이 있다. 노래를 불러 주면 배에 올라탄다.' },
  { x: 232, z: -165, t: '산호 정원의 조개는 그냥 열리지 않는다. 주변 돌부터 노래로 깨워야 했다.' },
  { x: -372, z: 250, t: '배를 버리고 나왔다. 짐은 다 잃었는데 문어가 내 침대를 차지했다.' },
  { x: 470, z: 285, t: '켈프 숲에서 두 시간을 헤맸다. 결국 거북을 따라 나왔다.' },
  { x: -590, z: -340, t: '기둥은 전부 스물여덟 개. 두 번 세었는데 두 번 다 달랐다.' },
  { x: 450, z: -720, t: '해 질 무렵 돔 근처에서 흰 여우를 봤다. 꼬리가 아홉 개였다. 아무도 안 믿는다.' },
  { x: 735, z: -205, t: '석상 앞에서 노래했더니 눈이 켜졌다. 그대로 배까지 도망쳤다.' },
  { x: -860, z: 385, t: '큰 게가 등대를 지고 지나갔다. 불도 켜져 있었다.' },
  { x: -245, z: 868, t: '굴뚝 옆은 물이 따뜻하다. 여기서 점심을 먹었다.' },
  { x: -112, z: -1196, t: '음 일곱 개를 모으면 문 앞에서 불러 볼 것. 아래에 엄청나게 큰 게 있다.' }
];

// ── 꾸미기 ──
export const SUITS = [
  { id: 'navy', name: '남색 잠수복', main: '#245a92', accent: '#ff7436', trim: '#fff1d2', dark: '#15304c', fin: '#ffb43c' },
  { id: 'lemon', name: '레몬 잠수복', main: '#f2c02e', accent: '#2b7fa8', trim: '#fffbe6', dark: '#2a3a48', fin: '#2b9fc4' },
  { id: 'mint', name: '민트 잠수복', main: '#58c7a6', accent: '#f6f1df', trim: '#1c6f6a', dark: '#1d4f55', fin: '#f58f7c' },
  { id: 'coral', name: '산호 잠수복', main: '#ee6f78', accent: '#ffd9a8', trim: '#fff5e6', dark: '#8c2f4c', fin: '#ffd27a' },
  { id: 'orca', name: '범고래 잠수복', main: '#1d2530', accent: '#f4f6f2', trim: '#8fb4c4', dark: '#0f151c', fin: '#2b3542', tank: '#e8ecea' },
  { id: 'clown', name: '흰동가리 잠수복', main: '#f47a22', accent: '#f47a22', trim: '#fffaf0', dark: '#2a2420', fin: '#fff0d8', stripe: 1 },
  { id: 'manta', name: '만타 잠수복', main: '#6d5fae', accent: '#c9b9f0', trim: '#f7efff', dark: '#322a5c', fin: '#e79ad0' },
  { id: 'abyss', name: '심연 잠수복', main: '#101a34', accent: '#1c3f74', trim: '#6ff0e6', dark: '#080d1c', fin: '#1f5f9a', glow: 1.5 }
];
export const SAILS = [
  { id: 'red', name: '붉은 줄 돛', c: ['#f7ecd0', '#d9542f'] }, { id: 'navy', name: '남색 줄 돛', c: ['#f4f1e4', '#24507e'] }, { id: 'sunset', name: '노을 돛', c: ['#ffb45e', '#c3417a'] }, { id: 'sun', name: '해 돛', c: ['#fbeccb', '#f0912d'] },
  { id: 'night', name: '별밤 돛', c: ['#1f3266', '#ffe9a6'] }, { id: 'check', name: '체크 돛', c: ['#f6f2e4', '#3a9c94'] }, { id: 'wave', name: '물결 돛', c: ['#e8f5f2', '#2f8fc0'] }, { id: 'candy', name: '사탕 돛', c: ['#fff3ee', '#ee7490'] }
];
export const CHARMS = [{ id: 'lights', name: '줄전구' }, { id: 'figure', name: '돌고래 뱃머리' }, { id: 'flower', name: '꽃 화분' }, { id: 'star', name: '별 등' }];
/** 바다 밑 보물상자. set: 곁에 있는 것 */
export const CHESTS = [
  { id: 'c1', x: 96, z: -292, set: 'plane', item: 'suit:lemon', hint: '산호 정원 서쪽, 추락한 비행기 옆' },
  { id: 'c2', x: -205, z: -330, set: 'ring', item: 'sail:navy', hint: '등대섬 북서쪽, 둥글게 선 돌' },
  { id: 'c3', x: 178, z: 470, set: 'jars', item: 'charm:flower', hint: '켈프 숲 남서쪽, 항아리 더미' },
  { id: 'c4', x: -100, z: 440, set: 'anchor', item: 'suit:mint', hint: '바람의 문 북서쪽, 큰 닻 옆' },
  { id: 'c5', x: -500, z: 60, set: 'shell', item: 'sail:sunset', hint: '가라앉은 범선 북서쪽, 집채만 한 소라' },
  { id: 'c6', x: 610, z: -470, set: 'plane', item: 'charm:lights', hint: '잠든 거인 북서쪽, 추락한 비행기 옆' },
  { id: 'c7', x: 690, z: 190, set: 'anchor', item: 'suit:coral', hint: '켈프 숲 동쪽, 큰 닻 옆' },
  { id: 'c8', x: -860, z: -110, set: 'ring', item: 'sail:sun', hint: '고래의 안식처 북쪽, 둥글게 선 돌' },
  { id: 'c9', x: -440, z: -860, set: 'jars', item: 'suit:orca', hint: '해파리 성당 북동쪽, 항아리 더미' },
  { id: 'c10', x: 640, z: 900, set: 'shell', item: 'charm:figure', hint: '남동쪽 끝 바다, 집채만 한 소라' },
  { id: 'c11', x: 120, z: -1180, set: 'ring', item: 'sail:night', hint: '심연의 문 동쪽, 둥글게 선 돌' }
];
/** 사진 의뢰 */
export const SHOTS = [
  { id: 'turtle', name: '푸른바다거북', item: 'sail:check' }, { id: 'dolphin', name: '돌고래', item: 'sail:candy' }, { id: 'octopus', name: '대왕문어', item: 'suit:clown' }, { id: 'whale', name: '혹등고래', item: 'sail:wave' },
  { id: 'shark', name: '고래상어', item: 'suit:manta' }, { id: 'lamp', name: '등불해파리', item: 'charm:star' }, { id: 'rare', name: '보기 드문 생물 하나', item: 'suit:abyss' }
];
export const itemOf = k => { const [t, id] = k.split(':'); return { t, ...({ suit: SUITS, sail: SAILS, charm: CHARMS })[t].find(q => q.id === id) }; };
/** 빠른 물살이 흐르는 길 [x, z, 수심] */
export const STREAMS = [
  [[318, -30, 11], [345, 60, 14], [370, 150, 17], [400, 260, 18]],
  [[-300, 130, 30], [-400, 0, 44], [-520, -170, 80], [-600, -300, 118]],
  [[380, -880, 70], [270, -1010, 90], [110, -1110, 120], [-40, -1190, 190]],
  [[730, -150, 52], [790, 20, 80], [860, 200, 120], [920, 360, 170]],
  [[-350, 780, 330], [-520, 700, 290], [-700, 560, 240], [-840, 420, 205]]
];
