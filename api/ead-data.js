const admin = require('firebase-admin');

function getAdminApp() {
  if (admin.apps.length) return admin.app();
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw Object.assign(new Error('FIREBASE_SERVICE_ACCOUNT nao configurada.'), { statusCode: 503 });
  let serviceAccount;
  try { serviceAccount = JSON.parse(raw); }
  catch (_) { throw Object.assign(new Error('Configuracao do Firebase invalida.'), { statusCode: 503 }); }
  return admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

function col(name) {
  const preview = String(process.env.VERCEL_ENV || '').toLowerCase() !== 'production';
  return preview ? 'preview_' + name : name;
}

function clean(value, max = 4000) {
  return String(value ?? '').trim().slice(0, max);
}

function docId(value) {
  return clean(value, 120)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || String(Date.now());
}

function nowIso() { return new Date().toISOString(); }

async function requireUser(req) {
  const app = getAdminApp();
  const auth = app.auth();
  const db = app.firestore();
  const match = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  if (!match) throw Object.assign(new Error('Sessao nao informada.'), { statusCode: 401 });

  let decoded;
  try { decoded = await auth.verifyIdToken(match[1], true); }
  catch (_) { throw Object.assign(new Error('Sessao invalida ou expirada.'), { statusCode: 401 }); }

  const snap = await db.collection('usuarios').doc(decoded.uid).get();
  const profile = snap.exists ? { uid: decoded.uid, ...snap.data() } : null;
  if (!profile || profile.ativo !== true || !['admin','instructor'].includes(profile.perfil)) {
    throw Object.assign(new Error('Usuario sem permissao para acessar dados do EAD.'), { statusCode: 403 });
  }
  return { db, profile };
}

function requireAdmin(profile) {
  if (profile.perfil !== 'admin') {
    throw Object.assign(new Error('Somente ADM pode executar esta operacao.'), { statusCode: 403 });
  }
}

function trace(profile, type) {
  return {
    actorUid: profile.uid,
    actorName: clean(profile.nome || profile.email || 'ADM',160),
    actorRole: profile.perfil,
    recordedAt: nowIso(),
    source: profile.perfil === 'admin' ? 'ADM' : 'Instrutor',
    recordType: type
  };
}

function jsonDoc(doc) {
  const data = doc.data() || {};
  const out = { docId: doc.id, ...data };
  Object.keys(out).forEach(k => {
    const v = out[k];
    if (v && typeof v.toDate === 'function') out[k] = v.toDate().toISOString();
  });
  return out;
}

async function listStructured(db) {
  const [skillsSnap, plansSnap, peopleSnap, needsSnap] = await Promise.all([
    db.collection(col('skills')).orderBy('id').limit(2000).get(),
    db.collection(col('plans')).orderBy('id').limit(5000).get(),
    db.collection(col('people')).orderBy('name').limit(1000).get(),
    db.collection(col('trainingNeeds')).orderBy('updatedAt','desc').limit(1000).get()
  ]);
  return {
    skills: skillsSnap.docs.map(jsonDoc),
    plans: plansSnap.docs.map(jsonDoc),
    people: peopleSnap.docs.map(d => (d.data() || {}).name).filter(Boolean),
    trainingDemands: needsSnap.docs.map(jsonDoc)
  };
}

async function reconcileCollection(db, collectionName, items, idGetter, profile, type) {
  const ref = db.collection(col(collectionName));
  const snap = await ref.get();
  const incoming = new Map();
  (items || []).forEach(item => incoming.set(String(idGetter(item)), item));

  const batch = db.batch();
  snap.docs.forEach(doc => {
    if (!incoming.has(doc.id)) batch.delete(doc.ref);
  });

  incoming.forEach((item, id) => {
    const refDoc = ref.doc(id);
    batch.set(refDoc, {
      ...item,
      updatedAt: nowIso(),
      audit: trace(profile, type)
    }, { merge: true });
  });

  await batch.commit();
}

module.exports = async function handler(req, res) {
  try {
    const { db, profile } = await requireUser(req);
    requireAdmin(profile); // Dados legados e importação ficam restritos ao ADM.

    if (req.method === 'GET' && String(req.query?.revision || '') === '1') {
      const revision = {};
      await Promise.all(['skills','plans'].map(async name => {
        const ref=db.collection(col(name));
        const [latest,count]=await Promise.all([ref.orderBy('updatedAt','desc').limit(1).get(),ref.count().get()]);
        const doc=latest.docs[0];
        revision[name]=[count.data().count,doc?.id||'',doc?.data()?.updatedAt||''];
      }));
      return res.status(200).json({ok:true,revision});
    }

    if (req.method === 'GET') {
      const structured = await listStructured(db);
      const shared = await db.collection('sistema').doc('sharedData').get();
      const legacy = shared.exists ? shared.data() || {} : {};
      return res.status(200).json({
        ok: true,
        ...structured,
        needsMigration: structured.skills.length === 0 && Array.isArray(legacy.skills) && legacy.skills.length > 0,
        legacyCounts: {
          skills: Array.isArray(legacy.skills) ? legacy.skills.length : 0,
          plans: Array.isArray(legacy.plans) ? legacy.plans.length : 0,
          people: Array.isArray(legacy.people) ? legacy.people.length : 0
        }
      });
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow','GET, POST');
      return res.status(405).json({ error: 'Metodo nao permitido.' });
    }

    const body = req.body || {};
    const action = clean(body.action,80);

    if (action === 'migrate-shared') {
      requireAdmin(profile);
      const shared = await db.collection('sistema').doc('sharedData').get();
      if (!shared.exists) return res.status(404).json({ error: 'Documento legado nao encontrado.' });
      const legacy = shared.data() || {};
      await reconcileCollection(db,'skills',Array.isArray(legacy.skills)?legacy.skills:[],s=>String(s.id),profile,'Habilidade importada');
      await reconcileCollection(db,'plans',Array.isArray(legacy.plans)?legacy.plans:[],p=>String(p.id),profile,'Planejamento importado');
      await reconcileCollection(db,'trainingNeeds',Array.isArray(legacy.trainingDemands)?legacy.trainingDemands:[],d=>String(d.id),profile,'Necessidade de treinamento importada');

      const people = Array.isArray(legacy.people) ? legacy.people : [];
      const peopleRef = db.collection(col('people'));
      const batch = db.batch();
      people.forEach(name => {
        const id = docId(name);
        batch.set(peopleRef.doc(id), {
          id,
          name: clean(name,160),
          active: true,
          updatedAt: nowIso(),
          audit: trace(profile,'Pessoa importada')
        }, { merge: true });
      });
      await batch.commit();

      const structured = await listStructured(db);
      return res.status(200).json({ ok: true, ...structured });
    }

    if (action === 'sync-state') {
      requireAdmin(profile);
      const skills = Array.isArray(body.skills) ? body.skills.slice(0,2000) : [];
      const plans = Array.isArray(body.plans) ? body.plans.slice(0,5000) : [];
      const people = Array.isArray(body.people) ? body.people.slice(0,1000) : [];

      await reconcileCollection(db,'skills',skills,s=>String(s.id),profile,'Habilidade');
      await reconcileCollection(db,'plans',plans,p=>String(p.id),profile,'Planejamento');

      const peopleRef = db.collection(col('people'));
      const existing = await peopleRef.get();
      const wanted = new Set(people.map(name=>docId(name)));
      const batch = db.batch();
      existing.docs.forEach(doc=>{if(!wanted.has(doc.id))batch.delete(doc.ref);});
      people.forEach(name=>{
        const id=docId(name);
        batch.set(peopleRef.doc(id),{
          id,name:clean(name,160),active:true,updatedAt:nowIso(),audit:trace(profile,'Pessoa')
        },{merge:true});
      });
      await batch.commit();

      return res.status(200).json({ ok: true });
    }

    if (action === 'import-curriculum') {
      requireAdmin(profile);
      const rows = body.rows;
      if (!Array.isArray(rows) || !rows.length || rows.length > 350) return res.status(400).json({ error: 'Lote inválido.' });
      const crypto = require('crypto');
      const validRoles = ['I','II','III','IV','V'];
      const domains = ['Segurança e ambiente','Mecânica geral','Ferramentas e metrologia','Gestão e comunicação','Hidráulica','Elétrica e eletrônica','Motor diesel','Transmissão e rodagem','Ar-condicionado','Manutenção e diagnóstico'];
      const normalized = [];
      const seen = new Set();
      for (const r of rows) {
        if (!r || typeof r.titulo !== 'string' || !r.titulo.trim() || r.titulo.length > 500 ||
            !validRoles.includes(r.role) || !domains.includes(r.domain) ||
            !Array.isArray(r.cargos) || !r.cargos.length || r.cargos.some(c=>!validRoles.includes(c)) ||
            !Number.isInteger(r.sequence) || r.sequence < 1 || r.sequence > 350 ||
            !/^(\d{3,5})?$/.test(String(r.codigo || ''))) return res.status(400).json({ error: 'Registro curricular inválido.' });
        const key = JSON.stringify([String(r.codigo || ''),r.titulo.trim()]);
        const id = 100000000000000 + parseInt(crypto.createHash('sha256').update(key).digest('hex').slice(0,12),16);
        if (seen.has(id)) return res.status(400).json({ error: 'Registro repetido no lote.' });
        seen.add(id);
        normalized.push({id, title:r.titulo.trim(), level:r.role==='I'?'Básica':r.role==='II'?'Intermediária':r.role==='III'?'Média':'Avançada',
          owner:'', duration:'A definir', status:'Planejamento', progress:0, objective:'', development:'',
          materials:[], noMaterials:false, productionOutputs:[], legacyProductionComplete:false,
          workflow:{production:'Não iniciado',review:'Não iniciado',finalization:'Não iniciado'},
          curriculum:{code:String(r.codigo || ''),role:r.role,roles:r.cargos,domain:r.domain,sequence:r.sequence,
            stage:(r.codigo==='110'||r.proposta===true&&r.titulo==='Introdução às máquinas pesadas SANY')?'Integração':'Mecânico '+r.role,
            validation:clean(r.validation,100),proposed:r.proposta===true,kind:Number(r.kind)||0},
          source:'Matriz TDV / proposta pedagógica'});
      }
      const refs = normalized.map(r=>db.collection(col('skills')).doc(String(r.id)));
      const existing = await db.getAll(...refs);
      const batch = db.batch();
      let created=0, reordered=0;
      normalized.forEach((r,i)=>{
        if (existing[i].exists) {
          if (body.reorder === true && existing[i].data().curriculum) {
            const changes = {'curriculum.sequence':r.curriculum.sequence, updatedAt:nowIso(), audit:trace(profile,'Ordem curricular')};
            if (typeof rows[i].displayTitle === 'string' && rows[i].displayTitle.trim() && rows[i].displayTitle.length <= 160 && Number.isInteger(rows[i].priority) && rows[i].priority >= 1 && rows[i].priority <= 4) {
              changes['curriculum.displayTitle'] = clean(rows[i].displayTitle,160);
              changes['curriculum.priority'] = rows[i].priority;
            }
            if (rows[i].curated === true && typeof rows[i].hidden === 'boolean') {
              changes['curriculum.hidden'] = rows[i].hidden;
              if (!rows[i].hidden && !r.curriculum.code && rows[i].priority === 1) {
                changes['curriculum.validation'] = 'Treinamento existente · código não localizado';
              }
            }
            batch.update(refs[i], changes);
            reordered++;
          }
          return;
        }
        if (body.reorder === true) return;
        batch.create(refs[i], {...r,updatedAt:nowIso(),audit:trace(profile,'Habilidade curricular')});
        created++;
      });
      if (created || reordered) await batch.commit();
      return res.status(200).json({ok:true,created,reordered,skipped:normalized.length-created-reordered});
    }

    if (action === 'upsert-skill') {
      const skill = body.skill && typeof body.skill === 'object' ? body.skill : null;
      if (!skill || !Number.isFinite(Number(skill.id))) return res.status(400).json({ error: 'Habilidade invalida.' });
      if (profile.perfil === 'instructor' && String(skill.owner || '') !== String(profile.nome || '')) {
        return res.status(403).json({ error: 'Instrutor so pode alterar habilidade atribuida a ele.' });
      }
      const ref = db.collection(col('skills')).doc(String(skill.id));
      await ref.set({ ...skill, updatedAt: nowIso(), audit: trace(profile,'Habilidade') }, { merge: true });
      return res.status(200).json({ ok: true, skill });
    }

    return res.status(400).json({ error: 'Acao nao reconhecida.' });
  } catch (err) {
    console.error('ead-data:', err);
    return res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Falha ao acessar dados estruturados do EAD.' });
  }
};
