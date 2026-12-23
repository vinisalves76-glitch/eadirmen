const admin = require('firebase-admin');

function fail(code, message) { throw Object.assign(new Error(message), {statusCode:code}); }
function app() {
  if (admin.apps.length) return admin.app();
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) fail(503,'Firebase não configurado.');
  return admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
}
function col(n) { return String(process.env.VERCEL_ENV||'').toLowerCase()==='production'?n:'preview_'+n; }
function roleOf(p) {
  if (!p || p.ativo!==true) return '';
  if (p.perfil==='admin') return 'admin';
  if (['instructor','designer','manager'].includes(p.productionRole)) return p.productionRole;
  return ['instructor','mechanic'].includes(p.perfil)?'instructor':'';
}
function clean(v,n=500) { return String(v||'').trim().slice(0,n); }
function link(v) {
  if (!v) return '';
  let u; try { u=new URL(v); } catch (_) { fail(400,'Informe um link válido.'); }
  if (u.protocol!=='https:' || u.username || u.password || String(v).length>2000) fail(400,'Use um link HTTPS válido.');
  return u.href;
}
const stages=['backlog','storyboard','review_story','design','review_final','done'];
function initial(id,s={}) {
  const w=s.workflow||{};
  const completed=w.review==='Aprovado' && w.finalization==='Finalizado';
  const started=s.status==='Em produção' || w.production==='Em produção';
  return {skillId:id,stage:completed?'done':started?'storyboard':'backlog',instructorUid:'',designerUid:'',storyLink:'',finalLink:'',version:0,history:[]}; }
async function identity(req) {
  const a=app(), db=a.firestore();
  const token=String(req.headers.authorization||'').match(/^Bearer (.+)$/i);
  if (!token) fail(401,'Entre novamente.');
  let decoded; try { decoded=await a.auth().verifyIdToken(token[1],true); } catch (_) { fail(401,'Sessão expirada.'); }
  const snap=await db.collection('usuarios').doc(decoded.uid).get();
  const p=snap.exists?snap.data():null, role=roleOf(p);
  if (!role) fail(403,'Sem acesso à produção EAD.');
  return {db,uid:decoded.uid,role,name:clean(p.nome||'Equipe EAD',160)};
}
function uniqueInstructor(users, owner) {
  if (!owner) return '';
  const matches=users.filter(d=>d.data().nome===owner && roleOf(d.data())==='instructor');
  return matches.length===1?matches[0].id:'';
}
async function legacyInstructor(db, owner) {
  if (!owner) return '';
  const s=await db.collection('usuarios').where('nome','==',owner).get();
  return uniqueInstructor(s.docs,owner);
}
function visibleSkill(s) { return s && !s.curriculum?.hidden; }
function skillView(s,id) {
  return {id:String(id),title:clean(s.curriculum?.displayTitle||s.title||'Habilidade',500),
    code:clean(s.curriculum?.code,20),level:clean(s.curriculum?.stage||s.curriculum?.role||s.level,30),
    domain:clean(s.curriculum?.domain,100),sequence:Number(s.curriculum?.sequence)||9999,
    priority:Number(s.curriculum?.priority)||999,legacyStatus:clean(s.status,40)};
}
module.exports=async function(req,res) {
  res.setHeader('Cache-Control','no-store');
  try {
    const me=await identity(req), {db,uid,role}=me, manager=['admin','manager'].includes(role);
    const cards=db.collection(col('productionCards')), skills=db.collection(col('skills'));
    if (req.method==='GET') {
      let docs, people=[];
      if (manager) {
        const [ss,cs,us]=await Promise.all([skills.orderBy('id').limit(2000).get(),cards.get(),db.collection('usuarios').get()]);
        const byId=new Map(cs.docs.map(d=>[d.id,d.data()]));
        docs=ss.docs.filter(d=>visibleSkill(d.data())).map(d=>{
          const base=initial(d.id,d.data());
          base.instructorUid=uniqueInstructor(us.docs,d.data().owner);
          return {...base,...byId.get(d.id),skill:skillView(d.data(),d.id)};
        });
        people=us.docs.filter(d=>d.data().ativo===true).map(d=>({uid:d.id,name:clean(d.data().nome||'Equipe EAD',160),role:roleOf(d.data())||'unassigned'})).filter(p=>role==='admin'||p.role!=='unassigned');
      } else {
        const field=role==='instructor'?'instructorUid':'designerUid';
        const cs=await cards.where(field,'==',uid).get();
        const ss=cs.empty?[]:await db.getAll(...cs.docs.map(d=>skills.doc(d.id)));
        docs=cs.docs.flatMap((d,i)=>ss[i].exists&&visibleSkill(ss[i].data())?[{...d.data(),skill:skillView(ss[i].data(),d.id)}]:[]);
        if (role==='instructor' && await legacyInstructor(db,me.name)===uid) {
          const old=await skills.where('owner','==',me.name).get();
          const refs=old.docs.map(d=>cards.doc(d.id));
          const existing=refs.length?await db.getAll(...refs):[];
          old.docs.forEach((d,i)=>{
            if (!existing[i].exists && visibleSkill(d.data())) {
              docs.push({...initial(d.id,d.data()),instructorUid:uid,skill:skillView(d.data(),d.id)});
            }
          });
        }
      }
      return res.status(200).json({ok:true,me:{uid,role,name:me.name},people,cards:docs});
    }
    if (req.method!=='POST') { res.setHeader('Allow','GET, POST'); fail(405,'Método não permitido.'); }
    const b=req.body||{}, action=clean(b.action,40);
    if (action==='set-role') {
      if (role!=='admin') fail(403,'Somente ADM pode definir acessos.');
      if (!['','instructor','designer','manager'].includes(b.role) || !/^[^/]{1,128}$/.test(String(b.uid||''))) fail(400,'Acesso inválido.');
      const ref=db.collection('usuarios').doc(b.uid), snap=await ref.get();
      if (!snap.exists || snap.data().ativo!==true || snap.data().perfil==='admin') fail(400,'Selecione uma conta ativa que não seja ADM.');
      await ref.update({productionRole:b.role});
      return res.status(200).json({ok:true});
    }
    const id=String(b.id||'');
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(id)) fail(400,'Habilidade inválida.');
    const ref=cards.doc(id), skillRef=skills.doc(id);
    let assignment=null;
    if (action==='assign') {
      if (!manager) fail(403,'Somente gerente ou ADM pode atribuir.');
      assignment={instructorUid:clean(b.instructorUid,128),designerUid:clean(b.designerUid,128)};
      for (const [field,expected] of [['instructorUid','instructor'],['designerUid','designer']]) {
        const target=assignment[field]; if (!target) continue;
        if (target.includes('/')) fail(400,'Conta inválida.');
        const snap=await db.collection('usuarios').doc(target).get();
        if (!snap.exists || roleOf(snap.data())!==expected) fail(400,'Conta incompatível com a função.');
      }
    }
    const oldSkill=await skillRef.get();
    const oldOwner=oldSkill.exists?oldSkill.data().owner:'';
    const oldUid=await legacyInstructor(db,oldOwner);
    await db.runTransaction(async tx=>{
      const [ss,cs]=await Promise.all([tx.get(skillRef),tx.get(ref)]);
      if (!ss.exists || !visibleSkill(ss.data())) fail(404,'Habilidade não encontrada na trilha.');
      const c={...initial(id,ss.data()),...(!cs.exists && ss.data().owner===oldOwner?{instructorUid:oldUid}:{}),...(cs.exists?cs.data():{})};
      if (Number(b.version)!==c.version) fail(409,'Este cartão mudou. Atualize o painel e tente novamente.');
      let note='', event='';
      if (action==='plan') {
        if (!manager) fail(403,'Somente gerente ou ADM pode planejar.');
        const date=String(b.date||'');
        if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date+'T12:00:00Z')) ||
            (date && new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date))) fail(400,'Data inválida.');
        c.plannedDate=date; c.planNote=clean(b.note,1000);
        note=c.planNote; event=date?'Planejamento atualizado':'Data de planejamento retirada';
      } else if (action==='assign') {
        Object.assign(c,assignment); event='Responsáveis atualizados';
      } else if (action==='start') {
        if (role!=='instructor'||c.instructorUid!==uid||c.stage!=='backlog') fail(403,'Início indisponível.');
        c.stage='storyboard'; event='Storyboard iniciado';
      } else if (action==='save') {
        if (role==='instructor'&&c.instructorUid===uid&&c.stage==='storyboard') c.storyLink=link(b.link);
        else if (role==='designer'&&c.designerUid===uid&&c.stage==='design') c.finalLink=link(b.link);
        else fail(403,'Edição indisponível nesta etapa.');
        event='Link atualizado';
      } else if (action==='submit') {
        if (role==='instructor'&&c.instructorUid===uid&&c.stage==='storyboard') {
          if (!c.storyLink) fail(400,'Salve o link do storyboard primeiro.');
          c.stage='review_story'; event='Storyboard enviado para aprovação';
        } else if (role==='designer'&&c.designerUid===uid&&c.stage==='design') {
          if (!c.finalLink) fail(400,'Salve o link do treinamento primeiro.');
          c.stage='review_final'; event='Treinamento enviado para aprovação';
        } else fail(403,'Envio indisponível.');
      } else if (action==='approve'||action==='return') {
        if (!manager || !['review_story','review_final'].includes(c.stage)) fail(403,'Aprovação indisponível.');
        if (action==='return') {
          note=clean(b.note,3000); if (!note) fail(400,'Descreva o motivo da devolução.');
          c.stage=c.stage==='review_story'?'storyboard':'design'; event='Devolvido para ajustes';
        } else {
          if (c.stage==='review_story'&&!c.designerUid) fail(400,'Atribua um designer antes de aprovar.');
          c.stage=c.stage==='review_story'?'design':'done'; event=c.stage==='done'?'Treinamento finalizado':'Storyboard aprovado';
          note=clean(b.note,3000);
        }
      } else fail(400,'Ação inválida.');
      if (!stages.includes(c.stage)) fail(400,'Etapa inválida.');
      c.version++; c.updatedAt=new Date().toISOString();
      c.history=[...(Array.isArray(c.history)?c.history:[]),{event,note,actor:me.name,at:c.updatedAt}].slice(-100);
      tx.set(ref,c);
    });
    return res.status(200).json({ok:true});
  } catch(e) {
    if (!e.statusCode) console.error('production-board:',e);
    return res.status(e.statusCode||500).json({error:e.statusCode?e.message:'Falha ao acessar o painel.'});
  }
};
