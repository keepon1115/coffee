import { h } from '../ui.js';
import { illust } from '../illust.js';
import { normKey } from '../knowledge.js';

const readings = [
  ["Sweet without sugar?","甘くないのに、なぜ甘い？","A cup smells of caramel. Take a sip. Is the sweetness on your tongue, or did the aroma bring back a memory of candy?","キャラメルが香る一杯。ひと口飲んでみる。舌が甘いのか、香りがお菓子の記憶を呼び起こしたのか。","Sweetness"],
  ["A race in a cup","一杯の中のかけっこ","In a cup called SAKURA, flavors took turns leading the race. What comes first, and what can you still smell as you breathe out?","SAKURAの一杯では、先頭を走る風味が入れ替わった。最初に来るのは何だろう。息を吐くとき、まだ鼻に残るのは？","Retronasal aroma"],
  ["Three kinds of tang","酸味の感じ分け","Try lemon, apple and orange in your imagination. Which arrives in a flash? Which builds slowly? Now go back to the cup.","レモン、りんご、オレンジを思い浮かべる。一瞬で広がるのはどれ？ じわじわ来るのは？ そのまま一杯に戻ってみる。","Acidity"],
  ["Smooth or clear?","滑らかさと透明感","A sip can glide over your tongue and still leave a dry feeling. Try separating the texture of the sip from what stays behind.","すっと舌を滑ったのに、あとから口が乾く。飲んでいる間の手触りと、飲み込んだあとに残るものを分けてみる。","Mouthfeel"],
  ["A place, a plant, a name","産地と品種と銘柄","Uganda tells us where the coffee grew. A variety tells us about the plant. What does a name like “Rock ’n’ Roll” make you expect from a dark roast?","ウガンダは育った場所。品種は木の種類。では「ロックンロール」という名前から、どんな深煎りを想像する？","Origin"],
  ["The same bean, twice","同じ豆でもなぜ違う？","Imagine tasting two roasts of one lot. If you find the same little flash of fruit in both, you have a clue worth following.","同じロットの焙煎違いを想像する。どちらにも一瞬、同じ果実が顔を出したら、そこが探究の始まり。","Roasting"],
  ["How did this cup get here?","一杯が旅した道","Trace a cup from a coffeehouse back to a trading port and a hillside. If the climate changes on that hill, which flavors might we miss?","喫茶店から港へ、港から山の斜面へ、一杯の道をさかのぼる。その山の気候が変わったら、どんな味が恋しくなるだろう。","Variety"],
  ["Beyond the price tag","値札の向こう側","A buyer comes back to the same farm every year. What might that promise mean to a grower planning the next harvest?","毎年、同じ農園に買い手が戻ってくる。次の収穫を考える生産者にとって、その約束にはどんな意味があるだろう。","Processing"],
  ["A doorway in the steam","香りと記憶","A buttery aroma can bring a kitchen to mind before you even name the smell. Which came first for you, the word or the room?","バターの香りと名づける前に、台所が浮かぶことがある。言葉と景色、どちらが先にやってきた？","Buttery"],
  ["A landscape on the tongue","一杯から世界を描く","“Dry soil” might describe a texture. Was it the smell of earth, or the way fine dust feels on your fingertips?","「乾いた土」は手触りの話かもしれない。土の匂いだろうか。それとも指先に残る細かな粉の感触だろうか。","Earthy"],
  ["Flowers again","もう一度、花の香り","Two tastings of an Ethiopian coffee, three days apart. Flowers and citrus returned. The finish went from dark chocolate to plain cocoa. What would you call it today?","3日あけて、前の感想を見ずに飲んだエチオピア。花と柑橘は再び現れ、余韻の言葉はダークチョコから純ココアへ。今日なら何と呼ぶ？","Cocoa"],
];
const scenes = [
  ["A door in the steam","湯気の中の扉","Butter melts on warm toast. For a moment, I’m back in a kitchen I haven’t seen in years.","温かいトーストにバターが溶ける。ずいぶん昔の台所に、ほんの一瞬戻っている。","Buttery"],
  ["The last runner","最後の走者","Citrus takes the lead. Sweetness catches up. Cocoa walks the last stretch home.","柑橘が飛び出し、甘みが追いつく。最後の道を、ココアがゆっくり歩いて帰る。","Cocoa"],
  ["After the rain has gone","雨の記憶が消えたころ","The path is dry again. A little dust clings to my fingers. That’s how this sip feels.","道はもう乾いた。指先に少し粉が残る。このひと口の手触りは、そんな感じ。","Drying"],
  ["A quiet minute","渋い時間","A small tug on my tongue. I set the cup down and let the silence stretch.","舌が少し引き締まる。カップを置いて、もう少しだけ静かにしている。","Astringency"],
  ["A change of tempo","テンポが変わる","The first sip hits like a guitar chord. By the last sip, I can hear the bass.","ひと口目はギターをかき鳴らしたよう。飲み終わるころには、ベースの音が聴こえる。","Body"],
  ["Down the spice aisle","スパイスの棚を抜けて","Cinnamon in the air, a burst of grape, then the scent of dried tobacco leaves on an old wooden shelf.","空気にシナモン、弾けるぶどう。あとに残るのは、古い木の棚に置いた乾いたタバコの葉の香り。","Cinnamon"],
];

const links = [
  ['library','Discovery Library','探究ライブラリ','notebook'],
  ['scenes','Scene Collection','情景コレクション','cup'],
];
export function readingLinks() {
  return h('div',{class:'reading-links'},links.map(([route,en,ja,art])=>
    h('a',{href:'#/'+route},illust(art,{size:44}),h('strong',{text:en}),h('small',{lang:'ja',text:ja}))));
}
function card([title,ja,en,translation,word],isScene) {
  const content = [
    h('p',{class:'passage',text:en}),
    h('p',{lang:'ja',text:translation}),
    h('a',{class:'chip',href:'#/guide?q='+encodeURIComponent(word),text:word+' ↗'}),
  ];
  const label = [h('strong',{text:title}),h('small',{lang:'ja',text:ja})];
  return isScene ? h('article',{class:'postcard'},h('h2',{},label),content)
    : h('details',{class:'lesson'},h('summary',{},label),content);
}
export function readingRoom(isScene) {
  const [,en,ja] = links[Number(isScene)];
  const root = h('div',{class:'reading-room'});
  if (isScene) {
    let index = 0;
    const stage = h('div',{'aria-live':'polite'});
    function show(step) {
      index = (index+step+scenes.length)%scenes.length;
      stage.replaceChildren(card(scenes[index],true));
    }
    show(0);
    root.append(stage,h('div',{class:'shortcuts'},
      h('button',{class:'btn',text:'← Previous · 前へ',onClick:()=>show(-1)}),
      h('button',{class:'btn',text:'Next · 次へ →',onClick:()=>show(1)})),
      h('p',{class:'small muted',text:'Original vignettes inspired by tasting notes. · 試飲の記録から着想した短い創作です。'}));
  } else {
    const list = h('div');
    const search = h('input',{type:'search',placeholder:'Search · 花、cocoa…','aria-label':'Search stories · 探究を検索'});
    function draw() {
      const matches = readings.filter(row=>normKey(row.join(' ')).includes(normKey(search.value)));
      list.replaceChildren(...matches.map(row=>card(row,false)));
      if (!matches.length) list.textContent = 'No stories found. · 該当する読み物はありません。';
    }
    search.oninput = draw;
    draw();
    root.append(h('p',{text:'Pick a question for your next sip. · 気になる問いから、ひと口。'}),search,list);
  }
  const [route,other,sub] = links[Number(!isScene)];
  root.append(h('a',{class:'card',href:'#/'+route,text:other+' · '+sub+' →'}));
  return {title:en+' · '+ja,tab:'dict',back:'#/dict',node:root};
}
