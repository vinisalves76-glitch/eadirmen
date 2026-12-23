(() => {
  const stages=[['backlog','A fazer'],['storyboard','Storyboard em produção'],['review_story','Aprovação do storyboard'],['design','Design em produção'],['review_final','Aprovação final'],['done','Finalizado']];
  const roles={instructor:'Instrutor',designer:'Designer',manager:'Gerente',admin:'ADM'};
  let model=null, selected='', query='', level='', view='all', generation=0, dialog=null;
  const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const title=s=>stages.find(x=>x[0]===s)?.[1]||s;
  const manage=()=>['admin','manager'].includes(model?.me.role);
  const person=id=>model?.people.find(p=>p.uid===id)?.name || (id===model?.me.uid?'Você':id?'Atribuído':'Não atribuído');
  const key=()=> 'irmen-board-selected-'+(model?.me.uid||'');
  async function api(body) {
    const user=auth.currentUser; if(!user) throw Error('Entre novamente.');
    const headers={Authorization:'Bearer '+await user.getIdToken()};
    if(body) headers['Content-Type']='application/json';
    const r=await fetch('/api/production-board',{method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{})});
    const data=await r.json(); if(!r.ok) throw Error(data.error||'Falha ao acessar o painel.'); return data;
  }
  async function load() {
    const n=++generation;
    header('Kanban de produção','Organize os treinamentos EAD por etapa e responsável.');
    const el=document.getElementById('content');
    el.innerHTML='<div class="section">Carregando o painel de produção…</div>';
    try {
      const result=await api();
      if(n!==generation || currentPage!=='board') return;
      model=result; selected=localStorage.getItem(key())||'';
      if(!model.cards.some(c=>c.skillId===selected)) selected='';
      view=manage()?'all':'mine'; query='';level=''; draw();
    } catch(e) {
      if(currentPage==='board'&&n===generation) el.innerHTML='<div class="section"><p>'+h(e.message)+'</p><button class="btn btn-soft" id="pb-retry">Tentar novamente</button></div>';
      document.getElementById('pb-retry')?.addEventListener('click',load);
    }
  }
  function draw() {
    if(currentPage!=='board'||!model)return;
    const el=document.getElementById('content'), mine=c=>c.instructorUid===model.me.uid||c.designerUid===model.me.uid;
    const base=model.cards.filter(c=>view!=='mine'||mine(c));
    const levels=[...new Set(base.map(c=>c.skill.level).filter(Boolean))].sort();
    const active=model.cards.find(c=>c.skillId===selected);
    el.innerHTML='<style>'+
      '.pb-toolbar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:14px 0}.pb-toolbar input,.pb-toolbar select,.pb-dialog input,.pb-dialog select,.pb-dialog textarea{border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:white;color:#1f2937;max-width:100%}'+
      '.pb-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:12px 0}.pb-stat{background:white;border:1px solid #e2e8f0;border-radius:12px;padding:14px}.pb-stat b{display:block;font-size:25px}.pb-stat span,.pb-muted{font-size:12px;color:#64748b}'+
      '.pb-columns{display:grid;grid-template-columns:repeat(3,minmax(240px,1fr));gap:12px;align-items:start}.pb-col{background:#e9edf2;border-radius:14px;padding:12px;min-width:0}.pb-col h3{font-size:15px;margin:0 0 12px;display:flex;justify-content:space-between}.pb-card{background:white;border:1px solid #dce2e9;border-radius:10px;padding:12px;margin-bottom:9px;overflow-wrap:anywhere}.pb-card.pb-selected{border:2px solid #d71920}.pb-card h4{margin:6px 0 9px}.pb-card button{margin-top:9px}.pb-dialog{width:min(600px,95vw);max-height:90vh;overflow:auto;border:0;border-radius:16px;padding:22px;color:#1f2937;box-shadow:0 12px 50px #0004}.pb-dialog::backdrop{background:#0007}.pb-dialog label{display:block;margin:12px 0 5px;font-weight:600}.pb-dialog input,.pb-dialog select,.pb-dialog textarea{width:100%}.pb-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.pb-tag{display:inline-block;background:#f1f5f9;border-radius:20px;padding:3px 8px;font-size:11px}.pb-link{overflow-wrap:anywhere}.pb-col:nth-child(1){border-top:3px solid #94a3b8}.pb-col:nth-child(2),.pb-col:nth-child(4){border-top:3px solid #2563eb}.pb-col:nth-child(3),.pb-col:nth-child(5){border-top:3px solid #d97706}.pb-col:nth-child(6){border-top:3px solid #16a34a}'+
      '@media(max-width:1050px){.pb-columns{grid-template-columns:repeat(2,minmax(200px,1fr))}}@media(max-width:650px){.pb-columns{grid-template-columns:1fr}}'+
      '</style><div class="section"><div class="section-head"><div><h3>Produção EAD</h3><p class="pb-muted">Perfil de produção · '+h(roles[model.me.role])+'</p></div><button class="btn btn-soft" id="pb-refresh">Atualizar</button></div>'+
      (active?'<p><b>Trabalhando em</b> · '+h(active.skill.title)+' <button class="btn btn-soft" id="pb-active">Abrir cartão</button> <button class="btn btn-soft" id="pb-clear">Limpar seleção</button></p>':'<p class="pb-muted">Abra um cartão e selecione “Trabalhar neste treinamento” para retomar depois.</p>')+
      '<div class="pb-toolbar">'+(manage()?'<button class="btn '+(view==='all'?'btn-primary':'btn-soft')+'" id="pb-all">Visão geral</button><button class="btn '+(view==='mine'?'btn-primary':'btn-soft')+'" id="pb-mine">Meus cartões</button>':'')+
      '<input id="pb-search" placeholder="Buscar nome ou código" value="'+h(query)+'"><select id="pb-level"><option value="">Todos os níveis</option>'+levels.map(l=>'<option '+(level===l?'selected':'')+' value="'+h(l)+'">'+h(l)+'</option>').join('')+'</select>'+
      (model.me.role==='admin'?'<button class="btn btn-soft" id="pb-access">Acessos da equipe</button>':'')+'</div></div>'+
      '<div class="pb-stats">'+[['Total',base.length],['Em produção',base.filter(c=>['storyboard','design'].includes(c.stage)).length],['Em aprovação',base.filter(c=>['review_story','review_final'].includes(c.stage)).length],['Finalizados',base.filter(c=>c.stage==='done').length]].map(([l,n])=>'<div class="pb-stat"><b>'+n+'</b><span>'+l+'</span></div>').join('')+'</div><div id="pb-board"></div>';
    const on=(id,fn)=>document.getElementById(id)?.addEventListener('click',fn);
    on('pb-refresh',load);on('pb-all',()=>{view='all';draw()});on('pb-mine',()=>{view='mine';draw()});
    on('pb-active',()=>open(selected));on('pb-clear',()=>{selected='';localStorage.removeItem(key());draw()});on('pb-access',access);
    document.getElementById('pb-search').addEventListener('input',e=>{query=e.target.value;columns()});
    document.getElementById('pb-level').addEventListener('change',e=>{level=e.target.value;columns()});
    columns();
  }
  function columns() {
    const root=document.getElementById('pb-board');if(!root)return;
    const q=query.trim().toLocaleLowerCase('pt-BR');
    const cards=model.cards.filter(c=>(view!=='mine'||c.instructorUid===model.me.uid||c.designerUid===model.me.uid)&&(!level||c.skill.level===level)&&(!q||(c.skill.title+' '+c.skill.code+' '+c.skill.domain).toLocaleLowerCase('pt-BR').includes(q)))
      .sort((a,b)=>a.skill.priority-b.skill.priority||a.skill.sequence-b.skill.sequence);
    root.innerHTML='<div class="pb-columns">'+stages.map(([id,label])=>{
      const list=cards.filter(c=>c.stage===id);
      return '<section class="pb-col"><h3>'+label+' <span class="pb-tag">'+list.length+'</span></h3>'+
        (list.length?list.map(c=>'<article class="pb-card '+(selected===c.skillId?'pb-selected':'')+'"><span class="pb-tag">'+h(c.skill.level||'Sem nível')+(c.skill.code?' · '+h(c.skill.code):'')+'</span><h4>'+h(c.skill.title)+'</h4><div class="pb-muted">'+h(c.skill.domain)+(c.version===0&&c.skill.legacyStatus&&c.skill.legacyStatus!=='Planejamento'?'<br>Registro anterior · '+h(c.skill.legacyStatus):'')+'</div>'+
        (manage()?'<div class="pb-muted">Instrutor · '+h(person(c.instructorUid))+'<br>Designer · '+h(person(c.designerUid))+'</div>':'')+
        '<button class="btn btn-soft" data-pb-open="'+h(c.skillId)+'">Abrir cartão</button></article>').join(''):'<div class="pb-muted">Nenhum cartão nesta etapa.</div>')+'</section>';
    }).join('')+'</div>';
    root.querySelectorAll('[data-pb-open]').forEach(b=>b.addEventListener('click',()=>open(b.dataset.pbOpen)));
  }
  function modal(html) {
    if(dialog)dialog.remove();
    dialog=document.createElement('dialog');dialog.className='pb-dialog';dialog.innerHTML=html;
    document.body.appendChild(dialog);dialog.showModal();
    dialog.addEventListener('close',()=>{dialog.remove();dialog=null},{once:true});
    dialog.querySelector('[data-close]')?.addEventListener('click',()=>dialog.close());
    return dialog;
  }
  function options(kind,uid) {
    return '<option value="">Não atribuído</option>'+model.people.filter(p=>p.role===kind).map(p=>'<option value="'+h(p.uid)+'" '+(p.uid===uid?'selected':'')+'>'+h(p.name)+'</option>').join('');
  }
  async function change(c,action,extra={}) {
    const err=dialog?.querySelector('[data-error]'); if(err)err.textContent='';
    const buttons=dialog?.querySelectorAll('button')||[];buttons.forEach(b=>b.disabled=true);
    try {await api({action,id:c.skillId,version:c.version,...extra});if(dialog)dialog.close();await load();}
    catch(e){if(err)err.textContent=e.message;else alert(e.message);}
    finally{buttons.forEach(b=>b.disabled=false);}
  }
  function open(id) {
    const c=model.cards.find(x=>x.skillId===id);if(!c)return;
    const instruct=model.me.role==='instructor'&&c.instructorUid===model.me.uid;
    const design=model.me.role==='designer'&&c.designerUid===model.me.uid;
    const edit=(instruct&&c.stage==='storyboard')||(design&&c.stage==='design');
    const review=manage()&&['review_story','review_final'].includes(c.stage);
    const d=modal('<div class="pb-actions"><span class="pb-tag">'+h(title(c.stage))+'</span></div><h2>'+h(c.skill.title)+'</h2><p class="pb-muted">'+h(c.skill.domain)+' · '+h(c.skill.level)+' · '+h(c.skill.code)+'</p>'+
      (c.plannedDate?'<p class="pb-muted">Planejado para '+h(c.plannedDate.split('-').reverse().join('/'))+'</p>':'')+'<button class="btn btn-soft" data-select>Trabalhar neste treinamento</button>'+
      (manage()?'<label>Instrutor</label><select id="pb-inst">'+options('instructor',c.instructorUid)+'</select><label>Designer</label><select id="pb-des">'+options('designer',c.designerUid)+'</select><div class="pb-actions"><button class="btn btn-soft" data-assign>Salvar responsáveis</button></div>':'')+
      '<p class="pb-link">'+[['Storyboard',c.storyLink],['Treinamento',c.finalLink]].filter(x=>x[1]&&/^https:\/\//i.test(x[1])).map(([l,url])=>'<a target="_blank" rel="noopener noreferrer" href="'+h(url)+'">'+l+'</a>').join(' · ')+'</p>'+
      (edit?'<label>Link HTTPS '+(instruct?'do storyboard':'do treinamento')+'</label><input id="pb-link" type="url" value="'+h(instruct?c.storyLink:c.finalLink)+'" placeholder="https://…"><div class="pb-actions"><button class="btn btn-soft" data-save>Salvar link</button><button class="btn btn-primary" data-submit>Enviar para aprovação</button></div>':'')+
      (instruct&&c.stage==='backlog'?'<div class="pb-actions"><button class="btn btn-primary" data-start>Iniciar storyboard</button></div>':'')+
      (review?'<label>Observação ou motivo da devolução</label><textarea id="pb-note" rows="3"></textarea><div class="pb-actions"><button class="btn btn-primary" data-approve>Aprovar</button><button class="btn btn-soft" data-return>Devolver para ajustes</button></div>':'')+
      '<h3>Histórico</h3>'+(c.history?.length?c.history.slice().reverse().map(x=>'<p class="pb-muted"><b>'+h(x.event)+'</b> · '+h(x.actor)+' · '+h(new Date(x.at).toLocaleDateString('pt-BR'))+(x.note?'<br>'+h(x.note):'')+'</p>').join(''):'<p class="pb-muted">Sem movimentações registradas.</p>')+
      '<p data-error style="color:#b91c1c" role="alert"></p><div class="pb-actions"><button class="btn btn-soft" data-close>Fechar</button></div>');
    const on=(sel,fn)=>d.querySelector(sel)?.addEventListener('click',fn);
    on('[data-select]',()=>{selected=id;localStorage.setItem(key(),id);d.close();draw()});
    on('[data-assign]',()=>change(c,'assign',{instructorUid:d.querySelector('#pb-inst').value,designerUid:d.querySelector('#pb-des').value}));
    on('[data-start]',()=>change(c,'start'));
    on('[data-save]',()=>change(c,'save',{link:d.querySelector('#pb-link').value}));
    on('[data-submit]',()=>change(c,'submit'));
    on('[data-approve]',()=>change(c,'approve',{note:d.querySelector('#pb-note').value}));
    on('[data-return]',()=>change(c,'return',{note:d.querySelector('#pb-note').value}));
  }
  function access() {
    const candidates=model.people.filter(p=>p.role!=='admin');
    const d=modal('<h2>Acessos da equipe</h2><p>Defina a função de produção de contas ativas. O login existente será preservado.</p>'+
      '<label>Conta</label><select id="pb-user">'+candidates.map(p=>'<option value="'+h(p.uid)+'">'+h(p.name)+' · '+h(roles[p.role]||'Sem função de produção')+'</option>').join('')+'</select>'+
      '<label>Função de produção</label><select id="pb-role"><option value="instructor">Instrutor</option><option value="designer">Designer</option><option value="manager">Gerente</option></select>'+
      '<p data-error style="color:#b91c1c"></p><div class="pb-actions"><button class="btn btn-primary" data-role-save>Salvar função</button><button class="btn btn-soft" data-close>Fechar</button></div>');
    d.querySelector('[data-role-save]').addEventListener('click',async()=>{
      const uid=d.querySelector('#pb-user').value;if(!uid)return;
      try{await api({action:'set-role',uid,role:d.querySelector('#pb-role').value});d.close();await load();}
      catch(e){d.querySelector('[data-error]').textContent=e.message;}
    });
  }
  async function trail() {
    const n=++generation;
    header('Trilha TDV','Consulte a sequência dos treinamentos disponíveis no seu perfil.');
    const el=document.getElementById('content');
    el.innerHTML='<div class="section">Carregando trilha…</div>';
    try {
      const result=await api();
      if(currentPage!=='trail'||n!==generation)return;
      const cards=result.cards.slice().sort((a,b)=>a.skill.priority-b.skill.priority||a.skill.sequence-b.skill.sequence);
      const levels=[...new Set(cards.map(c=>c.skill.level).filter(Boolean))].sort();
      el.innerHTML=(result.me.role==='admin'?'<div class="section"><h3>Importar matriz existente</h3><p class="muted">Selecione o JSON curricular preparado. A importação cria registros novos e preserva os existentes.</p><input type="file" id="tr-file" accept=".json,application/json"><p><button class="btn btn-primary" id="tr-import" disabled>Importar</button></p><p id="tr-msg" role="status"></p></div>':'')+'<div class="section"><div class="toolbar"><input id="tr-search"  placeholder="Buscar código ou treinamento"><select id="tr-level"><option value="">Todos os níveis</option>'+levels.map(l=>'<option value="'+h(l)+'">'+h(l)+'</option>').join('')+'</select></div><p class="muted">'+cards.length+' treinamentos disponíveis</p><div id="tr-list"></div></div>';
      const file=el.querySelector('#tr-file'), button=el.querySelector('#tr-import'), msg=el.querySelector('#tr-msg');
      if(file&&button) {
        let rows=null;
        file.onchange=async()=>{rows=null;button.disabled=true;try{const f=file.files[0];if(!f)return;const v=JSON.parse(await f.text());if(!Array.isArray(v)||!v.length||v.length>350)throw Error('JSON curricular inválido.');rows=v;msg.textContent=v.length+' registros prontos.';button.disabled=false;}catch(e){msg.textContent=e.message;}};
        button.onclick=async()=>{if(!rows)return;button.disabled=true;try{const r=await requestApi('/api/ead-data',{action:'import-curriculum',rows});msg.textContent=r.created+' criados; '+r.skipped+' já existentes. Atualize a trilha para consultar.';}catch(e){msg.textContent=e.message;button.disabled=false;}};
      }
      const drawTrail=()=>{
        const q=el.querySelector('#tr-search').value.trim().toLocaleLowerCase('pt-BR'), level=el.querySelector('#tr-level').value;
        const filtered=cards.filter(c=>(!level||c.skill.level===level)&&(!q||(c.skill.title+' '+c.skill.code+' '+c.skill.domain).toLocaleLowerCase('pt-BR').includes(q)));
        el.querySelector('#tr-list').innerHTML=filtered.length?filtered.map(c=>'<article class="section"><b>'+h(c.skill.code?c.skill.code+' · ':'')+h(c.skill.title)+'</b><div class="muted">'+h(c.skill.level)+' · '+h(c.skill.domain)+' · '+h(title(c.stage))+'</div></article>').join(''):'<p class="muted">Nenhum treinamento disponível.</p>';
      };
      el.querySelector('#tr-search').oninput=drawTrail;el.querySelector('#tr-level').onchange=drawTrail;drawTrail();
    } catch(e){if(currentPage==='trail')el.innerHTML='<p class="error">'+h(e.message)+'</p>';}
  }
  window.openProductionCard=open;
  window.renderProductionTrail=trail;
  window.renderProductionBoard=load;
})();
