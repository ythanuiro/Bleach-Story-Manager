import { episodes } from './episodes.js';
import { KEY,BOOK,begin,skills,pad,clean,clock,active,complete,advance,back,route,direction,sample,question,evidence } from './engine.js';
import { display } from './view.js';

const ctx=()=>globalThis.SillyTavern.getContext();
const state=(c=ctx())=>c.chatId?c.chatMetadata?.[KEY]:null;
const ui={tab:'scene',msg:'',moves:{},busy:false,book:''};
let host,root,body,job,scheduled,received,running=false,revision=0;
const notice=(text,type='info')=>globalThis.toastr?.[type]?.(text,'Bleach Story Manager',{escapeHtml:true});
const same=(c,s)=>ctx().chatId===c.chatId && state()===s;
const editing=()=>['INPUT','TEXTAREA'].includes(root.activeElement?.tagName)&&root.activeElement?.type!=='checkbox';
function render(){
    const c=ctx(),s=state(c);
    body.innerHTML=display(c,s,ui);
    root.querySelector('#indicator').textContent=s?.on?(s.end?'286':s.pause?'Ⅱ':pad(s.ep)):'';
}
function inject(){
    const c=ctx(),s=state(c);
    c.setExtensionPrompt(KEY,direction(s,clock(c)),1,1,false,0);
}
function save(redraw=true){
    revision++;
    inject();
    const c=ctx();
    void Promise.resolve(c.saveMetadata()).catch(()=>notice('Не удалось сохранить состояние чата.','error'));
    if(redraw)render();
}
function cancel(){
    clearTimeout(scheduled);
    received=null;
    if(job){job.controller.abort();job=null;}
    ui.busy=false;
}
function reset(){
    cancel(); revision++; running=false;
    Object.assign(ui,{tab:'scene',msg:'',moves:{},book:''});
    inject();render();
}
async function lore(payload){
    const c=ctx(),s=state(c);
    if(!s?.on || !Array.isArray(payload?.chatLore))return;
    let entries;
    if(active(s)){
        try{entries=(await c.loadWorldInfo(BOOK))?.entries;}catch{/* use bundled copy */}
    }
    if(!same(c,s)||!s.on)return;
    route(payload,s,entries);
    ui.book=entries?.[0]&&entries?.[s.ep]?'Книга Таверны':'Встроенная копия';
}
function next(s,forced=false,automatic=false){
    if(!advance(s,ctx().chat.length,forced))return;
    ui.moves={};
    ui.msg=s.end?'Предел главы 286 достигнут.':(automatic?'Автопереход · ':'Открыт эпизод ')+pad(s.ep)+' · '+episodes[s.ep].title;
    if(automatic)notice(ui.msg,'success');
}
function invalidate(){
    cancel(); revision++;
    ui.moves={};ui.msg='';
}
function click(action){
    const c=ctx(),s=state(c);
    if(action.startsWith('tab-')){ui.tab=action.slice(4);render();return;}
    if(action==='enable'){
        if(!c.chatId||!c.chat?.length)return;
        if(!c.eventTypes.WORLDINFO_ENTRIES_LOADED){ui.msg='В этой версии нет нужного события World Info.';render();return;}
        const n=Number(root.querySelector('[data-k=start]')?.value)||1;
        if(s)s.on=true;
        else c.chatMetadata[KEY]=begin(n);
        ui.msg='Включено для этой переписки. Проверь позиции на вкладке «Герои».';
        save();return;
    }
    if(!s?.on)return;
    if(action==='analyze'){void review();return;}
    if(action==='cancel'){cancel();ui.msg='Результат не будет применён. Запрос мог уже уйти модели.';render();return;}
    if(action.startsWith('move-')||action.startsWith('drop-')){
        const k=action.split('-')[1];
        if(!ui.moves[k])return;
        if(action.startsWith('move-'))s[k]=ui.moves[k].place;
        delete ui.moves[k];save();return;
    }
    if(action==='next'&&!complete(s)&&!confirm('Оставить неотмеченные события пропущенными и принять итог эпизода? При переходе обновятся связанные с ним силы, обещания и место.'))return;
    if(action==='back'&&!confirm('Вернуть состояние перед последним переходом? Переписка останется без изменений.'))return;
    invalidate();
    switch(action){
        case 'off': s.on=false;ui.tab='scene';break;
        case 'pause':
            s.pause=!s.pause; s.since=0;
            if(s.pause)s.pauseAt=c.chat.length;
            else if(c.chat.length!==s.pauseAt)s.cut=c.chat.length;
            break;
        case 'next': next(s,true);break;
        case 'back': back(s);ui.msg='Возвращено состояние перед переходом. Проверь отметки.';break;
        case 'copy': s.ari=clock(c)?.place||s.ari;break;
        default:return;
    }
    save();
}
function change(el){
    const k=el.dataset.k,s=state();
    if(!s?.on||!k)return;
    const value=el.value;
    const text=['ari','uryu','bond','notes','equipment'].includes(k);
    if(text){
        s[k]=clean(value,Number(el.maxLength)||120);
        el.value=s[k];
        save(false);return;
    }
    if(k.startsWith('check')){
        const i=Number(k.slice(5));
        if(!active(s)||!episodes[s.ep].checks[i])return;
        if(el.checked)s.marks[i]={manual:true};
        else delete s.marks[i];
        if(s.ep===9&&i===0)s.powers=el.checked?[...skills]:[];
        if(s.ep===3&&i===1)s.promise=el.checked;
    }else if(k.startsWith('power')&&s.ep>=9){
        const x=skills[Number(k.slice(5))];
        s.powers=skills.filter(p=>p===x?el.checked:s.powers.includes(p));
    }else if(k==='promise')s.promise=el.checked;
    else if(k==='chapter'&&!s.end){
        s.chapter=Math.min(286,Math.max(183,Math.trunc(Number(value))||s.chapter));
        el.value=s.chapter;
    }else if(k==='frequency'||k==='depth'){
        s[k]=Number(value); s.since=0;
    }else if(k==='mode'||k==='profile'){
        s[k]=value;s.since=0;
        if(value==='manual')s.frequency=0;
        if(value==='auto'&&s.frequency===0)s.frequency=1;
    }else return;
    invalidate();
    if(k==='mode'&&value==='auto')ui.msg='Автопереход включён. Проверь частоту запросов ниже.';
    if(k==='chapter'){root.querySelector('#counter').textContent=s.chapter;save(false);return;}
    save();
}
// Use the active ST connection or a user-selected connection profile. Never read credentials.
async function request(c,s,prompt,signal){
    const messages=[{role:'user',content:prompt}];
    if(s.profile){
        const svc=c.ConnectionManagerRequestService;
        if(!svc?.getSupportedProfiles?.().some(p=>p.id===s.profile))throw Error('profile');
        const result=await svc.sendRequest(s.profile,messages,1400,{stream:false,signal,extractData:true,includePreset:false,includeInstruct:true});
        return typeof result==='string'?result:result?.content;
    }
    return c.generateRaw({prompt:messages,responseLength:1400,trimNames:false});
}
async function review(){
    const c=ctx(),s=state(c);
    if(!active(s)||job||s.mode==='manual')return;
    clearTimeout(scheduled);
    if(running){ui.msg='Дождись завершения ответа.';render();return;}
    if(complete(s)){
        if(s.mode==='auto'){next(s,false,true);save();}
        else{ui.msg='Все события отмечены. Подтверди переход кнопкой ниже.';render();}
        return;
    }
    const rows=sample(c.chat,s);
    if(!rows.length){ui.msg='В этом эпизоде ещё нет новых реплик.';render();return;}
    const task=job={controller:new AbortController(),marker:'[BSM-'+globalThis.crypto.getRandomValues(new Uint32Array(2)).join('-')+']'};
    const rev=revision,ep=s.ep;
    ui.busy=true;ui.msg='Идёт проверка сцены…';ui.moves={};render();
    let timer;
    function valid(){
        return job===task&&rev===revision&&same(c,s)&&active(s)&&s.ep===ep&&
            JSON.stringify(rows)===JSON.stringify(sample(ctx().chat,s));
    }
    try{
        const raw=await Promise.race([
            request(c,s,question(s,rows,task.marker),task.controller.signal),
            new Promise((_,reject)=>{timer=setTimeout(()=>{task.controller.abort();reject(Error('timeout'));},120000);})
        ]);
        if(!valid()){if(job===task)ui.msg='Сцена изменилась. Результат отброшен.';return;}
        const {marks,moves}=evidence(raw,rows,s);
        Object.assign(s.marks,marks);
        if(s.ep===9 && marks[0])s.powers=[...skills];
        if(s.ep===3 && marks[1])s.promise=true;
        const count=Object.keys(marks).length;
        s.since=0;
        ui.msg=count?'Подтверждено событий: '+count+'. Проверь цитаты.':'Новых подтверждённых событий нет.';
        if(s.mode==='auto'){
            for(const [k,v] of Object.entries(moves))s[k]=v.place;
            if(complete(s))next(s,false,true);
        }else{
            ui.moves=moves;
            if(complete(s)){ui.msg='Все события отмечены. Подтверди переход.';notice(ui.msg);}
        }
        save(false);
    }catch(err){
        if(!valid())return;
        ui.msg=err.message==='timeout'?'За две минуты ответ не получен.':err.message==='profile'?'Выбранный профиль недоступен.':err.message?.startsWith('Модель не вернула')?err.message:'Ошибка анализа. Проверь подключение к модели.';
        if(s.frequency){s.frequency=0;ui.msg+=' Фоновые проверки выключены.';save(false);}
        notice(ui.msg,'warning');
    }finally{
        clearTimeout(timer);
        if(job===task){job=null;ui.busy=false;if(!editing())render();}
    }
}
function afterReply(){
    running=false;
    const item=received;received=null;
    const c=ctx(),s=state(c);
    if(!item||!active(s)||item.s!==s||s.mode==='manual'||!s.frequency||complete(s))return;
    clearTimeout(scheduled);
    scheduled=setTimeout(()=>{
        if(!same(c,s)||running||!active(s)||!s.frequency||!c.chat[item.id]?.mes||item.id!==c.chat.length-1)return;
        if(editing()||job)return;
        s.since=(s.since||0)+1;
        if(s.since>=s.frequency){s.since=0;void review();}
        else{save();}
    },1600);
}
function install(){
    const target=document.querySelector('#extensions_settings2')||document.querySelector('#extensions_settings');
    if(!target||document.getElementById('bleach-story-manager'))return;
    host=document.createElement('div');host.id='bleach-story-manager';
    root=host.attachShadow({mode:'open'});
    root.innerHTML=`<link rel="stylesheet" href="${new URL('./style.css',import.meta.url).href}">
    <details id="panel"><summary><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 22 12 12 22 2 12Z M12 2v20M2 12h20M12 7l5 5-5 5-5-5Z" stroke-width="1.5"/></svg>Bleach Story Manager <strong id="indicator"></strong></summary><main></main></details>`;
    target.append(host);body=root.querySelector('main');
    root.querySelector('#panel').addEventListener('toggle',()=>{if(root.querySelector('#panel').open)render();});
    body.addEventListener('click',e=>{const action=e.target.closest('button')?.dataset.do;if(action)click(action);});
    body.addEventListener('change',e=>change(e.target));
    const {eventTypes:events,eventSource:bus}=ctx();
    const on=(key,fn)=>{if(events[key])bus.on(events[key],fn);};
    on('CHAT_CHANGED',reset);on('APP_READY',reset);
    on('WORLDINFO_ENTRIES_LOADED',lore);
    on('GENERATION_STARTED',(type,opts,dry)=>{
        if(dry)return;
        cancel();running=true;ui.msg='';inject();
        if(state()?.on&&!editing())render();
    });
    on('MESSAGE_RECEIVED',(id,type)=>{
        const c=ctx(),m=c.chat[id];
        if(!state(c)?.on||!m||m.is_user||m.is_system||type==='first_message')return;
        received={id:Number(id),s:state(c)};
        if(!running)afterReply();
    });
    on('GENERATION_ENDED',afterReply);
    on('GENERATION_STOPPED',()=>{running=false;cancel();if(state()?.on)render();});
    for(const key of ['MESSAGE_SWIPED','MESSAGE_DELETED','MESSAGE_EDITED']){
        on(key,()=>{
            const s=state();if(!s?.on)return;
            invalidate();
            if(s.cut>ctx().chat.length){s.cut=ctx().chat.length;save(false);}
            ui.msg='Переписка изменилась. Проверь отметки и при необходимости верни эпизод.';
            if(!editing())render();
        });
    }
    // HearthTide 1.0.14 appends a roleplay tag to raw requests, too. Exclude it from this analysis only.
    on('CHAT_COMPLETION_PROMPT_READY',data=>{
        if(!job||!Array.isArray(data?.chat)||!data.chat.some(m=>m.role==='user'&&String(m.content).includes(job.marker)))return;
        for(let i=data.chat.length-1;i>=0;i--){
            const m=data.chat[i];
            if(m.role==='system'&&String(m.content).startsWith('[Hearthtide tag — required]'))data.chat.splice(i,1);
        }
    });
    reset();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});
else install();
