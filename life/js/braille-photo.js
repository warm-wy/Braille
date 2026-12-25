/* 盲文拍照转汉字：本地盲文点位检测 + 盲文音节解码（纯前端，不上传图片）
 * 优先支持正对、清晰、单面、单行或短句的盲文卡片；输出盲文点位、拼音、汉字候选与朗读文本。
 */
(function (global) {
  'use strict';

  var SYL_MAP = null;
  var CHAR_CACHE = {};
  var PUNCT_TOKENS = [
    { text: '。', cells: [[5], [2, 3]] },
    { text: '，', cells: [[5]] },
    { text: '、', cells: [[4]] },
    { text: '；', cells: [[5, 6]] },
    { text: '？', cells: [[5], [3]] },
    { text: '！', cells: [[5, 6], [2]] },
    { text: '：', cells: [[3, 6]] }
  ];

  /* 常用词与生活场景词表：用于在盲文同音字中优先选出更合理的词 */
  var LEX_WORDS = (
    '北京 上海 广州 深圳 中国 国家 通用 盲文 盲道 盲人 视力 无障碍 触觉 标识 指示 方向 位置 服务 中心 公共 ' +
    '生活 场景 图片 手机 相机 拍摄 拍照 识别 校对 生成 结果 拼音 声母 韵母 声调 点位 空格 标点 数字 字母 大小写 大写 小写 ' +
    '学习 练习 测试 闯关 字典 知识 科普 实景 分享 发布 评论 收藏 点赞 主题 深色 浅色 语音 朗读 对应 翻译 转换 转成 汉字 文字 ' +
    '卡片 盲文卡片 盲文点字 盲文点位 汉字候选 识别结果 盲文拍照 拍照识别 拍照转盲文 盲文转汉字 盲文翻译 翻译成 输出 候选 ' +
    '电梯 安全 安全出口 出口 入口 紧急出口 紧急 通道 安全通道 楼梯 台阶 向上 向下 向左 向右 直行 停止 前进 按钮 开关 打开 关闭 ' +
    '楼层 消防 灭火器 呼叫 注意 注意安全 小心 小心台阶 地滑 碰头 禁止 禁止通行 请勿 吸烟 触摸 靠近 攀爬 入内 停留 堵塞 占用 乱扔 喧哗 ' +
    '安静 排队 让座 专座 爱心 座位 请坐 请进 请慢走 请稍等 请小心 请关门 请开门 请上楼 请下楼 请左转 请右转 请直行 请停下 请排队 ' +
    '请保持安静 请保管好 请按按钮 请按 按键 按 键 请把 把书 书放 放在 桌子上 桌子 椅子 然后 确认 谢谢 欢迎 欢迎光临 光临 ' +
    '你好 世界 请问 不客气 对不起 没关系 再见 早上好 晚上好 早上 一路平安 平安 春天 读书 我爱学习 我爱盲文 我爱北京 我爱中国 ' +
    '转汉字 汉字转盲文 转盲文 盲文转写 转写 盲文识别 识别盲文 ' +
    '希望 充满 阳光 温暖 美好 未来 但是 因为 所以 可以 没有 一个 这个 那个 什么 怎么 为什么 时候 已经 自己 大家 一起 一样 这样 那样 知道 觉得 应该 需要 可能 我们 你们 他们 她们 它们 每天 人人 平等 尊重 关爱 帮助 支持 理解 包容 共享 梦想 努力 坚持 勇敢 快乐 幸福 健康 成长 知识 力量 光明 爱心 视障 残疾人 社会 政府 法律 权利 教育 就业 医疗 康复 文化 体育 艺术 科技 信息 环境 城市 乡村 社区 家庭 学校 医院 公园 广场 道路 交通 出行 方便 快捷 舒适 干净 整洁 文明 和谐 美丽 精彩 丰富 多彩 活力 创新 发展 进步 成功 失败 困难 挑战 机遇 选择 决定 行动 改变 创造 发现 探索 工作 休息 娱乐 运动 旅行 美食 音乐 电影 书籍 故事 历史 传统 节日 春节 中秋 国庆 生日 礼物 祝福 感谢 感恩 抱歉 晚安 万事如意 心想事成 身体健康 工作顺利 阖家幸福 ' +
    '洗手间 卫生间 卫生 洗手 公交车 公交 地铁 地铁站 火车 汽车 自行车 车站 机场 医院 商店 超市 银行 学校 药品 ' +
    '今天 明天 昨天 时间 天气 晴天 雨天 开心 快乐 健康 幸福 家人 朋友 老师 学生 我们 你们 他们 阅读 书写 ' +
    '的 了 是 我 你 他 她 它 这 那 个 们 来 去 到 有 没 好 大 小 中 国 人 民 家 学 习 工 作 时 间 天 地 方 向 前 后 左 右 开 关 门 口 出 入 ' +
    '安 全 停 止 行 走 看 听 说 读 写 买 卖 吃 喝 水 火 车 站 路 桥 楼 房 屋 室 内 外 东 西 南 北 高 低 快 慢 新 旧 长 短 多 少 ' +
    '一 二 三 四 五 六 七 八 九 十 百 千 万 元 年 月 日 号 点 分 秒'
  ).split(/\s+/).filter(Boolean);
  var LEX = {};
  LEX_WORDS.forEach(function (w) { LEX[w] = true; });
  var WORD_BONUS = { 2: 55, 3: 90, 4: 125 };

  var COMMON_CHARS = (
    '的一是不了在人有我他这个们中来上大为和国地到以说时要就出会可也你对生能而子那得于着下自之年过发后作里用道行所然家种事成方多经么去法学如都同现当没动面起看定天分还进好小部其些主样理心她本前开但因只从想实日军者意无力它与长把机十民第公此已工使情明性知全三又关点正业外将两高间由问很最重并物手应战向头文体政美相见被利什二等产或新己制身果加西斯月话合回特代内信表化老给世位次度门任常先海通教儿原东声提立及比员解水名真论处走义各入几口认条平系气题活尔更别打女变四神总何电数安少报才结反受目太量再感建务做接必场件计管期市直德资命山金指克许统区保至队形社便空决治展马科司五基眼书非则听白却界达光放强即像难且权思王象完设式色路记南品住告类求据程北边死张该交规万取拉格望觉术领共确传师观清今切院让识候带导争运笑飞风步改收根干造言联持组每济车亲极林服快办议往元英士证近失转夫令准布始怎呢存未远叫台单影具罗字爱击流备兵连调深商算质团集百需价花党华城石级整府离况亚请技际约示复病息究线似官火断精满支视消越器容照须九增研写称企八功吗包片史委乎查轻易早曾除农找装广显吧阿李标谈吃图念六引历首医局突专费号尽另周较注语仅考落青随选列武红响虽推势参希古众构房半节土投某案黑维革划敌致陈律足态护七兴派孩验责营星够章音跟志底站严巴例防族供效续施留讲型料终答紧黄绝奇察母京段依批群项故按河米围江织害斗双境客纪采举杀攻父苏密低朝友诉止细愿千值仍男钱破网热助倒育属坐帝限船脸职速刻乐否刚威毛状率甚独球般普怕弹校苦创假久错承印晚兰试股拿脑预谁益阳若哪微尼继送急血惊伤素药适波夜省初喜卫源食险待述陆习置居劳财环排福纳欢雷警获模充负云停木游龙树疑层冷洲冲射略范竟句室异激汉村哈策演简卡罪判担州静退既衣您宗积余痛检差富灵协角占配征修皮挥胜降阶审沉坚善妈刘读啊超免压银买皇养伊怀执副乱抗犯追帮宣佛岁航优怪香著田铁控税左右份穿艺背阵草脚概恶块顿敢守酒岛托央户烈洋哥索胡款靠评版宝座释景顾弟登货互付伯慢欧换闻危忙核暗姐介坏讨丽良序升监临亮露永呼味野架域沙掉括舰鱼杂误湾吉减编楚肯测败屋跑梦散温困剑渐封救贵枪缺楼县尚毫移娘朋画班智亦耳恩短掌恐遗固席松秘谢鲁遇康虑幸均销钟诗藏赶剧票损忽巨炮旧端探湖录叶春乡附吸予礼港雨呀板庭妇归睛饭额含顺输摇招婚脱补谓督毒油疗旅泽材灭逐莫笔亡鲜词圣择寻厂睡博勒烟授诺伦岸奥唐卖俄炸载洛健堂旁宫喝借君禁阴园谋避抓荣姑孙逃牙束跳顶玉镇雪午练迫爷篇肉嘴馆遍凡础洞卷坦牛宁纸诸训私庄祖丝翻暴森塔默握戏隐熟骨访弱蒙歌店鬼软典欲伙遭盘爸扩盖弄雄稳忘亿刺拥徒姆杨齐赛趣曲刀床迎冰虚玩析窗醒妻透购替塞努休虎扬途侵刑绿兄迅套贸毕唯谷轮库迹尤竞街促延震弃甲伟麻川申缓潜闪售灯针哲络抵朱埃抱鼓植纯夏忍页杰筑折郑贝尊吴秀混臣雅振染盛怒舞圆搞狂措姓残秋培迷诚宽宇猛摆梅毁伸摩盟末乃悲拍丁赵硬麦蒋操耶阻订彩抽赞魔纷沿喊违妹浪汇币丰蓝殊献桌啦瓦莱援译夺汽烧距裁偏符勇触课敬哭懂墙召罚侠厅拜巧侧韩冒债曼融惯享戴童犹乘挂奖绍厚纵障讯涉彻刊丈爆乌役描洗玛患妙镜唱烦签仙彼弗症仿倾牌陷鸟轰咱菜闭奋庆撤泪茶疾缘播朗杜奶季丹狗尾仪偷奔珠虫驻孔宜艾桥淡翼恨繁寒伴叹旦愈潮粮缩罢聚径恰挑袋灰捕徐珍幕映裂泰隔启尖忠累炎暂估泛荒偿横拒忆孤鼻闹羊呆厉衡胞零穷舍码赫婆魂灾洪腿胆津俗辩胸晓劲贫仁偶辑邦恢赖圈摸仰润堆碰艇稍迟辆废净凶署壁御奉旋冬矿抬蛋晨伏吹鸡倍糊秦盾杯租骑乏隆诊奴摄丧污渡旗甘耐凭扎抢绪粗肩梁幻菲皆碎宙叔岩荡综爬荷悉蒂返井壮薄悄扫敏碍殖详迪矛霍允幅撒剩凯颗骂赏液番箱贴漫酸郎腰舒眉忧浮辛恋餐吓挺励辞艘键伍峰尺昨黎辈贯侦滑券崇扰宪绕趋慈乔阅汗枝拖墨胁插箭腊粉泥氏拔骗凤慧猪'
  ).split('');
  var CHAR_RANK = {};
  COMMON_CHARS.forEach(function (ch, i) { if (!(ch in CHAR_RANK)) CHAR_RANK[ch] = i; });

  function pointKey(pts) {
    return (pts || []).slice().sort(function (a, b) { return a - b; }).join(',');
  }

  function median(nums) {
    if (!nums || !nums.length) return 0;
    var arr = nums.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(arr.length / 2);
    return arr.length % 2 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
  }

  function percentile(nums, p) {
    if (!nums || !nums.length) return 0;
    var arr = nums.slice().sort(function (a, b) { return a - b; });
    var idx = Math.min(arr.length - 1, Math.max(0, Math.round((arr.length - 1) * p)));
    return arr[idx];
  }

  /* ================= 盲文解码 ================= */

  function buildSyllableMap() {
    if (SYL_MAP) return SYL_MAP;
    SYL_MAP = {};
    var S = global.Scheme;
    var p2c = global.PINYIN_TO_CHARS || {};
    if (!S || !S.syllableCells) return SYL_MAP;
    Object.keys(p2c).forEach(function (base) {
      for (var t = 1; t <= 5; t++) {
        try {
          var cells = S.syllableCells(base + t);
          var key = cells.map(function (c) { return pointKey(c.pts); }).join('|');
          var item = {
            base: base,
            tone: String(t),
            marked: S.toneMark ? S.toneMark(base + t) : (base + t),
            hasTone: cells.some(function (c) { return c.role === 'tone'; })
          };
          (SYL_MAP[key] = SYL_MAP[key] || []).push(item);
        } catch (e) {}
      }
    });
    return SYL_MAP;
  }

  function charsFor(base, tone) {
    var cacheKey = base + tone;
    if (CHAR_CACHE[cacheKey]) return CHAR_CACHE[cacheKey];
    var list = (global.PINYIN_TO_CHARS && global.PINYIN_TO_CHARS[base]) || [];
    var token = base + tone;
    var readings = global.PINYIN_CHAR_READINGS || {};
    var map = global.PINYIN_MAP || {};
    var out = list.filter(function (ch) {
      var arr = readings[ch];
      if (arr && arr.length) return arr.indexOf(token) !== -1;
      return map[ch] === token;
    });
    CHAR_CACHE[cacheKey] = out;
    return out;
  }

  function toneOfCell(pts) {
    var k = pointKey(pts);
    if (k === '1') return '1';
    if (k === '2') return '2';
    if (k === '3') return '3';
    if (k === '2,3') return '4';
    return '';
  }

  function mergedCharsFor(base, preferredTone) {
    var key = base + '*' + preferredTone;
    if (CHAR_CACHE[key]) return CHAR_CACHE[key];
    var out = [];
    var seen = {};
    var first = charsFor(base, preferredTone);
    var tones = [preferredTone];
    for (var t = 1; t <= 5; t++) if (String(t) !== preferredTone) tones.push(String(t));
    tones.forEach(function (tone) {
      var list = tone === preferredTone ? first : charsFor(base, tone);
      list.forEach(function (ch) {
        if (!seen[ch]) { seen[ch] = true; out.push(ch); }
      });
    });
    CHAR_CACHE[key] = out;
    return out;
  }

  function toneForChar(base, ch, fallback) {
    var token = null;
    var readings = (global.PINYIN_CHAR_READINGS || {})[ch];
    if (readings && readings.length) {
      var preferred = base + (fallback || '');
      if (readings.indexOf(preferred) !== -1) return fallback;
      for (var i = 0; i < readings.length; i++) {
        var r = readings[i];
        if (r.indexOf(base) === 0 && /^[1-5]$/.test(r.charAt(base.length))) return r.charAt(base.length);
      }
    }
    var map = global.PINYIN_MAP || {};
    var reading = map[ch];
    if (reading && reading.indexOf(base) === 0 && /^[1-5]$/.test(reading.charAt(base.length))) {
      return reading.charAt(base.length);
    }
    return fallback || '5';
  }

  function unigramScore(ch, idx) {
    var s = Math.max(0, 4 - idx * 0.4);
    if (ch in CHAR_RANK) s += Math.max(0, 4 - CHAR_RANK[ch] * 0.006);
    return s;
  }

  function phraseBonus(tail) {
    var b = 0;
    for (var L = 2; L <= 4 && L <= tail.length; L++) {
      var w = tail.slice(-L);
      if (LEX[w]) b += WORD_BONUS[L] || 60;
    }
    return b;
  }

  function engOf(pts) {
    var S = global.Scheme;
    if (!S || !S.ENGLISH) return '';
    var k = pointKey(pts);
    for (var l in S.ENGLISH) if (pointKey(S.ENGLISH[l]) === k) return l;
    return '';
  }

  function digitOf(pts) {
    var S = global.Scheme;
    if (!S || !S.DIGITS) return '';
    var k = pointKey(pts);
    for (var d in S.DIGITS) if (pointKey(S.DIGITS[d]) === k) return d;
    return '';
  }

  function decodeSegment(cells) {
    var S = global.Scheme;
    if (!S || !cells || !cells.length) return [];
    var map = buildSyllableMap();
    var n = cells.length;
    var keys = cells.map(pointKey);
    var buckets = [];
    for (var bi = 0; bi <= n; bi++) buckets.push([]);
    buckets[0].push({ score: 0, toks: [], tail: '' });
    var K = 1500;
    var digitSignKey = pointKey(S.DIGIT_SIGN || []);
    var upperKey = pointKey([6]);
    var lowerKey = pointKey([5, 6]);

    for (var pos = 0; pos < n; pos++) {
      var arr = buckets[pos];
      if (!arr.length) continue;
      arr.sort(function (a, b) { return b.score - a.score; });
      var states = arr.slice(0, K);
      for (var si = 0; si < states.length; si++) {
        var st = states[si];
        /* 汉字音节：1–3 方 */
        for (var len = 1; len <= 3 && pos + len <= n; len++) {
          var ms = map[keys.slice(pos, pos + len).join('|')];
          if (!ms) continue;
          for (var mi = 0; mi < ms.length; mi++) {
            var m = ms[mi];
            var explicitTone = '';
            if (!m.hasTone && pos + len < n) explicitTone = toneOfCell(cells[pos + len]);
            var cands = m.hasTone ? charsFor(m.base, m.tone) : ((pos + len === n) ? mergedCharsFor(m.base, m.tone) : charsFor(m.base, m.tone));
            for (var ci = 0; ci < cands.length; ci++) {
              var ch = cands[ci];
              var tail = (st.tail + ch).slice(-4);
              var delta = len * 15 + (len - 1) * 12 + 8 + (m.hasTone ? 4 : 0) + unigramScore(ch, ci) + phraseBonus(tail);
              var sylTok = {
                kind: 'syllable', base: m.base, tone: m.tone, marked: m.marked, hasTone: m.hasTone,
                chars: cands, chosen: ch, cells: cells.slice(pos, pos + len)
              };
              buckets[pos + len].push({ score: st.score + delta, toks: st.toks.concat([sylTok]), tail: tail });
            }
            if (explicitTone) {
              var tMarked = S.toneMark ? S.toneMark(m.base + explicitTone) : (m.base + explicitTone);
              var tCands = charsFor(m.base, explicitTone);
              if (tCands.length) {
                for (var ti = 0; ti < tCands.length; ti++) {
                  var tch = tCands[ti];
                  var tTail = (st.tail + tch).slice(-4);
                  var tDelta = (len + 1) * 15 + len * 12 + 10 + 4 + unigramScore(tch, ti) + phraseBonus(tTail);
                  var tTok = {
                    kind: 'syllable', base: m.base, tone: explicitTone, marked: tMarked, hasTone: true,
                    chars: tCands, chosen: tch, cells: cells.slice(pos, pos + len + 1)
                  };
                  buckets[pos + len + 1].push({ score: st.score + tDelta, toks: st.toks.concat([tTok]), tail: tTail });
                }
              }
            }
          }
        }
        /* 标点 */
        for (var pi = 0; pi < PUNCT_TOKENS.length; pi++) {
          var p = PUNCT_TOKENS[pi];
          var plen = p.cells.length;
          if (pos + plen > n) continue;
          var ok = true;
          for (var q = 0; q < plen; q++) {
            if (pointKey(p.cells[q]) !== keys[pos + q]) { ok = false; break; }
          }
          if (ok) {
            buckets[pos + plen].push({
              score: st.score + plen * 10 + 4,
              toks: st.toks.concat([{ kind: 'punct', text: p.text, cells: cells.slice(pos, pos + plen) }]),
              tail: ''
            });
          }
        }
        /* 数字：数字符 + 连续数字点位，允许在任意长度结束 */
        if (keys[pos] === digitSignKey) {
          var ds = '';
          for (var dj = pos + 1; dj < n; dj++) {
            var dg = digitOf(cells[dj]);
            if (!dg) break;
            ds += dg;
            var dlen = dj - pos + 1;
            var chopPen = (dj + 1 < n && digitOf(cells[dj + 1])) ? -25 : 0;
            buckets[dj + 1].push({
              score: st.score + dlen * 10 + 2 + chopPen,
              toks: st.toks.concat([{ kind: 'number', text: ds, cells: cells.slice(pos, dj + 1) }]),
              tail: ''
            });
          }
        }
        /* 字母：字母号 + 连续字母点位，允许在任意字母处结束 */
        var isUp = keys[pos] === upperKey;
        var isLo = keys[pos] === lowerKey;
        if ((isUp || isLo) && pos + 1 < n && engOf(cells[pos + 1])) {
          var lj = pos + 1;
          var upper = isUp;
          var txt = '';
          while (lj < n) {
            var k = keys[lj];
            if ((k === upperKey || k === lowerKey) && lj + 1 < n && engOf(cells[lj + 1])) {
              upper = k === upperKey;
              lj++;
              continue;
            }
            var letter = engOf(cells[lj]);
            if (!letter) break;
            txt += upper ? letter.toUpperCase() : letter;
            lj++;
            var llen = lj - pos;
            var lchop = (lj < n && engOf(cells[lj])) ? -35 : 0;
            buckets[lj].push({
              score: st.score + llen * 10 + 3 + lchop,
              toks: st.toks.concat([{ kind: 'letter', text: txt, cells: cells.slice(pos, lj) }]),
              tail: ''
            });
          }
        }
        /* 无法识别时的兜底 */
        buckets[pos + 1].push({
          score: st.score - 45,
          toks: st.toks.concat([{ kind: 'unknown', pts: cells[pos].slice(), cells: [cells[pos].slice()] }]),
          tail: ''
        });
      }
      buckets[pos] = [];
    }
    var finals = buckets[n];
    if (!finals.length) return [];
    finals.sort(function (a, b) { return b.score - a.score; });
    var best = finals[0].toks;
    best.forEach(function (t) {
      if (t.kind === 'syllable') {
        var at = t.chars.indexOf(t.chosen);
        if (at > 0) {
          t.chars = t.chars.slice();
          t.chars.splice(at, 1);
          t.chars.unshift(t.chosen);
        }
        if (!t.hasTone && t.chosen) {
          var realTone = toneForChar(t.base, t.chosen, t.tone);
          if (realTone && realTone !== t.tone) {
            t.tone = realTone;
            t.marked = S.toneMark ? S.toneMark(t.base + realTone) : (t.base + realTone);
          }
        }
      }
    });
    return best;
  }

  function decodeWords(words) {
    var tokens = [];
    (words || []).forEach(function (wordCells, wi) {
      if (wi > 0) tokens.push({ kind: 'space', text: ' ', cells: [] });
      var part = decodeSegment(wordCells);
      tokens = tokens.concat(part);
    });
    return tokens;
  }

  function tokenText(t) {
    if (!t) return '';
    if (t.kind === 'syllable') return t.chosen || (t.chars && t.chars[0]) || '';
    if (t.kind === 'punct' || t.kind === 'number' || t.kind === 'letter' || t.kind === 'space') return t.text || '';
    return '□';
  }

  function tokensText(tokens) {
    return (tokens || []).map(tokenText).join('');
  }

  function tokensPinyin(tokens) {
    var out = [];
    (tokens || []).forEach(function (t) {
      if (t.kind === 'syllable') out.push(t.marked);
      else if (t.kind === 'space') out.push(' ');
      else if (t.kind === 'number' || t.kind === 'letter' || t.kind === 'punct') out.push(t.text);
      else out.push('□');
    });
    return out.join(' ').replace(/\s+/g, ' ').replace(/\s+([，。！？；：、])/g, '$1').trim();
  }

  /* ================= 图像点位检测 ================= */

  function loadImage(blob) {
    return new Promise(function (resolve, reject) {
      var url = null;
      function fail(msg) {
        if (url) { try { URL.revokeObjectURL(url); } catch (e) {} }
        reject(new Error(msg || '无法读取图片'));
      }
      if (typeof createImageBitmap === 'function') {
        createImageBitmap(blob).then(function (bmp) {
          var c = document.createElement('canvas');
          c.width = bmp.width;
          c.height = bmp.height;
          var ctx = c.getContext('2d');
          if (!ctx) { fail('当前浏览器不支持 Canvas'); return; }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(bmp, 0, 0);
          try { bmp.close && bmp.close(); } catch (e) {}
          resolve(c);
        }).catch(function () { loadWithImg(); });
      } else {
        loadWithImg();
      }
      function loadWithImg() {
        url = URL.createObjectURL(blob);
        var img = new Image();
        img.onload = function () {
          var c = document.createElement('canvas');
          c.width = img.naturalWidth || img.width;
          c.height = img.naturalHeight || img.height;
          var ctx = c.getContext('2d');
          if (!ctx) { fail('当前浏览器不支持 Canvas'); return; }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0);
          try { URL.revokeObjectURL(url); url = null; } catch (e) {}
          resolve(c);
        };
        img.onerror = function () { fail('图片解码失败，请更换图片'); };
        img.src = url;
      }
    });
  }

  function grayFromCanvas(canvas) {
    var w = canvas.width;
    var h = canvas.height;
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    var data = ctx.getImageData(0, 0, w, h).data;
    var gray = new Uint8Array(w * h);
    for (var i = 0, p = 0; i < gray.length; i++, p += 4) {
      gray[i] = Math.round(data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114);
    }
    return { gray: gray, w: w, h: h };
  }

  function otsuThreshold(gray) {
    var hist = new Array(256);
    for (var i = 0; i < 256; i++) hist[i] = 0;
    for (var j = 0; j < gray.length; j++) hist[gray[j]]++;
    var total = gray.length;
    var sum = 0;
    for (var t = 0; t < 256; t++) sum += t * hist[t];
    var sumB = 0, wB = 0, maxVar = -1, threshold = 128;
    for (var k = 0; k < 256; k++) {
      wB += hist[k];
      if (!wB) continue;
      var wF = total - wB;
      if (!wF) break;
      sumB += k * hist[k];
      var mB = sumB / wB;
      var mF = (sum - sumB) / wF;
      var between = wB * wF * (mB - mF) * (mB - mF);
      if (between > maxVar) { maxVar = between; threshold = k; }
    }
    return threshold;
  }

  function makeMask(gray, w, h, mode) {
    var mask = new Uint8Array(w * h);
    var thr = otsuThreshold(gray);
    var darkCount = 0;
    for (var i = 0; i < gray.length; i++) if (gray[i] < thr) darkCount++;
    var invert = darkCount > gray.length * 0.5;
    if (mode === 'global') {
      for (var j = 0; j < gray.length; j++) {
        mask[j] = (invert ? gray[j] > thr : gray[j] < thr) ? 1 : 0;
      }
      return mask;
    }
    /* 局部自适应阈值：适合光照不均的清晰卡片 */
    var iw = w + 1;
    var integral = new Int32Array(iw * (h + 1));
    for (var y = 1; y <= h; y++) {
      var rowSum = 0;
      for (var x = 1; x <= w; x++) {
        rowSum += gray[(y - 1) * w + (x - 1)];
        integral[y * iw + x] = integral[(y - 1) * iw + x] + rowSum;
      }
    }
    var radius = Math.max(8, Math.round(Math.min(w, h) / 24));
    for (var yy = 0; yy < h; yy++) {
      var y0 = Math.max(0, yy - radius), y1 = Math.min(h - 1, yy + radius);
      for (var xx = 0; xx < w; xx++) {
        var x0 = Math.max(0, xx - radius), x1 = Math.min(w - 1, xx + radius);
        var area = (x1 - x0 + 1) * (y1 - y0 + 1);
        var sum = integral[(y1 + 1) * iw + (x1 + 1)] - integral[y0 * iw + (x1 + 1)] - integral[(y1 + 1) * iw + x0] + integral[y0 * iw + x0];
        var mean = sum / area;
        var g = gray[yy * w + xx];
        mask[yy * w + xx] = (invert ? (g > mean + 14) : (g < mean - 14)) ? 1 : 0;
      }
    }
    return mask;
  }

  function connectedComponents(mask, w, h) {
    var visited = new Uint8Array(w * h);
    var comps = [];
    var stack = new Int32Array(w * h);
    for (var start = 0; start < mask.length; start++) {
      if (!mask[start] || visited[start]) continue;
      var sp = 0;
      stack[sp++] = start;
      visited[start] = 1;
      var area = 0, sx = 0, sy = 0;
      var minX = w, maxX = 0, minY = h, maxY = 0;
      while (sp > 0) {
        var idx = stack[--sp];
        var x = idx % w;
        var y = (idx - x) / w;
        area++;
        sx += x; sy += y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        for (var dy = -1; dy <= 1; dy++) {
          var ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (var dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            var nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            var ni = ny * w + nx;
            if (mask[ni] && !visited[ni]) {
              visited[ni] = 1;
              stack[sp++] = ni;
            }
          }
        }
      }
      var bw = maxX - minX + 1;
      var bh = maxY - minY + 1;
      comps.push({
        area: area, sx: sx, sy: sy, bw: bw, bh: bh,
        cx: sx / area, cy: sy / area,
        fill: area / (bw * bh),
        touchBorder: minX <= 1 || minY <= 1 || maxX >= w - 2 || maxY >= h - 2
      });
    }
    return comps;
  }

  function filterDots(comps) {
    var cands = comps.filter(function (c) {
      if (c.touchBorder) return false;
      if (c.area < 4) return false;
      if (c.bw < 2 || c.bh < 2) return false;
      var ratio = c.bw / c.bh;
      if (ratio < 0.4 || ratio > 2.5) return false;
      if (c.fill < 0.32 || c.fill > 0.98) return false;
      return true;
    });
    if (cands.length < 2) return [];
    var medArea = median(cands.map(function (c) { return c.area; }));
    var medDim = median(cands.map(function (c) { return Math.max(c.bw, c.bh); }));
    var dots = cands.filter(function (c) {
      return c.area >= medArea * 0.28 && c.area <= medArea * 3.6 &&
        Math.max(c.bw, c.bh) >= medDim * 0.45 && Math.max(c.bw, c.bh) <= medDim * 2.2;
    });
    if (dots.length < 2) return [];
    return dots.map(function (c) {
      return { x: c.cx, y: c.cy, w: c.bw, h: c.bh, area: c.area, fill: c.fill };
    });
  }

  function clusterBy(items, getter, tol) {
    var sorted = items.slice().sort(function (a, b) { return getter(a) - getter(b); });
    var clusters = [];
    sorted.forEach(function (item) {
      var val = getter(item);
      var last = clusters[clusters.length - 1];
      if (!last || val - (last.sum / last.n) > tol) {
        clusters.push({ sum: val, n: 1, items: [item] });
      } else {
        last.sum += val;
        last.n++;
        last.items.push(item);
      }
    });
    clusters.forEach(function (c) { c.center = c.sum / c.n; });
    return clusters;
  }

  function nearestGridError(x, x0, cw, dx) {
    var best = Infinity;
    var k0 = Math.floor((x - x0) / cw);
    for (var k = k0 - 1; k <= k0 + 2; k++) {
      if (k < 0) continue;
      var e0 = Math.abs(x - (x0 + k * cw));
      if (e0 < best) best = e0;
      var e1 = Math.abs(x - (x0 + k * cw + dx));
      if (e1 < best) best = e1;
    }
    return best;
  }

  function linePhaseResidual(cols, x0, cw, dx) {
    var sum = 0;
    for (var i = 0; i < cols.length; i++) sum += nearestGridError(cols[i].center, x0, cw, dx);
    return sum;
  }

  function assignColumnToGrid(x, x0, cw, dx) {
    var best = { k: 0, col: 0, err: Infinity };
    var k0 = Math.floor((x - x0) / cw);
    for (var k = k0 - 1; k <= k0 + 2; k++) {
      if (k < 0) continue;
      var e0 = Math.abs(x - (x0 + k * cw));
      if (e0 < best.err) best = { k: k, col: 0, err: e0 };
      var e1 = Math.abs(x - (x0 + k * cw + dx));
      if (e1 < best.err) best = { k: k, col: 1, err: e1 };
    }
    return best;
  }

  function buildCellsForPhase(lineCols, top, dy, x0, cw, dx) {
    var cellMap = {};
    lineCols.forEach(function (col) {
      var g = assignColumnToGrid(col.center, x0, cw, dx);
      if (g.err > Math.max(dx, cw) * 0.55) return;
      if (!cellMap[g.k]) cellMap[g.k] = [];
      col.items.forEach(function (dot) {
        var row = Math.round((dot.y - top) / dy);
        if (row < 0) row = 0;
        if (row > 2) row = 2;
        var point = g.col === 0 ? row + 1 : row + 4;
        if (cellMap[g.k].indexOf(point) === -1) cellMap[g.k].push(point);
      });
    });
    var keys = Object.keys(cellMap).map(Number).filter(function (k) { return cellMap[k].length > 0; }).sort(function (a, b) { return a - b; });
    if (!keys.length) return [];
    return keys.map(function (k) {
      var pts = cellMap[k].slice().sort(function (a, b) { return a - b; });
      return { pts: pts, idx: k };
    });
  }

  function phaseDecodeScore(cells) {
    if (!cells || !cells.length) return -1000;
    var toks = decodeWords([cells.map(function (c) { return c.pts; })]);
    var score = 0;
    toks.forEach(function (t) {
      if (t.kind === 'unknown') score -= 40;
      else if (t.kind === 'syllable') score += 20 + (t.hasTone ? 4 : 0);
      else if (t.kind === 'punct' || t.kind === 'letter' || t.kind === 'number') score += 18;
    });
    return score;
  }

  function groupDotsToLines(dots) {
    if (!dots || dots.length < 2) return [];
    var d = median(dots.map(function (o) { return Math.max(o.w, o.h); })) || 6;
    var tol = Math.max(2, d * 0.68);
    var rowClusters = clusterBy(dots, function (o) { return o.y; }, tol);
    var colClusters = clusterBy(dots, function (o) { return o.x; }, tol);

    var rowDiffs = [];
    for (var i = 1; i < rowClusters.length; i++) {
      var rd = rowClusters[i].center - rowClusters[i - 1].center;
      if (rd > d * 0.8) rowDiffs.push(rd);
    }
    var dy = rowDiffs.length ? median(rowDiffs) : d * 2.1;
    if (dy < d * 1.05) dy = d * 1.6;

    var colDiffs = [];
    for (var j = 1; j < colClusters.length; j++) {
      var cd = colClusters[j].center - colClusters[j - 1].center;
      if (cd > d * 0.8) colDiffs.push(cd);
    }
    var dxObs = 0;
    if (colDiffs.length) {
      var minDiff = Math.min.apply(null, colDiffs);
      if (minDiff <= d * 2.7) dxObs = minDiff;
    }

    /* 每 3 行点阵组成一行盲文 */
    var textLines = [];
    rowClusters.forEach(function (rc) {
      var last = textLines[textLines.length - 1];
      if (!last || last.rows.length >= 3 || rc.center - last.rows[last.rows.length - 1].center > dy * 1.75) {
        textLines.push({ rows: [rc], dots: rc.items.slice() });
      } else {
        last.rows.push(rc);
        last.dots = last.dots.concat(rc.items);
      }
    });

    var lineInfos = textLines.map(function (line) {
      var cols = clusterBy(line.dots, function (o) { return o.x; }, tol);
      return { top: line.rows[0].center, dots: line.dots, cols: cols };
    }).filter(function (li) { return li.cols.length > 0; });
    if (!lineInfos.length) return [];

    /* 搜索最贴合所有列位置的方距 cw（兼容只出现右列或左列的盲文方） */
    var cwMin, cwMax, step;
    if (dxObs) {
      cwMin = dxObs * 2.0;
      cwMax = dxObs * 3.0;
    } else {
      cwMin = d * 3.2;
      cwMax = d * 7.5;
    }
    step = Math.max(0.25, (cwMax - cwMin) / 140);
    var bestCw = dxObs ? dxObs * 2.45 : d * 4.6;
    var bestDx = dxObs || bestCw * 0.42;
    var bestTotal = Infinity;
    for (var cw = cwMin; cw <= cwMax + 1e-6; cw += step) {
      var dx = dxObs || cw * 0.42;
      var total = 0;
      for (var li = 0; li < lineInfos.length; li++) {
        var info = lineInfos[li];
        var firstX = info.cols[0].center;
        var rLeft = linePhaseResidual(info.cols, firstX, cw, dx);
        var rRight = linePhaseResidual(info.cols, firstX - dx, cw, dx);
        var res = Math.min(rLeft, rRight);
        /* 轻微惩罚因方距过小造成的多余空方 */
        var cellsTry = buildCellsForPhase(info.cols, info.top, dy, rLeft <= rRight ? firstX : firstX - dx, cw, dx);
        if (cellsTry.length > 1) {
          var skips = 0;
          for (var ci = 1; ci < cellsTry.length; ci++) {
            if (cellsTry[ci].idx - cellsTry[ci - 1].idx > 1) skips++;
          }
          res += skips * dx * 0.35;
        }
        total += res;
      }
      if (total < bestTotal - 1e-6) {
        bestTotal = total;
        bestCw = cw;
        bestDx = dx;
      }
    }
    var cellPitch = bestCw;
    var dxFinal = dxObs || cellPitch * 0.42;

    return lineInfos.map(function (info) {
      var firstX = info.cols[0].center;
      var xLeft = firstX;
      var xRight = firstX - dxFinal;
      var rLeft = linePhaseResidual(info.cols, xLeft, cellPitch, dxFinal);
      var rRight = linePhaseResidual(info.cols, xRight, cellPitch, dxFinal);
      var cells;
      if (Math.abs(rLeft - rRight) < 0.8) {
        var cellsL = buildCellsForPhase(info.cols, info.top, dy, xLeft, cellPitch, dxFinal);
        var cellsR = buildCellsForPhase(info.cols, info.top, dy, xRight, cellPitch, dxFinal);
        if (info.cols.length === 1) {
          cells = phaseDecodeScore(cellsR) >= phaseDecodeScore(cellsL) ? cellsR : cellsL;
          if (phaseDecodeScore(cellsR) === phaseDecodeScore(cellsL)) cells = cellsR;
        } else {
          cells = phaseDecodeScore(cellsL) >= phaseDecodeScore(cellsR) ? cellsL : cellsR;
        }
      } else {
        cells = buildCellsForPhase(info.cols, info.top, dy, rLeft <= rRight ? xLeft : xRight, cellPitch, dxFinal);
      }
      var words = [];
      var word = [];
      var gaps = [];
      var allCells = [];
      var prevIdx = null;
      cells.forEach(function (cell) {
        var gapBefore = false;
        if (prevIdx != null && cell.idx - prevIdx > 1) gapBefore = true;
        prevIdx = cell.idx;
        if (gapBefore && word.length) {
          words.push(word);
          word = [];
        }
        word.push(cell.pts);
        allCells.push(cell.pts);
        gaps.push(gapBefore);
      });
      if (word.length) words.push(word);
      return { words: words, cells: allCells, gaps: gaps, dotCount: info.dots.length };
    }).filter(function (l) { return l.cells.length > 0; });
  }

  /* 局部配对法：适合有轻微透视、点距逐渐变化的真实盲文照片 */
  function groupDotsToLinesGreedy(dots) {
    if (!dots || dots.length < 2) return [];
    var d = median(dots.map(function (o) { return Math.max(o.w, o.h); })) || 6;
    var tol = Math.max(2, d * 0.68);
    var rowClusters = clusterBy(dots, function (o) { return o.y; }, tol);
    var colClusters = clusterBy(dots, function (o) { return o.x; }, tol);

    var rowDiffs = [];
    for (var i = 1; i < rowClusters.length; i++) {
      var rd = rowClusters[i].center - rowClusters[i - 1].center;
      if (rd > d * 0.8) rowDiffs.push(rd);
    }
    var dy = rowDiffs.length ? median(rowDiffs) : d * 2.1;
    if (dy < d * 1.05) dy = d * 1.6;

    var colDiffs = [];
    for (var j = 1; j < colClusters.length; j++) {
      var cd = colClusters[j].center - colClusters[j - 1].center;
      if (cd > d * 0.8) colDiffs.push(cd);
    }
    var medDiff = colDiffs.length ? median(colDiffs) : d * 3;
    var small = colDiffs.filter(function (x) { return x < medDiff * 1.38; });
    var smallMed = small.length ? median(small) : medDiff;
    var pairThr = smallMed * 1.38;
    var cellPitch = smallMed * 2.05;

    var textLines = [];
    rowClusters.forEach(function (rc) {
      var last = textLines[textLines.length - 1];
      if (!last || last.rows.length >= 3 || rc.center - last.rows[last.rows.length - 1].center > dy * 1.75) {
        textLines.push({ rows: [rc], dots: rc.items.slice() });
      } else {
        last.rows.push(rc);
        last.dots = last.dots.concat(rc.items);
      }
    });

    return textLines.map(function (line) {
      var top = line.rows[0].center;
      var cols = clusterBy(line.dots, function (o) { return o.x; }, tol);
      if (!cols.length) return null;
      var cells = [];
      var cur = null;
      cols.forEach(function (col) {
        if (!cur) {
          cur = { L: col, R: null, idx: 0 };
          cells.push(cur);
          return;
        }
        var prevX = cur.R ? cur.R.center : cur.L.center;
        var diff = col.center - prevX;
        if (!cur.R && diff < pairThr) {
          cur.R = col;
          return;
        }
        var edge = cur.R ? cur.R.center : cur.L.center;
        var gapDist = col.center - edge;
        var blank = cur.R ? (gapDist > cellPitch * 1.25) : (gapDist > cellPitch * 1.55);
        cur = { L: col, R: null, idx: cells[cells.length - 1].idx + (blank ? 2 : 1) };
        cells.push(cur);
      });
      var words = [];
      var word = [];
      var gaps = [];
      var allCells = [];
      var prevIdx = null;
      cells.forEach(function (cell) {
        var pts = [];
        if (cell.L) {
          cell.L.items.forEach(function (dot) {
            var row = Math.round((dot.y - top) / dy);
            if (row < 0) row = 0;
            if (row > 2) row = 2;
            var p = row + 1;
            if (pts.indexOf(p) === -1) pts.push(p);
          });
        }
        if (cell.R) {
          cell.R.items.forEach(function (dot) {
            var row = Math.round((dot.y - top) / dy);
            if (row < 0) row = 0;
            if (row > 2) row = 2;
            var p = row + 4;
            if (pts.indexOf(p) === -1) pts.push(p);
          });
        }
        if (!pts.length) return;
        pts.sort(function (a, b) { return a - b; });
        var gapBefore = false;
        if (prevIdx != null && cell.idx - prevIdx > 1) gapBefore = true;
        prevIdx = cell.idx;
        if (gapBefore && word.length) {
          words.push(word);
          word = [];
        }
        word.push(pts);
        allCells.push(pts);
        gaps.push(gapBefore);
      });
      if (word.length) words.push(word);
      if (!allCells.length) return null;
      return { words: words, cells: allCells, gaps: gaps, dotCount: line.dots.length };
    }).filter(Boolean);
  }

  function evaluateGrouping(lines) {
    if (!lines || !lines.length) return -1e9;
    var score = 0;
    lines.forEach(function (line) {
      var toks = decodeWords(line.words);
      var text = tokensText(toks);
      toks.forEach(function (t) {
        if (t.kind === 'unknown') score -= 40;
        else if (t.kind !== 'space') score += 12 + (t.hasTone ? 3 : 0);
      });
      var clean = text.replace(/[\s□]/g, '');
      for (var L = 2; L <= 4; L++) {
        for (var i = 0; i + L <= clean.length; i++) {
          if (LEX[clean.substr(i, L)]) score += WORD_BONUS[L] || 60;
        }
      }
    });
    return score;
  }

  function detectBrailleDots(canvas) {
    var data = grayFromCanvas(canvas);
    var modes = ['global', 'adaptive'];
    var best = null;
    for (var mi = 0; mi < modes.length; mi++) {
      var mask = makeMask(data.gray, data.w, data.h, modes[mi]);
      var comps = connectedComponents(mask, data.w, data.h);
      var dots = filterDots(comps);
      if (dots.length < 2) continue;
      var linesA = groupDotsToLines(dots);
      var linesB = groupDotsToLinesGreedy(dots);
      var scoreA = evaluateGrouping(linesA);
      var scoreB = evaluateGrouping(linesB);
      var useGreedy = scoreB > scoreA + 5;
      var lines = useGreedy ? linesB : linesA;
      if (!lines.length) continue;
      var cellCount = lines.reduce(function (n, l) { return n + l.cells.length; }, 0);
      if (!cellCount) continue;
      var candidate = { dots: dots, lines: lines, mode: modes[mi], cellCount: cellCount };
      if (!best || candidate.cellCount > best.cellCount) best = candidate;
      if (modes[mi] === 'global' && cellCount >= 2) break;
    }
    return best;
  }

  function recognize(blob, options) {
    options = options || {};
    var onProgress = typeof options.onProgress === 'function' ? options.onProgress : function () {};
    return loadImage(blob).then(function (canvas) {
      onProgress(35, '正在定位盲文凸点…');
      return new Promise(function (resolve) { setTimeout(function () { resolve(canvas); }, 20); });
    }).then(function (canvas) {
      var detected = detectBrailleDots(canvas);
      if (!detected) {
        throw new Error('未检测到清晰的盲文点位。请使用正对、清晰、单色对比明显的盲文卡片，或先用「裁剪 / 旋转 / 透视」校正图片。');
      }
      onProgress(68, '已定位 ' + detected.dots.length + ' 个盲文凸点，正在组合盲文方…');
      var lines = [];
      var flatCells = [];
      var flatGaps = [];
      var allTokens = [];
      var recognizedCellCount = 0;
      detected.lines.forEach(function (line, li) {
        var tokens = decodeWords(line.words);
        var text = tokensText(tokens);
        var pinyin = tokensPinyin(tokens);
        line.words.forEach(function (w) {
          w.forEach(function (pts, idx) {
            flatCells.push(pts);
            flatGaps.push(idx === 0 && flatCells.length > 1);
          });
        });
        tokens.forEach(function (t) {
          if (t.kind !== 'space' && t.kind !== 'unknown') recognizedCellCount += (t.cells || []).length;
        });
        lines.push({
          cells: line.cells, gaps: line.gaps, words: line.words,
          tokens: tokens, text: text, pinyin: pinyin, dotCount: line.dotCount
        });
        allTokens = allTokens.concat(tokens);
      });
      onProgress(92, '正在匹配拼音与汉字候选…');
      var usedDots = detected.lines.reduce(function (n, l) { return n + l.dotCount; }, 0);
      var dotQuality = median(detected.dots.map(function (o) { return Math.min(1, o.fill / 0.72); }));
      var coverage = Math.min(1, recognizedCellCount / Math.max(1, detected.cellCount));
      var confidence = Math.round(Math.max(45, Math.min(98, (0.35 * coverage + 0.35 * Math.min(1, usedDots / detected.dots.length) + 0.3 * dotQuality) * 100)));
      var warnings = [];
      if (coverage < 1) warnings.push('部分盲文方未能解码为常见音节，已用「□」标记，请核对原图点位。');
      if (lines.length > 1) warnings.push('检测到 ' + lines.length + ' 行盲文，已按从上到下顺序分行输出。');
      if (detected.mode === 'adaptive') warnings.push('图片光照略不均匀，已使用局部对比度增强识别。');
      var textOut = lines.map(function (l) { return l.text; }).join('\n');
      var pinyinOut = lines.map(function (l) { return l.pinyin; }).join('\n');
      onProgress(100, '盲文识别完成');
      return {
        ok: true,
        engine: 'local-braille-dots',
        lines: lines,
        tokens: allTokens,
        cells: flatCells,
        gaps: flatGaps,
        cellCount: flatCells.length,
        text: textOut,
        pinyin: pinyinOut,
        confidence: confidence,
        warnings: warnings,
        metrics: { dots: detected.dots.length, cells: detected.cellCount, lines: lines.length, groupMode: detected.groupMode, scoreA: detected.scoreA, scoreB: detected.scoreB }
      };
    });
  }

  global.BraillePhoto = {
    recognize: recognize,
    decodeWords: decodeWords,
    decodeSegment: decodeSegment,
    tokenText: tokenText,
    tokensText: tokensText,
    tokensPinyin: tokensPinyin,
    toneForChar: toneForChar,
    _groupDotsToLines: groupDotsToLines
  };
})(window);
