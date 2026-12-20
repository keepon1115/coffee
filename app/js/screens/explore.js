import { h, guarded, confirmDialog, toast, extLink } from '../ui.js';
import { sortedBeans, findTerms } from '../related.js';
import { updateBean } from '../model.js';
import { normKey, matchCountry, getCountry, COUNTRIES, VARIETIES } from '../knowledge.js';
import { beanCard, kindHref } from './common.js';
import { illust } from '../illust.js';
import { mergeFlow } from './more.js';
import { readingLinks } from './reading.js';
import { words, appears } from '../coffee-words.js';

export const fieldNames = {
  store: 'Shop · 購入店', country: 'Origin · 生産国', variety: 'Variety · 品種',
  process: 'Processing · 精製方法', roast: 'Roast level · 焙煎度',
};
const defaults = {
  country: COUNTRIES.map(c => c.en),
  variety: ['SL28', 'SL34', 'Ruiru 11', 'Batian', 'Catuaí', 'Geisha', 'Heirloom', 'Ateng', 'Castillo', 'Pacas',
    ...VARIETIES.map(v => v.name.split('（')[0]).filter(v => /^[A-Za-z ]+$/.test(v))],
  process: ['Washed', 'Fully Washed', 'Natural', 'Honey', 'Pulped Natural', 'Anaerobic Natural', 'Sumatra', 'Culturing'],
  roast: ['浅煎り', '中浅煎り', '中煎り', '中深煎り', '深煎り', 'ハイロースト', 'シティロースト'],
};
const multi = key => ['country', 'variety', 'process'].includes(key);
function parts(key, value = '') {
  if (!multi(key)) return value.trim() ? [value.trim()] : [];
  return value.split(/[,、，](?![^()]*\))|\s*[/／]\s*/).map(s => s.trim()).filter(Boolean);
}
function standard(key, value) {
  if (key === 'country') {
    const name = getCountry(matchCountry(value))?.en || value;
    if (name === 'Timor-Leste') return 'East timor';
    return name[0].toUpperCase() + name.slice(1).toLowerCase();
  }
  if (key === 'variety') {
    const aliases = { ルイル11: 'Ruiru 11', バティアン: 'Batian', カスティージョ: 'Castillo', gesha: 'Geisha' };
    return aliases[normKey(value)] || value;
  }
  return value;
}
function choices(repo, key, savedOnly = false) {
  const list = new Map();
  const saved = [...repo.beans.values()].flatMap(b => parts(key, b[key]));
  if (savedOnly) return [...new Set(saved)].sort();
  for (const value of [...(defaults[key] || []), ...saved]) {
    const name = standard(key, value);
    if (!list.has(normKey(name))) list.set(normKey(name), name);
  }
  return [...list.values()].sort((a,b) => a.localeCompare(b, 'ja'));
}
export function normalizeFields(repo, fields) {
  for (const key of Object.keys(fieldNames)) {
    const list = choices(repo, key);
    const values = parts(key, fields[key]).map(value => {
      const name = standard(key, value);
      return list.find(s => normKey(s) === normKey(name)) || name;
    });
    fields[key] = [...new Set(values)].join(', ');
  }
}
export function picker(repo, key, input) {
  const list = choices(repo, key);
  const chips = h('div', { class: 'row' });
  const select = h('select', { 'aria-label': fieldNames[key] + 'の候補' });
  const search = h('input', { type: 'search', placeholder: 'Search options · 候補を検索', 'aria-label': fieldNames[key] + 'を検索' });
  function draw() {
    const current = parts(key, input.value);
    const options = list.filter(v => normKey(v).includes(normKey(search.value)));
    select.replaceChildren(h('option', { value: '', text: 'Choose · 候補から選ぶ（' + options.length + '）' }),
      options.map(value => h('option', { value, text: value })));
    if (multi(key)) chips.replaceChildren(current.map((v,i) => h('button', {
      type: 'button', class: 'chip', text: v + ' ×', 'aria-label': v + 'を外す',
      onClick: () => { input.value = current.filter((_,j) => j !== i).join(', '); draw(); },
    })));
  }
  select.onchange = () => {
    if (!select.value) return;
    input.value = multi(key) ? [...new Set([...parts(key,input.value), select.value])].join(', ') : select.value;
    search.value = '';
    draw();
  };
  input.placeholder = multi(key) ? 'Type or separate with commas · 直接入力も可（複数はカンマ区切り）' : 'Add a new name · 新しい候補はここに入力';
  input.addEventListener('input', draw);
  search.oninput = draw;
  draw();
  return h('div', { class: 'field' }, h('label', { for: input.id, class: 'lab', text: fieldNames[key] }),
    h('div', { class: 'choices' }, search, select), input, chips);
}

export function productHelper(inputs, repo) {
  const pasted = h('textarea', { rows: 4, placeholder: 'Paste product details, one field per line · 商品説明を貼り付け（生産地、品種、精製などを各行に）' });
  const status = h('p', { role: 'status', class: 'small' });
  const button = h('button', { type: 'button', class: 'btn', text: 'Fill blanks · 空欄に反映' });
  button.onclick = async () => {
    button.disabled = true;
    try {
      const raw = inputs.url.value.trim();
      let content = pasted.value;
      const values = {};
      if (!content.trim()) {
        const url = new URL(raw);
        const previous = [...repo.beans.values()].find(b => {
          if (!b.url) return false;
          try {
            const saved = new URL(b.url);
            return saved.href === url.href || (url.hostname === 'lightupcoffee.com' && saved.origin === url.origin && saved.pathname === url.pathname);
          } catch { return false; }
        });
        if (previous) {
          for (const key of ['name','store','country','variety','process','roast','region','farm','altitude','producer','shopNote']) {
            values[key] = previous[key];
          }
        } else {
          if (url.hostname !== 'lightupcoffee.com' || url.protocol !== 'https:') throw Error();
          const product = url.pathname.match(/^\/(?:en\/)?products\/([\w-]+)\/?$/);
          const response = await fetch(product ? 'https://lightupcoffee.com/products/' + product[1] + '.js' : url.origin + url.pathname,
            { credentials: 'omit', signal: AbortSignal.timeout(9000) });
          if (!response.ok) throw Error();
          const item = product ? await response.json() : { description: await response.text() };
          if (inputs.url.value.trim() !== raw) return;
          content = String(item.description).replace(/<[^>]+>/g, '\n').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&');
          values.store = 'LIGHT UP COFFEE';
          if (item.title) [values.name, values.country] = item.title.split(' - ');
        }
      }
      const keys = { 生産地:'region', 生産者:'producer', 標高:'altitude', 精製所:'farm', 農園:'farm',
        精製:'process', 精製方法:'process', 品種:'variety', 焙煎度:'roast', 生産国:'country', 原産国:'country', 名称:'name',
        Farm:'farm', Producer:'producer', Area:'region', Variety:'variety', Process:'process', Altitude:'altitude' };
      for (const line of content.split('\n')) {
        const match = line.trim().match(/^([^:：|]+)[:：|]\s*(.+)$/);
        if (match && Object.hasOwn(keys,match[1].trim())) values[keys[match[1].trim()]] = match[2].trim();
      }
      let count = 0;
      for (const [key,value] of Object.entries(values)) {
        if (!value || inputs[key].value.trim()) continue;
        inputs[key].value = value;
        inputs[key].dispatchEvent(new Event('input'));
        count++;
      }
      status.textContent = count ? count + 'Fields filled. Review before saving. · 項目を入力しました。確認して保存してください。' : 'No matching details for empty fields. · 空欄に対応する情報が見つかりません。';
    } catch {
      status.textContent = 'Could not fetch details. Paste the description and retry. · 自動取得できません。商品説明を貼り付けて再度お試しください。';
    } finally { button.disabled = false; }
  };
  return h('details', { class:'section' }, h('summary',{text:'Import details · 商品情報から入力'}),
    h('p',{class:'small',text:'Uses previous entries first. Fetches new LIGHT UP COFFEE pages online. Paste descriptions for other shops. · 同じURLの過去の記録を優先します。新しいLIGHT UP COFFEEのページは通信して取得します。他店は商品説明を貼り付けてください。'}), pasted, button, status);
}

export function manage({repo}) {
  const key = h('select', {'aria-label':'Field · 項目'}, Object.entries(fieldNames).map(([value,text]) => h('option',{value,text})));
  const old = h('select', {'aria-label':'Current name · 現在の表記'});
  const next = h('input', {placeholder:'New name · 新しい表記'});
  const refresh = () => old.replaceChildren(choices(repo,key.value,true).map(value => h('option',{value,text:value})));
  key.onchange = refresh;
  refresh();
  const save = h('button',{class:'btn btn-primary',text:'Review changes · 変更内容を確認', onClick:()=>guarded(async()=>{
    const field = key.value;
    const value = next.value.trim();
    if (!old.value || !value || parts(field,value).length !== 1) return toast('Enter one new name · 新しい表記を1つ入力してください');
    const name = standard(field,value);
    if (name === old.value) return toast('No change · 同じ表記です');
    const ops = [];
    for (const b of repo.beans.values()) {
      const items = parts(field,b[field]);
      if (!items.includes(old.value)) continue;
      const changed = [...new Set(items.map(v=>v===old.value ? name : v))].join(', ');
      ops.push(['put','beans',updateBean(b,{[field]:changed})]);
    }
    if (await confirmDialog({ title:'Rename entries? · '+ops.length+'件の表記を変更しますか？',body:old.value+' → '+name,ok:'Rename all · 一括変更' })) {
      await repo.commit(ops);
      next.value = '';
      refresh();
      toast('Updated · 変更しました');
    }
  })});
  return {title:'Edit names · 候補の一括修正',back:'#/settings',node:h('div',{class:'stack'},key,old,next,save)};
}
const heading = (text,en) => h('h2',{},en,h('small',{class:'english',lang:'ja',text}));
function lesson([ja,en,sentence,translation]) {
  return h('details',{class:'lesson'},h('summary',{},h('strong',{lang:'en',text:en}), '　'+ja),
    h('div',{lang:'en',text:sentence}), h('div',{class:'small',lang:'ja',text:translation}));
}
export function vocabulary(text) {
  const matches = words.filter(w=>appears(text,w));
  if (!matches.length) return null;
  return h('section',{},heading('感想から学ぶ英語','Tasting vocabulary'),matches.map(lesson));
}
function grouped(beans, key) {
  const groups = new Map();
  for (const b of beans) {
    const values = parts(key,b[key]).filter(v=>!/^unknown|^(others|blend|不明)$/i.test(v));
    for (const name of new Set(values.map(v=>standard(key,v)))) {
      if (!groups.has(name)) groups.set(name,[]);
      groups.get(name).push(b);
    }
  }
  return [...groups].sort((a,b)=>b[1].length-a[1].length);
}
function groupRow(repo, name, beans, max) {
  const content = h('div');
  return h('details',{class:'count-row',onToggle:e=>{
    if (e.target.open && !content.childElementCount) content.append(...beans.map(b=>beanCard(repo,b)));
  }},h('summary',{},h('span',{text:name}),h('b',{text:String(beans.length)}),
    h('i',{style:'width:'+100*beans.length/max+'%'})),content);
}
export function dashboard(ctx) {
  const { repo } = ctx;
  const beans = sortedBeans(repo);
  const root = h('div');
  const metrics = [['豆','Beans',beans.length],['感想','Notes',repo.tastings.size],
    ['生産国','Origins',grouped(beans,'country').length],['品種','Varieties',grouped(beans,'variety').length]];
  root.append(h('a',{class:'atlas',href:'#/stats'},
    h('div',{class:'mast'},h('div',{},h('h2',{text:'My coffee journal'}),h('span',{lang:'ja',text:'わたしの探究記録'})),illust('cherry',{size:82})),
    h('div',{class:'metrics'},metrics.map(([ja,en,n])=>h('div',{},h('b',{text:String(n)}),en,h('small',{lang:'ja',text:ja}))))),
    h('div',{class:'shortcuts'},h('a',{href:'#/saved',text:'Saved · 気になる'}),h('a',{href:'#/compare',text:'Compare · 飲み比べ'})));
  root.append(readingLinks());
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true,
    onChange: () => {
      const backup = file.files[0];
      file.value = '';
      if (backup) mergeFlow(ctx, backup);
    },
  });
  root.append(file, h('button', { class: 'btn btn-block', type: 'button',
    text: 'Import backup · JSONを取り込む', onClick: () => file.click() }));
  if (!beans.length) root.append(h('a',{class:'btn btn-block btn-primary',href:'#/new',text:'Add your first coffee · 最初の豆を記録'}),
    h('a',{class:'btn btn-block',href:'#/settings',text:'Restore JSON or import Excel · JSONを読み込む・Excelから取り込む'}));
  const latest = [...beans].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,3);
  if (latest.length) {
    root.append(heading('最近登録した豆','Latest entries'),...latest.map(b=>beanCard(repo,b)));
    const recent = latest.flatMap(b=>repo.tastingsOf(b.id)).map(t=>t.text).join(' ');
    const pool = words.filter(w=>appears(recent,w));
    const candidates = pool.length ? pool : words;
    root.append(heading('今日のひとこと','Coffee English'),lesson(candidates[Math.floor(Date.now()/86400000)%candidates.length]));
    const links = latest.flatMap(b=>[...b.norm.varietyIds.map(id=>['variety',id]),...b.norm.countryIds.map(id=>['country',id])]);
    if (links.length) root.append(heading('最近の豆を知る','Explore'),h('div',{class:'row'},links.slice(0,5).map(([kind,id])=>
      h('a',{class:'chip',href:kindHref(kind,id),text:kind==='country'?getCountry(id).en:VARIETIES.find(v=>v.id===id).name}))));
  }
  root.append(h('a',{class:'card',href:'#/guide',text:'Coffee guide → · 品種の系図と味のことば'}));
  return {title:'Tankyu Coffee · 探究コーヒー',tab:'home',node:root};
}

const locations = {
  Thailand:[101,16], Indonesia:[113,-3], India:[78,20], Myanmar:[96,21], Ethiopia:[39,8],
  Kenya:[38,0], Rwanda:[30,-2], Burundi:[30,-3.5], Tanzania:[35,-6], Uganda:[32,1],
  Colombia:[-74,4], Brazil:[-49,-15], Panama:[-80,8], 'Costa rica':[-84,10], Guatemala:[-91,15],
  'El salvador':[-89,13.7], Honduras:[-86,15], Peru:[-75,-10], Nicaragua:[-85,13], Mexico:[-99,19],
  Yemen:[44,15], Jamaica:[-77,18], Vietnam:[108,15], 'Timor-leste':[126,-9], 'East timor':[126,-9],
  'Papua new guinea':[145,-6], 'China (yunnan)':[102,24], 'Dr congo':[24,-3], 'Hawaii (usa)':[-156,20],
};
export function insights({repo}) {
  const beans = sortedBeans(repo);
  const root = h('div');
  const map = h('div',{class:'world',role:'img','aria-label':'Origins on the map · 記録のある生産国の位置'});
  const origins = grouped(beans,'country');
  for (const [country] of origins) {
    const point = locations[country];
    if (point) map.append(h('i',{title:country,style:'left:'+((180+point[0])/3.6)+'%;top:'+((90-point[1])/1.8)+'%'}));
  }
  root.append(heading('飲んだ豆の産地','Origins'),map,h('p',{class:'small muted',text:'Map pins are approximate. Blends count once per origin. · 地図は国の代表地点を表示。ブレンドは各国に1件ずつ集計します。'}));
  if (!beans.length) root.append(h('a',{href:'#/new',text:'Add coffee · 豆を記録する'}));
  for (const key of ['country','variety','process','roast','store']) {
    const groups = grouped(beans,key);
    if (!groups.length) continue;
    root.append(h('details',{class:'section',open:key==='country'},h('summary',{text:fieldNames[key]+'（'+groups.length+'）'}),
      groups.map(([name,list])=>groupRow(repo,name,list,groups[0][1].length))));
  }
  root.append(heading('感想に登場した言葉','Tasting notes'),h('p',{class:'small muted',text:'Counts mentions per coffee, including negative descriptions. · 言葉に触れた豆の件数です。「酸味がない」などの表現も含みます。'}));
  const mentions = new Map();
  for (const b of beans) {
    const text = repo.tastingsOf(b.id).map(t=>t.text).join(' ');
    const terms = words.filter(w=>appears(text,w)).map(w=>w[1]+' · '+w[0]);
    for (const {term} of findTerms(text)) if (!words.some(w=>w[0].includes(term))) terms.push(term);
    for (const term of terms) {
      if (!mentions.has(term)) mentions.set(term,[]);
      mentions.get(term).push(b);
    }
  }
  for (const [term,list] of [...mentions].sort((a,b)=>b[1].length-a[1].length)) root.append(groupRow(repo,term,list,beans.length));
  return {title:'Insights · 分析',tab:'stats',node:root};
}

export function guide({repo}, params, query) {
  const root = h('div');
  const list = h('div');
  const search = h('input',{type:'search',placeholder:'Cinnamon, grape · シナモン、ぶどう','aria-label':'Search words and examples · 日英の単語と例文を検索'});
  search.value = query?.get('q') || '';
  const count = h('p',{class:'small',role:'status'});
  function draw() {
    const query = normKey(search.value);
    if (!query) {
      count.textContent = words.length+' words · Choose a letter, then a word. · 全'+words.length+'語 ｜ 頭文字を選び、単語を開くと日英の例文が読めます。';
      list.replaceChildren(...Array.from(new Set(words.map(w=>w[1][0])),letter=>{
        const group = words.filter(w=>w[1][0]===letter);
        return h('details',{class:'lesson'},h('summary',{},
          h('strong',{lang:'en',text:letter}), '　'+group[0][1]+'　'+group.length+'語'),group.map(lesson));
      }));
      return;
    }
    const contains = field=>normKey(field).includes(query);
    const matches = words.filter(w=>w.some(contains));
    const priority = ([ja,en])=>[en,...ja.split('・')].some(v=>normKey(v)===query) ? 0
      : [ja,en].some(contains) ? 1 : 2;
    matches.sort((a,b)=>priority(a)-priority(b));
    count.textContent = 'Matches · 単語・例文に一致するもの　'+matches.length+'件';
    list.replaceChildren(...matches.map(lesson));
    if (!matches.length) list.textContent = 'No matches. · 該当する単語がありません。';
  }
  search.oninput = draw;
  draw();
  root.append(heading('コーヒーのことば A–Z','Coffee dictionary A–Z'),search,count,list,heading('品種の系図','Family tree'));
  const varieties = new Map(grouped(sortedBeans(repo),'variety'));
  for (const [parents,child,relation] of [
    ['Bourbon','Caturra','Mutation · 突然変異'],['Bourbon','Pacas','Mutation · 突然変異'],
    ['Mundo Novo × Caturra','Catuaí','Cross · 交配'],['Pacas × Maragogipe','Pacamara','Cross · 交配'],
  ]) {
    const records = varieties.get(child) || [];
    const target = VARIETIES.find(v=>v.aliases.includes(normKey(child)));
    root.append(h('div',{class:'card'},h('div',{class:'meta',text:parents+'　'+relation}),
      h('h3',{},'↳ ',target?h('a',{href:kindHref('variety',target.id),text:target.name}):child),
      records.length ? groupRow(repo,'Coffees tried · 飲んだ豆',records,records.length) : 'To try · 未記録'));
  }
  root.append(extLink('https://80factory.com/knowledge/varieties/tree/','View family tree · 品種の系図を見る（ハチマル珈琲焙煎所）'),
    heading('豆から一杯まで','From bean to cup'));
  for (const [title,body] of [
    ['Roasting · 焙煎','Compare light, medium and dark roasts with your impressions. · 浅煎りは light roast、中煎りは medium roast、深煎りは dark roast。お店の表示と、飲んだときの印象を並べてみましょう。'],
    ['Brewing · 抽出','Keep the dose and water fixed. Try a finer or coarser grind. · 挽き目は grind size。細かくは finer、粗くは coarser。豆と湯の量をそろえて、挽き目だけ変えたときの違いを記録してみましょう。'],
    ['Storage · 保存','Use an airtight container. Compare the day you open the bag with later cups. · 密閉容器は airtight container。開封した日と飲んだ日を記録すると、香りの変化を追えます。'],
    ['Origin · 産地','Look for the region, farm and altitude. Blends can span countries. · 国の中の地域は region、農園は farm、標高は altitude。ブレンドでは国ごとに違う豆を組み合わせることがあります。'],
    ['Processing · 精製','Washed, natural and wet-hulled describe different ways to process coffee. · 水洗式は washed、果実のまま乾燥させる方法は natural。スマトラ式は wet-hulled とも呼ばれます。'],
  ]) root.append(h('div',{class:'card'},h('h3',{text:title}),body));
  root.append(h('p',{},extLink('https://80factory.com/knowledge/','Coffee dictionary · ハチマル珈琲焙煎所 コーヒー辞典')),extLink('https://varieties.worldcoffeeresearch.org/','World Coffee Research · Variety catalog · 品種カタログ'));
  return {title:'Coffee English · コーヒーと英語',tab:'dict',back:'#/dict',node:root};
}
