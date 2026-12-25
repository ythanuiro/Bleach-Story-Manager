import {episodes as list} from './episodes.js';
import {pad,skills,clock,complete,active} from './engine.js';
const esc = v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const opt = (k,t,v) => `<option value="${esc(k)}" ${String(k)===String(v)?'selected':''}>${esc(t)}</option>`;
const btn = (id,text,cls='',disabled=false) => `<button type="button" data-do="${id}" class="${cls}" ${disabled?'disabled':''}>${esc(text)}</button>`;
const select=(key,label,options)=>`<label>${label}<select data-k="${key}">${options}</select></label>`;
const input=(key,label,v,limit=90)=>`<label>${label}<input type="text" data-k="${key}" maxlength="${limit}" value="${esc(v)}"></label>`;
const box = (k,label,checked,disabled=false) => `<label class="tick"><input data-k="${k}" type="checkbox" ${checked?'checked':''} ${disabled?'disabled':''}><span>${esc(label)}</span></label>`;
function profiles(c,s){
    let profiles=[];
    try{profiles=c.ConnectionManagerRequestService?.getSupportedProfiles()||[];}catch{}
    if(s.profile&&!profiles.some(p=>p.id===s.profile))profiles.push({id:s.profile,name:'Профиль недоступен'});
    return opt('','Текущее подключение',s.profile)+profiles.map(p=>opt(p.id,p.name,s.profile)).join('');
}
function marks(s){
    return list[s.ep].checks.map((t,i)=>{
        const m=s.marks[i];
        return `<div class="task">${box('check'+i,t,m,!active(s))}
            ${m?.quote?`<small>№ ${m.n} · «${esc(m.quote)}»</small>`:''}</div>`;
    }).join('');
}
function trail(s){
    return s.history.map(row=>`<details><summary>${pad(row.ep)} · ${esc(list[row.ep].title)} ${row.forced?'↷':'✓'}</summary>
        <p>Глава ${row.chapter} · ${esc(row.uryu)} / ${esc(row.ari)}</p>
        ${list[row.ep].checks.map((x,i)=>`<p>${row.marks[i]?'✓':'○'} ${esc(x)}</p>`).join('')}</details>`).reverse().join('') || '<p>Здесь появятся пройденные эпизоды.</p>';
}
export function display(c,s,ui){
    const status=`<div role="status" id="status" ${!ui.msg?'hidden':''}>${esc(ui.msg)}</div>`;
    if(!c.chatId||!c.chat?.length)return '<p>Открой переписку с Урю, затем включи управление сюжетом.</p>';
    const chat=`<p class="sub">${esc(c.name2)} · ${esc(c.chatId)}</p>`;
    if(!s?.on)return `${chat}${status}
       <h3>${s?'Прогресс сохранён':'Канон в этом чате'}</h3>
       ${s?`<p>Эпизод ${pad(s.ep)} · ${esc(list[s.ep].title)}</p>`:select('start','Начальный эпизод',list.slice(1).map((e,i)=>opt(i+1,pad(i+1)+' · '+e.title,1)).join(''))}
       <p>Менеджер сам подключит сюжетные записи. Фоновые запросы по умолчанию выключены.</p>
       ${btn('enable',s?'Продолжить':'Включить в этом чате','primary wide')}`;
    const ep=list[s.ep],count=Object.keys(s.marks).length,total=ep.checks.length;
    const h=clock(c);
    const tabs=[['scene','Сцена'],['world','Герои'],['history','Журнал'],['settings','Режим']];
    const heading=`<section class="hero">
        <div class="row"><strong>${s.end?'ФИНАЛ':s.pause?'ПАУЗА':'ЭПИЗОД '+pad(s.ep)+' / 20'}</strong>
        <span>Глава <span id="counter">${s.chapter}</span> / 286</span></div>
        <h3>${esc(ep.title)}</h3><div class="sub">${esc(ep.act)}</div>
        <div class="steps" aria-hidden="true">${list.slice(1).map((_,i)=>`<i class="${s.end||i+1<s.ep?'past':i+1===s.ep?'now':''}"></i>`).join('')}</div>
        <div class="row"><span>${h?esc(h.date+' · '+h.time):'Мир Bleach'}</span>
        ${!s.end?btn('pause',s.pause?'▶ Продолжить':'Ⅱ Пауза','mini'):'Предел канона'}</div></section>
        <nav>${tabs.map(([k,t])=>btn('tab-'+k,t,k===ui.tab?'selected':'')).join('')}</nav>
        ${status}${ui.busy?btn('cancel','Отменить ожидание','wide'):''}`;
    let body='';
    if(ui.tab==='scene'){
        body=`<div class="pair"><div><b>АРИ</b>${esc(s.ari||'Не указано')}</div><div><b>УРЮ</b>${esc(s.uryu||'Не указано')}</div></div>
          ${s.end?'<p>Глава 286. Продвижение завершено. Можно продолжать локальную сцену.</p>':
              s.pause?'<p>Свободный отыгрыш. Сюжетная книга и проверки приостановлены.</p>':
              `<div class="row"><strong>События · ${count}/${total}</strong><span>${s.mode==='auto'?'Авто':s.mode==='ask'?'С подтверждением':'Вручную'}</span></div>
              ${marks(s)}
              ${complete(s)?'<p class="ok">Все условия отмечены. Можно закончить эпизод.</p>':''}
              ${s.mode==='manual'?'':btn('analyze','Проверить сцену',complete(s)?'wide':'primary wide',ui.busy)+`<small>Один запрос к модели · до ${s.depth} сообщений. ${s.frequency?'Автопроверка включена.':'Фоновые проверки выключены.'}</small>`}`}
          <div class="row actions">${btn('back','Назад','',!s.history.length||s.pause)}${btn('next',s.ep===20?(complete(s)?'Завершить':'К границе 286…'):complete(s)?'Следующий эпизод':'Пропустить…',complete(s)?'primary':'',!active(s))}</div>
          <small>${esc(ui.book||'Сюжетные записи')} · ${active(s)?'00 + '+pad(s.ep):'сюжет выключен'}</small>`;
    }else if(ui.tab==='world'){
        body=`${input('ari','Ари',s.ari)}${input('uryu','Урю',s.uryu)}
        ${h?.place?`<div class="hint">HearthTide · ${esc(h.place)}${btn('copy','Применить к Ари','mini')}</div>`:''}
        ${input('bond','Отношения',s.bond,180)}
        ${box('promise','Обещание Рюкену дано',s.promise)}
        <h4>Силы квинси</h4>
        ${s.ep<9?'<small>Восстановление станет доступно в эпизоде 09.</small>':''}
        ${skills.map((x,i)=>box('power'+i,x,s.powers.includes(x),s.ep<9)).join('')}
        ${input('equipment','Снаряжение',s.equipment,120)}
        <label>Факты, ранения и секреты<textarea rows="4" data-k="notes" maxlength="650" placeholder="Укажи, что произошло и кто об этом знает.">${esc(s.notes)}</textarea></label>
        <small>Эти сведения видит модель. Изменения сохраняются при выходе из поля.</small>`;
    }else if(ui.tab==='history'){
        body=`<h4>Пройдено · ${s.history.length} / 20</h4>${trail(s)}
        <small>↷ Переход с пропущенными событиями. «Назад» на вкладке «Сцена» возвращает состояние перед переходом. Текст переписки не меняется.</small>`;
    }else{
        body=`${chat}${select('mode','Продвижение',[['manual','Вручную'],['ask','С подтверждением'],['auto','Автоматически']].map(([k,t])=>opt(k,t,s.mode)).join(''))}
        <p>${s.mode==='manual'?'Ты отмечаешь события и меняешь эпизоды самостоятельно. Запросов нет.':s.mode==='auto'?'Когда модель подтвердит все условия, менеджер переключит один эпизод. Проверяй выводы модели.':'Модель отмечает события. Переход к следующему эпизоду подтверждаешь ты.'}</p>
        ${s.mode==='manual'?'':select('frequency','Анализ сцены',[[0,'Только по кнопке'],[1,'После каждого ответа'],[2,'Каждые 2 ответа'],[3,'Каждые 3 ответа'],[5,'Каждые 5 ответов']].map(([k,t])=>opt(k,t,s.frequency)).join(''))+
            select('depth','Последние сообщения',[4,8,12,16].map(k=>opt(k,k,s.depth)).join(''))+select('profile','Модель анализа',profiles(c,s))+
            '<small>Каждая проверка отправляет фрагмент чата и условия выбранной модели. Расходуются токены. Другой профиль можно создать в диспетчере подключений.</small>'}
        <label>Глава манги · 183–286<input type="number" min="183" max="286" data-k="chapter" value="${s.chapter}" ${s.end?'disabled':''}></label>
        <small>Ориентир эпизода · ${ep.min}–${ep.max}. Счётчик можно уточнить. Сам по себе он не переключает события.</small>
        <div class="actions">${btn('off','Выключить в этом чате','wide')}</div>`;
    }
    const moves=Object.entries(ui.moves||{}).map(([k,p])=>`<div class="hint">${k==='ari'?'Ари':'Урю'} · ${esc(p.place)}<small>«${esc(p.quote)}»</small>${btn('move-'+k,'Применить','mini')}${btn('drop-'+k,'Скрыть','mini')}</div>`).join('');
    return heading+moves+body;
}
