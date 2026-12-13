(()=>{
'use strict';
const bar=document.getElementById('rockFestivalBar'),track=document.getElementById('rockFestivalTrack');
if(!bar||!track)return;
const flagSrc=bar.querySelector('.rock-festival-flag')?.src||'./assets/startup-media/62c4b7d4d02b6717ca3d.jpeg';
const base='./assets/festival-banners/';
const API='https://calendar.newsbihani.com/api/holidays';
const dayOf=(date=new Date())=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kathmandu',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);const v=t=>p.find(x=>x.type===t).value;return v('year')+'-'+v('month')+'-'+v('day')};
const starts={
2083:['2026-04-14','2026-05-15','2026-06-15','2026-07-17','2026-08-17','2026-09-17','2026-10-18','2026-11-17','2026-12-16','2027-01-15','2027-02-13','2027-03-15','2027-04-14'],
2084:['2027-04-14','2027-05-15','2027-06-15','2027-07-17','2027-08-17','2027-09-17','2027-10-17','2027-11-16','2027-12-16','2028-01-14','2028-02-13','2028-03-14','2028-04-13']
};
const seasons=['basanta','grishma','grishma','barsha','barsha','sharad','sharad','hemanta','hemanta','shishir','shishir','basanta'];
const bsOf=day=>{for(const [year,months] of Object.entries(starts)){for(let i=0;i<12;i++){if(day>=months[i]&&day<months[i+1])return {year:+year,month:i+1,day:1+Math.round((Date.parse(day)-Date.parse(months[i]))/86400000),season:seasons[i]}}}return null};
const rules=[
['chaite-dashain',/चैते\s*दश[ैई]|chaite\s*dashain/i],
['ram-navami',/राम\s*नवमी|ram\s*navami/i],
['dashain',/बडा\s*दश[ैई]|दशैँ|दशैं|दसैँ|दसैं|विजया\s*दशमी|घटस्थापना|फूलपाती|फुलपाती|महाअष्टमी|महानवमी|कोजाग्रत|dashain|ghatasthapana|phulpati/i],
['tihar',/तिहार|भाइटीका|भाइटिका|भाईटीका|लक्ष्मी\s*पूजा|गोवर्धन|गोरु\s*पूजा|धनतेरस|tihar|deepawali|bhai\s*tika|laxmi\s*puja/i],
['mha-puja',/म्ह[ः:]?\s*पूजा|mha\s*puja/i],['nepal-sambat',/नेपाल\s*संवत्?|nepal\s*sambat/i],
['sakela-chandi',/चण्डी\s*पूर्णिमा|चन्डी\s*पूर्णिमा|चण्डी\s*नाच|chandi\s*(purnima|nach)/i],
['sakela-ubhauli',/उभौली|ubhauli/i],['sakela-udhauli',/उधौली|udhauli/i],
['chasok-tangnam',/चासोक\s*तङ्?नाम|चासोक\s*तङ्नाम|chasok\s*tangnam/i],
['tamu-lhosar',/तमु\s*ल्हो[सछ]ार|tamu\s*l[ho]*s[ae]r/i],
['sonam-lhosar',/सोनाम\s*ल्हो[सछ]ार|sonam\s*l[ho]*s[ae]r/i],
['gyalpo-lhosar',/ग्याल्पो\s*ल्हो[सछ]ार|gyalpo\s*l[ho]*s[ae]r/i],
['lhosar',/ल्होसार|ल्होछार|l[ho]*s[ae]r/i],
['chhath',/छठ|chh?ath/i],['holi',/होली|फागु\s*पूर्णिमा|holi|fagu\s*purnima/i],['teej',/हरितालिका|तीज|teej/i],
['buddha',/बुद्ध\s*(जयन्ती|जयन्ति|पूर्णिमा)|buddha\s*(jayanti|purnima)/i],
['maghe',/माघे\s*(संक्रान्ति|सङ्क्रान्ति|संक्रांति)|maghe\s*sankranti/i],['maghi',/माघी|maghi/i],
['shivaratri',/शिवरात्रि|शिवरात्री|shivaratri/i],['saraswati',/सरस्वती\s*पूजा|वसन्त\s*पञ्चमी|बसन्त\s*पञ्चमी|श्रीपञ्चमी|saraswati\s*puja|basanta\s*panchami/i],
['nag-panchami',/नाग\s*पञ्चमी|नाग\s*पंचमी|nag\s*panchami/i],['janai',/जनै\s*पूर्णिमा|रक्षा\s*बन्धन|रक्षाबन्धन|janai\s*purnima|raksha\s*bandhan/i],
['krishna',/कृष्ण\s*जन्माष्टमी|कृष्णाष्टमी|krishna\s*janma/i],['gai-jatra',/गाई\s*जात्रा|गाईजात्रा|gai\s*jatra/i],
['indra-jatra',/इन्द्र\s*जात्रा|इन्द्रजात्रा|indra\s*jatra/i],['yomari',/योमरी\s*पुन्हि|योमरी\s*पुन्ही|yomari/i],
['machhindranath',/रातो\s*मच्छिन्द्रनाथ|rato\s*machhindranath/i],['bisket',/बिस्केट|बिस्का\s*जात्रा|bisket/i],
['eid-fitr',/ईद\s*(उल|अल)?\s*फित्र|इदुल\s*फित्र|eid\s*(al[- ]?)?fitr/i],['eid-adha',/बकर\s*ईद|बकरिद|ईद\s*(उल|अल)?\s*अजहा|eid\s*(al[- ]?)?adha/i],
['gaura',/गौरा\s*पर्व|gaura/i],['jitiya',/जितिया|jitiya/i],['sama-chakeva',/सामा\s*चकेवा|sama\s*chakeva/i],
['christmas',/क्रिसमस|christmas/i],['nepali-new-year',/नेपाली\s*नयाँ\s*वर्ष|नव\s*वर्ष|nepali\s*new\s*year/i],
['english-new-year',/अङ्ग्रेजी\s*नयाँ\s*वर्ष|अंग्रेजी\s*नयाँ\s*वर्ष|english\s*new\s*year/i],['asar15',/धान\s*दिवस|असार\s*१५|asar\s*15|rice\s*planting/i]
];
const named=name=>{let hits=rules.filter(([,re])=>re.test(name)).map(([id])=>id);if(hits.includes('chaite-dashain'))hits=hits.filter(x=>x!=='dashain');if(hits.some(x=>['tamu-lhosar','sonam-lhosar','gyalpo-lhosar'].includes(x)))hits=hits.filter(x=>x!=='lhosar');return hits};
const verified={
'2026-04-14':['nepali-new-year'],'2026-05-01':['sakela-chandi','sakela-ubhauli','buddha'],
'2026-06-29':['asar15'],'2026-08-17':['nag-panchami'],'2026-08-28':['janai'],'2026-08-29':['gai-jatra'],'2026-09-04':['krishna','gaura'],'2026-09-14':['teej'],'2026-09-25':['indra-jatra'],'2026-10-04':['jitiya'],
'2026-11-10':['tihar','mha-puja','nepal-sambat'],'2026-11-15':['chhath'],'2026-12-24':['sakela-udhauli','yomari','chasok-tangnam'],'2026-12-25':['christmas'],'2026-12-30':['tamu-lhosar'],
'2027-01-01':['english-new-year'],'2027-01-15':['maghe','maghi'],'2027-02-07':['sonam-lhosar'],'2027-02-11':['saraswati'],'2027-03-06':['shivaratri'],'2027-03-09':['gyalpo-lhosar'],'2027-03-21':['holi'],'2027-03-22':['holi']
};
const local=(day,bs)=>{const ids=[...(verified[day]||[])];if(day>='2026-10-11'&&day<='2026-10-25')ids.push('dashain');if(day>='2026-11-07'&&day<='2026-11-12')ids.push('tihar');if(day.endsWith('-12-25'))ids.push('christmas');if(day.endsWith('-01-01'))ids.push('english-new-year');if(bs){if(bs.month===1&&bs.day===1)ids.push('nepali-new-year');if(bs.month===3&&bs.day===15)ids.push('asar15');if(bs.month===10&&bs.day===1)ids.push('maghe','maghi');if(bs.month===9&&bs.day===15)ids.push('tamu-lhosar')}return [...new Set(ids)]};
let signature='',activeDay='',seq=0,lastAttempt=0,calendarReady=false;
const flagItem=()=>{const d=document.createElement('div');d.className='rock-festival-item rock-festival-flag-item';const im=document.createElement('img');im.className='rock-festival-flag';im.src=flagSrc;im.alt='ROCK ESPORTS flag';d.append(im);const words=document.createElement('div');words.className='rock-festival-copy';const title=document.createElement('strong');title.className='rock-festival-title';title.textContent='ROCK ESPORTS';const msg=document.createElement('span');msg.textContent='ONE TEAM • ONE DREAM';words.append(title,msg);d.append(words);return d};
const photoItem=id=>{const d=document.createElement('div');d.className='rock-festival-item rock-festival-art';const im=document.createElement('img');im.className='rock-festival-image';im.src=base+id+'.webp';im.alt='ROCK ESPORTS — '+id.replace(/-/g,' ');im.style.objectFit='contain';im.style.objectPosition='center';im.onerror=()=>{if(d.isConnected)d.replaceWith(flagItem())};d.append(im);return d};
const render=(ids,bs)=>{const list=ids.length?ids:bs?[null,bs.season]:[null];const key=list.join('|');if(signature===key)return;signature=key;bar.className='rock-festival-bar'+(ids.length?' is-festival':'');bar.dataset.season=bs?.season||'';bar.dataset.festivals=ids.join(',');track.replaceChildren(...[...list,...list].map(id=>id?photoItem(id):flagItem()))};
const lookup=async(year)=>{const ctl=new AbortController();const timeout=setTimeout(()=>ctl.abort(),5500);try{const res=await Promise.allSettled(['public','festival','regional','observance'].map(async type=>{const r=await fetch(API+'?year='+year+'&type='+type,{signal:ctl.signal,cache:'default'});if(!r.ok)throw Error('calendar');const data=await r.json();return Array.isArray(data.events)?data.events:[]}));return res.flatMap(r=>r.status==='fulfilled'?r.value:[])}finally{clearTimeout(timeout)}};
const refresh=async(force=false)=>{const day=dayOf(),bs=bsOf(day);if(day===activeDay&&!force&&(calendarReady||Date.now()-lastAttempt<3*3600000))return;if(day!==activeDay)calendarReady=false;activeDay=day;lastAttempt=Date.now();const thisSeq=++seq;const fallback=local(day,bs);render(fallback,bs);let events=[];const year=bs?.year||(+day.slice(0,4)+(day.slice(5)<='04-13'?56:57));try{const key='rock-calendar-festival-v3:'+day;const cached=sessionStorage.getItem(key);if(cached)events=JSON.parse(cached);else{events=await lookup(year);if(events.length)sessionStorage.setItem(key,JSON.stringify(events))}}catch{}if(thisSeq!==seq||day!==dayOf())return;calendarReady=events.length>0;const eventTitle=e=>[e.titleNe,e.titleEn,e.title,e.name].filter(Boolean).join(' ');const fromDay=events.filter(e=>e.adIso===day).flatMap(e=>named(eventTitle(e)));for(const [id,start,end] of [['dashain',/घटस्थापना|ghatasthapana/i,/कोजाग्रत|kojagrat|द्वादशी.*दशैँ|dashain.*dwadashi/i],['tihar',/काग तिहार|कुकुर तिहार|kag tihar|kukur tihar/i,/भाइटीका|भाइटिका|bhai\s*tika/i]]){const a=events.filter(e=>start.test(eventTitle(e))).map(e=>e.adIso).filter(Boolean).sort()[0];const b=a&&events.filter(e=>end.test(eventTitle(e))&&e.adIso>=a&&(Date.parse(e.adIso)-Date.parse(a))/86400000<=16).map(e=>e.adIso).sort()[0];if(a&&b&&day>=a&&day<=b)fromDay.push(id)}const ids=[...new Set([...fallback,...fromDay])];render(ids,bs)};
refresh();setInterval(()=>refresh(),30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
})();