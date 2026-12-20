/* Түсіндіретін интерактивті блоктар. Қосу: <div data-xp="flow|map|steal|glossary"></div>
   <script src="explain.js" data-fab data-progress defer></script>
   data-fab — бұрышта «?» сөздік батырмасы, data-progress — беттің жоғарғы жағында оқу жолағы. */
(function(){
const me=document.currentScript;
const h=(t,a={},...k)=>{const e=document.createElement(t);for(const[n,v]of Object.entries(a)){if(n=='on')for(const[x,f]of Object.entries(v))e.addEventListener(x,f);else if(n=='html')e.innerHTML=v;else e.setAttribute(n,v)}for(const c of k.flat())if(c!=null)e.append(c);return e};

/* ---------- 1. Бір сұраныстың жолы ---------- */
const STEPS=[
 {i:'📄',t:'Сұраныс',m:'Оқырман порталда мақаланы ашады. Сілтеме EZproxy арқылы өтеді: белсенді сессия болмаса, университеттің кіру бетіне жіберіледі.',a:'IP бойынша «жасырын» кіру жабық: кампус Wi-Fi-ы да енді логинсіз ештеңе бермейді.',l:'request url=sciencedirect.com/… ip=…'},
 {i:'🏛',t:'Бірыңғай кіру (SSO)',m:'Университеттің бір логині (IdP Shibboleth, SAML 2.0). Тексеріледі: аккаунт бар ма және деканат пен HR бойынша мәртебесі «оқиды» ма.',a:'Түлек пен жұмыстан кеткеннің аккаунты автоматты өшірілген, сондықтан олар осында тоқтайды.',l:'auth.password user=… result=ok'},
 {i:'📱',t:'Екінші фактор (MFA)',m:'Телефондағы push, TOTP-код немесе FIDO2 кілт. Құпиясөзді білу енді жеткіліксіз: телефон немесе кілт те керек.',a:'Ортақ логинді алған досында иесінің телефоны жоқ, кіру осы жерде тоқтайды.',l:'auth.mfa method=push result=…'},
 {i:'💻',t:'Құрылғы және контекст',m:'Жаңа құрылғы ма, жаңа қала ма? Жаңа құрылғыны сенімді құрылғыдан растау керек, ал иесіне «Бұл сіз бе?» хабарламасы барады.',a:'Иесі «Бұл мен емеспін» деп басса, барлық сессия бірден кері шақырылады.',l:'device.new city=… notify=sent'},
 {i:'🔑',t:'Рөл бойынша құқық',m:'RBAC мен атрибуттар: студент оқиды және күніне 50 PDF-ке дейін жүктейді, түлекке тек ашық ресурстар, әкімшілік бөлім тек кітапханашыға.',a:'Студент аккаунтымен әкімшілік панельге кіру немесе лимиттен асу сұранысы қабылданбайды.',l:'authz role=student res=journal → allow'},
 {i:'📚',t:'Ресурс беріледі',m:'Мақала ашылады. PDF-ке оқырманның аты мен уақыты су белгісі болып басылады, сессия 8 сағатпен шектеледі.',a:'Интернетке тараған PDF кімнен шыққаны бірден көрінеді.',l:'download doc=… watermark=user+time'},
 {i:'🛡',t:'Журнал және детектор',m:'Әр оқиға SIEM-ге түседі. Детектор ережелер бойынша ұпай санайды: 0–39 норма, 40–69 қайта MFA, 70+ сессия бұғатталады және кітапханашыға дабыл барады.',a:'Бот бір сағатта 300 PDF жүктеді: ұпай 85, сессия бұғатталды.',l:'risk score=… rules=[…]'}];
const WHO=[
 {n:'Айгерім, студент',s:[['p','Логин арқылы порталға кірді'],['p','Мәртебе «оқиды», құпиясөз дұрыс'],['p','Телефонында push-ты растады'],['p','Өзінің ноутбугы: сенімді құрылғы'],['p','Рөл «студент»: журналдар ашық'],['p','PDF су белгісімен жүктелді'],['p','Ұпай 5: қалыпты белсенділік']],v:['ok','Өтті. Айгерім мақаланы оқиды. Ол үшін бұл тексерулер дерлік көрінбейді: SSO күніне бір рет, MFA сенімді құрылғыда айына бір рет.']},
 {n:'Құпиясөзді алған досы',s:[['p','Сілтемені ашты'],['p','Айгерімнің логині мен құпиясөзі дұрыс, өйткені Айгерім оны өзі берген'],['s','Push Айгерімнің телефонына кетті, досы оны растай алмайды']],v:['bad','3-қадамда тоқтатылды (MFA). Айгерімге «Жаңа кіру: Windows, Шымкент» хабарламасы барды, оқиға журналға жазылды.']},
 {n:'Түлек (2023 жылы бітірген)',s:[['p','Сілтемені ашты'],['s','HR мен деканат деректері бойынша мәртебесі «бітірді»: аккаунт өшірілген']],v:['bad','2-қадамда тоқтатылды (SSO). Ешкім қолмен ештеңе өшірмеді: студенттер базасымен синхрондау өзі жасады. Түлекке alumni-ресурстарды ұсынуға болады.']},
 {n:'Ұрланған сессиямен бот',s:[['p','Айгерімнің ұрланған cookie-імен келді'],['p','Сессия бұрыннан бар, логин сұралмады'],['p','MFA бұрын өткен, қайта сұралмады'],['f','IP өзгерді: бір сессия енді басқа елден келеді (+25)'],['p','Рөл «студент», журналдар ашық'],['f','Бір сағатта 300 PDF, лимиттен асты (+30)'],['s','Ұпай 85: екі ел, жүктеу жылдамдығы, түнгі уақыт, бірқалыпты ырғақ']],v:['bad','7-қадамда тоқтатылды (детектор). Сессия кері шақырылды, кітапханашыға дабыл барды, Айгерім құпиясөзін ауыстырады.']}];
function flow(root){
 root.classList.add('xp','xflow');
 let w=0,k=-1,timer=null;
 const who=h('div',{class:'who',role:'radiogroup','aria-label':'Кім кіреді'});
 const fill=h('div',{class:'fill'});
 const rail=h('div',{class:'rail'},fill);
 const btns=STEPS.map((s,i)=>h('button',{class:'st',type:'button',on:{click:()=>{stop();if(i<=maxStep())go(i)}}},h('i',{},s.i),h('span',{},`${i+1}. ${s.t}`)));
 rail.append(...btns);
 const cards=h('div',{class:'card3'});
 const verdict=h('div',{class:'verdict','aria-live':'polite'});
 const prev=h('button',{class:'xbtn sec',type:'button',on:{click:()=>{stop();go(Math.max(0,k-1))}}},'← Артқа');
 const next=h('button',{class:'xbtn',type:'button',on:{click:()=>{stop();go(k+1)}}},'Келесі қадам →');
 const play=h('button',{class:'xbtn sec',type:'button',on:{click:()=>{if(timer){stop();return}if(k>=maxStep())go(0);timer=setInterval(()=>{if(k>=maxStep())stop();else go(k+1)},2200);play.textContent='⏸ Тоқтату'}}},'▶ Автоматты');
 const stop=()=>{clearInterval(timer);timer=null;play.textContent='▶ Автоматты'};
 const maxStep=()=>WHO[w].s.length-1;
 WHO.forEach((p,i)=>who.append(h('button',{type:'button',role:'radio','aria-checked':i==0,class:i==0?'on':'',on:{click:e=>{stop();w=i;[...who.children].forEach((b,j)=>{b.classList.toggle('on',j==i);b.setAttribute('aria-checked',j==i)});go(0)}}},p.n)));
 function go(i){
  k=Math.min(i,maxStep());const s=STEPS[k],o=WHO[w].s[k];
  btns.forEach((b,j)=>{b.classList.toggle('on',j==k);b.classList.toggle('done',j<k);b.classList.toggle('stop',j==k&&o[0]=='s');b.style.opacity=j>maxStep()?.35:1});
  fill.style.width=(86*k/6)+'%';
  const st=o[0]=='s'?'⛔ Тоқтатылды':o[0]=='f'?'⚠ Күдікті белгі':'✓ Өтті';
  cards.replaceChildren(
   h('div',{class:'c main'},h('h4',{},`${k+1}-қадам`),h('b',{},s.t),h('p',{},s.m)),
   h('div',{class:'c atk'},h('h4',{},'Осы оқырман үшін'),h('p',{},h('strong',{},st+'. '),o[1]),h('p',{style:'margin-top:8px;color:var(--x-mute);font-size:14px'},s.a)),
   h('div',{class:'c log'},h('h4',{},'Журналға жазылады'),h('code',{},s.l)));
  const end=k==maxStep();
  verdict.className='verdict '+WHO[w].v[0]+(end?' show':'');verdict.textContent=end?WHO[w].v[1]:'';
  prev.disabled=k==0;next.disabled=end;
 }
 root.append(who,rail,cards,verdict,h('div',{class:'xctl'},prev,next,play));
 go(0);
}

/* ---------- 2. Қауіп → қорғаныс картасы ---------- */
const THR=['Ортақ логинді беру','Қолжетімділікті сату','Өшірілмеген түлектер','Тіркелгі деректерін ұрлау','Прокси мен VPN-ді сату','Боттар, жаппай жүктеу','IP-ауқым бойынша кіру','Сессияны ұрлау'];
const CTL=[
 ['Бірыңғай кіру (SSO)',[0,1,4,6],'Кез келген ресурсқа тек университет логинімен кіресіз: IP мен ортақ «кітапхана құпиясөздері» жойылады.'],
 ['MFA: push, TOTP, FIDO2',[0,1,3],'Құпиясөзден басқа телефон немесе кілт керек. Логинді беру не ұрлау жеткіліксіз болады.'],
 ['Сенімді құрылғылар және «Бұл сіз бе?»',[0,1,3,7],'Жаңа құрылғыдан кіру иесіне бірден хабарланады, ол басқа сессияларды бір басумен өшіре алады.'],
 ['HR және деканатпен автоматты өшіру',[2],'Мәртебе «бітірді» немесе «шықты» болған күні аккаунт өзі өшеді.'],
 ['Рөлдер мен лимиттер (RBAC)',[2,5],'Әр рөл тек өзіне керегін көреді, жүктеу саны күнге шектелген.'],
 ['Аномалия детекторы (UEBA)',[0,1,3,4,5,7],'Бір мезгілдегі сессиялар, мүмкін емес саяхат, түнгі жаппай жүктеу ұпай қосады, 70+ болса бұғаттайды.'],
 ['Сессияны құрылғыға байлау',[7,0],'Cookie басқа IP-ге немесе құрылғыға көшсе, сессия жарамсыз болады.'],
 ['Прокси тек SSO арқылы',[4,6],'EZproxy және VPN енді логинсіз жұмыс істемейді, оларды «сервис» ретінде қайта сату мүмкін емес.'],
 ['Су белгісі және жылдамдық шегі',[1,5],'PDF-те оқырманның аты тұрады, ал минутына сұраныс саны шектеледі: боттар баяулайды.'],
 ['Ережелер мен санкциялар',[0,1],'Оқырман алғаш кіргенде келісім береді: логинді бергені үшін ескерту, бұғаттау, тәртіптік шара.']];
function map(root){
 root.classList.add('xp','xmap');
 const cols=h('div',{class:'cols'});
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','wires');svg.setAttribute('aria-hidden','true');
 const tb=THR.map((t,i)=>h('button',{type:'button',on:{click:()=>pick('t',i)}},h('span',{class:'n'},i+1),t));
 const cb=CTL.map((c,i)=>h('button',{type:'button',on:{click:()=>pick('c',i)}},h('span',{class:'n'},String.fromCharCode(65+i)),c[0]));
 const hint=h('div',{class:'hint','aria-live':'polite'},'Сол жақтан қауіпті таңдаңыз: оны қай шаралар жабатыны көрінеді. Немесе оң жақтан шараны таңдап, ол нені жабатынын көріңіз.');
 cols.append(svg,h('div',{class:'thr'},h('h4',{},'Қауіп'),h('ul',{},tb.map(b=>h('li',{},b)))),h('div',{class:'ctl'},h('h4',{},'Қорғаныс шарасы'),h('ul',{},cb.map(b=>h('li',{},b)))));
 let cur=null,last=[];
 function pick(side,i){
  const key=side+i;
  [...tb,...cb].forEach(b=>b.classList.remove('hl','src'));svg.innerHTML='';
  if(cur==key){cur=null;last=[];cols.classList.remove('act');hint.textContent='Таңдау алынды. Кез келген қауіпті немесе шараны басыңыз.';return}
  cur=key;cols.classList.add('act');
  let pairs=[];last=[];
  if(side=='t'){tb[i].classList.add('src');CTL.forEach((c,j)=>{if(c[1].includes(i)){cb[j].classList.add('hl');pairs.push([i,j])}});
   hint.innerHTML=`<b>«${THR[i]}»</b> қаупін ${pairs.length} шара жабады: ${pairs.map(p=>CTL[p[1]][0]).join(', ')}. Бір шара істен шықса да, келесісі ұстайды: бұл «қабатты қорғаныс».`}
  else{cb[i].classList.add('src');CTL[i][1].forEach(t=>{tb[t].classList.add('hl');pairs.push([t,i])});
   hint.innerHTML=`<b>${CTL[i][0]}.</b> ${CTL[i][2]} Жабатын қауіптер: ${CTL[i][1].map(t=>THR[t]).join(', ')}.`}
  last=pairs;wires();
 }
 function wires(){const pairs=last;
  requestAnimationFrame(()=>{const R=cols.getBoundingClientRect();svg.innerHTML=pairs.map(([t,c])=>{const a=tb[t].getBoundingClientRect(),b=cb[c].getBoundingClientRect();const x1=a.right-R.left,y1=a.top+a.height/2-R.top,x2=b.left-R.left,y2=b.top+b.height/2-R.top,m=(x1+x2)/2;return`<path d="M${x1} ${y1} C${m} ${y1} ${m} ${y2} ${x2} ${y2}"/>`}).join('')});
 }
 root.append(cols,hint);
 let rt;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{if(last.length)svg.querySelectorAll('path').forEach(p=>p.style.animation='none'),wires()},150)});
}

/* ---------- 3. Аккаунт ұрлау: бүгін vs жаңа жүйемен ---------- */
const OLD=[
 ['r','21:40','Айгерім фишинг хатындағы «кітапхана жаңартуы» сілтемесіне логин мен құпиясөзін енгізді.'],
 ['r','21:42','Бөгде адам басқа қаладан, басқа құрылғыдан кіреді. Құпиясөз дұрыс, жүйе өткізеді. Айгерім ештеңе білмейді.'],
 ['r','22:10','Логин Telegram-арнада «кітапханаға жазылым» ретінде сатылады. Бір аккаунтта 14 құрылғы.'],
 ['r','03:00','Скрипт түнде 900 PDF жүктеп алады. Ешкім байқамайды, журналды ешкім қарамайды.'],
 ['r','2 аптадан кейін','Баспа COUNTER есебінен аномалияны көріп, бүкіл университеттің қолжетімділігін тоқтатады.']];
const NEW=[
 ['y','21:40','Айгерім фишинг сілтемесіне логин мен құпиясөзін енгізді. Бұл жерге дейін бәрі бірдей.'],
 ['g','21:42','Бөгде адамнан MFA сұралады, ал телефон Айгерімде. Айгерімге хабарлама келеді:',`<span class="push">📱 <b>Аккаунтыңызға жаңа кіру</b><br>Windows · Chrome · Шымкент · 21:42<br>Бұл сіз бе?</span>`],
 ['g','21:43','Айгерім «Бұл мен емеспін» басады. Барлық сессия кері шақырылады, құпиясөзді ауыстыру талап етіледі.'],
 ['g','21:43','Кітапханашыға дабыл: ұпай 85 (жаңа құрылғы, мүмкін емес саяхат, сәтсіз MFA). Оқиға журналда сақталды.'],
 ['g','Егер Айгерім push-ты абайсызда растаса','Детектор 30 минут ішінде 3 құрылғы мен түнгі жаппай жүктеуді көріп, сессияны өзі бұғаттайды.']];
function steal(root){
 root.classList.add('xp','xsteal');
 const mk=(cls,title,arr,sum)=>{const ol=h('ol',{},arr.map(([c,t,p,x])=>h('li',{class:c},h('time',{},t),h('p',{html:p+(x?'<br>'+x:'')}))));const s=h('div',{class:'sum'},sum);return{el:h('div',{class:'col '+cls},h('h3',{},title),ol,s),li:[...ol.children],s}};
 const A=mk('old','Бүгін: тек құпиясөз',OLD,'Нәтиже: 900 мақала тарады, бүкіл ЖОО қолжетімділіктен айырылды.');
 const B=mk('new','Жаңа жүйемен',NEW,'Нәтиже: 0 мақала тарады, баспа ештеңе байқамады, Айгерім 1 минутта білді.');
 let k=0,timer=null;
 const show=n=>{k=n;[A,B].forEach(c=>{c.li.forEach((l,i)=>l.classList.toggle('on',i<k));c.s.classList.toggle('on',k>=c.li.length)});nx.disabled=k>=5};
 const nx=h('button',{class:'xbtn',type:'button',on:{click:()=>{clearInterval(timer);show(k+1)}}},'Келесі сәт →');
 const pl=h('button',{class:'xbtn sec',type:'button',on:{click:()=>{clearInterval(timer);show(0);timer=setInterval(()=>{if(k>=5)clearInterval(timer);else show(k+1)},1600)}}},'▶ Бәрін ойнату');
 const rs=h('button',{class:'xbtn sec',type:'button',on:{click:()=>{clearInterval(timer);show(0)}}},'Басынан');
 root.append(h('div',{class:'xctl'},nx,pl,rs),h('div',{class:'two'},A.el,B.el));
 show(1);
}

/* ---------- 4. Сөздік ---------- */
const G=[
 ['Идентификация','Кіру','Жүйеге «мен кіммін» деп айту: логин, студенттік нөмір.','Жатақханада: «Мен 312-бөлмеденмін» деп айту.'],
 ['Аутентификация','Кіру','Сол адам екеніңді дәлелдеу: құпиясөз, телефон, кілт.','Күзетшіге студенттік билетті көрсету.'],
 ['Авторизация','Құқықтар','Дәлелденген адамға не істеуге болатынын шешу.','Билетің бар, бірақ тек өз қабатыңа кіресің.'],
 ['SSO (бірыңғай кіру)','Кіру','Бір университет логині барлық сервиске жарайды: кітапхана, LMS, пошта.','Бір карта-кілт жатақхананың барлық есігін ашады.'],
 ['SAML 2.0','Кіру','IdP мен сервис арасындағы стандарт: IdP «бұл расталған студент» деп қол қойылған хат береді.','Деканаттың мөрі басылған анықтама.'],
 ['IdP (тұлғаны растаушы)','Кіру','Логинді тексеретін университет жүйесі, біздің жағдайда Shibboleth.','Күзет бекеті.'],
 ['SP (сервис)','Кіру','IdP-ге сенетін ресурс: EZproxy, кітапхана порталы, баспа сайты.','Бекеттен өткендерді кіргізетін оқу залы.'],
 ['Shibboleth','Кіру','Университеттерде кең тараған ашық IdP. Баспалар онымен бірден жұмыс істейді.',''],
 ['MFA (көп факторлы)','Кіру','Екі түрлі дәлел: білетінің (құпиясөз) және бар нәрсең (телефон, кілт).','Билет пен бетіңді салыстыру.'],
 ['TOTP','Кіру','Қолданбадағы 30 секунд сайын өзгеретін 6 таңбалы код.',''],
 ['FIDO2 / Passkey','Кіру','Құрылғыдағы криптографиялық кілт. Фишингке төзімді: жалған сайтқа жұмыс істемейді.','Тек сенің саусақ ізіңмен ашылатын құлып.'],
 ['Сенімді құрылғы','Кіру','Иесі бұрын растаған құрылғы. Жаңасынан кіру иесіне хабарланады.',''],
 ['RBAC','Құқықтар','Рөл бойынша қолжетімділік: студент, магистрант, оқытушы, кітапханашы, түлек.','Студент, вахтёр және комендант кілттері әртүрлі.'],
 ['ABAC','Құқықтар','Атрибуттарды да ескеру: факультет, уақыт, орын, құрылғы.','Түнгі 23:00-ден кейін тек өз қабатың.'],
 ['Ең аз артықшылық','Құқықтар','Әркім жұмысына қажетті ең аз құқықты ғана алады.',''],
 ['Автоматты өшіру (deprovisioning)','Құқықтар','Оқудан не жұмыстан кеткен күні аккаунт өзі жабылады.','Бітірген студенттің карта-кілті өшеді.'],
 ['EZproxy','Кіру','Сырттан кірген оқырманды баспа сайтына университет атынан өткізетін прокси.',''],
 ['Сессия, токен, cookie','Кіру','Кіргеннен кейін браузерде сақталатын «рұқсат қағазы». Ұрланса, логинсіз кіруге болады.','Бір күнге берілген қонақ пропуск.'],
 ['Фишинг','Қауіптер','Жалған хат немесе сайт арқылы құпиясөзді алдау.',''],
 ['Credential stuffing','Қауіптер','Басқа сайттардан ағып кеткен логин мен құпиясөздерді жаппай тексеру.',''],
 ['Мүмкін емес саяхат','Бақылау','Бір аккаунт 10 минут ішінде Алматы мен Франкфурттан кіреді: адам бұлай ұша алмайды.',''],
 ['SIEM','Бақылау','Барлық журналдарды бір жерге жинап, ережелер бойынша талдайтын жүйе.','Барлық камераның бір мониторы.'],
 ['UEBA','Бақылау','Әр пайдаланушының әдеттегі мінез-құлқын үйреніп, одан ауытқуды табатын аналитика.','Күзетші сені таниды да, түнде келсең сұрайды.'],
 ['Тәуекел ұпайы','Бақылау','Ережелердің ұпайлар қосындысы 0–100. 40+ қайта MFA, 70+ бұғат.',''],
 ['Аудит журналы','Бақылау','Кім, қашан, қайдан, не істегені туралы өзгертілмейтін жазбалар.','Вахтадағы кіру кітабы.'],
 ['COUNTER есебі','Бақылау','Баспа университетке беретін пайдалану статистикасы. Аномалияны баспа осы есептен көреді.',''],
 ['Су белгісі','Бақылау','PDF-ке басылған оқырман аты мен уақыт. Тараған файлдың көзі көрінеді.',''],
 ['Rate limiting','Бақылау','Минутына не күніне сұраныс санын шектеу. Боттарды баяулатады.','']];
function glossary(root){
 root.classList.add('xp','xgl');
 const cats=['Барлығы','Кіру','Құқықтар','Қауіптер','Бақылау'];let cat=0;
 const q=h('input',{type:'search',placeholder:'Терминді іздеу: MFA, SSO, сессия…','aria-label':'Терминді іздеу'});
 const chips=h('div',{class:'chips'},cats.map((c,i)=>h('button',{type:'button',class:i==0?'on':'',on:{click:()=>{cat=i;[...chips.children].forEach((b,j)=>b.classList.toggle('on',j==i));draw()}}},c)));
 const grid=h('div',{class:'grid'});
 const draw=()=>{const s=q.value.trim().toLowerCase();const r=G.filter(g=>(cat==0||g[1]==cats[cat])&&(!s||(g[0]+' '+g[2]).toLowerCase().includes(s)));
  grid.replaceChildren(...(r.length?r.map(g=>h('div',{class:'t'},h('span',{class:'tag'},g[1]),h('b',{},g[0]),h('p',{},g[2]),g[3]?h('p',{class:'an'},'Қарапайым: '+g[3]):null)):[h('div',{class:'empty'},'Ештеңе табылмады.')]))};
 q.addEventListener('input',draw);
 root.append(h('div',{class:'bar'},q,chips),grid);draw();
}

const M={flow,map,steal,glossary};
function init(){
 document.querySelectorAll('[data-xp]').forEach(e=>{if(!e.dataset.xpDone&&M[e.dataset.xp]){e.dataset.xpDone=1;M[e.dataset.xp](e)}});
 if(me&&me.hasAttribute('data-fab')&&!document.querySelector('.xfab')){
  const body=h('div');glossary(body);
  const close=()=>{dr.classList.remove('open');fab.focus()};
  const dr=h('aside',{class:'xdrawer','aria-label':'Терминдер сөздігі'},h('div',{class:'xhead'},h('h3',{},'Терминдер сөздігі'),h('button',{type:'button','aria-label':'Жабу',on:{click:close}},'×')),body);
  const fab=h('button',{class:'xfab',type:'button',title:'Терминдер сөздігі','aria-label':'Терминдер сөздігі',on:{click:()=>{dr.classList.toggle('open');if(dr.classList.contains('open'))dr.querySelector('input').focus()}}},'?');
  addEventListener('keydown',e=>{if(e.key=='Escape'&&dr.classList.contains('open'))close()});
  document.body.append(fab,dr);
 }
 if(me&&me.hasAttribute('data-progress')){const p=h('div',{class:'xprog'});document.body.append(p);const u=()=>{const d=document.documentElement;p.style.width=(100*d.scrollTop/Math.max(1,d.scrollHeight-d.clientHeight))+'%'};addEventListener('scroll',u,{passive:true});u()}
}
if(document.readyState=='loading')document.addEventListener('DOMContentLoaded',init);else init();
window.CaseExplain={init};
})();
