/* 实景图鉴数据：图片直接使用原始文件，不做裁剪或修改 */
window.GALLERY_DATA = {
  updatedAt: '2026-12-22',
  groups: [
    { id: 'all', name: '全部', desc: '已收录的生活场景分享，点击卡片查看实景图片与说明。' },
    { id: '出行', name: '出行', desc: '公交、地铁、电梯、楼梯、高铁与触摸地图等出行场景里的盲文和触觉标识。' },
    { id: '药品', name: '药品', desc: '药品包装上的盲文，帮助视障人士辨认药品名称或规格，降低拿错、误服的风险。' },
    { id: '生活用品', name: '生活用品', desc: '日用品包装上的盲文，常见于产品类型、规格和使用提示。' },
    { id: '公共服务', name: '公共服务', desc: '公共卫生间等公共空间里的门牌、触摸平面图和操作提示。' }
  ],
  categories: [
    {
      id: 'bus',
      name: '公交站牌',
      group: '出行',
      cover: 'img/real/bus/8d2ba3ef30fed848ed361020adcff2fc.jpg',
      subtitle: '2 张实景图片',
      intro: '公交站牌和站台按钮上的盲文、触觉标识，帮助视障乘客识别线路、站点或操作按钮。',
      images: [
        'img/real/bus/8d2ba3ef30fed848ed361020adcff2fc.jpg',
        'img/real/bus/ed13bb143878a391b5795418faf9de7a.jpg'
      ]
    },
    {
      id: 'sanitary',
      name: '卫生巾',
      group: '生活用品',
      cover: 'img/real/sanitary/40a34735e9c6c0c3d125c8f1f53e3095.jpg',
      subtitle: '2 张实景图片',
      intro: '卫生巾等日用品包装上的盲文，常见于产品类型、规格和使用提示标识。',
      images: [
        'img/real/sanitary/40a34735e9c6c0c3d125c8f1f53e3095.jpg',
        'img/real/sanitary/fc6865f4eeb006e0b19bb54f07d3f326.jpg'
      ]
    },
    {
      id: 'restroom',
      name: '卫生间',
      group: '公共服务',
      cover: 'img/real/restroom/901386d09523f02065f408347e6d52e4.jpg',
      subtitle: '6 张实景图片',
      intro: '公共卫生间门牌、触摸平面图和操作提示上的盲文与触觉标识，帮助视障人士确认位置、设施布局和使用方式。',
      images: [
        'img/real/restroom/49c3009044f19df70896434468b65609.jpg',
        'img/real/restroom/4e1550e57dd18c0703d3459e759b3f3b.jpg',
        'img/real/restroom/518909619737054d055d418f8a7f7f93.jpg',
        'img/real/restroom/901386d09523f02065f408347e6d52e4.jpg',
        'img/real/restroom/b69965f24cdfb36e24174e8fdcc9ccec.jpg',
        'img/real/restroom/c7342761f6bc349e68895c39ba677786.jpg'
      ]
    },
    {
      id: 'map',
      name: '地图',
      group: '出行',
      cover: 'img/real/map/ddfc3f786e9dcb33e13d188756f37710.jpg',
      subtitle: '4 张实景图片',
      intro: '公共空间里的触摸地图和盲文导视图，通过凸起线条、图形与盲文标注，帮助视障人士辨别方向、道路和公共设施位置。',
      images: [
        'img/real/map/238f8dd3eed5c692225a167c7752267d.jpg',
        'img/real/map/a6944443453b42fc334c0b0ba52fbbc2.jpg',
        'img/real/map/dbb67468b2e53b6f3e1f75edfabad5b3.jpg',
        'img/real/map/ddfc3f786e9dcb33e13d188756f37710.jpg'
      ]
    },
    {
      id: 'stairs',
      name: '楼梯',
      group: '出行',
      cover: 'img/real/stairs/2b75265135db3f0db0b8935c52bbd06e.jpg',
      subtitle: '2 张实景图片 · 含 1 个错误案例',
      intro: '楼梯扶手、扶手端部和起步处的盲文提示，用来告知方向、台阶或当前位置信息。',
      images: [
        'img/real/stairs/2b75265135db3f0db0b8935c52bbd06e.jpg',
        'img/real/stairs/8ec98651b297e8db5faa276f88b2f25a.jpg'
      ],
      mistakes: [
        {
          image: 'img/real/stairs/d6c9fd7ab463066407bf6f6d41f4bc56.jpg',
          title: '“楼梯向上”漏写空方',
          text: '中文盲文按词分词连写，词与词之间要留一方空白，也就是“空方”。图中“错误”一行把“楼梯”和“向上”连在一起，漏掉了中间的空方；“正确”一行在“楼梯”和“向上”之间留出了空方。施工或排版时，空方很容易被当成多余间距删掉，或因为点位排得过密被忽略，结果摸读时两个词粘在一起，影响断词和理解。'
        }
      ]
    },
    {
      id: 'elevator',
      name: '电梯',
      group: '出行',
      cover: 'img/real/elevator/5d1e8f275a2429ee405991595d11f58f.jpg',
      subtitle: '4 张实景图片 · 含 1 个错误案例',
      intro: '电梯楼层按钮、开关门键、上下行按钮和紧急呼叫上的盲文，帮助视障乘客识别楼层与操作功能。',
      images: [
        'img/real/elevator/1676e43c49b67f9b2507bd67b65fb35f.jpg',
        'img/real/elevator/5d1e8f275a2429ee405991595d11f58f.jpg',
        'img/real/elevator/86fadd5049d14a75919f4b15700e86f7.jpg',
        'img/real/elevator/e4d34280c8d26b53f478a869b2014698.jpg'
      ],
      mistakes: [
        {
          image: 'img/real/elevator/3e3bc185dabffdb0769f7db0ec5d4460.jpg',
          title: '电梯上下行按钮盲文写错',
          text: '盲文靠 6 个点位的有无和位置来区分含义，少一个点、多一个点，或把上下行的点位写反，都会让“上行/下行”变成错误信息。常见原因是制作标识时照搬模板、未逐项核对点位，或按钮安装方向颠倒后盲文也跟着倒置。图中把“误”和“正”并排对比，就是提醒安装前要核对点位和方向，不能只凭视觉箭头判断。'
        }
      ]
    },
    {
      id: 'guide',
      name: '盲道',
      group: '科普',
      guide: true,
      cover: 'img/real/guide/40f7eae97cd90195489a6b3a21c28637.jpg',
      subtitle: '1 张实景图片 · 含示意图与详细科普',
      intro: '盲道是设在人行道、广场、公共建筑等场所的触觉行走引导设施，主要供视障人士通过脚底和盲杖感知方向与位置。它不是文字盲文，而是用连续的凸起纹样告诉人“往哪走”和“在哪里停”。\n\n盲道一般分为两类：条形凸起的是“行进盲道”，引导沿直线方向前进；圆点凸起的是“提示盲道”，提示停步、转弯、出入口、台阶或障碍物。两者通常连续衔接：行进盲道负责引路，提示盲道负责提醒，在路口、出入口或拐弯处需要提前通过提示盲道告知。\n\n我国《无障碍设计规范》GB 50763—2012 对盲道设置提出要求，盲道应连续、避开障碍物，并与出入口、楼梯、公交站等位置合理衔接。日常出行中不要占用、停车、摆摊或堆放物品在盲道上；遇到视障人士行走时，不突然阻挡、不随意拉动盲杖，必要时先询问再引导。',
      images: [
        'img/real/guide/40f7eae97cd90195489a6b3a21c28637.jpg'
      ],
      science: [
        {
          title: '行进盲道：条形凸起',
          text: '表面是一条条平行的长条凸起，表示“可以沿这个方向直行”。视障人士通过脚底或盲杖感知条纹方向，沿着它前进。'
        },
        {
          title: '提示盲道：圆点凸起',
          text: '表面是排列整齐的圆点凸起，表示“注意，前方需要停步、转弯或遇到出入口、台阶、障碍物”。它通常铺在路口、拐弯处、出入口、楼梯口等位置。'
        },
        {
          title: '为什么盲道多为黄色？',
          text: '黄色与常见的灰色、红色铺装在明暗和色差上更容易区分，既方便低视力者识别，也便于公众避让；盲道本身主要靠触觉发挥作用。'
        },
        {
          title: '盲道不是文字盲文',
          text: '盲文用 6 个点位组合表示文字；盲道用条形、圆点等连续凸起提示行走方向，两者不是一回事。'
        },
        {
          title: '日常出行怎么避让？',
          text: '不要占用盲道停车、摆摊或堆放物品；不要突然阻挡视障人士行进，不随意拉动盲杖；需要帮助时先询问，再按其意愿引导。'
        }
      ]
    },
    {
      id: 'medicine',
      name: '药品',
      group: '药品',
      cover: 'img/real/medicine/8e76c72cc31eee2250a13bc080dacd79.jpg',
      subtitle: '4 张实景图片',
      intro: '药品包装上的盲文，主要用于帮助视障人士识别药品名称或规格，降低拿错、误服的风险。',
      images: [
        'img/real/medicine/025ced5abba4eedda1d2b0cf1ca0c735.jpg',
        'img/real/medicine/63fca0b4bd59c97abeb613e8d56fb3c6.jpg',
        'img/real/medicine/8e76c72cc31eee2250a13bc080dacd79.jpg',
        'img/real/medicine/eeed25c67256545543f2240e127f5cb1.jpg'
      ]
    },
    {
      id: 'train',
      name: '高铁',
      group: '出行',
      cover: 'img/real/train/96a6152bba151dd0250d37759e34db1e.jpg',
      subtitle: '1 张实景图片',
      intro: '高铁车厢内的触摸平面布置图，用凸起线条和盲文标注车厢设施、卫生间、出入口及相邻车厢方向。',
      images: [
        'img/real/train/96a6152bba151dd0250d37759e34db1e.jpg'
      ]
    }
  ]
};
