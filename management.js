(() => {
  const labels={backlog:'A fazer',storyboard:'Storyboard em produção',review_story:'Aprovação do storyboard',design:'Design em produção',review_final:'Aprovação final',done:'Finalizado'};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const today=()=>{const d=new Date();return localDate(d)};
  function localDate(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
  function shift(date,n){const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+n);return localDate(d)}
  function monday(date){const d=new Date(date+'T12:00:00');return shift(date,-((d.getDay()+6)%7))}
  const br=d=>d?d.split('-').reverse().join('/'):'Sem data';
  const manager=()=>['admin','manager'].includes(role);
  let data=null,week=monday(today()),personFilter='',search='',seq=0;
  const name=id=>data?.people.find(p=>p.uid===id)?.name||'Não atribuído';
  const stage=c=>labels[c.stage]||c.stage;
  const heading={overview:['Visão geral','Acompanhe toda a produção EAD IRMEN.'],planning:['Planejamento semanal','Organize as entregas da equipe por data.'],skills:['Habilidades','Consulte as habilidades existentes e abra seus cartões.'],team:['Equipe','Acompanhe responsáveis e distribuição de trabalho.'],analysis:['Agente ADM','Análise da produção com base nos cartões atuais.']};
  const btn=(label,attr,primary=false)=>'<button class="btn '+(primary?'btn-primary':'btn-soft')+'" '+attr+'>'+label+'</button>';
  const cardLabel=c=>(c.skill.code?c.skill.code+' · ':'')+c.skill.title;
  function table(list,planning=false){
    if(!list.length)return '<p class="muted">Nenhum registro neste filtro.</p>';
    return '<div class="mg-scroll"><table class="mg-table"><thead><tr><th>Treinamento</th><th>Etapa</th><th>Responsáveis</th><th>Entrega</th><th>Ações</th></tr></thead><tbody>'+list.map(c=>
      '<tr><td><b>'+esc(cardLabel(c))+'</b><br><small>'+esc(c.skill.level)+' · '+esc(c.skill.domain)+'</small></td><td>'+esc(stage(c))+'</td><td>'+esc(name(c.instructorUid))+'<br>'+esc(name(c.designerUid))+'</td><td>'+br(c.plannedDate)+'</td><td>'+
      btn('Abrir','data-open="'+esc(c.skillId)+'"')+' '+(planning?btn('Planejar','data-plan="'+esc(c.skillId)+'"'):'')+'</td></tr>').join('')+'</tbody></table></div>';
  }
  function stats(){
    const a=data.cards;
    return '<div class="mg-stats">'+[['Total',a.length],['Em produção',a.filter(c=>['storyboard','design'].includes(c.stage)).length],['Em aprovação',a.filter(c=>['review_story','review_final'].includes(c.stage)).length],['Finalizados',a.filter(c=>c.stage==='done').length],['Sem instrutor',a.filter(c=>!c.instructorUid&&c.stage!=='done').length]].map(([l,n])=>'<div class="section"><b style="font-size:26px">'+n+'</b><div class="muted">'+l+'</div></div>').join('')+'</div>';
  }
  function overview(){
    const pending=data.cards.filter(c=>['review_story','review_final'].includes(c.stage));
    const recent=data.cards.filter(c=>c.updatedAt).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).slice(0,8);
    return stats()+'<div class="section"><div class="section-head"><h3>Aguardando aprovação</h3>'+btn('Abrir Kanban','data-go="board"')+'</div>'+table(pending)+'</div>'+
      '<div class="section"><h3>Movimentações recentes</h3>'+table(recent)+'</div>';
  }
  function planning(){
    const end=shift(week,6), scheduled=data.cards.filter(c=>c.plannedDate>=week&&c.plannedDate<=end), unscheduled=data.cards.filter(c=>!c.plannedDate&&c.stage!=='done');
    return '<div class="section"><div class="section-head"><h3>Semana de '+br(week)+' a '+br(end)+'</h3><div>'+btn('Anterior','data-week="-7"')+' '+btn('Próxima','data-week="7"')+'</div></div>'+table(scheduled,true)+'</div>'+
      '<div class="section"><h3>Sem data de entrega</h3>'+table(unscheduled,true)+'</div>';
  }
  function team(){
    const people=data.people.filter(p=>p.role!=='unassigned');
    const filtered=data.cards.filter(c=>personFilter&&(c.instructorUid===personFilter||c.designerUid===personFilter));
    return '<div class="section"><div class="section-head"><h3>Distribuição da equipe</h3>'+(role==='admin'?btn('Gerenciar usuários','data-go="users"')+' '+btn('Acessos da equipe','data-access'):'')+'</div>'+
      '<div class="mg-stats">'+people.map(p=>{const work=data.cards.filter(c=>c.instructorUid===p.uid||c.designerUid===p.uid);return '<div class="section"><b>'+esc(p.name)+'</b><div class="muted">'+esc(({admin:'ADM',manager:'Gerente',designer:'Designer',instructor:'Instrutor'})[p.role])+'</div><p>'+work.filter(c=>c.stage!=='done').length+' em andamento · '+work.filter(c=>c.stage==='done').length+' finalizados</p></div>'}).join('')+'</div></div>'+
      '<div class="section"><h3>Visualizar cartões por pessoa</h3><select id="mg-person"><option value="">Selecione uma pessoa</option>'+people.map(p=>'<option value="'+esc(p.uid)+'" '+(p.uid===personFilter?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select><div id="mg-person-list">'+(personFilter?table(filtered):'<p class="muted">Selecione uma conta para conferir os cartões atribuídos.</p>')+'</div></div>';
  }
  function skills(){
    return '<div class="section"><h3>Habilidades da trilha</h3><p class="muted">Abra um cartão para atribuir responsáveis e acompanhar sua produção.</p><input id="mg-search" placeholder="Buscar código, tema ou nível" value="'+esc(search)+'"><div id="mg-skill-list">'+table(filteredSkills())+'</div></div>';
  }
  function filteredSkills(){const q=search.trim().toLocaleLowerCase('pt-BR');return data.cards.filter(c=>!q||(cardLabel(c)+' '+c.skill.level+' '+c.skill.domain).toLocaleLowerCase('pt-BR').includes(q)).sort((a,b)=>a.skill.priority-b.skill.priority||a.skill.sequence-b.skill.sequence)}
  function analysis(){
    const late=data.cards.filter(c=>c.plannedDate&&c.plannedDate<today()&&c.stage!=='done');
    const reviews=data.cards.filter(c=>['review_story','review_final'].includes(c.stage));
    const unassigned=data.cards.filter(c=>!c.instructorUid&&c.stage!=='done');
    return '<div class="section"><h3>Análise da produção</h3><p class="muted">Indicadores calculados a partir dos registros atuais. As ações dependem da decisão do gerente ou ADM.</p></div>'+
      '<div class="section"><h3>Entregas em atraso · '+late.length+'</h3>'+table(late,true)+'</div>'+
      '<div class="section"><h3>Aprovações pendentes · '+reviews.length+'</h3>'+table(reviews)+'</div>'+
      '<div class="section"><h3>Sem instrutor atribuído · '+unassigned.length+'</h3>'+table(unassigned)+'</div>';
  }
  function bind(root){
    root.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
    root.querySelectorAll('[data-open]').forEach(b=>b.onclick=async()=>{await go('board');window.openProductionCard(b.dataset.open)});
    root.querySelectorAll('[data-week]').forEach(b=>b.onclick=()=>{week=shift(week,Number(b.dataset.week));draw('planning')});
    root.querySelectorAll('[data-plan]').forEach(b=>b.onclick=()=>plan(b.dataset.plan));
    const access=root.querySelector('[data-access]');if(access)access.onclick=editAccess;
    const p=root.querySelector('#mg-person');if(p)p.onchange=()=>{personFilter=p.value;draw('team')};
    const q=root.querySelector('#mg-search');if(q)q.oninput=()=>{search=q.value;const list=root.querySelector('#mg-skill-list');list.innerHTML=table(filteredSkills());bind(list)};
  }
  function draw(page){
    if(currentPage!==page||!data)return;
    const root=document.getElementById('content');
    root.innerHTML=({overview,planning,team,skills,analysis})[page]();bind(root);
  }
  function editAccess(){
    if(role!=='admin')return;
    const people=data.people.filter(p=>p.role!=='admin');
    const d=document.createElement('dialog');d.className='mg-dialog';
    d.innerHTML='<form><h2>Acessos da equipe</h2><label>Conta<select id="mg-user">'+people.map(p=>'<option value="'+esc(p.uid)+'">'+esc(p.name)+'</option>').join('')+'</select></label><label>Função de produção<select id="mg-role"><option value="instructor">Instrutor</option><option value="designer">Designer</option><option value="manager">Gerente</option></select></label><p class="error" role="alert"></p><button class="btn btn-primary">Salvar</button> <button type="button" class="btn" data-close>Cancelar</button></form>';
    document.body.append(d);d.showModal();d.onclose=()=>d.remove();d.querySelector('[data-close]').onclick=()=>d.close();
    const user=d.querySelector('#mg-user'),r=d.querySelector('#mg-role');
    const sync=()=>{const p=people.find(x=>x.uid===user.value);r.value=['instructor','designer','manager'].includes(p?.role)?p.role:'instructor';};
    user.onchange=sync;sync();
    d.querySelector('form').onsubmit=async e=>{e.preventDefault();if(!user.value)return;try{
      await requestApi('/api/production-board',{action:'set-role',uid:user.value,role:r.value});d.close();await render('team');
    }catch(err){d.querySelector('.error').textContent=err.message;}};
  }
  function plan(id){
    const c=data.cards.find(x=>x.skillId===id);if(!c)return;
    const d=document.createElement('dialog');d.className='mg-dialog';
    d.innerHTML='<form><h2>Planejar entrega</h2><p>'+esc(cardLabel(c))+'</p><label>Data prevista<input type="date" id="mg-date" value="'+esc(c.plannedDate||'')+'"></label><label>Observação<textarea id="mg-note" rows="3">'+esc(c.planNote||'')+'</textarea></label><p class="error" role="alert"></p><button class="btn btn-primary">Salvar</button> <button type="button" class="btn" data-close>Cancelar</button></form>';
    document.body.append(d);d.showModal();d.onclose=()=>d.remove();d.querySelector('[data-close]').onclick=()=>d.close();
    d.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{
      await requestApi('/api/production-board',{action:'plan',id,version:c.version,date:d.querySelector('#mg-date').value,note:d.querySelector('#mg-note').value});
      d.close();await render(currentPage);
    }catch(err){d.querySelector('.error').textContent=err.message;b.disabled=false}};
  }
  async function render(page){
    if(!manager()||!heading[page])return;
    const n=++seq;header(...heading[page]);const root=document.getElementById('content');
    root.innerHTML='<style>.mg-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px}.mg-scroll{overflow:auto}.mg-table{width:100%;border-collapse:collapse;text-align:left}.mg-table th,.mg-table td{padding:10px;border-bottom:1px solid #e2e8f0;vertical-align:top}.mg-table small{color:#64748b}.mg-dialog{width:min(460px,95vw);border:0;border-radius:14px;padding:22px}.mg-dialog label{display:block;margin:12px 0}.mg-dialog::backdrop{background:#0007}</style><p>Carregando gestão…</p>';
    try{const result=await requestApi('/api/production-board');if(n!==seq||currentPage!==page)return;data=result;draw(page);}
    catch(e){if(currentPage===page)root.innerHTML='<p class="error">'+esc(e.message)+'</p>';}
  }
  window.renderManagement=render;
})();