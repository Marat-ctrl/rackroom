import {careerView} from './career-paths.mjs';

const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const button=(action,key,label)=>'<button type="button" class="primary" data-action="'+action+'" data-key="'+escape(key)+'">'+escape(label)+'</button>';
function milestone(item){
  const text=item.claimed?'Получено':item.ready?(item.claimable?'Условия выполнены':'Сначала получи предыдущую выплату'):item.text;
  return '<li class="career-step"><div><strong>'+escape(item.title)+'</strong><p>'+escape(item.description)+'</p>'+
    (text?'<small>'+escape(text)+'</small>':'')+'</div><div class="actions"><strong>'+item.reward+' $</strong>'+
    (item.claimable?button('careerClaim',item.id,'Получить'):'')+'</div></li>';
}
export function careerPanel(g){
  if(g.challenge||g.scenario)return '<h2>Специализации</h2><p>Доступны в основном режиме.</p>';
  const list=careerView(g);
  return '<h2>Специализации</h2><p>Участвуй в любой программе или во всех трёх. Профиль не блокирует другие занятия.</p>'+
    list.map(path=>'<section class="focus-block career-profile" aria-label="'+escape(path.title)+'"><span class="tag">'+escape(path.where)+'</span>'+
      '<h3>'+escape(path.title)+'</h3><p>'+escape(path.strategy)+'</p>'+
      '<details class="career-details"><summary>Этапы · '+path.milestones.filter(item=>item.claimed).length+' / '+path.milestones.length+'</summary>'+
        '<ol class="career-steps">'+path.milestones.map(milestone).join('')+'</ol></details>'+
      (path.active?'<span class="tag ok">В программе</span>':path.canJoin?button('careerJoin',path.id,'Вступить'):'<small>Откроется после переезда в гараж.</small>')+
      '</section>').join('');
}
