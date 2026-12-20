import { picker, vocabulary, productHelper, normalizeFields, fieldNames } from './explore.js';
// ノート: 一覧・検索・豆の詳細・豆の入力・感想の追記
import { h, extLink, safeUrl, confirmDialog, actionSheet, toast, guarded } from '../ui.js';
import {
  beanTitle, formatDate, tastingDate, todayLocal, dateFromInput, makeBean, makeTasting, updateBean, hasMinimum, isBlank,
  beanSearchText, parseDate, formatDateShort,
} from '../model.js';
import { COUNTRIES, VARIETIES, PROCESSES, getCountry, getVariety, getProcess, normKey, articleTitle } from '../knowledge.js';
import { sortedBeans, comparisonCandidates, homeSuggestion } from '../related.js';
import { illust } from '../illust.js';
import { beanCard, bookmarkButton, kindHref, enc, sortTastings, usageCounts, storeLink, infoTag } from './common.js';

const session = { q: '', country: '', variety: '', process: '', limit: 40 };

// ───────── ホーム ─────────
export function home(ctx) {
  const { repo } = ctx;
  const root = h('div');
  const listBox = h('div', { 'aria-live': 'polite' });

  const head = h('div', { class: 'stack' },
    h('a', { class: 'btn btn-primary btn-block', href: '#/new', text: '+ Add coffee · ＋ 豆を記録' }));
  root.append(head);

  if (repo.beans.size === 0) {
    root.append(h('div', { class: 'card', style: 'margin-top:16px' },
      h('div', { class: 'illust-row' }, illust('cup', { size: 96, cls: 'illust-hero' }), illust('beans', { size: 56 })),
      h('h2', { style: 'margin-top:0', text: 'Start here · ここから始めます' }),
      h('p', { text: 'Add your first coffee or import an Excel file. · まだ記録がありません。飲んだ豆をひとつ記録するか、これまでのExcelを取り込めます。' }),
      h('a', { class: 'btn btn-block', href: '#/import', text: 'Import Excel · Excel（コーヒー探究.xlsx）から取り込む' }),
      h('a', { class: 'btn btn-quiet btn-block', href: '#/settings', text: 'Restore backup · バックアップから復元する' })));
    return { title: 'Notes · ノート', tab: 'note', node: root };
  }

  const sgBox = h('div');
  const showSuggestion = (reroll) => {
    const prev = readLastSuggestion();
    const sg = homeSuggestion(repo, { exclude: prev });
    sgBox.replaceChildren();
    if (!sg) return;
    saveLastSuggestion(sg.key);
    sgBox.append(suggestionCard(ctx, sg, () => showSuggestion(true)));
    if (reroll) sgBox.querySelector('.suggest')?.focus();
  };
  showSuggestion(false);
  root.append(sgBox);

  // 検索と絞り込み
  const input = h('input', { type: 'search', id: 'q', placeholder: 'Name, shop, origin or notes · 豆名・店・国・感想で探す', value: session.q, 'aria-label': 'Search · 検索', enterkeyhint: 'search', autocomplete: 'off' });
  const used = usageCounts(repo);
  const sel = (key, label, kind, ids) => h('label', { class: 'field' }, h('span', { class: 'lab', text: label }),
    h('select', { onChange: (e) => { session[key] = e.target.value; session.limit = 40; paint(); } },
      h('option', { value: '', text: 'All · すべて' }),
      ids.map((id) => h('option', { value: id, selected: session[key] === id, text: `${articleTitle(kind, id)}（${used[kind].get(id)}）` }))));
  const filters = h('details', { class: 'section', open: !!(session.country || session.variety || session.process) },
    h('summary', { text: 'Filters · 絞り込み' }),
    sel('country', 'Origin · 生産国', 'country', [...used.country.keys()].sort((a, b) => articleTitle('country', a).localeCompare(articleTitle('country', b), 'ja'))),
    sel('variety', 'Variety · 品種', 'variety', [...used.variety.keys()].sort((a, b) => articleTitle('variety', a).localeCompare(articleTitle('variety', b), 'ja'))),
    sel('process', 'Processing · 精製', 'process', [...used.process.keys()].sort((a, b) => articleTitle('process', a).localeCompare(articleTitle('process', b), 'ja'))));
  root.append(h('div', { style: 'margin-top:14px' }, input, filters), listBox);

  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { session.q = input.value; session.limit = 40; paint(); }, 150); });

  function matches(b) {
    const n = b.norm || {};
    if (session.country && !n.countryIds?.includes(session.country)) return false;
    if (session.variety && !(n.varietyIds || []).includes(session.variety)) return false;
    if (session.process && !(n.processIds || []).includes(session.process)) return false;
    const q = normKey(session.q);
    if (!q) return true;
    const extra = [...n.countryIds.map(id => getCountry(id)?.name), ...(n.varietyIds || []).map((v) => getVariety(v)?.name), ...(n.processIds || []).map((p) => getProcess(p)?.name)].join(' ');
    return normKey(beanSearchText(b, repo.tastingsOf(b.id)) + ' ' + extra).includes(q);
  }

  function paint() {
    const all = sortedBeans(repo).filter(matches);
    listBox.replaceChildren();
    const filtered = session.q || session.country || session.variety || session.process;
    listBox.append(h('p', { class: 'small muted', style: 'margin:12px 0 0', text: filtered ? `Matches ${all.length} / ${repo.beans.size} · ${all.length}件が見つかりました（全${repo.beans.size}件）` : `Coffees · 記録した豆 ${repo.beans.size}件` }));
    if (!all.length) listBox.append(h('div', { class: 'empty', text: 'No matching entries. · 該当する記録がありません。' }));
    for (const b of all.slice(0, session.limit)) listBox.append(beanCard(repo, b));
    if (all.length > session.limit) listBox.append(h('div', { class: 'pager' }, h('button', { class: 'btn btn-quiet', type: 'button', text: `Show more · さらに表示（残り${all.length - session.limit}件）`, onClick: () => { session.limit += 40; paint(); } })));
  }
  paint();
  return { title: 'Notes · ノート', tab: 'note', node: root };
}

const LAST_KEY = 'tankyu:lastSuggestion';
function readLastSuggestion() { try { return sessionStorage.getItem(LAST_KEY) || undefined; } catch { return undefined; } }
function saveLastSuggestion(key) { try { sessionStorage.setItem(LAST_KEY, key); } catch { /* 任意 */ } }

function suggestionCard(ctx, sg, onReroll) {
  const title = beanTitle(sg.bean);
  const box = h('div', { class: 'suggest has-illust', tabindex: '-1' }, illust('bean', { size: 44, cls: 'illust-corner' }), h('div', { class: 'lab', text: 'From this cup · この一杯から' }));
  const taste = (bean, label) => h('a', { class: 'small', style: 'display:inline-block;min-height:44px;line-height:44px', href: `#/bean/${enc(bean.id)}/taste`, text: label });
  if (sg.type === 'compare') {
    const c = sg.cand;
    box.append(
      h('p', { style: 'margin:4px 0' }, `Compare these coffees · 「${title}」と「${beanTitle(c.other)}」を比べてみる`),
      h('p', { class: 'small muted', style: 'margin:0', text: `Why · 理由: ${c.reason}（${c.basis}）` }),
      h('a', { class: 'btn btn-block', href: `#/compare?a=${enc(sg.bean.id)}&b=${enc(c.other.id)}&reason=${enc(c.reason)}&theme=${enc(c.themeId || '')}`, text: 'Read side by side · 2つを並べて読む' }),
      h('div', { class: 'row' }, taste(sg.bean, `Add a note · 「${title}」に感想を追記`), taste(c.other, `Add a note · 「${beanTitle(c.other)}」に感想を追記`)));
  } else {
    box.append(
      h('p', { style: 'margin:4px 0' }, `Explore · 「${title}」から: ${sg.text}`),
      h('p', { class: 'small muted', style: 'margin:0', text: `Why · 理由: ${sg.basis}` }),
      h('a', { class: 'btn btn-block', href: kindHref(sg.kind, sg.id), text: sg.kind === 'theme' ? 'Read the guide · 事典で読む' : 'Read the guide · 事典で読む' }),
      sg.kind === 'theme' ? null : h('div', { class: 'row' }, taste(sg.bean, `Add a note · 「${title}」に感想を追記`)));
  }
  box.append(h('button', { class: 'btn btn-quiet btn-small', type: 'button', style: 'margin-top:4px', text: 'More ideas · ↻ ほかの提案', onClick: onReroll }));
  return box;
}

// ───────── 豆の詳細 ─────────
export function beanDetail(ctx, { id }) {
  const { repo } = ctx;
  const b = repo.beans.get(id);
  if (!b) return notFound('Coffee not found. It may have been deleted. · この豆の記録が見つかりません。削除されたかもしれません。');
  const n = b.norm || {};
  const tastings = sortTastings(repo.tastingsOf(b.id));

  const root = h('div');
  root.append(h('h1', { text: beanTitle(b) }));
  const sub = [];
  if (!isBlank(b.store)) sub.push(h('span', {}, 'Shop · 店: ', storeLink(b.store)));
  root.append(h('p', { class: 'muted', style: 'margin:0' }, sub));

  // 国・品種・精製（事典へのリンク。原文はそのまま下に残す）
  const chips = h('div', { class: 'chips' });
  for (const id of n.countryIds) chips.append(h('a', { class: 'chip', href: kindHref('country', id), text: articleTitle('country', id) }));
  for (const v of n.varietyIds || []) chips.append(h('a', { class: 'chip', href: kindHref('variety', v), text: `Variety · 品種: ${getVariety(v).name}` }));
  for (const p of n.processIds || []) chips.append(h('a', { class: 'chip', href: kindHref('process', p), text: `Process · 精製: ${getProcess(p).name}` }));
  if (chips.children.length) root.append(chips);

  root.append(h('div', { class: 'row', style: 'margin:8px 0' },
    bookmarkButton(ctx, { kind: 'bean', targetId: b.id, source: { kind: 'bean', id: b.id, label: `豆「${beanTitle(b)}」のページ` } }),
    h('a', { class: 'btn btn-quiet btn-small', href: `#/compare?a=${enc(b.id)}`, text: 'Compare · 比べる' }),
    h('a', { class: 'btn btn-quiet btn-small', href: `#/bean/${enc(b.id)}/edit`, text: 'Edit · 編集' }),
    h('button', { class: 'btn btn-quiet btn-small', type: 'button', 'aria-haspopup': 'dialog', text: 'More · ⋯ 操作', onClick: () => guarded(async () => {
      const act = await actionSheet(beanTitle(b), [{ id: 'delete', label: 'Delete coffee… · この豆の記録を削除…', danger: true }]);
      if (act === 'delete') {
        const ok = await confirmDialog({ title: 'Delete this entry? · 削除しますか？', body: `This permanently deletes the coffee, its notes and linked items. Check your backup first. · 「${beanTitle(b)}」と、その感想${tastings.length}件${repo.bookmarks.size ? '（気になる・比較も含む）' : ''}を削除します。元に戻せません。バックアップがあるか確認してください。`, ok: 'Delete · 削除する', danger: true });
        if (ok) { await repo.deleteBean(b.id); toast('Deleted · 削除しました'); ctx.go('#/', { replace: true }); }
      }
    }) })));

  // 感想の履歴
  root.append(h('h2', { text: `Tasting notes · 自分の感想（${tastings.length}件）` }));
  if (!tastings.length) root.append(h('p', { class: 'muted' }, illust('cup', { size: 36, cls: 'illust-inline' }), 'No notes yet. Add one whenever you like. · まだ感想はありません。感想がなくてもこの記録は有効です。'));
  for (const t of tastings) {
    root.append(h('div', { class: 'mine-box' },
      h('div', { class: 'when' }, formatDate(tastingDate(t)), t.source?.type === 'xlsx' ? 'From Excel · 　（Excelから）' : ''),
      isBlank(t.text) ? h('p', { class: 'muted', text: 'No text · （本文なし）' }) : h('p', { class: 'pre', style: 'margin:4px 0', text: t.text }),
      h('a', { class: 'small', href: `#/bean/${enc(b.id)}/taste/${enc(t.id)}`, text: 'Edit or delete · 修正・削除' })));
  }

  // お店のノート（本人の感想とは別枠）
  if (!isBlank(b.shopNote)) root.append(h('div', { class: 'note-box' }, h('div', { class: 'lab', text: 'Roaster’s notes · お店の説明' }), h('p', { style: 'margin:2px 0', text: b.shopNote })));

  // 豆の詳しい情報
  const rows = [['Region · 生産地', b.region], ['Producer · 生産者', b.producer], ['Mill / farm · 精製所/農園', b.farm], ['Altitude · 標高', b.altitude], ['Origin as entered · 原産国（記録した表記）', b.country], ['Variety as entered · 品種（記録した表記）', b.variety], ['Process as entered · 精製方法（記録した表記）', b.process], ['Roast level · 焙煎度', b.roast]].filter(([, v]) => !isBlank(v));
  const info = h('details', { class: 'section' },
    h('summary', { text: 'Coffee details · 豆の詳しい情報' }),
    rows.length ? h('dl', { class: 'kv' }, rows.map(([k, v]) => h('div', {}, h('dt', { text: k }), h('dd', { text: v })))) : h('p', { class: 'muted', text: 'No details yet. Add them via Edit. · 詳しい情報は記録されていません。編集から追加できます。' }));
  if (!isBlank(b.url)) info.append(h('p', {}, 'Link · リンク: ', extLink(b.url, safeUrl(b.url) ? b.url : undefined), safeUrl(b.url) ? '' : h('span', { class: 'small muted', text: '（http/https以外のため開きません）' })));
  if (!isBlank(b.aiMemo)) info.append(h('div', { class: 'note-box' }, h('div', { class: 'lab', text: 'AI notes · AIメモ（記録時に貼ったもの）' }), h('p', { class: 'pre', style: 'margin:2px 0', text: b.aiMemo })));
  info.append(h('p', { class: 'small muted', text: `Recorded · 記録日: ${formatDate(b.recordDate)}${b.source?.type === 'xlsx' ? `　取り込み元: ${b.source.fileName} の${b.source.row}行目` : ''}` }));
  const details = [b.variety, b.process, b.roast].filter(Boolean);
  if (details.length) chips.after(h('p', { class:'small', text:details.join(' · ') }));
  root.append(info, vocabulary(tastings.map(t => t.text).join(' ')));

  // 関連
  const rel = h('section', {}, h('h2', { text: 'Explore further · ここから広げる' }));
  const links = [];
  for (const countryId of n.countryIds) links.push(h('li', {}, h('a', { href: kindHref('country', countryId), text: `History and culture · ${getCountry(countryId).name}の背景・歴史・文化` })));
  for (const v of n.varietyIds || []) links.push(h('li', {}, h('a', { href: kindHref('variety', v), text: `Lineage and flavor · ${getVariety(v).name}の系譜と一般的な傾向` })));
  for (const p of n.processIds || []) links.push(h('li', {}, h('a', { href: kindHref('process', p), text: `Processing steps · ${getProcess(p).name}の工程` })));
  links.push(h('li', {}, h('a', { href: `#/journey?bean=${enc(b.id)}`, text: 'Follow this coffee from farm to cup · この豆を「一杯が届くまで」にあてはめて読む' })));
  rel.append(h('ul', { class: 'list-plain' }, links.map((li) => { li.style.margin = '8px 0'; return li; })));
  const cands = comparisonCandidates(b, repo);
  const seen = new Set();
  const top = cands.filter((c) => (seen.has(c.other.id) ? false : (seen.add(c.other.id), true))).slice(0, 3);
  if (top.length) {
    rel.append(h('h3', { text: 'Compare with another coffee · 過去の豆と比べる' }));
    for (const c of top) {
      rel.append(h('a', { class: 'card', href: `#/compare?a=${enc(b.id)}&b=${enc(c.other.id)}&reason=${enc(c.reason)}&theme=${enc(c.themeId || '')}` },
        h('h3', { text: beanTitle(c.other) }),
        h('div', { class: 'meta', text: `${c.reason}　（${c.basis}）` })));
    }
  }
  root.append(rel);

  const bar = h('div', { class: 'actionbar' }, h('a', { class: 'btn btn-primary', href: `#/bean/${enc(b.id)}/taste`, text: '+ Add a note · ＋ 感想を追記' }));
  return { title: 'Coffee entry · 豆の記録', tab: 'note', back: '#/notes', node: root, actionbar: bar };
}

function notFound(msg) {
  return { title: 'Not found · 見つかりません', tab: 'note', back: '#/', node: h('div', { class: 'empty' }, illust('beans', { size: 72, cls: 'illust-hero' }), h('p', { text: msg }), h('a', { class: 'btn', href: '#/', text: 'Back to notes · ノートへ戻る' })) };
}

// ───────── 日付入力 ─────────
function dateField(label, initial, { hint } = {}) {
  const useText = initial && initial.precision === 'month';
  const val = initial ? initial.date : todayLocal();
  const input = h('input', { type: useText ? 'text' : 'date', id: 'f-date', value: val || '', ...(useText ? { inputmode: 'numeric', placeholder: '2026-10' } : {}), autocomplete: 'off' });
  const wrap = h('label', { class: 'field' }, h('span', { class: 'lab', text: label }), input,
    h('span', { class: 'hint', text: hint || (useText ? 'Only the month is known. Enter a date as YYYY-MM-DD if available. · 年月だけで記録されています（例 2026-10）。日付まで分かれば 2026-10-25 の形で入力できます。' : 'Leave blank for an unknown date. · 空にすると「日付不明」になります。') }));
  return { node: wrap, get: () => input.value, input };
}

// ───────── 豆の入力・編集 ─────────
const FIELD_DEFS = {
  store: ['Shop / source · 店名 / 購入場所', 'Local café or online · 例: ○○珈琲（八尾）、通販'],
  country: ['Origin · 原産国', 'Kenya · 例: ケニア、Kenya（書いた通りに残ります）'],
  name: ['Coffee name · 豆の名前', ''],
  variety: ['Variety · 品種', 'Separate multiple entries with commas · 複数ならカンマで区切って入力できます'],
  process: ['Process · 精製方法', 'Washed, Natural · 例: Washed、ナチュラル'],
  region: ['Region · 生産地', ''],
  producer: ['Producer · 生産者', ''],
  farm: ['Mill / farm · 精製所 / 農園', ''],
  altitude: ['Altitude · 標高', 'e.g. 1,700 m · 例: 1,700m'],
  roast: ['Roast level (optional) · 焙煎度（任意）', 'Light, medium… · 店の表記のまま。例: 浅煎り、Medium'],
  shopNote: ['Roaster’s notes · お店のフレーバーノート', 'Copy the description from the bag or product page. Your notes go separately. · 商品ページや袋に書かれている説明。自分の感想は別に書きます。'],
  url: ['URL', 'Use http:// or https:// · http:// か https:// で始まるリンク'],
  aiMemo: ['AI notes · AIメモ', 'Paste an AI response here · AIに聞いた内容などを貼る欄'],
};

export function beanForm(ctx, { id }) {
  const { repo } = ctx;
  const editing = !!id;
  const b = editing ? repo.beans.get(id) : null;
  if (editing && !b) return notFound('Coffee not found. · この豆の記録が見つかりません。');

  const inputs = {};
  const field = (key, { area = false } = {}) => {
    const [lab, hint] = FIELD_DEFS[key];
    const el = area ? h('textarea', { id: `f-${key}`, rows: key === 'shopNote' ? 3 : 3 }) : h('input', { type: key === 'url' ? 'url' : 'text', id: `f-${key}`, autocomplete: 'off', ...(key === 'url' ? { inputmode: 'url' } : {}) });
    el.value = b ? b[key] || '' : '';
    inputs[key] = el;
    if (fieldNames[key]) return picker(repo, key, el);
    return h('label', { class: 'field' }, h('span', { class: 'lab', text: lab }), el, hint ? h('span', { class: 'hint', text: hint }) : null);
  };

  const date = dateField(editing ? 'Entry date · 記録日' : 'Date · 日付', b ? b.recordDate : null, editing ? { hint: 'Set the entry date here. Each tasting has its own date. · この豆を記録した日。感想の日付は感想ごとに変えられます。' } : undefined);
  const tastingArea = h('textarea', { id: 'f-tasting', rows: 6, placeholder: 'What did you notice? Optional. · 飲んだ感想を、そのまま。空でも登録できます。' });

  const errBox = h('div', { class: 'banner error', role: 'alert', hidden: true });
  const hasContent = (keys) => b && keys.some((k) => !isBlank(b[k]));

  const form = h('form', { novalidate: true, autocomplete: 'off', onSubmit: (e) => { e.preventDefault(); save(); } },
    errBox,
    h('p', { class: 'small muted', text: 'A coffee name or shop is enough. Everything else is optional. · 豆名か店名のどちらかがあれば登録できます。ほかは空欄でかまいません。' }),
    date.node,
    field('url'), productHelper(inputs, repo),
    field('store'), field('name'), field('country'), field('variety'), field('process'), field('roast'),
    editing ? null : h('label', { class: 'field' }, h('span', { class: 'lab', text: 'Tasting notes · 感想' }), tastingArea, h('span', { class: 'hint', text: 'Add more notes whenever you like. · 後から「感想を追記」で何度でも足せます。' })),
    h('details', { class: 'section', open: hasContent(['region', 'producer', 'farm', 'altitude', 'roast']) }, h('summary', { text: 'Origin details · 産地の詳細' }),
      field('region'), field('producer'), field('farm'), field('altitude')),
    h('details', { class: 'section', open: hasContent(['shopNote', 'url', 'aiMemo']) }, h('summary', { text: 'Roaster’s notes and link · お店の説明・リンク' }),
      field('shopNote', { area: true }), field('aiMemo', { area: true })),
    h('div', { style: 'height:24px' }),
    h('button', { class: 'btn btn-primary btn-block', type: 'submit', text: 'Save · 保存する' }));

  const snapshot = () => JSON.stringify([date.get(), tastingArea.value, ...Object.keys(inputs).map((k) => inputs[k].value)]);
  const initial = snapshot();

  async function save() {
    errBox.hidden = true;
    const fields = {};
    for (const k of Object.keys(inputs)) fields[k] = inputs[k].value;
    const original = { ...fields };
    normalizeFields(repo, fields);
    if (editing) {
      for (const key of Object.keys(fieldNames)) {
        if (original[key] === b[key]) fields[key] = b[key];
      }
    }
    if (!hasMinimum(fields)) {
      errBox.textContent = 'Enter a coffee name or shop. · 豆名か店名のどちらかを入力してください。';
      errBox.hidden = false;
      inputs.store.focus();
      return;
    }
    const url = fields.url.trim();
    if (url && !safeUrl(url)) { errBox.textContent = 'Use an http:// or https:// URL or leave it blank. · URLは http:// か https:// で始まる形式で入力してください（空欄でも保存できます）。'; errBox.hidden = false; inputs.url.focus(); return; }
    await guarded(async () => {
      const recordDate = dateFromInput(date.get(), b ? b.recordDate : undefined);
      if (editing) {
        await repo.saveBean(updateBean(b, fields, recordDate));
        toast('Saved · 保存しました');
        ctx.go(`#/bean/${enc(b.id)}`, { replace: true });
      } else {
        const bean = makeBean(fields, { recordDate });
        if (!isBlank(tastingArea.value)) {
          await repo.saveBeanWithTasting(bean, makeTasting(bean.id, tastingArea.value, recordDate));
        } else await repo.saveBean(bean);
        toast('Added · 記録しました');
        ctx.go(`#/bean/${enc(bean.id)}`, { replace: true });
      }
    });
  }

  const cancel = async () => {
    if (snapshot() !== initial && !(await confirmDialog({ title: 'Discard changes? · 入力を破棄しますか？', body: 'You have unsaved changes. · 保存されていない入力があります。', ok: 'Discard · 破棄する', cancel: 'Keep editing · 入力に戻る', danger: true }))) return;
    ctx.go(editing ? `#/bean/${enc(b.id)}` : '#/', { replace: true });
  };

  return {
    title: editing ? 'Edit coffee · 豆を編集' : 'Add coffee · 豆を記録', tab: 'note', form: true, node: form,
    back: cancel,
    topRight: h('button', { class: 'icon-btn', type: 'button', onClick: () => form.requestSubmit(), text: 'Save · 保存', style: 'font-weight:700;color:var(--accent)' }),
  };
}

// ───────── 感想の追記・修正 ─────────
export function tastingForm(ctx, { id, tid }) {
  const { repo } = ctx;
  const b = repo.beans.get(id);
  if (!b) return notFound('Coffee not found. · この豆の記録が見つかりません。');
  const t = tid ? repo.tastings.get(tid) : null;
  if (tid && !t) return notFound('Note not found. · この感想が見つかりません。');

  const date = dateField('Tasting date · 飲んだ日', t ? tastingDate(t) : null);
  const area = h('textarea', { id: 'f-text', rows: 8, placeholder: 'What did you notice? · 飲んだ感想を、そのまま。' });
  area.value = t ? t.text : '';
  const prior = sortTastings(repo.tastingsOf(b.id)).filter((x) => x.id !== tid)[0];
  const form = h('form', { novalidate: true, onSubmit: (e) => { e.preventDefault(); save(); } },
    h('p', { class: 'muted', style: 'margin:0', text: `Tasting notes · 「${beanTitle(b)}」${t ? 'の感想を修正' : 'に感想を追記'}` }),
    t ? h('p', { class: 'small muted', text: 'Editing replaces the original. Go back to add a separate note. · 修正すると元の文は置き換わります。新しい感想を足す場合は、戻って「感想を追記」を使ってください。' }) : (repo.tastingsOf(b.id).length ? h('p', { class: 'small muted', text: 'Your earlier notes will stay as they are. · 前の感想は残ります。新しい記録として追加されます。' }) : null),
    h('label', { class: 'field' }, h('span', { class: 'lab', text: 'Tasting notes · 感想' }), area),
    date.node,
    prior && !t ? h('details', { class: 'section' }, h('summary', { text: 'Read previous notes · 前回の感想を見る' }), h('div', { class: 'mine-box' }, h('div', { class: 'when', text: formatDate(tastingDate(prior)) }), h('p', { class: 'pre', style: 'margin:4px 0', text: prior.text }))) : null,
    h('button', { class: 'btn btn-primary btn-block', type: 'submit', text: 'Save · 保存する' }),
    t ? h('button', { class: 'btn btn-danger-quiet btn-block', type: 'button', text: 'Delete this note… · この感想を削除…', onClick: () => guarded(async () => {
      if (await confirmDialog({ title: 'Delete note? · 感想を削除しますか？', body: 'This cannot be undone. · 元に戻せません。', ok: 'Delete · 削除する', danger: true })) { await repo.deleteTasting(t.id); toast('Deleted · 削除しました'); ctx.go(`#/bean/${enc(b.id)}`, { replace: true }); }
    }) }) : null);

  const initial = JSON.stringify([area.value, date.get()]);
  async function save() {
    await guarded(async () => {
      const d = dateFromInput(date.get(), t ? tastingDate(t) : undefined);
      if (t) {
        await repo.saveTasting({ ...t, text: area.value, date: d.date, precision: d.precision, rawDate: d.raw, updatedAt: new Date().toISOString() });
      } else {
        if (isBlank(area.value)) { toast('Enter a tasting note · 感想を入力してください', { error: true }); area.focus(); return; }
        await repo.saveTasting(makeTasting(b.id, area.value, d));
      }
      toast('Saved · 保存しました');
      ctx.go(`#/bean/${enc(b.id)}`, { replace: true });
    });
  }
  const cancel = async () => {
    if (JSON.stringify([area.value, date.get()]) !== initial && !(await confirmDialog({ title: 'Discard changes? · 入力を破棄しますか？', body: 'You have unsaved changes. · 保存されていない入力があります。', ok: 'Discard · 破棄する', cancel: 'Keep editing · 入力に戻る', danger: true }))) return;
    ctx.go(`#/bean/${enc(b.id)}`, { replace: true });
  };
  return {
    title: t ? 'Edit note · 感想を修正' : 'Add note · 感想を追記', tab: 'note', form: true, node: form, back: cancel,
    topRight: h('button', { class: 'icon-btn', type: 'button', onClick: () => form.requestSubmit(), text: 'Save · 保存', style: 'font-weight:700;color:var(--accent)' }),
    focus: area,
  };
}

export { notFound };
