const $ = s => document.querySelector(s),
  id = s => $('#' + s);
const words = ['Game setup|Game mode|vs AI|Local|Online|Difficulty|Easy|Medium|Impossible|Player names|Best of|First player’s mark||New game|You|Computer|Player 1|Player 2|Turn|Draw|wins|Next round|Rematch|Match history|No rounds yet|Round|||Theme|Private room|Create|Join|Invite link or code|Password (optional)|Preview only. Connecting two devices requires Firebase setup. Do not enter a real password.|Series winner|Rounds played|Square|Close|Start a new game and reset the score?', 'খেলার সেটিংস|খেলার ধরন|এআই|লোকাল|অনলাইন|কঠিনতার স্তর|সহজ|মাঝারি|অসম্ভব|খেলোয়াড়ের নাম|বেস্ট অব|প্রথম খেলোয়াড়ের চিহ্ন||নতুন খেলা|তুমি|কম্পিউটার|খেলোয়াড় ১|খেলোয়াড় ২|চাল|ড্র|জয়ী|পরের রাউন্ড|আবার খেলো|খেলার ইতিহাস|এখনও খেলা হয়নি|রাউন্ড|||থিম|ব্যক্তিগত রুম|তৈরি করো|যোগ দাও|লিংক বা কোড|পাসওয়ার্ড (ঐচ্ছিক)|এটি প্রিভিউ। দুই ডিভাইসে খেলতে Firebase সংযোগ লাগবে। আসল পাসওয়ার্ড দিও না।|সিরিজ জয়ী|মোট রাউন্ড|ঘর|বন্ধ করো|স্কোর মুছে নতুন খেলা শুরু করবে?', 'Настройки|Режим игры|С ИИ|Вдвоём|Онлайн|Сложность|Легко|Средне|Эксперт|Имена игроков|Серия из|Знак первого игрока||Новая игра|Вы|Компьютер|Игрок 1|Игрок 2|Ход|Ничья|Победа|Далее|Реванш|История игр|Игр пока нет|Раунд|||Тема|Закрытая комната|Создать|Войти|Ссылка или код|Пароль (необязательно)|Предпросмотр. Для игры на двух устройствах нужно подключить Firebase. Не вводите настоящий пароль.|Победитель серии|Сыграно раундов|Клетка|Закрыть|Начать заново и сбросить счёт?'].map(x => x.split('|'));
const get = (k, f) => {
    try {
      return JSON.parse(localStorage.getItem('xo2' + k)) ?? f;
    } catch {
      return f;
    }
  },
  save = (k, v) => {
    try {
      localStorage.setItem('xo2' + k, JSON.stringify(v));
    } catch {}
  };
let lang = get('lang', 0),
  t = i => words[lang][i],
  stats = get('stats', {
    log: [],
    counts: [0, 0, 0]
  }),
  draft = {
    mode: 0,
    level: 1,
    length: 0,
    side: 0,
    action: 0
  },
  marks = ['X', 'O'],
  game,
  board,
  score,
  turn,
  result,
  line,
  timer;
function setup() {
  document.documentElement.lang = ['en', 'bn', 'ru'][lang];
  id('lang').value = lang;
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(+e.dataset.t));
  for (let [k, items] of Object.entries({
    mode: [2, 3, 4].map(t),
    level: [6, 7, 8].map(t),
    length: [3, 5, 7],
    side: marks,
    action: [30, 31].map(t)
  })) {
    id(k).replaceChildren(...items.map((v, i) => {
      let b = document.createElement('button');
      b.textContent = v;
      b.className = draft[k] === i ? 'on' : '';
      b.setAttribute('aria-pressed', draft[k] === i);
      b.onclick = () => {
        draft[k] = i;
        setup();
        id(k).children[i].focus();
      };
      return b;
    }));
  }
  let online = draft.mode === 2;
  id('ai').hidden = draft.mode !== 0;
  id('online').hidden = !online;
  id('second').hidden = draft.mode !== 1;
  id('first').placeholder = t(draft.mode === 1 ? 16 : 14);
  id('second').placeholder = t(17);
  id('code').hidden = !draft.action;
  id('code').placeholder = t(32);
  id('pass').placeholder = t(33);
  id('start').disabled = online;
  id('start').textContent = t(online ? 30 + draft.action : 13);
  rooms.setupPanel();
  for (let [k, i] of [['theme', 28], ['hist', 23], ['close', 38]]) id(k).title = id(k).ariaLabel = t(i);
}
// Board evaluation and minimax
const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const win = a => lines.find(l => a[l[0]] != null && l.every(i => a[i] === a[l[0]])),
  empty = a => a.flatMap((v, i) => v == null ? [i] : []);
function best(a, p) {
  if (win(a)) return [-10 - empty(a).length];
  let free = empty(a);
  if (!free.length) return [0];
  let ans = [-100];
  for (let i of free) {
    a[i] = p;
    let value = -best(a, 1 - p)[0];
    a[i] = null;
    if (value > ans[0]) ans = [value, i];
  }
  return ans;
}
function names() {
  let n = [game.first || t(game.mode ? 16 : 14), game.mode ? game.second || t(17) : t(15)];
  return game.side ? n.reverse() : n;
}
const seriesLimit = () => 3 + 2 * game.length;
function finished() {
  const [x, o, draws] = score;
  const left = seriesLimit() - x - o - draws;
  return left <= 0 || Math.abs(x - o) > left;
}
function seriesResult(players) {
  if (score[0] === score[1]) return ['Series draw', 'সিরিজ ড্র', 'Ничья в серии'][lang];
  return t(35) + ' · ' + players[score[0] > score[1] ? 0 : 1];
}
const round = () => score.reduce((a, b) => a + b, 0) + (result === null ? 1 : 0),
  cpu = () => !game.mode && turn !== game.side;
// Series and alternating first moves
function begin() {
  clearTimeout(timer);
  game = {
    ...draft,
    first: id('first').value.trim(),
    second: id('second').value.trim()
  };
  score = [0, 0, 0];
  reset();
}
function reset() {
  board = Array(9).fill(null);
  result = null;
  line = null;
  turn = (game.side + round() - 1) % 2;
  render();
  think();
}
function think() {
  if (result !== null || !cpu()) return;
  timer = setTimeout(() => {
    let e = empty(board),
      random = () => e[Math.floor(Math.random() * e.length)];
    move(game.level === 0 || game.level === 1 && Math.random() < .42 || e.length === 9 ? random() : best(board, turn)[1]);
  }, 390);
}
function move(i) {
  if (result !== null || board[i] != null) return;
  board[i] = turn;
  line = win(board);
  if (line || !empty(board).length) {
    result = line ? turn : 2;
    score[result]++;
    stats.counts[result]++;
    stats.log.unshift({
      names: names(),
      result,
      mode: game.mode,
      date: Date.now()
    });
    stats.log = stats.log.slice(0, 60);
    save('stats', stats);
    if (line && !cpu() && !matchMedia('(prefers-reduced-motion: reduce)').matches) celebrate();
  } else turn = 1 - turn;
  render();
  think();
}
function celebrate() {
  for (let i = 0; i < 42; i++) {
    let p = document.createElement('span');
    p.className = 'piece';
    p.style.cssText = 'left:' + Math.random() * 98 + '%;width:7px;height:12px;background:' + ['#ff86b9', '#65afff', '#ffca68'][i % 3];
    document.body.append(p);
    p.animate([{
      transform: 'rotate(0)'
    }, {
      transform: 'translateY(104vh) rotate(620deg)'
    }], {
      duration: 1300 + Math.random() * 1100,
      delay: Math.random() * 300
    }).onfinish = () => p.remove();
  }
}
// Scores, board and winning line
function render() {
  let n = names(),
    m = marks,
    done = result !== null;
  $('.scores').replaceChildren(...[0, 2, 1].map(i => {
    let d = document.createElement('div');
    d.className = ['x', 'o', ''][i] + (i === (done ? result : turn) ? ' active' : '');
    let s = document.createElement('span'),
      b = document.createElement('b');
    s.textContent = i === 2 ? t(19) : m[i] + '  ' + n[i];
    if (game.mode === 2) rooms.presence(i, s);
    b.textContent = score[i];
    d.append(s, b);
    return d;
  }));
  const status = id('turn');
  if (!done) status.textContent = t(18) + ' · ' + n[turn];
  else if (finished()) status.textContent = seriesResult(n);
  else if (result === 2) status.textContent = t(19);
  else status.textContent = lang === 0 ? n[result] + ' wins!' : t(20) + ' · ' + n[result];
  id('round').textContent = t(25) + ' ' + round() + ' · ' + t(10) + ' ' + seriesLimit();
  id('next').hidden = !done;
  id('next').textContent = t(finished() ? 22 : 21);
  let grid = id('board');
  if (!grid.children.length) for (let i = 0; i < 9; i++) {
    let b = document.createElement('button');
    b.className = 'cell';
    b.onclick = () => {
      if (game.mode === 2) rooms.play(i);
      else if (!cpu()) move(i);
    };
    grid.append(b);
  }
  grid.querySelector('i')?.remove();
  board.forEach((v, i) => {
    let b = grid.children[i];
    b.ariaLabel = t(37) + ' ' + (i + 1) + ' ' + (m[v] || '');
    b.setAttribute('aria-disabled', done || cpu() || v !== null);
    if (v === null) b.replaceChildren();else if (!b.children.length) {
      let s = document.createElement('span');
      s.className = 'mark ' + (v ? 'o' : 'x') + (v ? ' ring' : ' cross');
      b.append(s);
    }
  });
  if (line) {
    let i = document.createElement('i'),
      a = line[0],
      z = line[2],
      dx = z % 3 - a % 3,
      dy = Math.floor(z / 3) - Math.floor(a / 3),
      r = Math.atan2(dy, dx);
    i.className = result ? 'o' : 'x';
    i.style.cssText = 'left:' + (15.8 + a % 3 * 34.2 - 10 * Math.cos(r)) + '%;top:calc(' + (15.8 + Math.floor(a / 3) * 34.2 - 10 * Math.sin(r)) + '% - 2px);width:' + (Math.hypot(dx, dy) * 34.2 + 20) + '%;transform:rotate(' + r + 'rad)';
    grid.append(i);
  }
}
id('next').onclick = () => {
  if (game.mode === 2) return rooms.next();
  if (finished()) score = [0, 0, 0];
  reset();
};
id('start').onclick = () => {
  if (rooms.busy()) return;
  if ((board.some(v => v !== null) || score.some(Boolean)) && !finished() && !confirm(t(39))) return;
  if (draft.mode === 2) return rooms.enter();
  begin();
  id('board').scrollIntoView({
    block: 'nearest'
  });
};
id('lang').onchange = e => {
  lang = +e.target.value;
  save('lang', lang);
  render();
  setup();
};
function theme(light) {
  document.body.classList.toggle('light', light);
  id('theme').setAttribute('aria-pressed',String(light));
  save('light', light);
}
id('theme').onclick = () => theme(!document.body.classList.contains('light'));
id('hist').onclick = () => {
  let c = stats.counts;
  id('total').textContent = t(36) + ' ' + c.reduce((x, y) => x + y) + '  ·  X ' + c[0] + '  ·  O ' + c[1] + '  ·  ' + t(19) + ' ' + c[2];
  id('past').replaceChildren(...stats.log.map(r => {
    let p = document.createElement('p');
    p.textContent = r.names.join(' vs ') + ' · ' + (r.result === 2 ? t(19) : '🏆 ' + r.names[r.result]) + ' · ' + new Date(r.date).toLocaleString(document.documentElement.lang);
    return p;
  }));
  if (!stats.log.length) id('past').textContent = t(24);
  id('history').showModal();
};
id('close').onclick = () => id('history').close();
theme(get('light', false));
setup();
begin();

rooms.init();
