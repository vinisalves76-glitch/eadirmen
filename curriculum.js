function renderCurriculum(){
  header('Trilha TDV','Integração e formação de Mecânico I a V.');
  const root=document.getElementById('content');
  root.innerHTML='<div class="section"><h3>Trilha de aprendizagem</h3><p class="muted">Sequência por cargo. Cada habilidade aparece no primeiro cargo da matriz em que é exigida; os cargos seguintes aproveitam a formação anterior.</p><div id="currStats"></div></div><div id="currAdmin"></div><div class="section"><div class="form-grid"><div class="field"><label>Etapa</label><select id="currRole"><option value="">Todas</option><option>Integração</option><option>Mecânico I</option><option>Mecânico II</option><option>Mecânico III</option><option>Mecânico IV</option><option>Mecânico V</option></select></div><div class="field"><label>Buscar habilidade</label><input id="currSearch" placeholder="Código, tema ou área"></div></div><div id="currList"></div></div>';
  const rows=(data.skills||[]).filter(s=>s.curriculum && !s.curriculum.hidden).sort((a,b)=>a.curriculum.sequence-b.curriculum.sequence);
  document.getElementById('currStats').textContent=rows.length+' registros na trilha';
  if(role==='admin'){
    const admin=document.getElementById('currAdmin');
    admin.innerHTML='<div class="section"><h3>Importar matriz preparada</h3><p class="muted">A importação cria apenas registros novos. Dados existentes são preservados.</p><label><input type="checkbox" id="currReorder"> Aplicar curadoria aos registros existentes</label><br><input type="file" id="currFile" accept=".json,application/json"><p id="currMessage" role="status"></p><button class="btn btn-primary" id="currImport" disabled>Importar registros</button></div>';
    let pending=null;
    const msg=document.getElementById('currMessage'), button=document.getElementById('currImport');
    document.getElementById('currFile').onchange=async e=>{
      pending=null;button.disabled=true;
      try{
        const f=e.target.files[0]; if(!f)return;
        const parsed=JSON.parse(await f.text());
        if(!Array.isArray(parsed)||!parsed.length||parsed.length>350)throw Error('Arquivo curricular inválido.');
        pending=parsed;msg.textContent=parsed.length+' registros prontos para importar.';button.disabled=false;
      }catch(err){msg.textContent=err.message;}
    };
    button.onclick=async ()=>{
      if(!pending)return;
      button.disabled=true;msg.textContent='Importando...';
      try{
        const result=await eadDataApi({action:'import-curriculum',rows:pending,reorder:document.getElementById('currReorder').checked});
        await loadStructuredEadData();renderCurriculum();
        document.getElementById('currMessage').textContent=result.reordered ? result.reordered+' posições atualizadas.' : result.created+' criados; '+result.skipped+' já existentes.';
      }catch(err){msg.textContent=err.message;button.disabled=false;}
    };
  }
  const priorityRows=rows.filter(s=>s.curriculum.priority).sort((a,b)=>a.curriculum.priority-b.curriculum.priority);
  if(priorityRows.length){
    const section=document.createElement('div');section.className='section';
    const heading=document.createElement('h3');heading.textContent='Prioridades de produção do gerente';section.append(heading);
    const list=document.createElement('ol');
    for(const s of priorityRows){
      const li=document.createElement('li');const c=s.curriculum;
      li.textContent=(c.code?'TDV '+c.code+' · ':'Sem código identificado · ')+(c.displayTitle||s.title)+' · '+c.stage;
      list.append(li);
    }
    section.append(list);root.insertBefore(section,document.getElementById('currAdmin'));
  }
  const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function draw(){
    const stage=document.getElementById('currRole').value;
    const q=normalize(document.getElementById('currSearch').value);
    const target=document.getElementById('currList');target.replaceChildren();
    const filtered=rows.filter(s=>(!stage||s.curriculum.stage===stage)&&normalize([s.title,s.curriculum.displayTitle,s.curriculum.code,s.curriculum.domain].join(' ')).includes(q));
    let last='';
    for(const s of filtered){
      const c=s.curriculum, group=c.stage+' · '+c.domain;
      if(group!==last){const h=document.createElement('h3');h.textContent=group;target.append(h);last=group;}
      const row=document.createElement('div');row.className='skill';row.style.marginBottom='8px';
      const title=document.createElement('b');title.textContent=(c.priority?'Prioridade '+c.priority+' · ':'')+(c.code?'TDV '+c.code+' · ':'Sem código TDV · ')+(c.displayTitle || s.title);row.append(title);
      const detail=document.createElement('p');detail.className='muted';detail.textContent='Ordem '+c.sequence+' · Cargo de origem: '+c.role+' · '+((c.validation==='Sequência proposta')?'Matriz TDV':c.validation);row.append(detail);
      target.append(row);
    }
    if(!filtered.length)target.textContent='Nenhum registro encontrado.';
  }
  document.getElementById('currRole').onchange=draw;
  document.getElementById('currSearch').oninput=draw;draw();
}
